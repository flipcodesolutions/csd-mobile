import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshCw, Wrench } from 'lucide-react-native';
import { api, setOnMaintenanceHandler } from '../api/client';
import { useTheme } from '../theme/ThemeContext';
import { triggerHaptic } from '../utils/haptics';

export const MaintenanceOverlay: React.FC = () => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [checking, setChecking] = useState(false);

  const checkMaintenance = useCallback(async (isManual = false) => {
    if (isManual) setChecking(true);
    try {
      const res = await api.get('/app-maintenance', {
        timeout: 10000,
        params: { _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = res?.data;
      const rawVal = data?.maintenance ?? data?.data?.maintenance ?? false;
      const active =
        rawVal === true ||
        rawVal === 1 ||
        rawVal === '1' ||
        String(rawVal).toLowerCase() === 'true';
      setIsMaintenance(active);
    } catch {
      // Fail open if network/API is unreachable (NoConnectionOverlay handles offline)
    } finally {
      if (isManual) setChecking(false);
    }
  }, []);

  useEffect(() => {
    setOnMaintenanceHandler(active => {
      if (active) {
        setIsMaintenance(true);
      }
    });

    checkMaintenance(false);

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        checkMaintenance(false);
      }
    });

    return () => {
      setOnMaintenanceHandler(null);
      sub.remove();
    };
  }, [checkMaintenance]);

  if (!isMaintenance) return null;

  return (
    <Modal
      visible={isMaintenance}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      hardwareAccelerated
      onRequestClose={() => {}}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: isDark ? '#0B111E' : '#F8FAFC',
            paddingTop: Math.max(insets.top, 24),
            paddingBottom: Math.max(insets.bottom, 24),
          },
        ]}
      >
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
          <View style={styles.iconCircle}>
            <Wrench size={34} color="#D97706" strokeWidth={2.2} />
          </View>

          <View style={styles.statusBadge}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>MAINTENANCE MODE ACTIVE</Text>
          </View>

          <Text
            style={[
              styles.title,
              { color: isDark ? '#F8FAFC' : '#0F172A' },
            ]}
          >
            System Under Maintenance
          </Text>

          <Text
            style={[
              styles.subtitle,
              { color: isDark ? '#94A3B8' : '#475569' },
            ]}
          >
            We are currently performing scheduled maintenance and upgrades to serve you better. Please check back shortly.
          </Text>

          <TouchableOpacity
            style={[styles.retryBtn, checking && { opacity: 0.75 }]}
            onPress={() => {
              triggerHaptic('selection');
              checkMaintenance(true);
            }}
            disabled={checking}
            activeOpacity={0.85}
          >
            {checking ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <RefreshCw size={16} color="#FFFFFF" strokeWidth={2.4} />
            )}
            <Text style={styles.retryBtnText}>
              {checking ? 'Checking...' : 'Check Again'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 30,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: Platform.OS === 'ios' ? 0.08 : 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 14,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#58632A',
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
    width: '100%',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
});

export default MaintenanceOverlay;
