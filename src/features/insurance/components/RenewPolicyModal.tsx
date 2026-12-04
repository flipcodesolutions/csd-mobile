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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Calendar,
  Check,
  ChevronDown,
  RefreshCw,
  Search,
  X,
} from 'lucide-react-native';
import { colors } from '../../../core/theme/colors';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showSuccessToast, showErrorToast } from '../../../core/utils/toast';
import { extractApiErrorMessage, getApiResponseError } from '../../../core/utils/followUpOptions';
import { FieldValidationTip } from '../../../shared';
import { DatePickerModal } from '../../leads/components/DatePickerModal';
import {
  INSURANCE_TYPES,
  REMINDER_DAYS_OPTIONS,
  calculateRenewalDates,
  insuranceService,
} from '../insuranceService';
import { InsuranceRecord } from '../types';

interface RenewPolicyModalProps {
  visible: boolean;
  record: InsuranceRecord | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const RenewPolicyModal: React.FC<RenewPolicyModalProps> = ({
  visible,
  record,
  onClose,
  onSuccess,
}) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // Keyboard avoidance tracking
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setKeyboardVisible(true);
        if (e?.endCoordinates?.height) {
          setKeyboardHeight(e.endCoordinates.height);
        }
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardVisible(false);
        setKeyboardHeight(0);
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const toDisplayDate = (isoStr?: string | null): string => {
    if (!isoStr) {
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, '0');
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
    if (isoStr.includes('-')) {
      const parts = isoStr.split('T')[0].split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return isoStr;
  };

  const toIsoDate = (displayStr?: string): string => {
    if (!displayStr) return '';
    if (displayStr.includes('/')) {
      const parts = displayStr.split('/');
      if (parts.length === 3) {
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }
    return displayStr.split('T')[0];
  };

  const calculateExpiryFromStart = (startVal: string): string => {
    if (!startVal) return '';
    const iso = toIsoDate(startVal);
    if (!iso || !iso.includes('-')) return '';
    const parts = iso.split('-');
    if (parts.length !== 3) return '';
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return '';
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(d.getDate() - 1);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const [companyList, setCompanyList] = useState<string[]>([]);
  const [companySearch, setCompanySearch] = useState('');
  const [company, setCompany] = useState('');
  const [showCompanyPicker, setShowCompanyPicker] = useState(false);

  const [policyNumber, setPolicyNumber] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [insuranceType, setInsuranceType] = useState('Standard');
  const [showTypePicker, setShowTypePicker] = useState(false);

  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showExpiryDatePicker, setShowExpiryDatePicker] = useState(false);

  const [premiumAmount, setPremiumAmount] = useState('');
  const [reminderDays, setReminderDays] = useState(15);
  const [showReminderPicker, setShowReminderPicker] = useState(false);

  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const fieldYRef = useRef<Record<string, number>>({});

  const clearFieldError = (...keys: string[]) => {
    setFieldErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of keys) {
        if (next[key]) {
          next[key] = '';
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const getFieldBorderColor = (hasError?: string) =>
    hasError ? '#EA580C' : isDark ? '#334155' : '#CBD5E1';

  useEffect(() => {
    if (visible) {
      insuranceService.getCompanies().then((res) => {
        setCompanyList(Array.isArray(res) ? res : []);
      });
    }
  }, [visible]);

  useEffect(() => {
    if (visible && record) {
      const currExp = record.policy_expiry_date || record.insurance_expire_date;
      const initialStart = toDisplayDate(currExp);
      const initialExp = calculateExpiryFromStart(initialStart);

      setCompany('');
      setCompanySearch('');
      setPolicyNumber(record.policy_number ? `${record.policy_number}-RNW` : '');
      setInsuranceType(record.insurance_type || 'Standard');
      setVehicleNumber(
        record.vehicle_number ||
        record.registration_number ||
        record.vin_chassis_number ||
        ''
      );
      setStartDate(initialStart);
      setExpiryDate(initialExp);
      setPremiumAmount(record.premium_amount ? String(record.premium_amount) : '');
      setReminderDays(record.reminder_days_before || 15);
      setNotes('');
      setFieldErrors({});
      setSubmitError(null);
    }
  }, [visible, record?.id]);

  const handleStartDateChange = (selectedDate: string) => {
    const display = toDisplayDate(selectedDate);
    setStartDate(display);
    const calculated = calculateExpiryFromStart(display);
    setExpiryDate(calculated);
    clearFieldError('startDate', 'expiryDate');
  };

  const handleSubmit = async () => {
    if (!record) return;
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};

    if (!company.trim()) {
      nextErrors.company = 'Please select an insurance company.';
    }
    if (!policyNumber.trim()) {
      nextErrors.policyNumber = 'Please fill in this field.';
    }
    if (!startDate.trim()) {
      nextErrors.startDate = 'Please select date.';
    }
    if (!expiryDate.trim()) {
      nextErrors.expiryDate = 'Please select date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerHaptic('notificationWarning');
      const targetKey = nextErrors.company
        ? 'company'
        : nextErrors.policyNumber
          ? 'policyNumber'
          : 'datesRow';
      scrollRef.current?.scrollTo({
        y: Math.max(0, (fieldYRef.current[targetKey] ?? 0) - 8),
        animated: true,
      });
      return;
    }
    setFieldErrors({});

    triggerHaptic('notificationSuccess');
    setIsSubmitting(true);

    try {
      const isoStart = toIsoDate(startDate);
      const isoExpiry = toIsoDate(expiryDate);

      let reminderDateStr: string | undefined = undefined;
      if (isoExpiry) {
        const expD = new Date(isoExpiry);
        expD.setDate(expD.getDate() - reminderDays);
        reminderDateStr = expD.toISOString().split('T')[0];
      }

      const res = await insuranceService.renewInsurance(record.id, {
        customer_name: record.customer_name,
        vehicle_number: vehicleNumber.trim() || undefined,
        registration_number: vehicleNumber.trim() || undefined,
        insurance_company: company,
        policy_number: policyNumber.trim(),
        insurance_type: insuranceType,
        policy_start_date: isoStart,
        policy_expiry_date: isoExpiry,
        premium_amount: premiumAmount ? Number(premiumAmount) : undefined,
        reminder_days_before: reminderDays,
        reminder_date: reminderDateStr,
        notes: notes.trim() || undefined,
      });

      const apiErr = getApiResponseError(res, 'Failed to renew insurance policy.');
      if (apiErr) {
        setSubmitError(apiErr);
        showErrorToast('Error', apiErr);
        return;
      }

      showSuccessToast(
        'Policy Renewed',
        res?.message || 'Insurance policy successfully renewed!'
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Renew Policy Error:', err);
      const msg = extractApiErrorMessage(err, 'Failed to renew insurance policy');
      setSubmitError(msg);
      showErrorToast('Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!record) return null;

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
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: isDark ? '#131C27' : '#FFFFFF',
              borderColor: isDark ? 'rgba(217, 221, 204, 0.2)' : colors.border,
              paddingBottom: keyboardVisible ? 10 : Math.max(insets.bottom, 16),
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: isDark ? '#1E293B' : '#E2E8F0' },
            ]}
          >
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(238, 104, 0, 0.12)' }]}>
                <RefreshCw size={20} color={colors.orange} />
              </View>
              <View style={styles.headerTextGroup}>
                <Text
                  style={[
                    styles.modalTitle,
                    { color: isDark ? '#F1F5F9' : '#0F172A' },
                  ]}
                >
                  Renew Insurance Policy
                </Text>
                <Text
                  style={[
                    styles.modalSubtitle,
                    { color: isDark ? '#94A3B8' : '#64748B' },
                  ]}
                >
                  {record.customer_name} • {record.model_variant || 'Vehicle'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.closeBtn}
            >
              <X size={20} color={isDark ? '#94A3B8' : '#64748B'} />
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.scrollBody}
            contentContainerStyle={[
              styles.scrollContent,
              keyboardVisible ? { paddingBottom: 60 } : undefined,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Current Policy Particulars (Card) */}
            <View
              style={[
                styles.snapshotCard,
                {
                  backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.snapshotRow}>
                <Text
                  style={[
                    styles.snapshotItem,
                    { color: isDark ? '#CBD5E1' : '#334155' },
                  ]}
                >
                  <Text style={styles.snapshotLabel}>Customer: </Text>
                  {record.customer_name}
                </Text>
                <Text
                  style={[
                    styles.snapshotItem,
                    { color: isDark ? '#CBD5E1' : '#334155' },
                  ]}
                >
                  <Text style={styles.snapshotLabel}>Vehicle: </Text>
                  {record.model_variant || '—'}
                </Text>
              </View>
              <View style={[styles.snapshotRow, { marginTop: 6 }]}>
                <Text
                  style={[
                    styles.snapshotItem,
                    { color: isDark ? '#CBD5E1' : '#334155' },
                  ]}
                >
                  <Text style={styles.snapshotLabel}>Current Policy #: </Text>
                  {record.policy_number || '—'}
                </Text>
                <Text
                  style={[
                    styles.snapshotItem,
                    { color: isDark ? '#CBD5E1' : '#334155' },
                  ]}
                >
                  <Text style={styles.snapshotLabel}>Expiry: </Text>
                  {toDisplayDate(record.policy_expiry_date || record.insurance_expire_date)}
                </Text>
              </View>
            </View>

            {/* Insurance Provider / Company */}
            <View
              style={styles.formGroup}
              onLayout={(e) => {
                fieldYRef.current.company = e.nativeEvent.layout.y;
              }}
            >
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Insurance Provider / Company <Text style={styles.required}>*</Text>
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: getFieldBorderColor(fieldErrors.company),
                  },
                ]}
                onPress={() => setShowCompanyPicker(true)}
              >
                <Text
                  style={[
                    styles.selectValue,
                    { color: company ? (isDark ? '#F1F5F9' : '#0F172A') : '#94A3B8' },
                  ]}
                  numberOfLines={1}
                >
                  {company || 'Select Insurance Company'}
                </Text>
                <ChevronDown size={18} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
              <FieldValidationTip message={fieldErrors.company} />
            </View>

            {/* New Policy Number */}
            <View
              style={styles.formGroup}
              onLayout={(e) => {
                fieldYRef.current.policyNumber = e.nativeEvent.layout.y;
              }}
            >
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                New Policy Number <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: getFieldBorderColor(fieldErrors.policyNumber),
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="e.g. POL-2027-123456"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={policyNumber}
                onChangeText={(val) => {
                  setPolicyNumber(val);
                  clearFieldError('policyNumber');
                }}
              />
              <FieldValidationTip message={fieldErrors.policyNumber} />
            </View>

            {/* Vehicle Number / Reg No */}
            <View style={styles.formGroup}>
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Vehicle Number / Reg No
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="e.g. GJ-01-AB-1234 or Reg/Chassis No"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={vehicleNumber}
                onChangeText={setVehicleNumber}
              />
            </View>

            {/* Insurance Plan / Type */}
            <View style={styles.formGroup}>
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Coverage Type
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                  },
                ]}
                onPress={() => setShowTypePicker(true)}
              >
                <Text
                  style={[
                    styles.selectValue,
                    { color: isDark ? '#F1F5F9' : '#0F172A' },
                  ]}
                >
                  {insuranceType}
                </Text>
                <ChevronDown size={18} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            {/* Dates: New Start & New Expiry */}
            <View
              style={styles.twoColRow}
              onLayout={(e) => {
                fieldYRef.current.datesRow = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.col}>
                <Text
                  style={[
                    styles.formLabel,
                    { color: isDark ? '#E2E8F0' : '#1E293B' },
                  ]}
                >
                  New Start Date <Text style={styles.required}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.dateBtn,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                      borderColor: getFieldBorderColor(fieldErrors.startDate),
                    },
                  ]}
                  onPress={() => setShowStartDatePicker(true)}
                >
                  <Text
                    style={[
                      styles.dateText,
                      { color: isDark ? '#F1F5F9' : '#0F172A' },
                    ]}
                  >
                    {startDate}
                  </Text>
                  <Calendar size={16} color={isDark ? '#94A3B8' : '#64748B'} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.startDate} />
              </View>

              <View style={styles.col}>
                <Text
                  style={[
                    styles.formLabel,
                    { color: isDark ? '#E2E8F0' : '#1E293B' },
                  ]}
                >
                  New Expiry Date <Text style={styles.required}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.dateBtn,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                      borderColor: getFieldBorderColor(fieldErrors.expiryDate),
                    },
                  ]}
                  onPress={() => setShowExpiryDatePicker(true)}
                >
                  <Text
                    style={[
                      styles.dateText,
                      { color: isDark ? '#F1F5F9' : '#0F172A' },
                    ]}
                  >
                    {expiryDate}
                  </Text>
                  <Calendar size={16} color={isDark ? '#94A3B8' : '#64748B'} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.expiryDate} />
              </View>
            </View>

            {/* Renewal Premium (₹) */}
            <View style={styles.formGroup}>
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Renewal Premium (₹)
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="e.g. 29500"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                keyboardType="numeric"
                value={premiumAmount}
                onChangeText={setPremiumAmount}
              />
            </View>

            {/* Reminder Days */}
            <View style={styles.formGroup}>
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Reminder Notification (Days Before)
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                  },
                ]}
                onPress={() => setShowReminderPicker(true)}
              >
                <Text
                  style={[
                    styles.selectValue,
                    { color: isDark ? '#F1F5F9' : '#0F172A' },
                  ]}
                >
                  {REMINDER_DAYS_OPTIONS.find((r) => r.value === reminderDays)?.label ||
                    '15 Days Before (Default)'}
                </Text>
                <ChevronDown size={18} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            {/* Notes */}
            <View style={styles.formGroup}>
              <Text
                style={[
                  styles.formLabel,
                  { color: isDark ? '#E2E8F0' : '#1E293B' },
                ]}
              >
                Renewal Notes / Remarks
              </Text>
              <TextInput
                style={[
                  styles.textArea,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="Add renewal notes..."
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                value={notes}
                onChangeText={setNotes}
              />
            </View>
          </ScrollView>

          {/* Action Buttons */}
          {submitError ? (
            <View style={{ paddingHorizontal: 18, paddingTop: 8 }}>
              <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600' }}>
                {submitError}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.modalFooter,
              { borderTopColor: isDark ? '#1E293B' : '#E2E8F0' },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  borderColor: isDark ? '#475569' : '#CBD5E1',
                  backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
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
                { backgroundColor: colors.primary, opacity: isSubmitting ? 0.8 : 1 },
              ]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={18} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.submitBtnText}>Confirm Policy Renewal</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Start Date Picker */}
      <DatePickerModal
        visible={showStartDatePicker}
        title="New Policy Start Date"
        initialDate={toIsoDate(startDate)}
        allowPast={true}
        allowFuture={true}
        onClose={() => setShowStartDatePicker(false)}
        onSelectDate={(d) => {
          handleStartDateChange(d);
          setShowStartDatePicker(false);
        }}
      />

      {/* Expiry Date Picker */}
      <DatePickerModal
        visible={showExpiryDatePicker}
        title="New Policy Expiry Date"
        initialDate={toIsoDate(expiryDate)}
        allowPast={true}
        allowFuture={true}
        onClose={() => setShowExpiryDatePicker(false)}
        onSelectDate={(d) => {
          setExpiryDate(toDisplayDate(d));
          clearFieldError('expiryDate');
          setShowExpiryDatePicker(false);
        }}
      />

      {/* Provider Selector Modal */}
      <Modal
        visible={showCompanyPicker}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowCompanyPicker(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.pickerOverlay}
        >
          <TouchableOpacity
            style={styles.overlayBackdrop}
            activeOpacity={1}
            onPress={() => {
              Keyboard.dismiss();
              setShowCompanyPicker(false);
            }}
          />
          <View
            style={[
              styles.pickerContainer,
              { backgroundColor: isDark ? '#1E293B' : '#FFFFFF' },
              Platform.OS === 'android' && keyboardVisible && {
                marginBottom: Math.max(keyboardHeight, 20),
              },
            ]}
          >
            <View style={styles.pickerHeader}>
              <Text
                style={[
                  styles.pickerTitle,
                  { color: isDark ? '#F1F5F9' : '#0F172A' },
                ]}
              >
                Select Insurance Provider
              </Text>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setShowCompanyPicker(false);
                }}
              >
                <X size={20} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.companySearchRow,
                {
                  backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                  borderColor: isDark ? '#334155' : '#CBD5E1',
                },
              ]}
            >
              <Search size={15} color={isDark ? '#94A3B8' : '#64748B'} />
              <TextInput
                style={[
                  styles.companySearchInput,
                  { color: isDark ? '#F1F5F9' : '#0F172A' },
                ]}
                placeholder="Search or enter company..."
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={companySearch}
                onChangeText={setCompanySearch}
              />
              {companySearch ? (
                <TouchableOpacity onPress={() => setCompanySearch('')}>
                  <X size={15} color={isDark ? '#94A3B8' : '#64748B'} />
                </TouchableOpacity>
              ) : null}
            </View>

            <ScrollView style={{ maxHeight: 340 }}>
              {companyList.filter((item) =>
                !companySearch.trim() ||
                item.toLowerCase().includes(companySearch.trim().toLowerCase())
              ).length === 0 ? (
                <View style={{ paddingVertical: 20, paddingHorizontal: 18, alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: isDark ? '#94A3B8' : '#64748B', textAlign: 'center' }}>
                    No insurance companies found in Company Master.
                  </Text>
                </View>
              ) : null}

              {companyList
                .filter((item) =>
                  !companySearch.trim() ||
                  item.toLowerCase().includes(companySearch.trim().toLowerCase())
                )
                .map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.pickerItem,
                      company === item && {
                        backgroundColor: isDark
                          ? 'rgba(88, 99, 42, 0.2)'
                          : '#EFF3DF',
                      },
                    ]}
                    onPress={() => {
                      setCompany(item);
                      clearFieldError('company');
                      setShowCompanyPicker(false);
                      setCompanySearch('');
                    }}
                  >
                    <Text
                      style={[
                        styles.pickerItemText,
                        { color: isDark ? '#F1F5F9' : '#0F172A' },
                        company === item && {
                          color: colors.primary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {item}
                    </Text>
                    {company === item && (
                      <Check size={18} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                ))}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Type Selector Modal */}
      <Modal
        visible={showTypePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTypePicker(false)}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setShowTypePicker(false)}
        >
          <View
            style={[
              styles.pickerContainer,
              { backgroundColor: isDark ? '#1E293B' : '#FFFFFF' },
            ]}
          >
            <View style={styles.pickerHeader}>
              <Text
                style={[
                  styles.pickerTitle,
                  { color: isDark ? '#F1F5F9' : '#0F172A' },
                ]}
              >
                Select Coverage Type
              </Text>
              <TouchableOpacity onPress={() => setShowTypePicker(false)}>
                <X size={20} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 260 }}>
              {INSURANCE_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.pickerItem,
                    insuranceType === t && {
                      backgroundColor: isDark ? 'rgba(88, 99, 42, 0.2)' : '#EFF3DF',
                    },
                  ]}
                  onPress={() => {
                    setInsuranceType(t);
                    setShowTypePicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      { color: isDark ? '#F1F5F9' : '#0F172A' },
                      insuranceType === t && { color: colors.primary, fontWeight: '700' },
                    ]}
                  >
                    {t}
                  </Text>
                  {insuranceType === t && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Reminder Days Picker */}
      <Modal
        visible={showReminderPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowReminderPicker(false)}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setShowReminderPicker(false)}
        >
          <View
            style={[
              styles.pickerContainer,
              { backgroundColor: isDark ? '#1E293B' : '#FFFFFF' },
            ]}
          >
            <View style={styles.pickerHeader}>
              <Text
                style={[
                  styles.pickerTitle,
                  { color: isDark ? '#F1F5F9' : '#0F172A' },
                ]}
              >
                Reminder Notification Window
              </Text>
              <TouchableOpacity onPress={() => setShowReminderPicker(false)}>
                <X size={20} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 240 }}>
              {REMINDER_DAYS_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.pickerItem,
                    reminderDays === opt.value && {
                      backgroundColor: isDark ? 'rgba(88, 99, 42, 0.2)' : '#EFF3DF',
                    },
                  ]}
                  onPress={() => {
                    setReminderDays(opt.value);
                    setShowReminderPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      { color: isDark ? '#F1F5F9' : '#0F172A' },
                      reminderDays === opt.value && { color: colors.primary, fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {reminderDays === opt.value && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    width: '100%',
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerTextGroup: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  scrollBody: {
    flexGrow: 1,
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  snapshotCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  snapshotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  snapshotItem: {
    fontSize: 12,
  },
  snapshotLabel: {
    fontWeight: '700',
  },
  formGroup: {
    marginBottom: 13,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 13,
  },
  col: {
    flex: 1,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  required: {
    color: '#DC2626',
    fontWeight: '700',
  },
  selectInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  selectValue: {
    fontSize: 14,
    flex: 1,
  },
  textInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  dateText: {
    fontSize: 14,
  },
  textArea: {
    minHeight: 76,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 8,
    justifyContent: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  pickerContainer: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 14,
    paddingBottom: 28,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  companySearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 6,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  companySearchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  pickerItemText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
