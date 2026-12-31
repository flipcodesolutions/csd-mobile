import React, { useEffect, useState } from 'react';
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
  Calendar,
  Check,
  Clock,
  FileAudio,
  Globe,
  Mail,
  MessageSquare,
  Phone,
  Sparkles,
  Store,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  extractApiErrorMessage,
  FOLLOW_UP_INQUIRY_SOURCES,
  getCurrentTimeHHMM,
  isRecordingEligibleStatus,
  MANUAL_FOLLOW_UP_STATUS_OPTIONS,
  toTimeInputValue,
} from '../../../core/utils/followUpOptions';
import {
  callRecordingMediaBridge,
  callRecordingService,
} from '../../callRecordings/callRecordingService';
import { SelectedAudioFile } from '../../callRecordings/types';
import { showErrorToast } from '../../../core/utils/toast';
import { DropdownField, FieldValidationTip, StartAlignedInput } from '../../../shared';
import { CustomerLead } from '../types';
import { TimePickerModal } from './TimePickerModal';
import { DatePickerModal } from './DatePickerModal';

export const INTERACTION_TYPES = [
  { label: 'Telephonic', icon: Phone },
  { label: 'Walk-in', icon: Store },
  { label: 'Reference', icon: Users },
  { label: 'Digital Marketing', icon: Sparkles },
  { label: 'Event Inquiry', icon: MessageSquare },
  { label: 'Website / Application', icon: Globe },
] as const;

export const CALL_OUTCOMES = MANUAL_FOLLOW_UP_STATUS_OPTIONS;

interface FollowUpModalProps {
  visible: boolean;
  lead: CustomerLead | null;
  onClose: () => void;
  onSubmit: (
    leadId: number,
    followUpData: {
      lead_id: number;
      type: string;
      outcome: string;
      follow_up_date: string;
      follow_up_time: string;
      next_follow_up_date: string;
      next_follow_up_time: string;
      notes: string;
      customer_name?: string;
      phone?: string;
      status?: string;
    }
  ) => Promise<void>;
}

