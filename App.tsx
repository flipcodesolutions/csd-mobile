import React, { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  getInitialNotification,
  getMessaging,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
} from '@react-native-firebase/messaging';
import notifee, { EventType } from '@notifee/react-native';
import { ThemeProvider, useTheme } from './src/core/theme/ThemeContext';
import {
  AppNavigator,
  navigateFromNotification,
} from './src/core/navigation/AppNavigator';
import {
  displayLocalNotification,
  ensureNotificationChannel,
  notificationService,
  resolveNotificationNavigation,
} from './src/core/notifications/notificationService';
import { LoginScreen } from './src/features/auth/LoginScreen';
import { SplashScreen } from './src/SplashScreen';
import { authApi } from './src/features/auth/authService';
import { setOnUnauthorizedHandler } from './src/core/api/client';
import { csdToastConfig } from './src/core/ui/toastConfig';
import { showSuccessToast } from './src/core/utils/toast';
import { ForceUpdateModal } from './src/core/ui/ForceUpdateModal';
import { MaintenanceOverlay } from './src/core/ui/MaintenanceOverlay';
import { NoConnectionOverlay } from './src/core/network/NoConnectionOverlay';

// App root
function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider initialTheme="light">
          <BottomSheetModalProvider>
            <MainApp />
            <Toast config={csdToastConfig} />
            <NoConnectionOverlay />
            <MaintenanceOverlay />
            <ForceUpdateModal />
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function MainApp() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  // App Navigation States
  const [isSplashDone, setIsSplashDone] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [currentUserRole, setCurrentUserRole] = useState('Sales Executive');

  // Auto-restore session & register global 401 Unauthorized listener
  useEffect(() => {
    let isMounted = true;
    ensureNotificationChannel();

    // Global 401 session expiry handler
    setOnUnauthorizedHandler(() => {
      if (isMounted) {
        setIsLoggedIn(false);
      }
    });

    authApi
      .restoreSession()
      .then(session => {
        if (isMounted && session && session.token) {
          setIsLoggedIn(true);
          if (session.user?.email) setCurrentUserEmail(session.user.email);
          if (session.user?.role) setCurrentUserRole(session.user.role);
        }
      })
      .catch(err => {
        console.log('Session restore error (fallback to login):', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Push Notification lifecycle when authenticated
  useEffect(() => {
    if (!isLoggedIn) return;

    notificationService.registerDeviceToken();
    notificationService.refreshUnreadCount();

    const handleNotificationTap = async (rawData?: Record<string, any> | null) => {
      if (!rawData) return;
      if (rawData.notification_id) {
        notificationService.markAsRead(rawData.notification_id);
      }
      const target = resolveNotificationNavigation(rawData, currentUserRole);
      if (target) {
        setTimeout(() => {
          navigateFromNotification(target.screen, target.params);
        }, 350);
      }
    };

    let unsubRefresh: (() => void) | undefined;
    let unsubMessage: (() => void) | undefined;
    let unsubOpened: (() => void) | undefined;
    let unsubNotifee: (() => void) | undefined;

    try {
      const msgInstance = getMessaging();

      unsubRefresh = onTokenRefresh(msgInstance, token => {
        notificationService.registerDeviceToken(token);
      });

      unsubMessage = onMessage(msgInstance, async remoteMessage => {
        console.log('[FCM FOREGROUND PUSH]', JSON.stringify(remoteMessage));
        const pushTitle =
          remoteMessage.notification?.title ||
          (remoteMessage.data?.title as string) ||
          'Notification';
        const pushBody =
          remoteMessage.notification?.body ||
          (remoteMessage.data?.body as string) ||
          'New alert received';
        showSuccessToast(pushTitle, pushBody);
        await displayLocalNotification(remoteMessage);
        notificationService.incrementUnreadCount();
      });

      unsubOpened = onNotificationOpenedApp(msgInstance, remoteMessage => {
        handleNotificationTap(remoteMessage?.data);
      });

      unsubNotifee = notifee.onForegroundEvent(({ type, detail }) => {
        if (type === EventType.PRESS) {
          handleNotificationTap(detail.notification?.data);
        }
      });

      getInitialNotification(msgInstance)
        .then(remoteMessage => {
          if (remoteMessage?.data) {
            handleNotificationTap(remoteMessage.data);
          }
        })
        .catch(() => {});
    } catch {
      // Native Firebase/Notifee modules require app rebuild
    }

    return () => {
      unsubRefresh?.();
      unsubMessage?.();
      unsubOpened?.();
      unsubNotifee?.();
    };
  }, [isLoggedIn, currentUserRole]);

  // 1. Initial Splash Screen
  if (!isSplashDone) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View
          style={{ height: insets.top, backgroundColor: colors.background }}
        />
        <View style={{ flex: 1 }}>
          <SplashScreen onFinish={() => setIsSplashDone(true)} />
        </View>
        <View
          style={{ height: insets.bottom, backgroundColor: colors.background }}
        />
      </View>
    );
  }

  // 2. Login Screen
  if (!isLoggedIn) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <LoginScreen
          onBackToSplash={() => setIsSplashDone(false)}
          onLoginSuccess={(email, user) => {
            setCurrentUserEmail(email);
            if (user?.role) setCurrentUserRole(user.role);
            setIsLoggedIn(true);
          }}
        />
      </View>
    );
  }

  // 3. Authenticated App with React Navigation Drawer & Native Stack
  const topBarColor = isDark ? '#080D1A' : '#FFFFFF';
  const bottomBarColor = isDark ? '#080D1A' : '#FAF8FF';

  return (
    <View style={[styles.container, { backgroundColor: topBarColor }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {/* Top Status Bar Inset Spacer - Seamlessly matches brand header */}
      <View style={{ height: insets.top, backgroundColor: topBarColor }} />

      {/* Main App Navigator View */}
      <View style={{ flex: 1, backgroundColor: bottomBarColor }}>
        <AppNavigator
          userRole={currentUserRole}
          userEmail={currentUserEmail}
          onLogout={async () => {
            await notificationService.unregisterDeviceToken();
            authApi.logout();
            setIsLoggedIn(false);
          }}
        />
      </View>

      {/* System Navigation Bar Inset Spacer - Protects buttons & content on older devices */}
      {insets.bottom > 0 && (
        <View
          style={{ height: insets.bottom, backgroundColor: bottomBarColor }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  screenContainer: {
    flex: 1,
  },
});

export default App;
