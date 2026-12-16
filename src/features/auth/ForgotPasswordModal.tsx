import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  Send,
  ShieldCheck,
  ShieldEllipsis,
  X,
} from 'lucide-react-native';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { triggerHaptic } from '../../core/utils/haptics';
import { authApi } from './authService';

type ForgotStep = 'email' | 'otp' | 'reset' | 'done';

interface ForgotPasswordModalProps {
  visible: boolean;
  initialEmail?: string;
  onClose: () => void;
  onPasswordResetSuccess?: (email: string) => void;
}

const OLIVE = '#58632A';
const OLIVE_LIGHT = '#F0F4E8';
const OLIVE_BORDER = '#D9E2C4';

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  visible,
  initialEmail = '',
  onClose,
  onPasswordResetSuccess,
}) => {
  const [step, setStep] = useState<ForgotStep>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const otpRefs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Reset modal state whenever opened
  useEffect(() => {
    if (visible) {
      setStep('email');
      setForgotEmail(initialEmail || '');
      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(0);
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setLoading(false);
      setErrorMsg('');
      setInfoMsg('');
      setKeyboardHeight(0);
    }
  }, [visible, initialEmail]);

  // 45s OTP resend cooldown timer
  useEffect(() => {
    if (!visible || step !== 'otp' || otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, step, otpCooldown]);

  const handleClose = () => {
    if (!loading) {
      onClose();
    }
  };

  const requestPasswordOtp = async () => {
    const trimmed = forgotEmail.trim();
    if (!trimmed) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const res = await authApi.forgotPassword(trimmed);
      if (res?.status) {
        triggerHaptic('notificationSuccess');
        setOtpDigits(['', '', '', '', '', '']);
        setOtpCooldown(45);
        setStep('otp');
        setInfoMsg(
          res.message ||
            'A 6-digit verification OTP has been sent to your email.',
        );
        setTimeout(() => otpRefs.current[0]?.focus(), 120);
      } else {
        triggerHaptic('notificationError');
        setErrorMsg(
          res?.message || 'Failed to send verification OTP. Please try again.',
        );
      }
    } catch (error: any) {
      triggerHaptic('notificationError');
      setErrorMsg(
        extractApiErrorMessage(
          error,
          'Failed to send verification OTP. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');
    if (errorMsg) setErrorMsg('');

    // Handle pasting/autofilling full 6-digit OTP
    if (digitsOnly.length > 1) {
      const pasted = digitsOnly.slice(0, 6).split('');
      const updated = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => {
        updated[i] = d;
      });
      setOtpDigits(updated);
      const focusIdx = Math.min(pasted.length - 1, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const updated = [...otpDigits];
    updated[index] = digitsOnly;
    setOtpDigits(updated);

    if (digitsOnly && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      const updated = [...otpDigits];
      updated[index - 1] = '';
      setOtpDigits(updated);
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    const otpCode = otpDigits.join('');
    if (otpCode.length !== 6) {
      setErrorMsg('Please enter the complete 6-digit OTP.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const res = await authApi.verifyOtp(forgotEmail.trim(), otpCode);
      const token = res?.data?.reset_token;
      if (res?.status && token) {
        triggerHaptic('notificationSuccess');
        setResetToken(token);
        setNewPassword('');
        setConfirmPassword('');
        setStep('reset');
        setInfoMsg('OTP verified! Set your new account password below.');
      } else {
        triggerHaptic('notificationError');
        setErrorMsg(
          res?.message || 'Could not verify OTP. Please request a new code.',
        );
      }
    } catch (error: any) {
      triggerHaptic('notificationError');
      setErrorMsg(
        extractApiErrorMessage(
          error,
          'Invalid or expired OTP. Please verify and try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const trimmedEmail = forgotEmail.trim();
      const res = await authApi.resetPassword({
        email: trimmedEmail,
        token: resetToken,
        password: newPassword,
        password_confirmation: confirmPassword,
      });

      if (res?.status) {
        triggerHaptic('notificationSuccess');
        onPasswordResetSuccess?.(trimmedEmail);
        setStep('done');
      } else {
        triggerHaptic('notificationError');
        setErrorMsg(
          res?.message || 'Failed to update password. Please try again.',
        );
      }
    } catch (error: any) {
      triggerHaptic('notificationError');
      setErrorMsg(
        extractApiErrorMessage(
          error,
          'Failed to update password. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const renderHeaderIcon = () => {
    if (step === 'otp') {
      return <MailCheck size={22} color={OLIVE} strokeWidth={2.2} />;
    }
    if (step === 'reset') {
      return <KeyRound size={22} color={OLIVE} strokeWidth={2.2} />;
    }
    if (step === 'done') {
      return <CheckCircle2 size={22} color="#16A34A" strokeWidth={2.2} />;
    }
    return <ShieldEllipsis size={22} color={OLIVE} strokeWidth={2.2} />;
  };

  const step1Done = step === 'otp' || step === 'reset';
  const step2Done = step === 'reset';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          keyboardHeight > 0 && {
            justifyContent: 'flex-end',
            paddingTop: 16,
            paddingBottom:
              Platform.OS === 'android' ? keyboardHeight + 12 : 12,
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={handleClose}
        />

        <View style={styles.card}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Header Row */}
            <View style={styles.headerRow}>
              <View style={styles.iconBadge}>{renderHeaderIcon()}</View>
              <TouchableOpacity
                onPress={handleClose}
                disabled={loading}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={18} color="#475569" strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            {/* Title & Description */}
            <Text style={styles.title}>
              {step === 'email' && 'Forgot Password'}
              {step === 'otp' && 'Verify Email OTP'}
              {step === 'reset' && 'Create New Password'}
              {step === 'done' && 'Password Updated'}
            </Text>
            <Text style={styles.desc}>
              {step === 'email' &&
                'Enter your registered work email address to receive a 6-digit verification OTP valid for 5 minutes.'}
              {step === 'otp' &&
                'Enter the 6-digit verification code sent to your email address.'}
              {step === 'reset' &&
                'Your identity is verified. Choose a strong new password for your CRM account.'}
              {step === 'done' &&
                'Your password has been changed securely. You can now sign in with your new credentials.'}
            </Text>

            {/* 3-Step Stepper */}
            {step !== 'done' && (
              <View style={styles.stepper}>
                {/* Step 1 */}
                <View style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      (step === 'email' || step1Done) && styles.stepCircleActive,
                    ]}
                  >
                    {step1Done ? (
                      <Check size={13} color="#FFFFFF" strokeWidth={2.8} />
                    ) : (
                      <Text style={styles.stepNumActive}>1</Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      (step === 'email' || step1Done) && styles.stepLabelActive,
                    ]}
                  >
                    Email
                  </Text>
                </View>

                <View
                  style={[
                    styles.stepLine,
                    step1Done && styles.stepLineActive,
                  ]}
                />

                {/* Step 2 */}
                <View style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      (step === 'otp' || step2Done) && styles.stepCircleActive,
                    ]}
                  >
                    {step2Done ? (
                      <Check size={13} color="#FFFFFF" strokeWidth={2.8} />
                    ) : (
                      <Text
                        style={
                          step === 'otp' ? styles.stepNumActive : styles.stepNum
                        }
                      >
                        2
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      (step === 'otp' || step2Done) && styles.stepLabelActive,
                    ]}
                  >
                    Verify OTP
                  </Text>
                </View>

                <View
                  style={[
                    styles.stepLine,
                    step2Done && styles.stepLineActive,
                  ]}
                />

                {/* Step 3 */}
                <View style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      step === 'reset' && styles.stepCircleActive,
                    ]}
                  >
                    <Text
                      style={
                        step === 'reset' ? styles.stepNumActive : styles.stepNum
                      }
                    >
                      3
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      step === 'reset' && styles.stepLabelActive,
                    ]}
                  >
                    Password
                  </Text>
                </View>
              </View>
            )}

            {/* Error / Info Banners */}
            {errorMsg ? (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color="#DC2626" strokeWidth={2.2} />
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {infoMsg && step !== 'done' && !errorMsg ? (
              <View style={styles.infoBanner}>
                <CheckCircle2 size={16} color="#16A34A" strokeWidth={2.2} />
                <Text style={styles.infoBannerText}>{infoMsg}</Text>
              </View>
            ) : null}

            {/* STEP 1: Email */}
            {step === 'email' && (
              <View>
                <Text style={styles.fieldLabel}>Work Email Address</Text>
                <View style={styles.inputShell}>
                  <Mail size={17} color="#475569" strokeWidth={2} />
                  <TextInput
                    style={styles.inputField}
                    placeholder="name@dealership.com"
                    placeholderTextColor="#94A3B8"
                    value={forgotEmail}
                    onChangeText={text => {
                      setForgotEmail(text);
                      if (errorMsg) setErrorMsg('');
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="send"
                    onSubmitEditing={requestPasswordOtp}
                    editable={!loading}
                  />
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={handleClose}
                    disabled={loading}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, loading && styles.btnDisabled]}
                    onPress={requestPasswordOtp}
                    disabled={loading}
                    activeOpacity={0.85}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <View style={styles.primaryBtnInner}>
                        <Text style={styles.primaryBtnText}>Send OTP</Text>
                        <Send size={15} color="#FFFFFF" strokeWidth={2.2} />
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 2: 6-Digit OTP */}
            {step === 'otp' && (
              <View>
                <View style={styles.emailPill}>
                  <View style={styles.emailPillLeft}>
                    <Mail size={14} color={OLIVE} strokeWidth={2.2} />
                    <Text style={styles.emailPillText} numberOfLines={1}>
                      {forgotEmail}
                    </Text>
                  </View>
                  <TouchableOpacity
                    disabled={loading}
                    onPress={() => {
                      setStep('email');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                  >
                    <Text style={styles.linkText}>Change</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>6-Digit Verification Code</Text>
                <View style={styles.otpGrid}>
                  {otpDigits.map((digit, idx) => (
                    <TextInput
                      key={idx}
                      ref={el => {
                        otpRefs.current[idx] = el;
                      }}
                      style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
                      value={digit}
                      onChangeText={val => handleOtpChange(idx, val)}
                      onKeyPress={e =>
                        handleOtpKeyPress(idx, e.nativeEvent.key)
                      }
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      maxLength={6}
                      editable={!loading}
                      selectTextOnFocus
                    />
                  ))}
                </View>

                <View style={styles.resendRow}>
                  <Text style={styles.resendHint}>
                    {otpCooldown > 0
                      ? `Resend OTP in ${otpCooldown}s`
                      : "Didn't receive the code?"}
                  </Text>
                  <TouchableOpacity
                    onPress={requestPasswordOtp}
                    disabled={loading || otpCooldown > 0}
                  >
                    <Text
                      style={[
                        styles.linkText,
                        (loading || otpCooldown > 0) && styles.linkDisabled,
                      ]}
                    >
                      Resend OTP
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => {
                      setStep('email');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    disabled={loading}
                  >
                    <Text style={styles.cancelBtnText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      (loading || otpDigits.join('').length !== 6) &&
                        styles.btnDisabled,
                    ]}
                    onPress={handleVerifyOtp}
                    disabled={loading || otpDigits.join('').length !== 6}
                    activeOpacity={0.85}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <View style={styles.primaryBtnInner}>
                        <Text style={styles.primaryBtnText}>Verify OTP</Text>
                        <ShieldCheck
                          size={16}
                          color="#FFFFFF"
                          strokeWidth={2.2}
                        />
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 3: New Password */}
            {step === 'reset' && (
              <View>
                <View style={styles.emailPill}>
                  <View style={styles.emailPillLeft}>
                    <CheckCircle2 size={14} color="#16A34A" strokeWidth={2.2} />
                    <Text style={styles.emailPillText} numberOfLines={1}>
                      {forgotEmail}
                    </Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>New Password</Text>
                <View style={[styles.inputShell, { marginBottom: 12 }]}>
                  <Lock size={17} color="#475569" strokeWidth={2} />
                  <TextInput
                    style={styles.inputField}
                    placeholder="Minimum 6 characters"
                    placeholderTextColor="#94A3B8"
                    value={newPassword}
                    onChangeText={text => {
                      setNewPassword(text);
                      if (errorMsg) setErrorMsg('');
                    }}
                    secureTextEntry={!showNewPassword}
                    editable={!loading}
                  />
                  <TouchableOpacity
                    onPress={() => setShowNewPassword(prev => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showNewPassword ? (
                      <EyeOff size={17} color="#475569" strokeWidth={2} />
                    ) : (
                      <Eye size={17} color="#475569" strokeWidth={2} />
                    )}
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>Confirm Password</Text>
                <View style={styles.inputShell}>
                  <Lock size={17} color="#475569" strokeWidth={2} />
                  <TextInput
                    style={styles.inputField}
                    placeholder="Re-enter new password"
                    placeholderTextColor="#94A3B8"
                    value={confirmPassword}
                    onChangeText={text => {
                      setConfirmPassword(text);
                      if (errorMsg) setErrorMsg('');
                    }}
                    secureTextEntry={!showConfirmPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleResetPassword}
                    editable={!loading}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(prev => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={17} color="#475569" strokeWidth={2} />
                    ) : (
                      <Eye size={17} color="#475569" strokeWidth={2} />
                    )}
                  </TouchableOpacity>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={handleClose}
                    disabled={loading}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, loading && styles.btnDisabled]}
                    onPress={handleResetPassword}
                    disabled={loading}
                    activeOpacity={0.85}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <View style={styles.primaryBtnInner}>
                        <Text style={styles.primaryBtnText}>Save Password</Text>
                        <CheckCircle2
                          size={16}
                          color="#FFFFFF"
                          strokeWidth={2.2}
                        />
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 4: Done */}
            {step === 'done' && (
              <View style={styles.doneBox}>
                <View style={styles.doneIconCircle}>
                  <CheckCircle2 size={32} color="#16A34A" strokeWidth={2.2} />
                </View>
                <Text style={styles.doneTitle}>Password Reset Successful!</Text>
                <Text style={styles.doneText}>
                  Your password for{' '}
                  <Text style={{ fontWeight: '700', color: '#0F172A' }}>
                    {forgotEmail}
                  </Text>{' '}
                  has been updated.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { width: '100%', flex: 0 }]}
                  onPress={handleClose}
                  activeOpacity={0.85}
                >
                  <View style={styles.primaryBtnInner}>
                    <Text style={styles.primaryBtnText}>Back to Sign In</Text>
                    <ArrowRight size={17} color="#FFFFFF" strokeWidth={2.4} />
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: OLIVE_LIGHT,
    borderWidth: 1,
    borderColor: OLIVE_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  desc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 16,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  stepItem: {
    alignItems: 'center',
    gap: 4,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: OLIVE,
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  stepNumActive: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stepLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
  stepLabelActive: {
    color: OLIVE,
    fontWeight: '700',
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 6,
    marginBottom: 16,
  },
  stepLineActive: {
    backgroundColor: OLIVE,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#DC2626',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#15803D',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
  },
  inputField: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
    color: '#0F172A',
    paddingVertical: 0,
  },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  emailPillLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emailPillText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  otpBox: {
    flex: 1,
    height: 48,
    borderRadius: 11,
    borderWidth: 1.4,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    paddingVertical: 0,
  },
  otpBoxFilled: {
    borderColor: OLIVE,
    backgroundColor: OLIVE_LIGHT,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  resendHint: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: OLIVE,
  },
  linkDisabled: {
    opacity: 0.45,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  primaryBtn: {
    flex: 1.3,
    height: 46,
    borderRadius: 11,
    backgroundColor: OLIVE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  primaryBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  doneBox: {
    alignItems: 'center',
    paddingTop: 6,
  },
  doneIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  doneTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  doneText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 18,
  },
});
