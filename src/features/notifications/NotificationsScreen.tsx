import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  Bell,
  CheckCheck,
  FileText,
  IndianRupee,
  Tag,
  UserCheck,
} from 'lucide-react-native';
import {
  AppNotificationItem,
  formatNotificationBody,
  notificationService,
  resolveNotificationNavigation,
} from '../../core/notifications/notificationService';
import { appStorage } from '../../core/storage/storage';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { showErrorToast, showSuccessToast } from '../../core/utils/toast';
import { leadApi } from '../leads/leadService';
import { CustomerLead } from '../leads/types';
import { LeadProfileModal } from '../leads/components/LeadProfileModal';

const formatNotificationTime = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return String(iso).replace('T', ' ').slice(0, 16);
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}/${month}/${year} • ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
};

export const NotificationsScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [items, setItems] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [userRole, setUserRole] = useState<string>('');
  const [pushStatus, setPushStatus] = useState<string>('');
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [activeProfileLead, setActiveProfileLead] = useState<CustomerLead | null>(null);

  useEffect(() => {
    appStorage.getUserProfile().then(p => {
      if (p?.role) setUserRole(p.role);
    });
    notificationService.registerDeviceToken().then(res => {
      if (!res.ok) {
        setPushStatus(`Push Error: ${res.error || 'Failed'}`);
      } else if (!res.permission) {
        setPushStatus('Push Permission Denied — Allow Notifications in Phone Settings');
      } else {
        setPushStatus('');
      }
    });
  }, []);

  const fetchNotifications = useCallback(
    async (pageToLoad = 1, isRefresh = false) => {
      if (pageToLoad === 1 && !isRefresh) setLoading(true);
      if (pageToLoad > 1) setLoadingMore(true);

      if (isRefresh) {
        notificationService.registerDeviceToken().then(res => {
          if (!res.ok) {
            setPushStatus(`Push Error: ${res.error || 'Failed'}`);
          } else if (!res.permission) {
            setPushStatus('Push Permission Denied — Allow Notifications in Phone Settings');
          } else {
            setPushStatus('');
          }
        });
      }

      try {
        const res = await notificationService.getNotifications({
          page: pageToLoad,
          per_page: 20,
          is_read: filterMode === 'unread' ? false : undefined,
        });
        setItems(prev => (pageToLoad === 1 ? res.items : [...prev, ...res.items]));
        setUnreadCount(res.unread_count);
        setPage(res.current_page);
        setLastPage(res.last_page);
      } catch (err: any) {
        showErrorToast(
          'Load Failed',
          extractApiErrorMessage(err, 'Failed to load notifications.'),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [filterMode],
  );

  useEffect(() => {
    fetchNotifications(1);
  }, [fetchNotifications]);

  const handleMarkAllRead = async () => {
    triggerHaptic('impactMedium');
    try {
      await notificationService.markAllAsRead();
      setItems(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
      showSuccessToast('Done', 'All notifications marked as read.');
    } catch (err: any) {
      showErrorToast(
        'Failed',
        extractApiErrorMessage(err, 'Could not mark notifications as read.'),
      );
    }
  };

  const handlePressItem = async (item: AppNotificationItem) => {
    triggerHaptic('selection');
    if (!item.is_read) {
      setItems(prev =>
        prev.map(n => (n.id === item.id ? { ...n, is_read: true } : n)),
      );
      setUnreadCount(c => Math.max(0, c - 1));
      notificationService.markAsRead(item.id);
    }

    const payload: Record<string, any> = {
      ...(item.data || {}),
      module: item.module,
      type: item.type,
      reference_id: item.reference_id,
    };

    if (String(item.module || '').toLowerCase() === 'lead') {
      const leadId = Number(payload.lead_id || item.reference_id || 0);
      if (leadId && !payload.lead_ids) {
        try {
          const res = await leadApi.getById(leadId);
          const fullLead = res?.data || res;
          if (fullLead && (fullLead.name || fullLead.id)) {
            setActiveProfileLead(fullLead);
            setProfileModalVisible(true);
            return;
          }
        } catch {
          // Fallback to synthetic lead below
        }
        setActiveProfileLead({
          id: leadId,
          name: payload.customer_name || item.title || 'Customer',
          phone: payload.customer_phone || payload.phone || '',
          vehicle_segment: '4 Wheeler',
          model_variant: payload.model_variant || '',
          priority: 'Warm',
          status_name: 'New',
        });
        setProfileModalVisible(true);
        return;
      }
    }

    const target = resolveNotificationNavigation(payload, userRole);
    if (target) {
      if (target.screen === 'LeadDetail') {
        const parentNav = navigation.getParent?.();
        if (parentNav) parentNav.navigate('LeadDetail', target.params);
        else navigation.navigate('LeadDetail', target.params);
      } else {
        navigation.navigate(target.screen, target.params);
      }
    }
  };

  const getModuleIcon = (mod: string) => {
    const m = String(mod || '').toLowerCase();
    if (m === 'lead') return <UserCheck size={17} color="#2563EB" />;
    if (m === 'discount_approval') return <Tag size={17} color="#D97706" />;
    if (m === 'deal_payment') return <IndianRupee size={17} color="#16A34A" />;
    return <FileText size={17} color="#64748B" />;
  };

  const bgMain = isDark ? '#0B1120' : '#F8FAFC';
  const bgCard = isDark ? '#111827' : '#FFFFFF';
  const borderCol = isDark ? '#1F2937' : '#E2E8F0';
  const textMain = isDark ? '#F9FAFB' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';

  return (
    <View style={[styles.container, { backgroundColor: bgMain }]}>
      <View style={[styles.topBar, { borderBottomColor: borderCol, backgroundColor: bgCard }]}>
        <View style={styles.filterPills}>
          {(['all', 'unread'] as const).map(mode => {
            const active = filterMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : isDark ? '#1E293B' : '#F1F5F9',
                  },
                ]}
                onPress={() => setFilterMode(mode)}
              >
                <Text style={[styles.pillText, { color: active ? '#FFFFFF' : textMain }]}>
                  {mode === 'all' ? 'All' : `Unread (${unreadCount})`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={handleMarkAllRead}
            activeOpacity={0.75}
          >
            <CheckCheck size={15} color={colors.primary} />
            <Text style={[styles.markAllText, { color: colors.primary }]}>
              Mark all read
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {!!pushStatus && (
        <View
          style={{
            backgroundColor: '#FEF2F2',
            borderBottomWidth: 1,
            borderBottomColor: '#FECACA',
            paddingHorizontal: 14,
            paddingVertical: 8,
          }}
        >
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#B91C1C' }}>
            {pushStatus}
          </Text>
        </View>
      )}

      <FlatList
        data={items}
        keyExtractor={item => `notif-${item.id}`}
        contentContainerStyle={{
          padding: 14,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 10,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchNotifications(1, true);
            }}
            tintColor={colors.primary}
          />
        }
        onEndReached={() => {
          if (!loading && !loadingMore && page < lastPage) {
            fetchNotifications(page + 1);
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: 12 }}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.emptyText, { color: textMuted }]}>
                Loading notifications...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Bell size={38} color={textMuted} />
              <Text style={[styles.emptyText, { color: textMuted }]}>
                {filterMode === 'unread'
                  ? 'No unread notifications.'
                  : 'No notifications yet.'}
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[
              styles.card,
              {
                backgroundColor: item.is_read
                  ? bgCard
                  : isDark
                    ? '#172554'
                    : '#EFF6FF',
                borderColor: item.is_read
                  ? borderCol
                  : isDark
                    ? '#1D4ED8'
                    : '#BFDBFE',
              },
            ]}
            onPress={() => handlePressItem(item)}
            activeOpacity={0.8}
          >
            <View style={[styles.iconCircle, { backgroundColor: isDark ? '#1E293B' : '#FFFFFF' }]}>
              {getModuleIcon(item.module)}
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: textMain }]} numberOfLines={1}>
                  {item.title}
                </Text>
                {!item.is_read && <View style={styles.unreadDot} />}
              </View>
              <Text style={[styles.cardBody, { color: textMuted }]} numberOfLines={3}>
                {formatNotificationBody(item.body)}
              </Text>
              <Text style={[styles.cardTime, { color: textMuted }]}>
                {formatNotificationTime(item.created_at)}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <LeadProfileModal
        visible={profileModalVisible}
        lead={activeProfileLead}
        onClose={() => setProfileModalVisible(false)}
        onCall={phone => {
          const cleaned = String(phone || '').replace(/[^\d+]/g, '');
          if (cleaned) {
            Linking.openURL(`tel:${cleaned}`).catch(() => {});
          }
        }}
        onConvertToDeal={() => setProfileModalVisible(false)}
        onSendQuotation={ld => {
          setProfileModalVisible(false);
          navigation.navigate('send-quotation', { leadId: ld?.id });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  filterPills: { flexDirection: 'row', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  pillText: { fontSize: 12, fontWeight: '700' },
  markAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  markAllText: { fontSize: 12, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', flex: 1 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563EB',
  },
  cardBody: { fontSize: 12.5, marginTop: 3, lineHeight: 17 },
  cardTime: { fontSize: 10.5, marginTop: 5 },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, gap: 10 },
  emptyText: { fontSize: 13, fontWeight: '600' },
});

export default NotificationsScreen;
