import { PermissionsAndroid, Platform } from 'react-native';
import {
  AuthorizationStatus,
  getMessaging,
  getToken,
  onMessage,
  requestPermission,
} from '@react-native-firebase/messaging';

type RemoteMessage = Parameters<Parameters<typeof onMessage>[1]>[0];
import notifee, { AndroidImportance } from '@notifee/react-native';
import { api } from '../api/client';
import { appStorage } from '../storage/storage';
import { normalizeAppRole } from '../utils/roleUtils';

export const NOTIFICATION_CHANNEL_ID = 'csd_high_importance';

export interface AppNotificationItem {
  id: number;
  user_id: number;
  title: string;
  body: string;
  type: string;
  module: string;
  reference_id?: number | string | null;
  data?: Record<string, any> | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

type UnreadListener = (count: number) => void;
const unreadListeners = new Set<UnreadListener>();
let cachedUnreadCount = 0;

export const subscribeUnreadCount = (listener: UnreadListener): (() => void) => {
  unreadListeners.add(listener);
  listener(cachedUnreadCount);
  return () => {
    unreadListeners.delete(listener);
  };
};

const emitUnreadCount = (count: number) => {
  cachedUnreadCount = Math.max(0, Number(count) || 0);
  unreadListeners.forEach(fn => {
    try {
      fn(cachedUnreadCount);
    } catch {
      // ignore
    }
  });
};

export const ensureNotificationChannel = async (): Promise<string> => {
  if (Platform.OS === 'android') {
    await notifee.createChannel({
      id: NOTIFICATION_CHANNEL_ID,
      name: 'Defence Autolink Alerts',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    });
  }
  return NOTIFICATION_CHANNEL_ID;
};

export const requestNotificationPermission = async (): Promise<boolean> => {
  try {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const status = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (status !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }
    const authStatus = await requestPermission(getMessaging());
    return (
      authStatus === AuthorizationStatus.AUTHORIZED ||
      authStatus === AuthorizationStatus.PROVISIONAL
    );
  } catch (err) {
    console.log('requestNotificationPermission error:', err);
    return false;
  }
};

export const formatNotificationBody = (body?: string | null): string => {
  if (!body) return '';
  return String(body)
    .replace(/\bInquiry\s+#\d+\s*\([^)]*\)\s*/gi, 'Inquiry ')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

export const displayLocalNotification = async (
  remoteMessage: RemoteMessage,
): Promise<void> => {
  try {
    const channelId = await ensureNotificationChannel();
    const title =
      remoteMessage.notification?.title ||
      (remoteMessage.data?.title as string) ||
      'Defence Autolink';
    const rawBody =
      remoteMessage.notification?.body ||
      (remoteMessage.data?.body as string) ||
      '';
    const body = formatNotificationBody(rawBody);

    await notifee.displayNotification({
      title,
      body,
      data: remoteMessage.data as Record<string, string> | undefined,
      android: {
        channelId,
        importance: AndroidImportance.HIGH,
        sound: 'default',
        smallIcon: 'ic_launcher_foreground',
        largeIcon: 'ic_launcher',
        color: '#0D1554',
        pressAction: { id: 'default' },
      },
    });
  } catch (err) {
    console.log('displayLocalNotification error:', err);
  }
};

export const resolveNotificationNavigation = (
  rawData: Record<string, any> | null | undefined,
  userRole?: string,
): { screen: string; params?: Record<string, any> } | null => {
  if (!rawData) return null;
  const mod = String(rawData.module || '').toLowerCase();
  const type = String(rawData.type || '').toLowerCase();
  const role = normalizeAppRole(userRole);
  const leadId = rawData.lead_id ? Number(rawData.lead_id) : undefined;
  const dealId = rawData.deal_id
    ? Number(rawData.deal_id)
    : rawData.reference_id
      ? Number(rawData.reference_id)
      : undefined;

  if (mod === 'lead') {
    if (type === 'lead_assigned' && leadId && !rawData.lead_ids) {
      return { screen: 'leads', params: { openLeadId: leadId, _ts: Date.now() } };
    }
    return {
      screen: role === 'Sales Executive' ? 'my-leads' : 'leads',
      params: { _ts: Date.now() },
    };
  }

  if (
    mod === 'discount_approval' ||
    mod === 'price_revision' ||
    mod === 'price_approval'
  ) {
    if (type === 'discount_requested' || type === 'discount_admin_pending') {
      if (role === 'Super Admin' || role === 'Sales Manager') {
        return { screen: 'discount-approvals', params: { dealId, _ts: Date.now() } };
      }
    }
    if (
      type === 'price_revision_requested' ||
      type === 'price_revision_admin_pending' ||
      mod === 'price_revision' ||
      mod === 'price_approval'
    ) {
      if (role === 'Super Admin' || role === 'Sales Manager') {
        return { screen: 'price-approvals', params: { dealId, _ts: Date.now() } };
      }
    }
    return { screen: 'deals', params: { dealId, _ts: Date.now() } };
  }

  if (mod === 'deal_payment') {
    if (type === 'invoice_requested' || type === 'invoice_admin_pending') {
      if (role === 'Accountant' || role === 'Super Admin') {
        return { screen: 'invoice-approvals', params: { dealId, _ts: Date.now() } };
      }
    }
    return { screen: 'generate-invoice', params: { dealId, _ts: Date.now() } };
  }

  return null;
};

export const notificationService = {
  registerDeviceToken: async (
    overrideToken?: string,
  ): Promise<{
    ok: boolean;
    permission: boolean;
    tokenPreview?: string;
    error?: string;
  }> => {
    try {
      const authToken = await appStorage.getToken();
      if (!authToken) {
        return { ok: false, permission: false, error: 'Not logged in' };
      }

      await ensureNotificationChannel();
      const granted = await requestNotificationPermission();

      const fcmToken = overrideToken || (await getToken(getMessaging()));
      if (!fcmToken) {
        return {
          ok: false,
          permission: granted,
          error: 'FCM token empty',
        };
      }

      await appStorage.saveFcmToken(fcmToken);
      await api.post('/notifications/device-token', {
        fcm_token: fcmToken,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_name: `${Platform.OS === 'ios' ? 'iOS' : 'Android'} (${Platform.Version})`,
      });
      return {
        ok: true,
        permission: granted,
        tokenPreview: `${fcmToken.slice(0, 12)}...`,
      };
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || err?.message || 'Push registration failed';
      return { ok: false, permission: false, error: String(msg) };
    }
  },

  unregisterDeviceToken: async (): Promise<void> => {
    try {
      const authToken = await appStorage.getToken();
      if (!authToken) return;
      const savedToken =
        (await appStorage.getFcmToken()) ||
        (await getToken(getMessaging()).catch(() => null));
      if (!savedToken) return;

      await api.delete('/notifications/device-token', {
        data: { fcm_token: savedToken },
      });
      await appStorage.removeFcmToken();
    } catch (err) {
      console.log('unregisterDeviceToken error:', err);
    }
  },

  getNotifications: async (params?: {
    page?: number;
    per_page?: number;
    is_read?: boolean;
    module?: string;
  }): Promise<{
    items: AppNotificationItem[];
    unread_count: number;
    current_page: number;
    last_page: number;
  }> => {
    const res = await api.get('/notifications', { params });
    const payload = res?.data || {};
    const unread = Number(payload.unread_count ?? 0);
    emitUnreadCount(unread);

    const paginator = payload.data || {};
    const items = Array.isArray(paginator.data)
      ? paginator.data
      : Array.isArray(paginator)
        ? paginator
        : [];
    return {
      items,
      unread_count: unread,
      current_page: Number(paginator.current_page || params?.page || 1),
      last_page: Number(paginator.last_page || 1),
    };
  },

  refreshUnreadCount: async (): Promise<number> => {
    try {
      const res = await notificationService.getNotifications({ page: 1, per_page: 1 });
      return res.unread_count;
    } catch {
      return cachedUnreadCount;
    }
  },

  incrementUnreadCount: () => {
    emitUnreadCount(cachedUnreadCount + 1);
  },

  markAsRead: async (id: number | string): Promise<void> => {
    try {
      await api.post(`/notifications/${id}/read`);
      if (cachedUnreadCount > 0) {
        emitUnreadCount(cachedUnreadCount - 1);
      }
    } catch (err) {
      console.log('markAsRead error:', err);
    }
  },

  markAllAsRead: async (): Promise<void> => {
    await api.post('/notifications/read-all');
    emitUnreadCount(0);
  },
};

export default notificationService;
