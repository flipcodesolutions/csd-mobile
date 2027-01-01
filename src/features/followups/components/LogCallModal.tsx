import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  ChevronDown,
  Clock,
  FileAudio,
  MessageSquare,
  PhoneCall,
  PhoneForwarded,
  Trash2,
  Upload,
  User,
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
import { CustomerLead } from '../../leads/types';
import { DatePickerModal } from '../../leads/components/DatePickerModal';
import { TimePickerModal } from '../../leads/components/TimePickerModal';
import {
  CreateFollowUpPayload,
  FollowUpItem,
  InteractionType,
  OutcomeStatus,
} from '../types';

export const OUTCOME_OPTIONS: OutcomeStatus[] = [
  ...MANUAL_FOLLOW_UP_STATUS_OPTIONS,
];

export const INTERACTION_TYPES: InteractionType[] = FOLLOW_UP_INQUIRY_SOURCES.map(
  (s) => s.value
);

interface LogCallModalProps {
  visible: boolean;
  prefillItem?: FollowUpItem | null;
  leads: CustomerLead[];
  onClose: () => void;
  onSubmit: (payload: CreateFollowUpPayload) => Promise<void>;
}

export const LogCallModal: React.FC<LogCallModalProps> = ({
  visible,
  prefillItem,
  leads,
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

  // Form State
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [outcome, setOutcome] = useState<OutcomeStatus | ''>('');
  const [interactionType, setInteractionType] = useState<InteractionType | ''>('');
  const [interactionDate, setInteractionDate] = useState('');
  const [interactionTime, setInteractionTime] = useState(() => getCurrentTimeHHMM());
  const [datePickerTarget, setDatePickerTarget] = useState<'interaction' | 'next' | null>(null);
  const [timePickerTarget, setTimePickerTarget] = useState<'interaction' | 'next' | null>(null);
  const [nextDate, setNextDate] = useState('');
  const [nextTime, setNextTime] = useState('10:00');
  const [notes, setNotes] = useState('');

  const [showLeadPicker, setShowLeadPicker] = useState(false);
  const [leadSearchQuery, setLeadSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedAudioFile, setSelectedAudioFile] = useState<SelectedAudioFile | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setFieldErrors({});
      setSubmitError(null);
      setSelectedAudioFile(null);
      if (prefillItem) {
        setSelectedLeadId(prefillItem.lead_id || null);
        setCustomerName(prefillItem.customer_name || '');
        const d = String(prefillItem.phone || '').replace(/\D/g, '');
        setPhone(d.length > 10 ? d.slice(-10) : d);
        setVehicle(prefillItem.vehicle || '');
        setOutcome(
          (prefillItem.status as OutcomeStatus) || ''
        );
        setInteractionType(prefillItem.type || '');
        setInteractionDate(
          prefillItem.follow_up_date || new Date().toISOString().split('T')[0]
        );
        setInteractionTime(
          toTimeInputValue(prefillItem.follow_up_time, getCurrentTimeHHMM())
        );
        setNextDate(
          prefillItem.next_follow_up_date ||
            new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0]
        );
        setNextTime(toTimeInputValue(prefillItem.next_follow_up_time, '10:00'));
        setNotes(prefillItem.notes ? `Re: ${prefillItem.notes}` : '');
      } else {
        setSelectedLeadId(null);
        setCustomerName('');
        setPhone('');
        setVehicle('');
        setOutcome('');
        setInteractionType('');
        setInteractionDate(new Date().toISOString().split('T')[0]);
        setInteractionTime(getCurrentTimeHHMM());
        setNextDate(
          new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0]
        );
        setNextTime('10:00');
        setNotes('');
      }
      setShowLeadPicker(false);
      setLeadSearchQuery('');
    }
  }, [visible, prefillItem]);

  const handleSelectLead = (ld: CustomerLead) => {
    triggerHaptic('selection');
    setSelectedLeadId(ld.id);
    setCustomerName(ld.name);
    const d = String(ld.phone || '').replace(/\D/g, '');
    setPhone(d.length > 10 ? d.slice(-10) : d);
    setVehicle(
      ld.model_variant ||
        `${ld.brand_name || ''} ${ld.model_name || ''}`.trim()
    );
    setFieldErrors((prev) => ({ ...prev, customerName: '', phone: '' }));
    setShowLeadPicker(false);
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};
    const cleanPhone = phone.replace(/\D/g, '');
    if (!interactionDate) nextErrors.interactionDate = 'Please select date.';
    if (!interactionTime) nextErrors.interactionTime = 'Please select time.';
    if (!outcome) nextErrors.outcome = 'Please select status.';
    if (!customerName.trim()) nextErrors.customerName = 'Please fill in this field.';
    if (!cleanPhone) {
      nextErrors.phone = 'Please fill in this field.';
    } else if (cleanPhone.length !== 10) {
      nextErrors.phone = 'Enter 10-digit number.';
    }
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
    if (nextDate && nextDate < minNextDate) {
      const msg = 'Next Follow Up Date cannot be earlier than Follow Up Date or today.';
      setFieldErrors((prev) => ({ ...prev, nextDate: msg }));
      triggerHaptic('notificationWarning');
      return;
    }

    if (nextDate) {
      const nextTimeVal = toTimeInputValue(nextTime, nowTime);
      if (nextDate === todayStr && nextTimeVal < nowTime) {
        const msg = "Next Follow Up Time cannot be in the past for today's date.";
        setFieldErrors((prev) => ({ ...prev, nextTime: msg }));
        triggerHaptic('notificationWarning');
        return;
      }
      if (nextDate === followUpDateVal && nextTimeVal < followUpTimeVal) {
        const msg = 'Next Follow Up Time cannot be earlier than Follow Up Time.';
        setFieldErrors((prev) => ({ ...prev, nextTime: msg }));
        triggerHaptic('notificationWarning');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      triggerHaptic('impactMedium');

      const payload: CreateFollowUpPayload = {
        lead_id: selectedLeadId,
        customer_name: customerName.trim(),
        phone: cleanPhone,
        follow_up_date: followUpDateVal,
        follow_up_time: followUpTimeVal,
        type: (interactionType || 'Telephonic') as InteractionType,
        notes: notes.trim(),
        next_follow_up_date: nextDate || followUpDateVal,
        next_follow_up_time: toTimeInputValue(nextTime, '10:00'),
        status: outcome as OutcomeStatus,
        lead_status_name: 'In Follow-Up',
      };

      await onSubmit(payload);
      if (selectedAudioFile && isRecordingEligibleStatus(outcome)) {
        try {
          await callRecordingService.uploadFollowUpRecording({
            file: selectedAudioFile,
            lead_id: selectedLeadId || undefined,
            recording_date: payload.follow_up_date,
            call_time: payload.follow_up_time,
            phone_number: cleanPhone,
            notes: notes.trim(),
          });
        } catch {
          // Follow-up already saved; audio upload failure is non-blocking
        }
      }
      onClose();
    } catch (err: any) {
      const msg = extractApiErrorMessage(err, 'Failed to log call interaction.');
      setSubmitError(msg);
      showErrorToast('Log Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredLeads = leads.filter((l) => {
    const st = String(l.status_name || l.lead_status || '').toLowerCase();
    if (l.is_converted || st.includes('booking') || st.includes('deal won')) {
      return false;
    }
    if (!leadSearchQuery) return true;
    const q = leadSearchQuery.toLowerCase();
    return (
      l.name.toLowerCase().includes(q) ||
      l.phone.includes(q) ||
      (l.model_variant && l.model_variant.toLowerCase().includes(q))
    );
  });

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
              styles.sheetHeader,
              { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
            ]}
          >
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.logoBadge,
                  {
                    backgroundColor: isDark ? '#101726' : '#F8FAFC',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
              >
                <Image
                  source={require('../../../../assets/logo.png')}
                  style={styles.logoImg}
                  resizeMode="contain"
                />
              </View>
              <View style={{ marginLeft: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text
                    style={[
                      styles.sheetTitle,
                      { color: isDark ? '#FFFFFF' : '#0F172A' },
                    ]}
                  >
                    Log Call Interaction
                  </Text>
                  <View
                    style={[
                      styles.deskBadge,
                      {
                        backgroundColor: isDark
                          ? 'rgba(88, 99, 42, 0.25)'
                          : 'rgba(88, 99, 42, 0.1)',
                      },
                    ]}
                  >
                    <Text style={[styles.deskBadgeText, { color: colors.primary }]}>
                      CALL DESK
                    </Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.sheetSub,
                    { color: isDark ? '#94A3B8' : '#64748B' },
                  ]}
                >
                  Defence Autolink • Customer Interaction Hub
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                {
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={colors.textSecondary} strokeWidth={2.5} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={[
              styles.formContent,
              { paddingBottom: keyboardVisible ? 80 : Math.max(insets.bottom + 20, 36) },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Choose Existing Customer Lead (Optional) */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                CHOOSE EXISTING CUSTOMER LEAD (OPTIONAL)
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectorTrigger,
                  {
                    backgroundColor: isDark ? '#101726' : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#CBD5E1',
                  },
                ]}
                onPress={() => {
                  triggerHaptic('impactLight');
                  setShowLeadPicker(!showLeadPicker);
                }}
                activeOpacity={0.7}
              >
                <User size={14} color={colors.textSecondary} strokeWidth={2} />
                <Text
                  style={[
                    styles.selectorTriggerText,
                    {
                      color: selectedLeadId
                        ? colors.textPrimary
                        : colors.textMuted,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {selectedLeadId
                    ? `${customerName} (${phone}) - ${vehicle || 'Vehicle'}`
                    : 'Tap to select an existing lead...'}
                </Text>
                <ChevronDown
                  size={14}
                  color={colors.textSecondary}
                  strokeWidth={2}
                />
              </TouchableOpacity>

              {/* Collapsible Lead Search & Picker */}
              {showLeadPicker && (
                <View
                  style={[
                    styles.pickerContainer,
                    {
                      backgroundColor: isDark ? '#0B111E' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                    },
                  ]}
                >
                  <TextInput
                    style={[
                      styles.pickerSearchInput,
                      {
                        backgroundColor: isDark ? '#162030' : '#FFFFFF',
                        borderColor: isDark ? '#1E293B' : '#E2E8F0',
                        color: colors.textPrimary,
                      },
                    ]}
                    value={leadSearchQuery}
                    onChangeText={setLeadSearchQuery}
                    placeholder="Search lead by name, phone or model..."
                    placeholderTextColor={colors.textMuted}
                  />

                  <ScrollView
                    style={{ maxHeight: 180 }}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <TouchableOpacity
                      style={[
                        styles.pickerItem,
                        { borderBottomColor: isDark ? '#1E293B' : '#E2E8F0' },
                      ]}
                      onPress={() => {
                        setSelectedLeadId(null);
                        setCustomerName('');
                        setPhone('');
                        setVehicle('');
                        setShowLeadPicker(false);
                      }}
                    >
                      <Text style={[styles.pickerItemName, { color: colors.textMuted }]}>
                        — None (Enter Customer Manually) —
                      </Text>
                    </TouchableOpacity>

                    {filteredLeads.map((ld) => (
                      <TouchableOpacity
                        key={ld.id}
                        style={[
                          styles.pickerItem,
                          {
                            borderBottomColor: isDark ? '#1E293B' : '#E2E8F0',
                            backgroundColor:
                              selectedLeadId === ld.id
                                ? isDark
                                  ? 'rgba(88, 99, 42, 0.2)'
                                  : '#F5F8EE'
                                : 'transparent',
                          },
                        ]}
                        onPress={() => handleSelectLead(ld)}
                      >
                        <Text
                          style={[
                            styles.pickerItemName,
                            { color: colors.textPrimary },
                          ]}
                          numberOfLines={1}
                        >
                          {ld.name} ({ld.phone})
                        </Text>
                        <Text
                          style={[
                            styles.pickerItemSub,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {ld.model_variant || `${ld.brand_name || ''} ${ld.model_name || ''}`}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* 2. Customer Name & Phone Number */}
            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, { flex: 1.1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  CUSTOMER NAME <Text style={styles.reqStar}>*</Text>
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                      borderColor: fieldErrors.customerName
                        ? '#EA580C'
                        : isDark
                        ? '#334155'
                        : '#CBD5E1',
                      color: isDark ? '#CBD5E1' : '#475569',
                    },
                  ]}
                  value={customerName}
                  editable={false}
                  placeholder="Select an inquiry above"
                  placeholderTextColor={colors.textMuted}
                />
                <FieldValidationTip message={fieldErrors.customerName} />
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PHONE NUMBER <Text style={styles.reqStar}>*</Text>
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                      borderColor: fieldErrors.phone
                        ? '#EA580C'
                        : isDark
                        ? '#334155'
                        : '#CBD5E1',
                      color: isDark ? '#CBD5E1' : '#475569',
                    },
                  ]}
                  value={phone}
                  editable={false}
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="Auto-filled from inquiry"
                  placeholderTextColor={colors.textMuted}
                />
                <FieldValidationTip message={fieldErrors.phone} />
              </View>
            </View>

            
            {/* Follow Up Date & Time (Current & Future Allowed) */}
            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, { flex: 1.1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  FOLLOW UP DATE <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pickerTriggerBtn,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setDatePickerTarget('interaction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.pickerTriggerText,
                      { color: interactionDate ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {interactionDate || 'Select Date'}
                  </Text>
                  <Calendar size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  FOLLOW UP TIME <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pickerTriggerBtn,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: fieldErrors.interactionTime
                        ? '#EA580C'
                        : isDark
                        ? '#1E293B'
                        : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setTimePickerTarget('interaction');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.pickerTriggerText,
                      { color: interactionTime ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {interactionTime || 'Select Time'}
                  </Text>
                  <Clock size={16} color={colors.primary} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.interactionTime} />
              </View>
            </View>

            {/* 3. Status Selection */}
            <View style={styles.fieldGroup}>
              <DropdownField
                label="STATUS"
                required
                placeholder="Select Status..."
                hasError={!!fieldErrors.outcome}
                value={outcome}
                options={OUTCOME_OPTIONS.map((item) => ({
                  label: item,
                  value: item,
                }))}
                onSelect={(val) => {
                  setOutcome(val as OutcomeStatus);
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

            {/* Optional Call Recording Attachment (only for eligible statuses) */}
            {isRecordingEligibleStatus(outcome) && (
              <View style={styles.fieldGroup}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#94A3B8' : '#64748B', marginBottom: 6 }}>
                  CALL RECORDING (OPTIONAL)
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
                        style={{ fontSize: 12.5, fontWeight: '600', color: isDark ? '#E2E8F0' : '#0F172A', flex: 1 }}
                        numberOfLines={1}
                      >
                        {selectedAudioFile.name}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedAudioFile(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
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
                      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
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

            {/* 4. Next Follow Up Date & Next Follow Up Time */}
            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, { flex: 1.1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  NEXT FOLLOW UP DATE
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pickerTriggerBtn,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setDatePickerTarget('next');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.pickerTriggerText,
                      { color: nextDate ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {nextDate || 'Select Date'}
                  </Text>
                  <Calendar size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  NEXT FOLLOW UP TIME
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pickerTriggerBtn,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: fieldErrors.nextTime
                        ? '#EA580C'
                        : isDark
                        ? '#1E293B'
                        : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setTimePickerTarget('next');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.pickerTriggerText,
                      { color: nextTime ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {nextTime || 'Select Time'}
                  </Text>
                  <Clock size={16} color={colors.primary} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.nextTime} />
              </View>
            </View>

            {/* 6. Discussion Summary & Notes */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                CALL NOTES & CONVERSATION SUMMARY <Text style={styles.reqStar}>*</Text>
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
                textAlignVertical="top"
                placeholder="Enter summary of discussion, objections, delivery timeline, or loan sanction details..."
                placeholderTextColor={colors.textMuted}
              />
              <FieldValidationTip message={fieldErrors.notes} />
            </View>
            {!!submitError && (
              <View style={{ padding: 10, borderRadius: 8, backgroundColor: isDark ? '#450A0A' : '#FEF2F2', borderWidth: 1, borderColor: isDark ? '#7F1D1D' : '#FECACA', marginBottom: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: isDark ? '#FCA5A5' : '#991B1B' }}>
                  {submitError}
                </Text>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[
                  styles.cancelBtn,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                    borderColor: isDark ? '#334155' : '#E2E8F0',
                  },
                ]}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.cancelBtnText,
                    { color: isDark ? '#CBD5E1' : '#475569' },
                  ]}
                >
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleSubmit}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <PhoneCall size={16} color="#FFFFFF" strokeWidth={2.2} />
                    <Text style={styles.submitBtnText}>
                      Save Interaction
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    
      <DatePickerModal
        visible={datePickerTarget !== null}
        title={datePickerTarget === 'interaction' ? 'Select Follow Up Date' : 'Select Next Follow Up Date'}
        initialDate={datePickerTarget === 'interaction' ? interactionDate : nextDate}
        allowFuture={true}
        allowPast={false}
        onClose={() => setDatePickerTarget(null)}
        onSelectDate={(formattedDate) => {
          const todayIso = new Date().toISOString().split('T')[0];
          const safeDate = formattedDate && formattedDate < todayIso ? todayIso : formattedDate;
          if (datePickerTarget === 'interaction') {
            setInteractionDate(safeDate);
          } else {
            setNextDate(safeDate);
          }
          setDatePickerTarget(null);
        }}
      />

      <TimePickerModal
        visible={timePickerTarget !== null}
        title={timePickerTarget === 'interaction' ? 'Select Follow Up Time' : 'Select Next Follow Up Time'}
        initialTime={timePickerTarget === 'interaction' ? interactionTime : nextTime}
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
          } else {
            let minT = nextDate === todayStr ? nowTime : '';
            if (nextDate && nextDate === interactionDate) {
              const intT = toTimeInputValue(interactionTime, nowTime);
              if (!minT || intT > minT) minT = intT;
            }
            if (minT && picked < minT) {
              setFieldErrors((prev) => ({
                ...prev,
                nextTime: 'Next Follow Up Time cannot be earlier than current/follow-up time.',
              }));
              triggerHaptic('notificationWarning');
              setNextTime(minT);
            } else {
              setFieldErrors((prev) => ({ ...prev, nextTime: '' }));
              setNextTime(picked);
            }
          }
          setTimePickerTarget(null);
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
    maxHeight: '90%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  grabHandleRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  grabHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: 24,
    height: 24,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  deskBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 6,
  },
  deskBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sheetSub: {
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flexShrink: 1,
  },
  formContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  reqStar: {
    color: '#EF4444',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pickerTriggerBtn: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  pickerTriggerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  inputMultiline: {
    minHeight: 70,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '500',
  },
  selectorTrigger: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectorTriggerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  pickerContainer: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    marginTop: 4,
    gap: 8,
  },
  pickerSearchInput: {
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 12,
  },
  pickerItem: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
  },
  pickerItemName: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickerItemSub: {
    fontSize: 10,
    marginTop: 1,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipOptionText: {
    fontSize: 11,
  },
  discountBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  discountToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  discountHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  discountTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  discountSubtitle: {
    fontSize: 10,
    marginTop: 1,
  },
  discountFields: {
    marginTop: 8,
    gap: 10,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  submitBtn: {
    flex: 2,
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
