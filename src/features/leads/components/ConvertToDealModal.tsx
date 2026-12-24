import React, { useEffect, useState, useMemo, useRef } from 'react';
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
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Award,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Percent,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../../core/theme/ThemeContext';
import { AppRole, normalizeAppRole } from '../../../core/utils/roleUtils';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  extractApiErrorMessage,
  formatAccessoriesDisplay,
  getLoggedInUserReceivedBy,
  hasAccessoriesValue,
  normalizeAccessoriesDiscount,
  parseAccessoriesNumeric,
} from '../../../core/utils/followUpOptions';
import { showErrorToast } from '../../../core/utils/toast';
import { DropdownField, FieldValidationTip, StartAlignedInput } from '../../../shared';
import { CustomerLead } from '../types';
import { ConvertLeadDealPayload } from '../../deals/dealService';
import { quotationApi } from '../../quotations/quotationService';
import { userApi } from '../../masters/masterService';
import {
  INSURANCE_TYPES,
  REMINDER_DAYS_OPTIONS as INS_REMINDER_OPTIONS,
  insuranceService,
} from '../../insurance/insuranceService';
import { appStorage } from '../../../core/storage/storage';
import {
  EMPTY_PRICE_BREAKDOWN,
  fetchVariantRtoRates,
  parseQuotationItemsToBreakdown,
  PRICE_BREAKDOWN_FIELDS,
  PriceBreakdown,
  sumPriceBreakdown,
} from '../../../core/utils/priceBreakdown';
import { DatePickerModal } from './DatePickerModal';

// Indian Number to Words Helper
export function numberToWordsIndian(numVal: string | number): string {
  const n = parseInt(String(numVal).replace(/,/g, ''), 10);
  if (isNaN(n) || n === 0) return 'Zero Rupees Only';
  if (n < 0) return '';

  const single = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertTwo = (val: number): string => {
    if (val < 20) return single[val];
    return `${tens[Math.floor(val / 10)]} ${single[val % 10]}`.trim();
  };

  const convertThree = (val: number): string => {
    const h = Math.floor(val / 100);
    const rem = val % 100;
    let res = '';
    if (h > 0) res += `${single[h]} Hundred `;
    if (rem > 0) res += convertTwo(rem);
    return res.trim();
  };

  let num = n;
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const remainder = num;

  let words = '';
  if (crore > 0) words += `${convertTwo(crore)} Crore `;
  if (lakh > 0) words += `${convertTwo(lakh)} Lakh `;
  if (thousand > 0) words += `${convertTwo(thousand)} Thousand `;
  if (remainder > 0) words += `${convertThree(remainder)} `;

  return `${words.trim()} Rupees Only`;
}

