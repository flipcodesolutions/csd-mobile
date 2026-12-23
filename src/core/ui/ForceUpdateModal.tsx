import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Linking,
  Modal,
  NativeModules,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Download } from 'lucide-react-native';
import { api } from '../api/client';
import { triggerHaptic } from '../utils/haptics';

/**
 * Reads `versionName` directly from AndroidManifest / build.gradle at runtime.
 */
export const CURRENT_APP_VERSION: string =
  NativeModules.WhatsAppHelper?.appVersion || '1.0.1';

const DEFAULT_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.flipcode.defenceautolink';

/**
 * Returns true if `current` is strictly older than `latest` (e.g. "1.0" < "1.1", "1.1.0" < "1.1.1").
 */
const isVersionOlder = (current: string, latest: string): boolean => {
  const curParts = String(current || '0')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map(n => parseInt(n, 10) || 0);
  const latParts = String(latest || '0')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map(n => parseInt(n, 10) || 0);

  const maxLen = Math.max(curParts.length, latParts.length);
  for (let i = 0; i < maxLen; i++) {
    const c = curParts[i] ?? 0;
    const l = latParts[i] ?? 0;
    if (c < l) return true;
    if (c > l) return false;
  }
  return false;
};

export const ForceUpdateModal: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [isMajor, setIsMajor] = useState(true);
  const [dismissedMinor, setDismissedMinor] = useState(false);
  const [storeUrl, setStoreUrl] = useState(DEFAULT_PLAY_STORE_URL);

  const checkAppVersion = useCallback(async () => {
    try {
      const res = await api.get('/app-version');
      const raw = res?.data?.data || res?.data;
      if (!raw || typeof raw !== 'object') return;

      const target = raw.android && typeof raw.android === 'object' ? raw.android : raw;
      const remoteVersion = String(
        target.latest_version ?? target.min_version ?? target.version ?? '',
      ).trim();

      if (!remoteVersion) return;

      const majorFlag =
        target.update_type !== undefined
          ? String(target.update_type).trim().toLowerCase() === 'major'
          : target.is_major !== undefined
          ? Boolean(target.is_major)
          : target.force_update !== undefined
          ? Boolean(target.force_update)
          : true;

      if (isVersionOlder(CURRENT_APP_VERSION, remoteVersion)) {
        if (target.store_url) setStoreUrl(String(target.store_url));
        setIsMajor(majorFlag);
        if (majorFlag || !dismissedMinor) {
          setVisible(true);
        }
      } else {
        setVisible(false);
      }
    } catch {
      // Silently ignore version-check network errors so offline/startup is never blocked
    }
  }, [dismissedMinor]);

  useEffect(() => {
    checkAppVersion();

    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        checkAppVersion();
      }
    });

    return () => {
      sub.remove();
    };
  }, [checkAppVersion]);

  const handleUpdatePress = () => {
    triggerHaptic('impactMedium');
    Linking.openURL(storeUrl || DEFAULT_PLAY_STORE_URL).catch(() => {});
  };

  const handleSkipPress = () => {
    if (isMajor) return;
    triggerHaptic('impactLight');
    setDismissedMinor(true);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isMajor) {
          handleSkipPress();
        }
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Download size={28} color="#2563EB" strokeWidth={2.2} />
          </View>

          <Text style={styles.title}>
            {isMajor ? 'Update Required' : 'Update Available'}
          </Text>

          <View style={styles.btnRow}>
            {!isMajor && (
              <TouchableOpacity
                style={styles.skipBtn}
                onPress={handleSkipPress}
                activeOpacity={0.8}
              >
                <Text style={styles.skipBtnText}>Skip</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.updateBtn, !isMajor && styles.updateBtnFlex]}
              onPress={handleUpdatePress}
              activeOpacity={0.85}
            >
              <Text style={styles.updateBtnText}>Update Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 20,
  },
  btnRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  skipBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  skipBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#475569',
  },
  updateBtn: {
    width: '100%',
    backgroundColor: '#0D1527',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  updateBtnFlex: {
    width: undefined,
    flex: 1.3,
  },
  updateBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
