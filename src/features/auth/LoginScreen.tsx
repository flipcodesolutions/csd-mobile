import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from 'lucide-react-native';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { FieldValidationTip } from '../../shared';
import { authApi } from './authService';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface Props {
  onBackToSplash?: () => void;
  onLoginSuccess?: (email: string, user?: any) => void;
}

export const LoginScreen: React.FC<Props> = ({
  onBackToSplash,
  onLoginSuccess,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(
    null,
  );
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [isLoading, setIsLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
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

  const primaryBtnBg = '#58632A';
  const primaryBtnBorder = '#465020';

  return (
    <ImageBackground
      source={require('../../../assets/loginbackground.jpeg')}
      style={styles.bgImage}
      resizeMode="stretch"
    >
      <KeyboardAvoidingView
        style={styles.container}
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
              {
                paddingTop:
                  insets.top + Math.max(40, Math.round(screenHeight * 0.07)),
                paddingBottom:
                  keyboardHeight > 0
                    ? keyboardHeight + 36
                    : insets.bottom +
                      Math.max(28, Math.round(screenHeight * 0.14)),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Clean Login Content Over Background */}
            <Animated.View
              style={[
                styles.formContainer,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              {/* Centered Brand Logo */}
              <View style={styles.logoWrap}>
                <Image
                  source={require('../../../assets/logo.png')}
                  style={styles.logo}
                  resizeMode="contain"
                />
              </View>

              {/* Left-Aligned Heading */}
              <View style={styles.headerBlock}>
                <Text style={styles.title}>Sign In</Text>
                <Text style={styles.subtitle}>Access your CRM workspace</Text>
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
                <View
                  style={[
                    styles.inputShell,
                    {
                      borderColor: fieldErrors.email
                        ? '#EA580C'
                        : focusedField === 'email'
                        ? primaryBtnBg
                        : '#CBD5E1',
                    },
                  ]}
                >
                  <Mail
                    size={18}
                    color={
                      fieldErrors.email
                        ? '#EA580C'
                        : focusedField === 'email'
                        ? primaryBtnBg
                        : '#475569'
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    style={styles.inputField}
                    placeholder="name@dealership.com"
                    placeholderTextColor="#94A3B8"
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
                <View
                  style={[
                    styles.inputShell,
                    {
                      borderColor: fieldErrors.password
                        ? '#EA580C'
                        : focusedField === 'password'
                        ? primaryBtnBg
                        : '#CBD5E1',
                    },
                  ]}
                >
                  <Lock
                    size={18}
                    color={
                      fieldErrors.password
                        ? '#EA580C'
                        : focusedField === 'password'
                        ? primaryBtnBg
                        : '#475569'
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    ref={passwordInputRef}
                    style={styles.inputField}
                    placeholder="••••••••"
                    placeholderTextColor="#94A3B8"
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
                      <EyeOff size={18} color="#475569" strokeWidth={2} />
                    ) : (
                      <Eye size={18} color="#475569" strokeWidth={2} />
                    )}
                  </TouchableOpacity>
                </View>
                <FieldValidationTip message={fieldErrors.password} />
              </View>

              {/* Forgot Password Link */}
              <View style={styles.forgotRow}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic('selection');
                    setShowForgotModal(true);
                  }}
                  disabled={isLoading}
                  hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
                >
                  <Text style={styles.forgotLinkText}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>

              {/* Primary Sign In CTA */}
              <View ref={submitBtnRef} collapsable={false}>
                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    {
                      marginTop: 8,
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

              {/* Optional Replay Intro Link */}
              {onBackToSplash && (
                <View style={styles.footer}>
                  <TouchableOpacity
                    onPress={onBackToSplash}
                    disabled={isLoading}
                    hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
                  >
                    {/* <Text
                      style={[styles.splashLinkText, { color: primaryBtnBg }]}
                    >
                      Replay Intro
                    </Text> */}
                  </TouchableOpacity>
                </View>
              )}
            </Animated.View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <ForgotPasswordModal
        visible={showForgotModal}
        initialEmail={email}
        onClose={() => setShowForgotModal(false)}
        onPasswordResetSuccess={resetEmail => {
          setEmail(resetEmail);
          setPassword('');
          setErrorMessage('');
          setSuccessMessage(
            'Password updated! You can now sign in with your new password.',
          );
        }}
      />
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  bgImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  formContainer: {
    width: '100%',
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    width: 175,
    height: 115,
  },
  headerBlock: {
    marginBottom: 22,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#475569',
    marginTop: 4,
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
    marginBottom: 14,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingHorizontal: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  inputField: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#0F172A',
    paddingVertical: 0,
  },
  eyeBtn: {
    padding: 4,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -4,
    marginBottom: 8,
  },
  forgotLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#58632A',
  },
  submitBtn: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#33450D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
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
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  footer: {
    alignItems: 'center',
    marginTop: 18,
  },
  splashLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