export const FollowUpModal: React.FC<FollowUpModalProps> = ({
  visible,
  lead,
  onClose,
  onSubmit,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // Keyboard avoidance tracking
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [interactionType, setInteractionType] = useState<string>('');
  const [outcome, setOutcome] = useState<string>('');

  // Dates & Times
  const [interactionDate, setInteractionDate] = useState('');
  const [interactionTime, setInteractionTime] = useState(() => getCurrentTimeHHMM());
  const [nextActionDate, setNextActionDate] = useState('');
  const [nextActionTime, setNextActionTime] = useState('10:00');

  // Notes & Inline Errors
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Picker states
  const [timePickerTarget, setTimePickerTarget] = useState<'interaction' | 'nextAction' | null>(null);
  const [datePickerTarget, setDatePickerTarget] = useState<'interaction' | 'nextAction' | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedAudioFile, setSelectedAudioFile] = useState<SelectedAudioFile | null>(null);

  useEffect(() => {
    if (visible && lead) {
      setCustomerName(lead.name || '');
      setPhone(lead.phone || '');

      const today = new Date().toISOString().split('T')[0];
      const threeDaysLater = new Date(Date.now() + 86400000 * 3)
        .toISOString()
        .split('T')[0];

      setInteractionDate(today);
      setInteractionTime(getCurrentTimeHHMM());
      setNextActionDate(threeDaysLater);
      setNextActionTime('10:00');

      setInteractionType('');
      setOutcome('');
      setNotes('');
      setSelectedAudioFile(null);
      setFieldErrors({});
      setSubmitError(null);
    }
  }, [visible, lead]);

  const handleSubmit = async () => {
    if (!lead) return;
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};
    if (!outcome) nextErrors.outcome = 'Please select status.';
    if (!interactionDate) nextErrors.interactionDate = 'Please select date.';
    if (!interactionTime) nextErrors.interactionTime = 'Please select time.';
    if (!notes.trim()) nextErrors.notes = 'Please fill in this field.';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerHaptic('notificationWarning');
      return;
    }
    setFieldErrors({});

    const todayStr = new Date().toISOString().split('T')[0];
    const nowTime = getCurrentTimeHHMM();
    const followUpDateVal = interactionDate || todayStr;
    const followUpTimeVal = toTimeInputValue(interactionTime, nowTime);

    if (followUpDateVal === todayStr && followUpTimeVal < nowTime) {
      const msg = "Follow Up Time cannot be in the past for today's date.";
      setFieldErrors((prev) => ({ ...prev, interactionTime: msg }));
      triggerHaptic('notificationWarning');
      return;
    }

    const minNextDate = followUpDateVal > todayStr ? followUpDateVal : todayStr;
    if (nextActionDate && nextActionDate < minNextDate) {
      const msg = 'Next Follow Up Date cannot be earlier than Follow Up Date or today.';
      setFieldErrors((prev) => ({ ...prev, nextActionDate: msg }));
      triggerHaptic('notificationWarning');
      return;
    }

    if (nextActionDate) {
      const nextTimeVal = toTimeInputValue(nextActionTime, nowTime);
      if (nextActionDate === todayStr && nextTimeVal < nowTime) {
        const msg = "Next Follow Up Time cannot be in the past for today's date.";
        setFieldErrors((prev) => ({ ...prev, nextActionTime: msg }));
        triggerHaptic('notificationWarning');
        return;
      }
      if (nextActionDate === followUpDateVal && nextTimeVal < followUpTimeVal) {
        const msg = 'Next Follow Up Time cannot be earlier than Follow Up Time.';
        setFieldErrors((prev) => ({ ...prev, nextActionTime: msg }));
        triggerHaptic('notificationWarning');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await onSubmit(lead.id, {
        lead_id: lead.id,
        type: interactionType || 'Telephonic',
        outcome,
        status: outcome,
        follow_up_date: followUpDateVal,
        follow_up_time: followUpTimeVal,
        next_follow_up_date: nextActionDate,
        next_follow_up_time: toTimeInputValue(nextActionTime, '10:00'),
        notes: notes.trim(),
        customer_name: customerName,
        phone,
      });
      if (selectedAudioFile && isRecordingEligibleStatus(outcome)) {
        try {
          await callRecordingService.uploadFollowUpRecording({
            file: selectedAudioFile,
            lead_id: lead.id,
            recording_date: followUpDateVal,
            call_time: followUpTimeVal,
            phone_number: phone,
            notes: notes.trim(),
          });
        } catch {
          // Follow-up already saved; audio upload failure is non-blocking
        }
      }
      onClose();
    } catch (err: any) {
      const msg = extractApiErrorMessage(err, 'Failed to log follow-up.');
      setSubmitError(msg);
      showErrorToast('Follow-Up Failed', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visible || !lead) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
          {/* Grab Handle */}
          <View style={styles.grabHandleRow}>
            <View
              style={[
                styles.grabHandle,
                { backgroundColor: isDark ? '#334155' : '#CBD5E1' },
              ]}
            />
          </View>

          {/* Header */}
          <View
            style={[
              styles.headerRow,
              { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                  Log Follow-Up Interaction
                </Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: isDark
                        ? 'rgba(59, 130, 246, 0.15)'
                        : '#EFF6FF',
                      borderColor: isDark ? '#3B82F6' : '#BFDBFE',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: isDark ? '#60A5FA' : '#2563EB' },
                    ]}
                  >
                    DISCOUNT INTEGRATION
                  </Text>
                </View>
              </View>
              <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
                Record call interaction, outcomes & discount demands
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
              ]}
              activeOpacity={0.7}
            >
              <X size={16} color={colors.textSecondary} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          {/* Scrollable Form */}
          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={[
              styles.formContent,
              keyboardVisible ? { paddingBottom: 60 } : undefined,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Prospect Pre-filled Meta Card */}
            <View
              style={[
                styles.prospectCard,
                {
                  backgroundColor: isDark ? '#101726' : '#F8FAFC',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.twoColRow}>
                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    CUSTOMER NAME
                  </Text>
                  <StartAlignedInput
                    style={[
                      styles.inputDisabled,
                      {
                        backgroundColor: isDark ? '#162030' : '#F1F5F9',
                        borderColor: isDark ? '#1E293B' : '#E2E8F0',
                        color: colors.textPrimary,
                      },
                    ]}
                    value={customerName}
                    editable={false}
                  />
                </View>
                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    PHONE NUMBER
                  </Text>
                  <StartAlignedInput
                    style={[
                      styles.inputDisabled,
                      {
                        backgroundColor: isDark ? '#162030' : '#F1F5F9',
                        borderColor: isDark ? '#1E293B' : '#E2E8F0',
                        color: colors.textPrimary,
                      },
                    ]}
                    value={phone}
                    editable={false}
                  />
                </View>
              </View>
            </View>

            {/* Status */}
            <View style={styles.fieldGroup}>
              <DropdownField
                label="STATUS"
                required
                placeholder="Select Status..."
                hasError={!!fieldErrors.outcome}
                value={outcome}
                options={CALL_OUTCOMES.map((oc) => ({
                  label: oc,
                  value: oc,
                }))}
                onSelect={(val) => {
                  setOutcome(val);
                  if (!isRecordingEligibleStatus(val)) {
                    setSelectedAudioFile(null);
                  }
                  if (fieldErrors.outcome) {
                    setFieldErrors((prev) => ({ ...prev, outcome: '' }));
                  }
                }}
              />
              <FieldValidationTip message={fieldErrors.outcome} />
            </View>

            {/* Follow Up Date & Time */}
            <View style={styles.twoColRow}>
              <View style={styles.colCell}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  FOLLOW UP DATE <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setDatePickerTarget('interaction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={{
                      color: interactionDate ? colors.textPrimary : colors.textMuted,
                      fontSize: 13,
                      fontWeight: '500',
                    }}
                  >
                    {interactionDate || 'YYYY-MM-DD'}
                  </Text>
                  <Calendar size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>
              <View style={styles.colCell}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  FOLLOW UP TIME <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: fieldErrors.interactionTime
                        ? '#EA580C'
                        : isDark
                        ? '#1E293B'
                        : '#CBD5E1',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setTimePickerTarget('interaction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={{
                      color: interactionTime ? colors.textPrimary : colors.textMuted,
                      fontSize: 13,
                      fontWeight: '600',
                    }}
                  >
                    {interactionTime || getCurrentTimeHHMM()}
                  </Text>
                  <Clock size={16} color={colors.primary} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.interactionTime} />
              </View>
            </View>

            {/* Next Follow Up Date & Time */}
            <View style={styles.twoColRow}>
              <View style={styles.colCell}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  NEXT FOLLOW UP DATE
                </Text>
                <TouchableOpacity
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setDatePickerTarget('nextAction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={{
                      color: nextActionDate ? colors.textPrimary : colors.textMuted,
                      fontSize: 13,
                      fontWeight: '500',
                    }}
                  >
                    {nextActionDate || 'YYYY-MM-DD'}
                  </Text>
                  <Calendar size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>
              <View style={styles.colCell}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  NEXT FOLLOW UP TIME
                </Text>
                <TouchableOpacity
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: fieldErrors.nextActionTime
                        ? '#EA580C'
                        : isDark
                        ? '#1E293B'
                        : '#CBD5E1',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setTimePickerTarget('nextAction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={{
                      color: nextActionTime ? colors.textPrimary : colors.textMuted,
                      fontSize: 13,
                      fontWeight: '600',
                    }}
                  >
                    {nextActionTime || '10:00'}
                  </Text>
                  <Clock size={16} color={colors.primary} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.nextActionTime} />
              </View>
            </View>

            {/* Optional Call Recording Attachment (only for eligible statuses) */}
            {isRecordingEligibleStatus(outcome) && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  CALL RECORDING AUDIO (OPTIONAL)
                </Text>
                {selectedAudioFile ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isDark ? '#334155' : '#CBD5E1',
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <FileAudio size={16} color={colors.primary} />
                      <Text
                        style={{ fontSize: 12.5, fontWeight: '600', color: colors.textPrimary, flex: 1 }}
                        numberOfLines={1}
                      >
                        {selectedAudioFile.name}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setSelectedAudioFile(null)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Trash2 size={15} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 11,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: isDark ? '#475569' : '#94A3B8',
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                    }}
                    onPress={async () => {
                      try {
                        const files = await callRecordingMediaBridge.pickAudioFiles();
                        if (files && files.length > 0) {
                          setSelectedAudioFile(files[0]);
                        }
                      } catch {
                        // Cancelled or unavailable
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Upload size={15} color={colors.primary} />
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.primary }}>
                      Attach Call Recording Audio
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Discussion Notes / Feedback */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                DISCUSSION NOTES / FEEDBACK <Text style={styles.reqStar}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.inputMultiline,
                  {
                    backgroundColor: isDark ? '#101726' : '#FFFFFF',
                    borderColor: fieldErrors.notes
                      ? '#EA580C'
                      : isDark
                      ? '#1E293B'
                      : '#CBD5E1',
                    color: colors.textPrimary,
                  },
                ]}
                value={notes}
                onChangeText={(val) => {
                  setNotes(val);
                  if (fieldErrors.notes) {
                    setFieldErrors((prev) => ({ ...prev, notes: '' }));
                  }
                }}
                multiline
                numberOfLines={3}
                placeholder="Key discussion points, variant preference, price sensitivity, next steps..."
                placeholderTextColor={colors.textMuted}
              />
              <FieldValidationTip message={fieldErrors.notes} />
            </View>
            {!!submitError && (
              <View style={{ padding: 10, borderRadius: 8, backgroundColor: isDark ? '#450A0A' : '#FEF2F2', borderWidth: 1, borderColor: isDark ? '#7F1D1D' : '#FECACA' }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: isDark ? '#FCA5A5' : '#991B1B' }}>
                  {submitError}
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
                backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                paddingBottom: keyboardVisible ? 12 : Math.max(insets.bottom, 24) + 8,
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: isDark ? '#162030' : '#F1F5F9',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
            >
              <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.primary }]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>Save Follow-Up Interaction</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Time Picker Modal */}
      <TimePickerModal
        visible={timePickerTarget !== null}
        title={
          timePickerTarget === 'interaction'
            ? 'Select Follow Up Time'
            : 'Select Next Follow Up Time'
        }
        initialTime={
          timePickerTarget === 'interaction' ? interactionTime : nextActionTime
        }
        onClose={() => setTimePickerTarget(null)}
        onSelectTime={(formattedTime) => {
          const todayStr = new Date().toISOString().split('T')[0];
          const nowTime = getCurrentTimeHHMM();
          const picked = toTimeInputValue(formattedTime, nowTime);
          if (timePickerTarget === 'interaction') {
            if ((interactionDate || todayStr) === todayStr && picked < nowTime) {
              setFieldErrors((prev) => ({
                ...prev,
                interactionTime: "Follow Up Time cannot be in the past for today's date.",
              }));
              triggerHaptic('notificationWarning');
              setInteractionTime(nowTime);
            } else {
              setFieldErrors((prev) => ({ ...prev, interactionTime: '' }));
              setInteractionTime(picked);
            }
          } else if (timePickerTarget === 'nextAction') {
            let minT = nextActionDate === todayStr ? nowTime : '';
            if (nextActionDate && nextActionDate === interactionDate) {
              const intT = toTimeInputValue(interactionTime, nowTime);
              if (!minT || intT > minT) minT = intT;
            }
            if (minT && picked < minT) {
              setFieldErrors((prev) => ({
                ...prev,
                nextActionTime: 'Next Follow Up Time cannot be earlier than current/follow-up time.',
              }));
              triggerHaptic('notificationWarning');
              setNextActionTime(minT);
            } else {
              setFieldErrors((prev) => ({ ...prev, nextActionTime: '' }));
              setNextActionTime(picked);
            }
          }
          setTimePickerTarget(null);
        }}
      />

      {/* Date Picker Modal */}
      <DatePickerModal
        visible={datePickerTarget !== null}
        title={
          datePickerTarget === 'interaction'
            ? 'Select Follow Up Date'
            : 'Select Next Follow Up Date'
        }
        initialDate={
          datePickerTarget === 'interaction' ? interactionDate : nextActionDate
        }
        allowFuture={true}
        allowPast={false}
        onClose={() => setDatePickerTarget(null)}
        onSelectDate={(formattedDate) => {
          const todayIso = new Date().toISOString().split('T')[0];
          const safeDate = formattedDate && formattedDate < todayIso ? todayIso : formattedDate;
          if (datePickerTarget === 'interaction') {
            setInteractionDate(safeDate);
          } else {
            setNextActionDate(safeDate);
          }
          setDatePickerTarget(null);
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  grabHandleRow: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  grabHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flexShrink: 1,
  },
  formContent: {
    padding: 14,
    paddingBottom: 20,
  },
  prospectCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
  },
  fieldGroup: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 5,
    textTransform: 'uppercase',
  },
  reqStar: {
    color: '#EF4444',
  },
  input: {
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  inputDisabled: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 12,
    fontWeight: '600',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  colCell: {
    flex: 1,
  },
  typesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    gap: 5,
    paddingHorizontal: 2,
  },
  typeBtnText: {
    fontSize: 10,
    fontWeight: '700',
  },
  outcomesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  outcomeChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  outcomeChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputMultiline: {
    minHeight: 70,
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
    fontSize: 12,
    fontWeight: '500',
    textAlignVertical: 'top',
  },
  discountBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  discountSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  discountTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  discountSub: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
  },
  discountFields: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150,150,150,0.3)',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});

export default FollowUpModal;