export function formatIndianCurrency(val: string | number): string {
  const num = parseInt(String(val).replace(/,/g, ''), 10);
  if (isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
}

export const PAYMENT_TYPES = ['Booking Amount', 'Down Payment', 'Part Payment'] as const;
export const PAYMENT_MODES = ['UPI / QR Code', 'NEFT / RTGS', 'Cash', 'Cheque'] as const;
export const TOP_INSURERS = ['HDFC ERGO', 'ICICI Lombard', 'Tata AIG', 'SBI General', 'Bajaj Allianz', 'New India Assurance'];

interface ConvertToDealModalProps {
  visible: boolean;
  lead: CustomerLead | null;
  onClose: () => void;
  onSubmit: (dealData: ConvertLeadDealPayload) => Promise<void>;
  onCreateQuotation?: (lead: CustomerLead) => void;
}

export const ConvertToDealModal: React.FC<ConvertToDealModalProps> = ({
  visible,
  lead,
  onClose,
  onSubmit,
  onCreateQuotation,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  // Keyboard avoidance tracking
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const sectionYRef = useRef<{ pricing?: number; vehicle?: number; payment?: number }>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actorRole, setActorRole] = useState<AppRole>('Super Admin');

  useEffect(() => {
    if (!visible) return;
    appStorage.getUserProfile().then((profile) => {
      if (profile?.role) {
        setActorRole(normalizeAppRole(profile.role));
      }
    });
  }, [visible]);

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

  const getInputBorderColor = (hasError?: string) =>
    hasError ? '#EA580C' : isDark ? '#1E293B' : '#CBD5E1';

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

  // Quotation Linking
  const [quotations, setQuotations] = useState<any[]>([]);
  const [selectedQuotationId, setSelectedQuotationId] = useState<number | null>(null);
  const [isLoadingQuotations, setIsLoadingQuotations] = useState(false);
  const [superAdmins, setSuperAdmins] = useState<any[]>([]);

  useEffect(() => {
    if (visible) {
      userApi.getSuperAdmins().then(setSuperAdmins).catch(() => setSuperAdmins([]));
    }
  }, [visible]);

  // Section 1: Deal Pricing & 3-Field Discount Breakdown (aligned with csd-front 90640f4)
  const [totalAmount, setTotalAmount] = useState('');
  const [priceBreakdown, setPriceBreakdown] = useState<PriceBreakdown>(EMPTY_PRICE_BREAKDOWN);
  const [rtoType, setRtoType] = useState<'gujarat_rto' | 'bh_rto' | 'crtm'>('gujarat_rto');
  const [variantRtoRates, setVariantRtoRates] = useState<{
    gujarat_rto: number;
    bh_rto: number;
    crtm: number;
  } | null>(null);
  const [cashDiscount, setCashDiscount] = useState('0');
  const [accessoriesDiscount, setAccessoriesDiscount] = useState('0');
  const [otherDiscount, setOtherDiscount] = useState('0');
  const [hasInsurance, setHasInsurance] = useState<'No' | 'Yes'>('Yes');

  // Section 2: Vehicle Specification & Delivery
  const [vehicleColor, setVehicleColor] = useState('');
  const [vinChassis, setVinChassis] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);

  // Section 3: Initial Payment (Booking Amount)
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [paymentType, setPaymentType] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState('');
  const [bankName, setBankName] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Insurance Sub-Modal States
  const [insuranceModalVisible, setInsuranceModalVisible] = useState(false);
  const [companyOptions, setCompanyOptions] = useState<string[]>(TOP_INSURERS);
  const [insCompany, setInsCompany] = useState('');
  const [insPolicyNumber, setInsPolicyNumber] = useState('');
  const [insType, setInsType] = useState<string>(INSURANCE_TYPES[0]);
  const [insPremium, setInsPremium] = useState('');
  const [insVehicleNumber, setInsVehicleNumber] = useState('');
  const [insStartDate, setInsStartDate] = useState('');
  const [insExpiryDate, setInsExpiryDate] = useState('');
  const [insReminderDays, setInsReminderDays] = useState<string>(INS_REMINDER_OPTIONS[0].label);
  const [insNotes, setInsNotes] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'insStart' | 'insExpiry' | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Calculated Remaining Balance & Discount Breakdown
  const toNonNegInt = (val: string) => {
    const n = parseInt(String(val || '0').replace(/,/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const totalNum = toNonNegInt(totalAmount);
  const cashNum = toNonNegInt(cashDiscount);
  const accRaw = normalizeAccessoriesDiscount(accessoriesDiscount);
  const accNum = parseAccessoriesNumeric(accRaw);
  const hasAccDiscount = hasAccessoriesValue(accRaw);
  const otherNum = toNonNegInt(otherDiscount);
  const discountNum = cashNum + accNum + otherNum;
  const netPayable = Math.max(0, totalNum - discountNum);
  const advanceNum = toNonNegInt(advanceAmount);
  const pendingBalance = Math.max(0, netPayable - advanceNum);

  // Auto-calculated First Renewal Reminder Date
  const firstRenewalReminderDate = useMemo(() => {
    if (!insExpiryDate) return 'Auto calculated from expiry date';
    const expiry = new Date(insExpiryDate);
    if (isNaN(expiry.getTime())) return 'Auto calculated from expiry date';

    const days = insReminderDays.includes('15')
      ? 15
      : insReminderDays.includes('30')
        ? 30
        : insReminderDays.includes('45')
          ? 45
          : 60;

    const reminder = new Date(expiry.getTime() - days * 86400000);
    return reminder.toISOString().split('T')[0];
  }, [insExpiryDate, insReminderDays]);

  // Load Lead data and Quotations on mount
  useEffect(() => {
    if (visible && lead) {
      // Default delivery date: Today + 15 days
      const d = new Date(Date.now() + 15 * 86400000);
      setDeliveryDate(d.toISOString().split('T')[0]);

      // Defaults (blank total & 0 discounts per csd-front 90640f4)
      setTotalAmount('');
      setCashDiscount('0');
      setAccessoriesDiscount('0');
      setOtherDiscount('0');

      setSelectedQuotationId(null);
      setVehicleColor('');
      setVinChassis('');
      setHasInsurance('Yes');
      setAdvanceAmount('');
      setPaymentType('');
      setPaymentMode('');
      setTransactionRef('');
      setBankName('');
      getLoggedInUserReceivedBy()
        .then((formatted) => {
          setReceivedBy(formatted || lead.assigned_user_name || '');
        })
        .catch(() => {
          setReceivedBy(lead.assigned_user_name || '');
        });
      setPaymentNotes('');

      // Initial insurance default dates
      const todayStr = new Date().toISOString().split('T')[0];
      const expiryStr = new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0];
      setInsStartDate(todayStr);
      setInsExpiryDate(expiryStr);
      setInsCompany('');
      setInsPolicyNumber('');
      setInsType(INSURANCE_TYPES[0]);
      setInsVehicleNumber('');
      setInsReminderDays(INS_REMINDER_OPTIONS[0].label);
      setInsNotes('');
      setFieldErrors({});
      setSubmitError(null);

      // Load active insurance companies for dropdown
      insuranceService
        .getCompanies()
        .then((names: string[]) => {
          if (names && names.length > 0) {
            setCompanyOptions(names);
          }
        })
        .catch(() => {});

      // Fetch quotations (do not auto-select, keep blank until user taps quotation)
      setPriceBreakdown(EMPTY_PRICE_BREAKDOWN);
      setRtoType('gujarat_rto');
      setVariantRtoRates(null);
      fetchVariantRtoRates({
        variantId: (lead as any).variant_id,
        modelVariant: lead.model_variant,
      }).then((rates) => {
        if (rates) setVariantRtoRates(rates);
      });

      setIsLoadingQuotations(true);
      quotationApi
        .getAll({ lead_id: lead.id })
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res?.data || [];
          setQuotations(list);
          setSelectedQuotationId(null);
        })
        .catch(() => {
          setQuotations([]);
          setSelectedQuotationId(null);
        })
        .finally(() => {
          setIsLoadingQuotations(false);
        });
    }
  }, [visible, lead]);

  const handleSelectQuotation = (q: any) => {
    triggerHaptic('selection');
    setSelectedQuotationId(q.id);
    const parsed = parseQuotationItemsToBreakdown(q);
    setPriceBreakdown(parsed);
    if (variantRtoRates) {
      const currentRto = Number(parsed.rto || 0);
      if (currentRto === variantRtoRates.bh_rto && variantRtoRates.bh_rto > 0) setRtoType('bh_rto');
      else if (currentRto === variantRtoRates.crtm && variantRtoRates.crtm > 0) setRtoType('crtm');
      else setRtoType('gujarat_rto');
    }
    const breakdownTotal = sumPriceBreakdown(parsed);
    const grand =
      breakdownTotal > 0
        ? breakdownTotal
        : q.final_on_road_price ||
          q.grand_total ||
          q.total_amount ||
          q.total ||
          q.subtotal;
    if (grand) {
      setTotalAmount(String(grand));
      clearFieldError('quotation', 'totalAmount', 'discount', 'advanceAmount');
    }
  };

  const handleClearQuotation = () => {
    triggerHaptic('selection');
    setSelectedQuotationId(null);
    setPriceBreakdown(EMPTY_PRICE_BREAKDOWN);
    setTotalAmount('');
    clearFieldError('totalAmount', 'discount', 'advanceAmount');
  };

  const handleRtoTypeChange = (nextType: 'gujarat_rto' | 'bh_rto' | 'crtm') => {
    triggerHaptic('selection');
    setRtoType(nextType);
    if (variantRtoRates && variantRtoRates[nextType] !== undefined) {
      const nextVal = Math.max(0, Number(variantRtoRates[nextType]) || 0);
      setPriceBreakdown((prev) => {
        const updated = { ...prev, rto: nextVal };
        const sum = sumPriceBreakdown(updated);
        if (sum > 0) setTotalAmount(String(sum));
        return updated;
      });
    }
  };

  const handleBreakdownChange = (key: keyof PriceBreakdown, rawVal: string) => {
    const num = Math.max(0, Number(rawVal.replace(/[^0-9.]/g, '')) || 0);
    setPriceBreakdown((prev) => {
      const updated = { ...prev, [key]: num };
      const sum = sumPriceBreakdown(updated);
      if (sum > 0) setTotalAmount(String(sum));
      return updated;
    });
    clearFieldError('totalAmount', 'discount', 'advanceAmount');
  };

  const validateBeforeConversion = (): boolean => {
    if (!lead) return false;
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};

    if (!selectedQuotationId) {
      nextErrors.quotation = 'Please select a quotation before converting this lead to a deal.';
    }

    if (!totalAmount.trim()) {
      nextErrors.totalAmount = 'Please fill in this field.';
    } else if (totalNum <= 0) {
      nextErrors.totalAmount = 'Enter a valid Total Deal Amount.';
    }

    if (totalNum > 0 && discountNum > totalNum) {
      nextErrors.discount = 'Total discount cannot exceed Total Deal Amount.';
    }

    if (!vehicleColor.trim()) {
      nextErrors.vehicleColor = 'Please fill in this field.';
    }

    if (!deliveryDate.trim()) {
      nextErrors.deliveryDate = 'Please select expected delivery date.';
    }

    if (!advanceAmount.trim()) {
      nextErrors.advanceAmount = 'Please fill in this field.';
    } else if (advanceNum <= 0) {
      nextErrors.advanceAmount = 'Enter a valid advance payment amount.';
    } else if (totalNum > 0 && discountNum <= totalNum && advanceNum > netPayable) {
      nextErrors.advanceAmount = 'Advance amount cannot exceed net payable amount.';
    }

    if (!paymentType.trim()) {
      nextErrors.paymentType = 'Please select payment type.';
    }

    if (!paymentMode.trim()) {
      nextErrors.paymentMode = 'Please select payment mode.';
    }

    if (paymentMode && mapPaymentMode(paymentMode) === 'cash' && !receivedBy.trim()) {
      nextErrors.receivedBy = 'Please fill in this field.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerHaptic('notificationWarning');
      if (nextErrors.quotation) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else if (nextErrors.totalAmount || nextErrors.discount) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, (sectionYRef.current.pricing ?? 0) - 8),
          animated: true,
        });
      } else if (nextErrors.vehicleColor || nextErrors.deliveryDate) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, (sectionYRef.current.vehicle ?? 280) - 8),
          animated: true,
        });
      } else {
        scrollRef.current?.scrollTo({
          y: Math.max(0, (sectionYRef.current.payment ?? 520) - 8),
          animated: true,
        });
      }
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const mapPaymentMode = (modeLabel: string): string => {
    const lower = modeLabel.toLowerCase();
    if (lower.includes('cash')) return 'cash';
    if (lower.includes('upi')) return 'upi';
    if (lower.includes('cheque')) return 'cheque';
    return 'neft_rtgs';
  };

  // Convert deal final execution
  const executeConversion = async (insuranceDetails?: any) => {
    if (!lead || !validateBeforeConversion()) return;

    try {
      setIsSubmitting(true);
      const normalizedMode = mapPaymentMode(paymentMode);
      const payload: ConvertLeadDealPayload = {
        lead_id: lead.id,
        quotation_id: selectedQuotationId || undefined,
        total_amount: totalNum,
        price_breakdown: priceBreakdown,
        cash_discount: cashNum,
        accessories_discount: accRaw,
        other_discount: otherNum,
        discount_amount: discountNum,
        color: vehicleColor.trim(),
        vin_chassis_number: vinChassis.trim() || undefined,
        expected_delivery_date: deliveryDate,
        has_insurance: hasInsurance,
        initial_payment: {
          amount: advanceNum,
          payment_type:
            paymentType.toLowerCase().includes('booking') ||
              paymentType.toLowerCase().includes('token')
              ? 'token_advance'
              : paymentType.toLowerCase().replace(/\s+/g, '_'),
          payment_mode: normalizedMode,
          transaction_reference: normalizedMode === 'cash' ? undefined : transactionRef,
          bank_name: normalizedMode === 'cash' ? undefined : bankName,
          received_by: normalizedMode === 'cash' ? receivedBy.trim() : '',
          notes: paymentNotes,
        },
        advance_amount: advanceNum,
        balance_amount: pendingBalance,
        deal_title: `DEAL-${lead.id}-${(lead.name || 'CUSTOMER').replace(/\s+/g, '').toUpperCase()}`,
        deal_stage: 'Booked',
        notes: `Converted to booking${normalizedMode === 'cash' && receivedBy.trim() ? ` by ${receivedBy.trim()}` : ''}. Booking Amount: ₹${advanceNum}`,
      };

      if (hasInsurance === 'Yes' && insuranceDetails) {
        payload.insurance = insuranceDetails;
      }

      await onSubmit(payload);
      setInsuranceModalVisible(false);
      onClose();
    } catch (err: any) {
      const apiMsg = extractApiErrorMessage(err, 'Failed to convert lead to booking.');
      setSubmitError(apiMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrimaryConfirm = () => {
    triggerHaptic('impactMedium');
    if (!validateBeforeConversion()) return;
    // Insurance is always included on deal conversion; proceed directly to Insurance Policy popup
    setInsuranceModalVisible(true);
  };

  const handleInsuranceModalSubmit = () => {
    triggerHaptic('impactMedium');
    const insuranceData = {
      company: insCompany.trim() || undefined,
      policy_number: insPolicyNumber.trim() || undefined,
      insurance_type: insType,
      premium_amount: parseFloat(insPremium.replace(/,/g, '')) || undefined,
      vehicle_registration_number: insVehicleNumber.trim().toUpperCase() || undefined,
      start_date: insStartDate || undefined,
      expiry_date: insExpiryDate || undefined,
      renewal_reminder_days: insReminderDays,
      first_renewal_reminder_date: firstRenewalReminderDate,
      notes: insNotes.trim() || undefined,
    };
    executeConversion(insuranceData);
  };

  if (!visible || !lead) return null;

  const brandName = lead.brand_name || 'Hyundai';
  const modelVariant =
    lead.model_variant || `${lead.model_name || 'Venue'} ${lead.variant_name || 'SX'}`.trim();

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

          {/* Modal Header */}
          <View
            style={[
              styles.sheetHeader,
              { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Award size={18} color="#16A34A" strokeWidth={2.5} />
                <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                  Convert Lead to Booking
                </Text>
              </View>
              <Text style={[styles.headerSub, { color: colors.textSecondary }]}>
                Lock vehicle booking, generate contract & record booking amount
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
            ref={scrollRef}
            style={styles.formScroll}
            contentContainerStyle={[
              styles.formContent,
              keyboardVisible ? { paddingBottom: 60 } : undefined,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Prospect Summary Card */}
            <View
              style={[
                styles.prospectSummaryCard,
                {
                  backgroundColor: isDark ? '#101726' : '#F8FAFC',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.prospectMetaRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaHeaderTitle, { color: colors.textSecondary }]}>
                    CUSTOMER PROSPECT
                  </Text>
                  <Text style={[styles.prospectName, { color: colors.textPrimary }]}>
                    {lead.name}
                  </Text>
                  <Text style={[styles.prospectPhone, { color: colors.textSecondary }]}>
                    {lead.phone} • {lead.home_town || lead.city || 'Surendranagar'}
                  </Text>
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.metaHeaderTitle, { color: colors.textSecondary }]}>
                    VEHICLE MODEL
                  </Text>
                  <Text style={[styles.prospectVehicle, { color: colors.primary }]}>
                    {modelVariant}
                  </Text>
                  <Text style={[styles.prospectBrand, { color: colors.textSecondary }]}>
                    {brandName}
                  </Text>
                </View>
              </View>
            </View>

            {/* Quotation Selector Section */}
            {quotations.length > 0 ? (
              <View style={styles.quotationSection}>
                <View style={styles.quotationSectionHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                    SELECT QUOTATION TO LINK ({quotations.length}) <Text style={styles.reqStar}>*</Text>
                  </Text>
                  {selectedQuotationId && (
                    <TouchableOpacity onPress={handleClearQuotation}>
                      <Text style={[styles.clearText, { color: colors.primary }]}>
                        Clear Selection
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.qChipsScroll}>
                  {quotations.map((q) => {
                    const isSel = selectedQuotationId === q.id;
                    return (
                      <TouchableOpacity
                        key={q.id}
                        style={[
                          styles.quotationCard,
                          {
                            backgroundColor: isSel
                              ? isDark
                                ? 'rgba(59, 130, 246, 0.15)'
                                : '#EFF6FF'
                              : isDark
                                ? '#101726'
                                : '#FFFFFF',
                            borderColor: isSel ? '#3B82F6' : isDark ? '#1E293B' : '#CBD5E1',
                          },
                        ]}
                        onPress={() => handleSelectQuotation(q)}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <Text style={[styles.qCardNumber, { color: isSel ? '#3B82F6' : colors.textPrimary }]}>
                            #{q.quotation_number || q.id}
                          </Text>
                          {isSel && <Check size={12} color="#3B82F6" strokeWidth={3} />}
                        </View>
                        <Text style={[styles.qCardAmount, { color: colors.primary }]}>
                          ₹{Number(q.final_on_road_price || q.grand_total || q.total_amount || q.total || 0).toLocaleString('en-IN')}
                        </Text>
                        <Text style={[styles.qCardDate, { color: colors.textSecondary }]}>
                          {q.created_at ? q.created_at.split('T')[0] : 'Recent'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <FieldValidationTip message={fieldErrors.quotation} />
              </View>
            ) : !isLoadingQuotations ? (
              <View style={{ marginBottom: 14 }}>
                <View
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : '#FFFBEB',
                    borderColor: fieldErrors.quotation
                      ? '#EA580C'
                      : isDark
                      ? 'rgba(245, 158, 11, 0.35)'
                      : '#F59E0B',
                    gap: 8,
                  }}
                >
                  <Text style={{ fontSize: 12.5, color: isDark ? '#FDE68A' : '#92400E', lineHeight: 18 }}>
                    <Text style={{ fontWeight: '800' }}>Quotation Required: </Text>
                    No quotation found for {lead?.name || 'this lead'}. Please create a quotation first before converting this lead to a deal.
                  </Text>
                  {lead && (
                    <TouchableOpacity
                      style={{
                        alignSelf: 'flex-start',
                        backgroundColor: '#2563EB',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                      }}
                      onPress={() => {
                        onClose();
                        if (onCreateQuotation) {
                          onCreateQuotation(lead);
                        } else {
                          const routeNames = navigation.getState?.()?.routeNames || [];
                          if (routeNames.includes('send-quotation')) {
                            navigation.navigate('send-quotation', { leadId: lead.id });
                          } else {
                            navigation.navigate('MainDrawer', {
                              screen: 'send-quotation',
                              params: { leadId: lead.id },
                            });
                          }
                        }
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                        + Create Quotation
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <FieldValidationTip message={fieldErrors.quotation} />
              </View>
            ) : null}

            {/* 1. Deal Pricing & Discount */}
            <View
              onLayout={(e) => {
                sectionYRef.current.pricing = e.nativeEvent.layout.y;
              }}
              style={[
                styles.formSectionCard,
                {
                  backgroundColor: isDark ? '#101726' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.sectionTitleRow}>
                <View style={[styles.sectionIndicator, { backgroundColor: colors.primary }]} />
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  1. Deal Pricing & Discount
                </Text>
              </View>

              {/* Vehicle Price Breakup (9-Head Editable) */}
              <View
                style={{
                  padding: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  backgroundColor: isDark ? '#0B1120' : '#F8FAFC',
                  marginBottom: 12,
                }}
              >
                <Text style={[styles.fieldLabel, { color: colors.textPrimary, marginBottom: 6 }]}>
                  VEHICLE PRICE BREAKUP (EDITABLE)
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                  {([
                    { key: 'gujarat_rto', label: 'Gujarat RTO' },
                    { key: 'bh_rto', label: 'BH RTO' },
                    { key: 'crtm', label: 'CRTM' },
                  ] as const).map((rt) => {
                    const active = rtoType === rt.key;
                    const rate = variantRtoRates ? variantRtoRates[rt.key] : undefined;
                    return (
                      <TouchableOpacity
                        key={rt.key}
                        onPress={() => handleRtoTypeChange(rt.key)}
                        style={{
                          flex: 1,
                          paddingVertical: 6,
                          paddingHorizontal: 6,
                          borderRadius: 8,
                          borderWidth: 1,
                          alignItems: 'center',
                          backgroundColor: active ? colors.primary : isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: active ? colors.primary : isDark ? '#334155' : '#CBD5E1',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '700',
                            color: active ? '#FFFFFF' : colors.textPrimary,
                          }}
                        >
                          {rt.label}
                        </Text>
                        {rate !== undefined && rate > 0 && (
                          <Text
                            style={{
                              fontSize: 9.5,
                              fontWeight: '600',
                              color: active ? '#E0E7FF' : colors.textSecondary,
                            }}
                          >
                            ₹{rate.toLocaleString('en-IN')}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {PRICE_BREAKDOWN_FIELDS.map(({ key, label }) => (
                    <View key={key} style={{ width: '48%' }}>
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '700',
                          color: colors.textSecondary,
                          marginBottom: 3,
                        }}
                      >
                        {label}
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#334155' : '#CBD5E1',
                            color: colors.textPrimary,
                            paddingVertical: 6,
                            fontSize: 12.5,
                          },
                        ]}
                        keyboardType="numeric"
                        value={String(priceBreakdown[key] ?? 0)}
                        onChangeText={(val) => handleBreakdownChange(key, val)}
                      />
                    </View>
                  ))}
                </View>
              </View>

              {/* Total Deal Amount */}
              <View style={styles.fieldGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    TOTAL DEAL AMOUNT (₹) <Text style={styles.reqStar}>*</Text>
                  </Text>
                  <Text style={[styles.formattedPreview, { color: colors.primary }]}>
                    {formatIndianCurrency(totalAmount)}
                  </Text>
                </View>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                      borderColor: getInputBorderColor(fieldErrors.totalAmount),
                      color: colors.textPrimary,
                    },
                  ]}
                  value={totalAmount}
                  onChangeText={(val) => {
                    setTotalAmount(val);
                    clearFieldError('quotation', 'totalAmount', 'discount', 'advanceAmount');
                  }}
                  placeholder="e.g. 1450000"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
                <FieldValidationTip message={fieldErrors.totalAmount} />
                <Text style={[styles.inWordsText, { color: colors.textSecondary }]}>
                  🗣️ {numberToWordsIndian(totalAmount)}
                </Text>
              </View>

              {/* 3-Field Discount Breakdown */}
              <View style={styles.fieldGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginBottom: 0 }]}>
                    DISCOUNT BREAKDOWN (₹)
                  </Text>
                  <Text style={[styles.formattedPreview, { color: '#D97706' }]}>
                    Total: {formatIndianCurrency(String(discountNum))}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { fontSize: 10, color: colors.textSecondary }]}>
                      CASH DISC.
                    </Text>
                    <StartAlignedInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: getInputBorderColor(fieldErrors.discount),
                          color: colors.textPrimary,
                        },
                      ]}
                      value={cashDiscount}
                      onChangeText={(t) => {
                        setCashDiscount(t.replace(/\D/g, ''));
                        clearFieldError('discount', 'advanceAmount');
                      }}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { fontSize: 10, color: colors.textSecondary }]}>
                      ACCESSORIES
                    </Text>
                    <StartAlignedInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: getInputBorderColor(fieldErrors.discount),
                          color: colors.textPrimary,
                        },
                      ]}
                      value={accessoriesDiscount}
                      onChangeText={(val) => {
                        setAccessoriesDiscount(val);
                        clearFieldError('discount', 'advanceAmount');
                      }}
                      placeholder="0 or items"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { fontSize: 10, color: colors.textSecondary }]}>
                      OTHER DISC.
                    </Text>
                    <StartAlignedInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: getInputBorderColor(fieldErrors.discount),
                          color: colors.textPrimary,
                        },
                      ]}
                      value={otherDiscount}
                      onChangeText={(t) => {
                        setOtherDiscount(t.replace(/\D/g, ''));
                        clearFieldError('discount', 'advanceAmount');
                      }}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
                <FieldValidationTip message={fieldErrors.discount} />

                {(discountNum > 0 || hasAccDiscount) && (() => {
                  const isSuperAdminActor = actorRole === 'Super Admin';
                  const isExecActor = actorRole === 'Sales Executive';
                  return (
                    <View
                      style={{
                        marginTop: 8,
                        padding: 10,
                        borderRadius: 10,
                        borderWidth: 1,
                        backgroundColor: isSuperAdminActor
                          ? isDark
                            ? 'rgba(16, 185, 129, 0.12)'
                            : '#ECFDF5'
                          : isDark
                          ? 'rgba(245, 158, 11, 0.12)'
                          : '#FFFBEB',
                        borderColor: isSuperAdminActor
                          ? isDark
                            ? 'rgba(16, 185, 129, 0.35)'
                            : '#A7F3D0'
                          : isDark
                          ? 'rgba(245, 158, 11, 0.35)'
                          : '#FDE68A',
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: isSuperAdminActor
                              ? isDark
                                ? '#6EE7B7'
                                : '#065F46'
                              : isDark
                              ? '#FCD34D'
                              : '#92400E',
                          }}
                        >
                          Total Discount: {formatIndianCurrency(String(discountNum))}
                        </Text>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#6EE7B7' : '#047857' }}>
                          Net Payable: {formatIndianCurrency(String(netPayable))}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 11,
                          marginTop: 3,
                          color: isSuperAdminActor
                            ? isDark
                              ? '#A7F3D0'
                              : '#047857'
                            : isDark
                            ? '#FDE68A'
                            : '#B45309',
                        }}
                      >
                        Cash ₹{cashNum.toLocaleString('en-IN')} • Accessories {formatAccessoriesDisplay(accRaw)} • Other ₹{otherNum.toLocaleString('en-IN')}
                      </Text>
                      <Text
                        style={{
                          fontSize: 10.5,
                          marginTop: 4,
                          color: isSuperAdminActor
                            ? isDark
                              ? '#6EE7B7'
                              : '#065F46'
                            : isDark
                            ? '#FBBF24'
                            : '#92400E',
                        }}
                      >
                        {isSuperAdminActor
                          ? '✓ Direct Admin Approval: Deal will become Booking Done immediately without sending any approval request.'
                          : isExecActor
                          ? '⏳ Discount request will go to your Sales Manager first, then Admin Dashboard for final approval. Deal becomes Booking Done after approval.'
                          : '⏳ Discount request will be sent directly to Admin Dashboard for approval. Deal becomes Booking Done after approval.'}
                      </Text>
                    </View>
                  );
                })()}
              </View>
            </View>

            {/* 2. Vehicle Specification & Delivery */}
            <View
              onLayout={(e) => {
                sectionYRef.current.vehicle = e.nativeEvent.layout.y;
              }}
              style={[
                styles.formSectionCard,
                {
                  backgroundColor: isDark ? '#101726' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  marginTop: 12,
                },
              ]}
            >
              <View style={styles.sectionTitleRow}>
                <View style={[styles.sectionIndicator, { backgroundColor: '#38BDF8' }]} />
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  2. Vehicle Specification & Delivery
                </Text>
              </View>

              {/* Vehicle Color */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  VEHICLE COLOR <Text style={styles.reqStar}>*</Text>
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                      borderColor: getInputBorderColor(fieldErrors.vehicleColor),
                      color: colors.textPrimary,
                    },
                  ]}
                  value={vehicleColor}
                  onChangeText={(val) => {
                    setVehicleColor(val);
                    clearFieldError('vehicleColor');
                  }}
                  placeholder="Standard / Polar White / Phantom Black"
                  placeholderTextColor={colors.textMuted}
                />
                <FieldValidationTip message={fieldErrors.vehicleColor} />
              </View>

              {/* Expected Delivery Date */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  EXPECTED DELIVERY DATE <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                      borderColor: getInputBorderColor(fieldErrors.deliveryDate),
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setShowDeliveryDatePicker(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={{
                      color: deliveryDate ? colors.textPrimary : colors.textMuted,
                      fontSize: 13,
                      fontWeight: '500',
                    }}
                  >
                    {deliveryDate || 'Select Delivery Date (YYYY-MM-DD)'}
                  </Text>
                  <Calendar size={16} color={colors.primary} />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.deliveryDate} />
              </View>
            </View>

            {/* 3. Initial Payment (Token Advance) */}
            <View
              onLayout={(e) => {
                sectionYRef.current.payment = e.nativeEvent.layout.y;
              }}
              style={[
                styles.formSectionCard,
                {
                  backgroundColor: isDark ? '#101726' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  marginTop: 12,
                },
              ]}
            >
              <View style={styles.sectionTitleRow}>
                <View style={[styles.sectionIndicator, { backgroundColor: '#10B981' }]} />
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  3. Initial Payment (Booking Amount)
                </Text>
              </View>

              {/* Advance Amount */}
              <View style={styles.fieldGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    ADVANCE AMOUNT (₹) <Text style={styles.reqStar}>*</Text>
                  </Text>
                  <Text style={[styles.formattedPreview, { color: '#16A34A' }]}>
                    {formatIndianCurrency(advanceAmount)}
                  </Text>
                </View>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                      borderColor: getInputBorderColor(fieldErrors.advanceAmount),
                      color: colors.textPrimary,
                    },
                  ]}
                  value={advanceAmount}
                  onChangeText={(val) => {
                    setAdvanceAmount(val);
                    clearFieldError('advanceAmount');
                  }}
                  placeholder="e.g. 51000"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
                <FieldValidationTip message={fieldErrors.advanceAmount} />
                <Text style={[styles.inWordsText, { color: colors.textSecondary }]}>
                  🗣️ {numberToWordsIndian(advanceAmount)}
                </Text>
              </View>

              {/* Payment Type */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PAYMENT TYPE <Text style={styles.reqStar}>*</Text>
                </Text>
                <View style={styles.radioGroupRow}>
                  {PAYMENT_TYPES.map((pt) => {
                    const isSel = paymentType === pt;
                    return (
                      <TouchableOpacity
                        key={pt}
                        style={[
                          styles.radioOption,
                          {
                            backgroundColor: isSel
                              ? colors.primary
                              : isDark
                                ? '#131B2E'
                                : '#F1F5F9',
                            borderColor: isSel
                              ? colors.primaryDark
                              : fieldErrors.paymentType
                                ? '#EA580C'
                                : isDark
                                  ? '#1E293B'
                                  : '#CBD5E1',
                          },
                        ]}
                        onPress={() => {
                          setPaymentType(pt);
                          clearFieldError('paymentType');
                        }}
                      >
                        <Text
                          style={[
                            styles.radioOptionText,
                            {
                              color: isSel ? '#FFFFFF' : colors.textPrimary,
                              fontSize: 10,
                            },
                          ]}
                        >
                          {pt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <FieldValidationTip message={fieldErrors.paymentType} />
              </View>

              {/* Payment Mode */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PAYMENT MODE <Text style={styles.reqStar}>*</Text>
                </Text>
                <View style={styles.radioGroupRow}>
                  {PAYMENT_MODES.map((pm) => {
                    const isSel = paymentMode === pm;
                    return (
                      <TouchableOpacity
                        key={pm}
                        style={[
                          styles.radioOption,
                          {
                            backgroundColor: isSel
                              ? colors.primary
                              : isDark
                                ? '#131B2E'
                                : '#F1F5F9',
                            borderColor: isSel
                              ? colors.primaryDark
                              : fieldErrors.paymentMode
                                ? '#EA580C'
                                : isDark
                                  ? '#1E293B'
                                  : '#CBD5E1',
                          },
                        ]}
                        onPress={() => {
                          setPaymentMode(pm);
                          clearFieldError('paymentMode');
                          if (mapPaymentMode(pm) !== 'cash') {
                            clearFieldError('receivedBy');
                          }
                        }}
                      >
                        <Text
                          style={[
                            styles.radioOptionText,
                            {
                              color: isSel ? '#FFFFFF' : colors.textPrimary,
                              fontSize: 10,
                            },
                          ]}
                        >
                          {pm}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <FieldValidationTip message={fieldErrors.paymentMode} />
              </View>

              {/* Conditional Non-Cash Handling */}
              {!!paymentMode && paymentMode !== 'Cash' && (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                      TRANSACTION REFERENCE / UTR
                    </Text>
                    <StartAlignedInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: isDark ? '#1E293B' : '#CBD5E1',
                          color: colors.textPrimary,
                        },
                      ]}
                      value={transactionRef}
                      onChangeText={setTransactionRef}
                      placeholder="e.g. UPI/98127391823/HDFC"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                      BANK NAME
                    </Text>
                    <StartAlignedInput
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                          borderColor: isDark ? '#1E293B' : '#CBD5E1',
                          color: colors.textPrimary,
                        },
                      ]}
                      value={bankName}
                      onChangeText={setBankName}
                      placeholder="e.g. HDFC Bank, SBI"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </>
              )}

              {/* Received By (Only required/shown in Cash mode - Super Admin dropdown) */}
              {paymentMode === 'Cash' && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    RECEIVED BY (SUPER ADMIN) <Text style={styles.reqStar}>*</Text>
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                  >
                    {superAdmins.map((admin) => {
                      const displayName =
                        admin.name || admin.full_name || admin.username || `Admin #${admin.id}`;
                      const isSel = receivedBy === displayName;
                      return (
                        <TouchableOpacity
                          key={admin.id}
                          onPress={() => {
                            setReceivedBy(displayName);
                            clearFieldError('receivedBy');
                          }}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 8,
                            borderWidth: 1,
                            backgroundColor: isSel
                              ? '#2563EB'
                              : isDark
                              ? '#131B2E'
                              : '#FFFFFF',
                            borderColor: isSel
                              ? '#2563EB'
                              : getInputBorderColor(fieldErrors.receivedBy),
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '700',
                              color: isSel ? '#FFFFFF' : colors.textPrimary,
                            }}
                          >
                            {displayName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {superAdmins.length === 0 && (
                      <Text style={{ fontSize: 12, color: colors.textMuted, paddingVertical: 6 }}>
                        No Super Admins found
                      </Text>
                    )}
                  </ScrollView>
                  <FieldValidationTip message={fieldErrors.receivedBy} />
                </View>
              )}

              {/* Payment Notes */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PAYMENT NOTES / REMARKS
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      color: colors.textPrimary,
                    },
                  ]}
                  value={paymentNotes}
                  onChangeText={setPaymentNotes}
                  placeholder="e.g. Booking token advance received"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {/* Live Balance Summary */}
              <View
                style={[
                  styles.balanceSummaryBox,
                  {
                    backgroundColor: isDark ? '#131B2E' : '#F0FDF4',
                    borderColor: isDark ? '#166534' : '#BBF7D0',
                  },
                ]}
              >
                <View style={styles.balanceRow}>
                  <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>
                    Initial Paid:
                  </Text>
                  <Text style={[styles.balanceValue, { color: '#16A34A' }]}>
                    {formatIndianCurrency(advanceAmount)}
                  </Text>
                </View>
                <View style={styles.balanceRow}>
                  <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>
                    Remaining Balance Pending:
                  </Text>
                  <Text style={[styles.balanceValue, { color: '#DC2626' }]}>
                    ₹{pendingBalance.toLocaleString('en-IN')}
                  </Text>
                </View>
                <Text style={[styles.pipelineNote, { color: colors.textSecondary }]}>
                  Lead will move to Deals Pipeline automatically.
                </Text>
              </View>
            </View>

            {!!submitError && (
              <View
                style={{
                  marginTop: 12,
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: isDark ? '#450A0A' : '#FEF2F2',
                  borderWidth: 1,
                  borderColor: isDark ? '#7F1D1D' : '#FECACA',
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: isDark ? '#FCA5A5' : '#991B1B',
                  }}
                >
                  {submitError}
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Modal Footer */}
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
              style={[styles.submitBtn, { backgroundColor: '#16A34A' }]}
              onPress={handlePrimaryConfirm}
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>
                  Proceed to Insurance Policy ➔
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* =========================================
          SUB-MODAL: INSURANCE POLICY INFORMATION
      ========================================= */}
      <Modal
        visible={insuranceModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setInsuranceModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setInsuranceModalVisible(false)}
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
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={18} color={colors.primary} strokeWidth={2.2} />
                  <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                    Insurance Policy Information
                  </Text>
                </View>
                <Text style={[styles.headerSub, { color: colors.textSecondary }]}>
                  Customer: {lead.name} • {lead.phone} | Vehicle: {modelVariant}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setInsuranceModalVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={[
                  styles.closeBtn,
                  { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
                ]}
              >
                <X size={16} color={colors.textSecondary} strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            {/* Scrollable Insurance Fields */}
            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={[
                styles.formContent,
                keyboardVisible ? { paddingBottom: 60 } : undefined,
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Insurance Company (Dropdown) */}
              <View style={styles.fieldGroup}>
                <DropdownField
                  label="INSURANCE COMPANY (OPTIONAL)"
                  value={insCompany}
                  options={companyOptions.map((cmp) => ({ label: cmp, value: cmp }))}
                  placeholder="Select Insurance Company..."
                  modalTitle="Select Insurance Company"
                  searchable
                  searchPlaceholder="Search insurance company..."
                  allowClear
                  clearLabel="None / Clear"
                  onSelect={(val) => setInsCompany(val)}
                />
              </View>

              {/* Policy Number */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  POLICY NUMBER (OPTIONAL)
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      color: colors.textPrimary,
                    },
                  ]}
                  value={insPolicyNumber}
                  onChangeText={setInsPolicyNumber}
                  placeholder="e.g. POL-2026-987654 (optional)"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {/* Insurance Type (Dropdown matching Insurance pages) */}
              <View style={styles.fieldGroup}>
                <DropdownField
                  label="INSURANCE TYPE (OPTIONAL)"
                  value={insType}
                  options={INSURANCE_TYPES.map((t) => ({ label: t, value: t }))}
                  placeholder="Select Insurance Type..."
                  modalTitle="Select Insurance Type"
                  onSelect={(val) => setInsType(val)}
                />
              </View>

              {/* Premium Amount & Vehicle Number */}
              <View style={styles.twoColRow}>
                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    PREMIUM AMOUNT (₹) (OPTIONAL)
                  </Text>
                  <StartAlignedInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#101726' : '#FFFFFF',
                        borderColor: isDark ? '#1E293B' : '#CBD5E1',
                        color: colors.textPrimary,
                      },
                    ]}
                    value={insPremium}
                    onChangeText={setInsPremium}
                    placeholder="e.g. 24500 (optional)"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    VEHICLE NUMBER (OPTIONAL)
                  </Text>
                  <StartAlignedInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#101726' : '#FFFFFF',
                        borderColor: isDark ? '#1E293B' : '#CBD5E1',
                        color: colors.textPrimary,
                      },
                    ]}
                    value={insVehicleNumber}
                    onChangeText={setInsVehicleNumber}
                    placeholder="GJ-01-AB-1234"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                  />
                </View>
              </View>

              {/* Policy Start Date & Expiry Date (+1 Year Auto) */}
              <View style={styles.twoColRow}>
                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    POLICY START DATE (OPTIONAL)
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
                      setDatePickerTarget('insStart');
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={{
                        color: insStartDate ? colors.textPrimary : colors.textMuted,
                        fontSize: 13,
                        fontWeight: '500',
                      }}
                    >
                      {insStartDate || 'YYYY-MM-DD'}
                    </Text>
                    <Calendar size={16} color={colors.primary} />
                  </TouchableOpacity>
                </View>

                <View style={styles.colCell}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                    POLICY EXPIRY DATE (1 YEAR)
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
                      setDatePickerTarget('insExpiry');
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={{
                        color: insExpiryDate ? colors.textPrimary : colors.textMuted,
                        fontSize: 13,
                        fontWeight: '500',
                      }}
                    >
                      {insExpiryDate || 'YYYY-MM-DD'}
                    </Text>
                    <Calendar size={16} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Reminder Days Before (Dropdown) */}
              <View style={styles.fieldGroup}>
                <DropdownField
                  label="REMINDER DAYS BEFORE (OPTIONAL)"
                  value={insReminderDays}
                  options={INS_REMINDER_OPTIONS.map((opt) => ({
                    label: opt.label,
                    value: opt.label,
                  }))}
                  placeholder="Select Reminder Days..."
                  modalTitle="Select Reminder Days Before"
                  onSelect={(val) => setInsReminderDays(val)}
                />
              </View>

              {/* First Renewal Reminder Date Display */}
              <View
                style={[
                  styles.reminderDateBox,
                  {
                    backgroundColor: isDark ? '#101726' : '#F0F9FF',
                    borderColor: isDark ? '#0284C7' : '#BAE6FD',
                  },
                ]}
              >
                <Text style={[styles.reminderLabel, { color: colors.textSecondary }]}>
                  First Renewal Reminder Date:
                </Text>
                <Text style={[styles.reminderValue, { color: '#0284C7' }]}>
                  {firstRenewalReminderDate}
                </Text>
              </View>

              {/* Insurance Notes */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  INSURANCE NOTES (OPTIONAL)
                </Text>
                <StartAlignedInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      color: colors.textPrimary,
                    },
                  ]}
                  value={insNotes}
                  onChangeText={setInsNotes}
                  placeholder="Insurance notes or IDV details (optional)..."
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </ScrollView>

            {/* Insurance Footer */}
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
                onPress={() => setInsuranceModalVisible(false)}
                disabled={isSubmitting}
              >
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>
                  Back
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: '#16A34A' }]}
                onPress={handleInsuranceModalSubmit}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>
                    Save Policy & Convert Booking
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Expected Delivery Date Picker Modal */}
      <DatePickerModal
        visible={showDeliveryDatePicker}
        title="Select Expected Delivery Date"
        initialDate={deliveryDate}
        allowFuture={true}
        onClose={() => setShowDeliveryDatePicker(false)}
        onSelectDate={(formatted) => {
          setDeliveryDate(formatted);
          clearFieldError('deliveryDate');
        }}
      />

      {/* Insurance Policy Date Picker Modal */}
      <DatePickerModal
        visible={datePickerTarget !== null}
        title={
          datePickerTarget === 'insStart'
            ? 'Select Policy Start Date'
            : 'Select Policy Expiry Date'
        }
        initialDate={
          datePickerTarget === 'insStart' ? insStartDate : insExpiryDate
        }
        allowFuture={true}
        onClose={() => setDatePickerTarget(null)}
        onSelectDate={(formatted) => {
          if (datePickerTarget === 'insStart') {
            setInsStartDate(formatted);
            const d = new Date(formatted);
            if (!isNaN(d.getTime())) {
              const nextYear = new Date(d.getTime() + 365 * 86400000);
              setInsExpiryDate(nextYear.toISOString().split('T')[0]);
            }
          } else if (datePickerTarget === 'insExpiry') {
            setInsExpiryDate(formatted);
          }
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
  sheetHeader: {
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
  headerSub: {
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
  prospectSummaryCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  prospectMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaHeaderTitle: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  prospectName: {
    fontSize: 14,
    fontWeight: '800',
  },
  prospectPhone: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  prospectVehicle: {
    fontSize: 13,
    fontWeight: '800',
  },
  prospectBrand: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  quotationSection: {
    marginBottom: 12,
  },
  quotationSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  clearText: {
    fontSize: 11,
    fontWeight: '700',
  },
  qChipsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  quotationCard: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 120,
  },
  qCardNumber: {
    fontSize: 11,
    fontWeight: '800',
  },
  qCardAmount: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  qCardDate: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1,
  },
  formSectionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.2)',
  },
  sectionIndicator: {
    width: 4,
    height: 16,
    borderRadius: 2,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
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
  formattedPreview: {
    fontSize: 11,
    fontWeight: '800',
  },
  input: {
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  inWordsText: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  radioGroupRow: {
    flexDirection: 'row',
    gap: 8,
  },
  radioOption: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  radioOptionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  colCell: {
    flex: 1,
  },
  balanceSummaryBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginTop: 4,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  balanceValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  pipelineNote: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  insChipsScroll: {
    gap: 6,
    paddingVertical: 6,
  },
  insChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  insChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  insTypeContainer: {
    gap: 6,
  },
  insTypeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  insTypeText: {
    fontSize: 12,
  },
  reminderDateBox: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
  },
  reminderLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  reminderValue: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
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

export default ConvertToDealModal;
