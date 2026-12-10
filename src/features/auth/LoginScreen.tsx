import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { FieldValidationTip } from '../../shared';
import { authApi } from './authService';

interface Props {
  onBackToSplash?: () => void;
  onLoginSuccess?: (email: string, user?: any) => void;
}

const DEMO_ROLES = [
  { label: 'Super Admin', email: 'admin@example.com', Icon: Crown },
  { label: 'Manager', email: 'neha.sharma@carcrm.com', Icon: Briefcase },
  { label: 'Sales Exec', email: 'rahul.verma@carcrm.com', Icon: UserCheck },
  { label: 'Backoffice', email: 'pooja.iyer@carcrm.com', Icon: ClipboardList },
  { label: 'Accountant', email: 'amit.patel@carcrm.com', Icon: BarChart3 },
] as const;

export const LoginScreen: React.FC<Props> = ({
  onBackToSplash,
  onLoginSuccess,
}) => {
  const { colors, isDark } = useTheme();

  // Form State
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('password');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(
    null,
  );
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showDemoRoles, setShowDemoRoles] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const scrollContainerRef = useRef<React.ComponentRef<typeof View> | null>(
    null,
  );
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(
    null,
  );
  const baseScrollBottomRef = useRef(0);
  const currentScrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const activeFieldRef = useRef<'email' | 'password' | null>(null);
  const passwordGroupRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const submitBtnRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(
    null,
  );
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  const scrollForField = (
    field: 'email' | 'password',
    kbHOverride?: number,
  ) => {
    setTimeout(() => {
      const kbH = kbHOverride ?? keyboardHeightRef.current;
      if (!kbH) return;
      const targetRef = field === 'email' ? passwordGroupRef : submitBtnRef;
      scrollContainerRef.current?.measureInWindow((_sx, sy, _sw, sh) => {
        if (!sh) return;
        const currentScrollBottom = sy + sh;
        const baseBottom = baseScrollBottomRef.current || currentScrollBottom;
        const visibleBottom = Math.min(currentScrollBottom, baseBottom - kbH);
        targetRef.current?.measureInWindow((_tx, ty, _tw, th) => {
          if (!th) return;
          const elemBottom = ty + th;
          const clearance = field === 'email' ? 14 : 18;
          const delta = elemBottom - (visibleBottom - clearance);
          const nextY = Math.max(0, currentScrollYRef.current + delta);
          scrollViewRef.current?.scrollTo({
            y: nextY,
            animated: true,
          });
        });
      });
    }, 100);
  };

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, e => {
      const h = e.endCoordinates?.height || 260;
      keyboardHeightRef.current = h;
      setKeyboardHeight(h);
      if (activeFieldRef.current) {
        scrollForField(activeFieldRef.current, h);
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
      activeFieldRef.current = null;
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 48,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleLogin = async () => {
    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = 'Please enter your email address.';
    if (!password) nextErrors.password = 'Please enter your password.';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErrorMessage('');
      triggerHaptic('notificationWarning');
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    triggerHaptic('impactMedium');

    try {
      const data = await authApi.login({
        email: email.trim(),
        password,
      });

      if (data && data.status) {
        const user = data.data?.user || { email: email.trim() };
        triggerHaptic('notificationSuccess');
        setSuccessMessage('Login successful! Opening workspace...');

        setTimeout(() => {
          onLoginSuccess?.(user?.email || email.trim(), user);
        }, 400);
      } else {
        triggerHaptic('notificationError');
        setErrorMessage(
          data?.message || 'Invalid credentials. Please try again.',
        );
      }
    } catch (error: any) {
      triggerHaptic('notificationError');
      setErrorMessage(
        extractApiErrorMessage(
          error,
          'Unable to connect to server. Please try again.',
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const heroBg = isDark ? '#0B1220' : '#131B2E';
  const primaryBtnBg = isDark ? '#596E2C' : '#4A5D23';
  const primaryBtnBorder = isDark ? '#8B9B4C' : '#33450D';
  const goldAccent = isDark ? '#C5A059' : '#D4AF37';

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        ref={scrollContainerRef}
        collapsable={false}
        style={styles.container}
        onLayout={() => {
          if (keyboardHeightRef.current === 0) {
            scrollContainerRef.current?.measureInWindow((_x, y, _w, h) => {
              if (h > 0) baseScrollBottomRef.current = y + h;
            });
          }
        }}
      >
        <ScrollView
          ref={scrollViewRef}
          onScroll={e => {
            currentScrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 48 : 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Top Executive Hero Banner */}
          <View style={[styles.heroBanner, { backgroundColor: heroBg }]}>
            {/* Subtle Decorative Geometric Backdrop */}
            <View style={styles.heroSvgWrap} pointerEvents="none">
              <Svg width="100%" height="100%" viewBox="0 0 400 240">
                <Circle
                  cx="350"
                  cy="30"
                  r="115"
                  stroke="#C5A059"
                  strokeWidth="1"
                  strokeOpacity="0.18"
                  fill="none"
                />
                <Circle
                  cx="350"
                  cy="30"
                  r="80"
                  stroke="#8B9B4C"
                  strokeWidth="1"
                  strokeOpacity="0.22"
                  fill="none"
                />
                <Circle
                  cx="45"
                  cy="195"
                  r="75"
                  stroke="#FFFFFF"
                  strokeWidth="1"
                  strokeOpacity="0.06"
                  fill="none"
                />
                <Line
                  x1="0"
                  y1="210"
                  x2="400"
                  y2="130"
                  stroke="#C5A059"
                  strokeWidth="0.8"
                  strokeOpacity="0.1"
                />
              </Svg>
            </View>

            {/* Top Bar: Dealership Tag */}
            <View style={styles.heroTopRow}>
              <View style={styles.portalPill}>
                <ShieldCheck size={13} color={goldAccent} strokeWidth={2.3} />
                <Text style={[styles.portalPillText, { color: goldAccent }]}>
                  CSD DEALERSHIP PORTAL
                </Text>
              </View>
            </View>

            {/* Brand Emblem + Title */}
            <Animated.View
              style={[
                styles.brandHeader,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              <View
                style={[
                  styles.logoBadge,
                  { borderColor: 'rgba(197, 160, 89, 0.45)' },
                ]}
              >
                <Image
                  source={require('../../../assets/logo.png')}
                  style={styles.logo}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.brandTitle}>
                Defence <Text style={{ color: '#F59E0B' }}>Autolink</Text>
              </Text>
              <Text style={styles.brandTagline}>
                Executive Automotive Sales &amp; Delivery Suite
              </Text>
            </Animated.View>
          </View>

          {/* Overlapping Main Sign-In Card */}
          <Animated.View
            style={[
              styles.cardWrapper,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  shadowColor: colors.shadowColor,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                  Welcome Back
                </Text>
                <Text
                  style={[styles.cardSubtitle, { color: colors.textSecondary }]}
                >
                  Sign in with your dealership account to continue
                </Text>
              </View>

              {/* Error Banner */}
              {errorMessage ? (
                <View
                  style={[
                    styles.bannerBox,
                    {
                      backgroundColor: isDark
                        ? 'rgba(239, 68, 68, 0.14)'
                        : '#FEF2F2',
                      borderColor: isDark
                        ? 'rgba(239, 68, 68, 0.4)'
                        : '#FECACA',
                    },
                  ]}
                >
                  <AlertCircle
                    size={16}
                    color={colors.danger}
                    strokeWidth={2.2}
                  />
                  <Text style={[styles.bannerText, { color: colors.danger }]}>
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              {/* Success Banner */}
              {successMessage ? (
                <View
                  style={[
                    styles.bannerBox,
                    {
                      backgroundColor: isDark
                        ? 'rgba(16, 185, 129, 0.14)'
                        : '#ECFDF5',
                      borderColor: isDark
                        ? 'rgba(16, 185, 129, 0.4)'
                        : '#A7F3D0',
                    },
                  ]}
                >
                  <CheckCircle2
                    size={16}
                    color={colors.success}
                    strokeWidth={2.2}
                  />
                  <Text style={[styles.bannerText, { color: colors.success }]}>
                    {successMessage}
                  </Text>
                </View>
              ) : null}

              {/* Email Input */}
              <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.textPrimary }]}>
                  Email Address
                </Text>
                <View
                  style={[
                    styles.inputShell,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: fieldErrors.email
                        ? '#EA580C'
                        : focusedField === 'email'
                          ? colors.primary
                          : colors.inputBorder,
                    },
                  ]}
                >
                  <Mail
                    size={17}
                    color={
                      fieldErrors.email
                        ? '#EA580C'
                        : focusedField === 'email'
                          ? colors.primary
                          : colors.textMuted
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    style={[styles.inputField, { color: colors.textPrimary }]}
                    placeholder="name@dealership.com"
                    placeholderTextColor={colors.inputPlaceholder}
                    value={email}
                    onChangeText={text => {
                      setEmail(text);
                      setErrorMessage('');
                      if (fieldErrors.email) {
                        setFieldErrors(prev => ({ ...prev, email: undefined }));
                      }
                    }}
                    onFocus={() => {
                      activeFieldRef.current = 'email';
                      setFocusedField('email');
                      scrollForField('email');
                    }}
                    onBlur={() => setFocusedField(null)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    editable={!isLoading}
                  />
                </View>
                <FieldValidationTip message={fieldErrors.email} />
              </View>

              {/* Password Input */}
              <View
                ref={passwordGroupRef}
                collapsable={false}
                style={styles.inputGroup}
              >
                <Text style={[styles.label, { color: colors.textPrimary }]}>
                  Password
                </Text>
                <View
                  style={[
                    styles.inputShell,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: fieldErrors.password
                        ? '#EA580C'
                        : focusedField === 'password'
                          ? colors.primary
                          : colors.inputBorder,
                    },
                  ]}
                >
                  <Lock
                    size={17}
                    color={
                      fieldErrors.password
                        ? '#EA580C'
                        : focusedField === 'password'
                          ? colors.primary
                          : colors.textMuted
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    ref={passwordInputRef}
                    style={[styles.inputField, { color: colors.textPrimary }]}
                    placeholder="Enter your password"
                    placeholderTextColor={colors.inputPlaceholder}
                    value={password}
                    onChangeText={text => {
                      setPassword(text);
                      setErrorMessage('');
                      if (fieldErrors.password) {
                        setFieldErrors(prev => ({
                          ...prev,
                          password: undefined,
                        }));
                      }
                    }}
                    onFocus={() => {
                      activeFieldRef.current = 'password';
                      setFocusedField('password');
                      scrollForField('password');
                    }}
                    onBlur={() => setFocusedField(null)}
                    secureTextEntry={!showPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic('selection');
                      setShowPassword(prev => !prev);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={styles.eyeBtn}
                  >
                    {showPassword ? (
                      <EyeOff
                        size={17}
                        color={colors.textSecondary}
                        strokeWidth={2}
                      />
                    ) : (
                      <Eye
                        size={17}
                        color={colors.textSecondary}
                        strokeWidth={2}
                      />
                    )}
                  </TouchableOpacity>
                </View>
                <FieldValidationTip message={fieldErrors.password} />
              </View>

              {/* Primary Sign In CTA */}
              <View ref={submitBtnRef} collapsable={false}>
                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    {
                      marginTop: 6,
                      backgroundColor: primaryBtnBg,
                      borderColor: primaryBtnBorder,
                    },
                    isLoading && styles.submitBtnDisabled,
                  ]}
                  onPress={handleLogin}
                  disabled={isLoading}
                  activeOpacity={0.85}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <View style={styles.submitBtnInner}>
                      <Text style={styles.submitBtnText}>Sign In</Text>
                      <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.4} />
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Collapsible Demo Role Quick Fill */}
            <View style={styles.demoSection}>
              <TouchableOpacity
                style={[
                  styles.demoToggleBtn,
                  {
                    backgroundColor: isDark ? '#101726' : '#F1F5F9',
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => {
                  triggerHaptic('selection');
                  setShowDemoRoles(prev => !prev);
                }}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.demoToggleText,
                    { color: colors.textSecondary },
                  ]}
                >
                  Quick Demo Access (5 Roles)
                </Text>
                {showDemoRoles ? (
                  <ChevronUp size={15} color={colors.textSecondary} />
                ) : (
                  <ChevronDown size={15} color={colors.textSecondary} />
                )}
              </TouchableOpacity>

              {showDemoRoles && (
                <View style={styles.demoGrid}>
                  {DEMO_ROLES.map(({ label, email: roleEmail, Icon }) => {
                    const isActive = email.trim().toLowerCase() === roleEmail;
                    return (
                      <TouchableOpacity
                        key={roleEmail}
                        style={[
                          styles.demoChip,
                          {
                            backgroundColor: isActive
                              ? primaryBtnBg
                              : isDark
                                ? '#131B2E'
                                : '#FFFFFF',
                            borderColor: isActive
                              ? primaryBtnBg
                              : colors.border,
                          },
                        ]}
                        onPress={() => {
                          triggerHaptic('selection');
                          setEmail(roleEmail);
                          setPassword('password');
                          setErrorMessage('');
                          setFieldErrors({});
                        }}
                        activeOpacity={0.75}
                      >
                        <Icon
                          size={13}
                          color={isActive ? '#FFFFFF' : colors.primary}
                          strokeWidth={2.2}
                        />
                        <Text
                          style={[
                            styles.demoChipText,
                            {
                              color: isActive ? '#FFFFFF' : colors.textPrimary,
                            },
                          ]}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: colors.textMuted }]}>
                Defence Autolink • CSD Dealership CRM
              </Text>
              {onBackToSplash && (
                <TouchableOpacity
                  onPress={onBackToSplash}
                  disabled={isLoading}
                  hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
                >
                  <Text
                    style={[styles.splashLinkText, { color: colors.primary }]}
                  >
                    Replay Intro
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Animated.View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  heroBanner: {
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  heroSvgWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  portalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.3)',
  },
  portalPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  brandHeader: {
    alignItems: 'center',
  },
  logoBadge: {
    width: 112,
    height: 76,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  brandTagline: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    fontWeight: '500',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  cardWrapper: {
    paddingHorizontal: 18,
    marginTop: -30,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 6,
  },
  cardHeader: {
    marginBottom: 18,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardSubtitle: {
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18,
  },
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  inputGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 7,
    letterSpacing: 0.2,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.2,
    paddingHorizontal: 13,
  },
  inputField: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 0,
  },
  eyeBtn: {
    padding: 4,
  },
  submitBtn: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#33450D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  demoSection: {
    marginTop: 18,
    alignItems: 'center',
  },
  demoToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  demoToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  demoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  demoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  demoChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
    marginTop: 22,
    gap: 6,
  },
  footerText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  splashLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
