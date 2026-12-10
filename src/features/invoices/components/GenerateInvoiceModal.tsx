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
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { Deal } from '../../deals/types';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  extractApiErrorMessage,
  getApiResponseError,
  getLoggedInUserReceivedBy,
} from '../../../core/utils/followUpOptions';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { FieldValidationTip } from '../../../shared';
import { invoiceService } from '../invoiceService';
import { userApi } from '../../masters/masterService';
import { appStorage } from '../../../core/storage/storage';
import { DatePickerModal } from '../../leads/components/DatePickerModal';
import { DealPickerModal } from './DealPickerModal';
import { numberToWordsIndian } from '../../leads/components/ConvertToDealModal';
import { InvoiceItem } from '../types';

interface GenerateInvoiceModalProps {
  visible: boolean;
  deal?: Deal | null;
  allDeals?: Deal[];
  onClose: () => void;
  onSuccess: () => void;
}

export const INVOICE_PAYMENT_TYPES = [
  'Down Payment',
  'Booking Amount',
  'Part Payment',
];

export const INVOICE_PAYMENT_MODES = [
  'UPI / GPay / QR',
  'NEFT / RTGS',
  'Cash',
  'Cheque',
  'Card',
];

export const GenerateInvoiceModal: React.FC<GenerateInvoiceModalProps> = ({
  visible,
  deal,
  allDeals = [],
  onClose,
  onSuccess,
}) => {
  const { isDark } = useTheme();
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

  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(deal || null);
  const [superAdmins, setSuperAdmins] = useState<any[]>([]);

  useEffect(() => {
    if (visible) {
      userApi.getSuperAdmins().then(setSuperAdmins).catch(() => setSuperAdmins([]));
    }
  }, [visible]);
  const [dealPickerVisible, setDealPickerVisible] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [paymentType, setPaymentType] = useState('Booking Amount');
  const [showTypePicker, setShowTypePicker] = useState(false);

  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI / GPay / QR');
  const [showModePicker, setShowModePicker] = useState(false);

  const [receivedBy, setReceivedBy] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [bankName, setBankName] = useState('');
  const [remarks, setRemarks] = useState('');

  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const rowYRef = useRef<Record<string, number>>({});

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

  const getFieldBorderColor = (hasError?: string, defaultLight = '#CBD5E1') =>
    hasError ? '#EA580C' : isDark ? '#334155' : defaultLight;

  const formatInr = (val?: number | string) => {
    const num = Number(val || 0);
    return '₹' + num.toLocaleString('en-IN');
  };

  const isCash = paymentMode.toLowerCase().trim() === 'cash';

  const handleClose = () => {
    setSelectedDeal(null);
    setAmountPaid('');
    setReceivedBy('');
    setTransactionRef('');
    setBankName('');
    setRemarks('');
    setErrorMessage('');
    setFieldErrors({});
    onClose();
  };

  // Update selected deal and form defaults on modal open or deal change
  useEffect(() => {
    if (visible) {
      setErrorMessage('');
      setFieldErrors({});

      const today = new Date();
      const yr = today.getFullYear();
      const mo = String(today.getMonth() + 1).padStart(2, '0');
      const rand = Math.floor(1000 + Math.random() * 9000);
      setInvoiceNumber(`DAL-/${yr}/${mo}/${rand}`);

      if (deal) {
        setSelectedDeal(deal);
        setAmountPaid('');

        const vName = deal.model_variant || deal.model_name || 'Vehicle';
        setRemarks(
          `${paymentType} payment for Deal ${deal.deal_number || deal.id} - Customer: ${deal.customer_name}`
        );

        setTransactionRef('');
        setReceivedBy('');
        setBankName('');

        setInvoiceItems([
          {
            description: `${paymentType} for ${vName} (${deal.deal_number || `DEAL-${deal.id}`})`,
            hsn: '998313',
            hsn_code: '998313',
            quantity: 1,
            rate: 0,
            amount: 0,
          },
        ]);
      } else {
        // Opened from top "+ Generate New Invoice" - STRICTLY BLANK
        setSelectedDeal(null);
        setAmountPaid('');
        setTransactionRef('');
        setReceivedBy('');
        setBankName('');
        setRemarks('');
        setInvoiceItems([
          {
            description: '',
            hsn: '998313',
            hsn_code: '998313',
            quantity: 1,
            rate: 0,
            amount: 0,
          },
        ]);
      }

      getLoggedInUserReceivedBy()
        .then((formatted) => {
          setReceivedBy(formatted || '');
        })
        .catch(() => setReceivedBy(''));
    }
  }, [deal, visible]);

  // When deal is selected from DealPickerModal
  const handleDealSelected = (d: Deal) => {
    setSelectedDeal(d);
    clearFieldError('deal', 'amountPaid');
    setAmountPaid('');

    const vName = d.model_variant || d.model_name || 'Vehicle';
    setRemarks(
      `${paymentType} payment for Deal ${d.deal_number || d.id} - Customer: ${d.customer_name}`
    );

    setInvoiceItems([
      {
        description: `${paymentType} for ${vName} (${d.deal_number || `DEAL-${d.id}`})`,
        hsn: '998313',
        hsn_code: '998313',
        quantity: 1,
        rate: 0,
        amount: 0,
      },
    ]);
  };

  const handleAmountPaidChange = (text: string) => {
    setAmountPaid(text);
    clearFieldError('amountPaid');
    const num = parseFloat(text.replace(/[^0-9.-]+/g, '')) || 0;
    setInvoiceItems((prev) =>
      prev.map((item, idx) =>
        idx === 0
          ? {
            ...item,
            rate: num,
            amount: num * (item.quantity || 1),
          }
          : item
      )
    );
  };

  const handleAddItem = () => {
    triggerHaptic('selection');
    setInvoiceItems((prev) => [
      ...prev,
      {
        description: 'Accessories / Value Added Service',
        hsn: '998313',
        hsn_code: '998313',
        quantity: 1,
        rate: 0,
        amount: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    triggerHaptic('impactLight');
    if (invoiceItems.length <= 1) {
      showErrorToast('Cannot Remove', 'At least one invoice line item is required.');
      return;
    }
    setInvoiceItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveInvoice = async () => {
    triggerHaptic();
    setErrorMessage('');
    const nextErrors: Record<string, string> = {};

    if (!selectedDeal) {
      nextErrors.deal = 'Please select a vehicle deal.';
    }
    if (!invoiceDate.trim()) {
      nextErrors.invoiceDate = 'Please select date.';
    }
    if (!paymentType.trim()) {
      nextErrors.paymentType = 'Please select payment type.';
    }

    const paidNum = parseFloat(amountPaid.replace(/[^0-9.-]+/g, '')) || 0;
    if (!amountPaid.trim()) {
      nextErrors.amountPaid = 'Please fill in this field.';
    } else if (paidNum <= 0) {
      nextErrors.amountPaid = 'Enter a valid amount.';
    }

    if (!paymentMode.trim()) {
      nextErrors.paymentMode = 'Please select payment mode.';
    }
    if (isCash && !receivedBy.trim()) {
      nextErrors.receivedBy = 'Please fill in this field.';
    }
    if (!isCash && !transactionRef.trim()) {
      nextErrors.transactionRef = 'Please fill in this field.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerHaptic('notificationWarning');
      const targetRow = nextErrors.deal
        ? 'deal'
        : nextErrors.invoiceDate
          ? 'dateRow'
          : nextErrors.paymentType || nextErrors.amountPaid
            ? 'amountRow'
            : nextErrors.paymentMode || nextErrors.receivedBy
              ? 'modeRow'
              : 'refRow';
      scrollRef.current?.scrollTo({
        y: Math.max(0, (rowYRef.current[targetRow] ?? 0) - 8),
        animated: true,
      });
      return;
    }
    setFieldErrors({});
    if (!selectedDeal) return;

    const finalRef = transactionRef.trim() || 'CASH-RECEIPT';

    setSubmitting(true);
    try {
      const res = await invoiceService.createInvoice({
        deal_id: selectedDeal.id,
        amount: paidNum,
        payment_date: invoiceDate,
        payment_type: paymentType,
        payment_mode: paymentMode,
        invoice_no: invoiceNumber.trim(),
        transaction_reference: finalRef,
        bank_name: isCash ? 'Cash Counter' : (bankName.trim() || 'HDFC Bank'),
        received_by: isCash ? receivedBy.trim() : '',
        remarks: remarks.trim() || undefined,
        notes: remarks.trim() || undefined,
        items: invoiceItems,
      });

      const apiErr = getApiResponseError(res, 'Failed to save invoice. Please try again.');
      if (apiErr) {
        setErrorMessage(apiErr);
        showErrorToast('Invoice Failed', apiErr);
        return;
      }

      showSuccessToast(
        'Invoice Generated',
        (res as any)?.message || 'Payment & invoice recorded successfully!'
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = extractApiErrorMessage(err, 'Failed to save invoice. Please try again.');
      setErrorMessage(msg);
      showErrorToast('Invoice Generation Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const netAmount = Number(selectedDeal?.net_amount || selectedDeal?.total_amount || 0);
  const alreadyPaid = Number(selectedDeal?.paid_amount || selectedDeal?.total_paid || 0);
  const balanceDue = Number(
    selectedDeal?.balance_due !== undefined
      ? selectedDeal.balance_due
      : Math.max(0, netAmount - alreadyPaid)
  );

  const vehicleName = selectedDeal?.model_variant || selectedDeal?.model_name || 'Vehicle';
  const hasInsurance =
    selectedDeal?.has_insurance === true ||
    selectedDeal?.has_insurance === 'Yes' ||
    !!selectedDeal?.insurance;

  const numericPaid = parseFloat(amountPaid.replace(/[^0-9.-]+/g, '')) || 0;
  const amountWords = numericPaid > 0 ? numberToWordsIndian(numericPaid) : '';

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.container,
            {
              backgroundColor: isDark ? '#101726' : '#FFFFFF',
              maxHeight: '92%',
              paddingBottom: keyboardVisible ? 10 : Math.max(insets.bottom, 16),
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: isDark ? '#1E293B' : '#E2E8F0' }]}>
            <View style={styles.headerLeft}>
              <FileSpreadsheet size={18} color="#D97706" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.headerTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                  Generate Tax Invoice & Record Payment
                </Text>
                <Text style={styles.headerSub}>Links directly to Vehicle Deals & Bookings Database</Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn} activeOpacity={0.7}>
              <X size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              styles.scrollContent,
              keyboardVisible ? { paddingBottom: 60 } : undefined,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Select Vehicle Deal */}
            <View
              style={styles.formGroup}
              onLayout={(e) => {
                rowYRef.current.deal = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Select Vehicle Deal <Text style={styles.req}>*</Text>
                </Text>
                {deal ? (
                  <View style={styles.lockedPill}>
                    <Lock size={10} color="#1E3A8A" />
                    <Text style={styles.lockedPillText}>Deal Locked</Text>
                  </View>
                ) : null}
              </View>

              {deal ? (
                // Locked deal view
                <View
                  style={[
                    styles.lockedDealBox,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      borderColor: isDark ? '#334155' : '#CBD5E1',
                    },
                  ]}
                >
                  <Lock size={14} color="#94A3B8" />
                  <Text style={[styles.lockedDealText, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                    {deal.customer_name} ({deal.deal_number || `DEAL - ${ deal.id }`})
                  </Text>
                </View>
              ) : (
                // Searchable deal picker button
                <>
                  <TouchableOpacity
                    style={[
                      styles.dealPickerBtn,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                        borderColor: getFieldBorderColor(fieldErrors.deal),
                      },
                    ]}
                    onPress={() => setDealPickerVisible(true)}
                    activeOpacity={0.7}
                  >
                    <Search size={15} color="#64748B" />
                    <Text
                      style={[
                        styles.dealPickerText,
                        {
                          color: selectedDeal
                            ? isDark
                              ? '#FFFFFF'
                              : '#0F172A'
                            : '#94A3B8',
                          fontWeight: selectedDeal ? '700' : '500',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {selectedDeal
                        ? `${ selectedDeal.customer_name }(${ selectedDeal.deal_number || `DEAL-${selectedDeal.id}` })`
                        : 'Search & choose deal by customer name or deal number...'}
                    </Text>
                    <ChevronDown size={16} color="#64748B" />
                  </TouchableOpacity>
                  <FieldValidationTip message={fieldErrors.deal} />
                </>
              )}
            </View>

            {/* 2. Selected Deal Particulars (Snapshot if deal selected) */}
            {selectedDeal && (
              <View
                style={[
                  styles.particularsBox,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                    borderColor: isDark ? '#334155' : '#E2E8F0',
                  },
                ]}
              >
                <View style={styles.particularsHeader}>
                  <Text style={styles.particularsTitle} numberOfLines={2}>
                    Selected Deal Particulars ({selectedDeal.deal_number || `DEAL - ${ selectedDeal.id }`})
                  </Text>
                  <View style={styles.stagePill}>
                    <Text style={styles.stagePillText}>
                      Stage: {(selectedDeal.delivery_stage || selectedDeal.deal_status || 'Booking Confirmed').replace(/_/g, ' ')}
                    </Text>
                  </View>
                </View>

                {/* Meta Grid */}
                <View style={styles.particularsGrid}>
                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>Customer Name</Text>
                    <Text style={[styles.metaVal, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                      {selectedDeal.customer_name}
                    </Text>
                  </View>

                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>Customer Phone</Text>
                    <Text style={[styles.metaVal, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                      {selectedDeal.customer_phone || '-'}
                    </Text>
                  </View>

                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>City & State</Text>
                    <Text style={[styles.metaVal, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                      {selectedDeal.customer_city || selectedDeal.city || 'Gujarat'}
                    </Text>
                  </View>

                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>Vehicle Model & Variant</Text>
                    <Text style={[styles.metaVal, { color: '#0284C7', fontWeight: '800' }]}>
                      {vehicleName}
                    </Text>
                  </View>

                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>Color</Text>
                    <Text style={[styles.metaVal, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                      {selectedDeal.color || 'Standard'}
                    </Text>
                  </View>

                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>Insurance</Text>
                    <View
                      style={[
                        styles.insuranceTag,
                        hasInsurance ? { backgroundColor: '#DCFCE7' } : { backgroundColor: '#F1F5F9' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.insuranceTagText,
                          hasInsurance ? { color: '#15803D' } : { color: '#64748B' },
                        ]}
                      >
                        {hasInsurance ? 'Insurance: Yes' : 'Insurance: No'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Financial Breakdown Row */}
                <View style={styles.particularsFinRow}>
                  <View style={styles.finCol}>
                    <Text style={styles.finColLabel}>Total Deal Net Amount</Text>
                    <Text style={[styles.finColVal, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>
                      {formatInr(netAmount)}
                    </Text>
                  </View>

                  <View style={styles.finCol}>
                    <Text style={styles.finColLabel}>Already Paid</Text>
                    <Text style={[styles.finColVal, { color: '#059669' }]}>
                      {formatInr(alreadyPaid)}
                    </Text>
                  </View>

                  <View style={styles.finCol}>
                    <Text style={styles.finColLabel}>Balance Due</Text>
                    <Text
                      style={[
                        styles.finColVal,
                        { color: balanceDue > 0 ? '#DC2626' : '#15803D' },
                      ]}
                    >
                      {formatInr(balanceDue)}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* 3. Invoice Number & Invoice Date */}
            <View
              style={styles.gridRow}
              onLayout={(e) => {
                rowYRef.current.dateRow = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.gridCol}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Invoice Number (DAL-/)
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      color: isDark ? '#FFFFFF' : '#0F172A',
                      borderColor: isDark ? '#334155' : '#CBD5E1',
                    },
                  ]}
                  value={invoiceNumber}
                  onChangeText={setInvoiceNumber}
                  placeholder="DAL-/2026/11/..."
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.gridCol}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Invoice Date <Text style={styles.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.selector,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      borderColor: getFieldBorderColor(fieldErrors.invoiceDate),
                    },
                  ]}
                  onPress={() => setShowDatePicker(true)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.selectorText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                    {invoiceDate}
                  </Text>
                  <Calendar size={15} color="#64748B" />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.invoiceDate} />
              </View>
            </View>

            {/* 4. Payment Type & Amount Paid */}
            <View
              style={styles.gridRow}
              onLayout={(e) => {
                rowYRef.current.amountRow = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.gridCol}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Payment Type <Text style={styles.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.selector,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      borderColor: getFieldBorderColor(fieldErrors.paymentType),
                    },
                  ]}
                  onPress={() => setShowTypePicker(!showTypePicker)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.selectorText, { color: isDark ? '#FFF' : '#0F172A' }]}>
                    {paymentType}
                  </Text>
                  <ChevronDown size={16} color="#64748B" />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.paymentType} />

                {showTypePicker && (
                  <View
                    style={[
                      styles.dropdownMenu,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#CBD5E1',
                      },
                    ]}
                  >
                    {INVOICE_PAYMENT_TYPES.map((t) => (
                      <TouchableOpacity
                        key={t}
                        style={[
                          styles.dropdownItem,
                          paymentType === t && { backgroundColor: isDark ? '#334155' : '#EFF6FF' },
                        ]}
                        onPress={() => {
                          setPaymentType(t);
                          clearFieldError('paymentType');
                          setShowTypePicker(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            { color: isDark ? '#FFFFFF' : '#0F172A' },
                            paymentType === t && { color: '#2563EB', fontWeight: '800' },
                          ]}
                        >
                          {t}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.gridCol}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Amount Paid (₹) <Text style={styles.req}>*</Text>{' '}
                  {selectedDeal ? (
                    <Text style={styles.dueHint}>(Due: {formatInr(balanceDue)})</Text>
                  ) : null}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      color: isDark ? '#FFFFFF' : '#0F172A',
                      borderColor: getFieldBorderColor(fieldErrors.amountPaid),
                      fontWeight: '800',
                    },
                  ]}
                  value={amountPaid}
                  onChangeText={handleAmountPaidChange}
                  keyboardType="numeric"
                  placeholder="e.g. 50000"
                  placeholderTextColor="#94A3B8"
                />
                <FieldValidationTip message={fieldErrors.amountPaid} />
              </View>
            </View>

            {/* Currency in words */}
            {amountWords ? (
              <View style={styles.wordsBox}>
                <Text style={styles.wordsText}>₹ {amountWords}</Text>
              </View>
            ) : null}

            {/* 5. Payment Mode */}
            <View
              style={styles.gridRow}
              onLayout={(e) => {
                rowYRef.current.modeRow = e.nativeEvent.layout.y;
              }}
            >
              <View style={[styles.gridCol, isCash && { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Payment Mode <Text style={styles.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.selector,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      borderColor: getFieldBorderColor(fieldErrors.paymentMode),
                    },
                  ]}
                  onPress={() => setShowModePicker(!showModePicker)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.selectorText, { color: isDark ? '#FFF' : '#0F172A' }]}>
                    {paymentMode}
                  </Text>
                  <ChevronDown size={16} color="#64748B" />
                </TouchableOpacity>
                <FieldValidationTip message={fieldErrors.paymentMode} />

                {showModePicker && (
                  <View
                    style={[
                      styles.dropdownMenu,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#CBD5E1',
                      },
                    ]}
                  >
                    {INVOICE_PAYMENT_MODES.map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[
                          styles.dropdownItem,
                          paymentMode === m && { backgroundColor: isDark ? '#334155' : '#EFF6FF' },
                        ]}
                        onPress={() => {
                          setPaymentMode(m);
                          clearFieldError('paymentMode', 'receivedBy', 'transactionRef');
                          setShowModePicker(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            { color: isDark ? '#FFFFFF' : '#0F172A' },
                            paymentMode === m && { color: '#2563EB', fontWeight: '800' },
                          ]}
                        >
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {isCash && (
                <View style={styles.gridCol}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                    Received By (Super Admin) <Text style={styles.req}>*</Text>
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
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
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            borderRadius: 8,
                            borderWidth: 1,
                            backgroundColor: isSel
                              ? '#2563EB'
                              : isDark
                              ? '#1E293B'
                              : '#F8FAFC',
                            borderColor: isSel
                              ? '#2563EB'
                              : getFieldBorderColor(fieldErrors.receivedBy),
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: isSel ? '#FFFFFF' : isDark ? '#FFFFFF' : '#0F172A',
                            }}
                          >
                            {displayName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {superAdmins.length === 0 && (
                      <Text style={{ fontSize: 12, color: '#94A3B8', paddingVertical: 6 }}>
                        No Super Admins found
                      </Text>
                    )}
                  </ScrollView>
                  <FieldValidationTip message={fieldErrors.receivedBy} />
                </View>
              )}
            </View>

            {/* UTR & Bank Name - Hidden if Cash */}
            {!isCash ? (
              <View
                style={styles.gridRow}
                onLayout={(e) => {
                  rowYRef.current.refRow = e.nativeEvent.layout.y;
                }}
              >
                <View style={styles.gridCol}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                    UTR / Transaction Reference <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                        borderColor: getFieldBorderColor(fieldErrors.transactionRef),
                      },
                    ]}
                    value={transactionRef}
                    onChangeText={(val) => {
                      setTransactionRef(val);
                      clearFieldError('transactionRef');
                    }}
                    placeholder="e.g. UTR192837482"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="characters"
                  />
                  <FieldValidationTip message={fieldErrors.transactionRef} />
                </View>

                <View style={styles.gridCol}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                    Bank Name
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                        borderColor: isDark ? '#334155' : '#CBD5E1',
                      },
                    ]}
                    value={bankName}
                    onChangeText={setBankName}
                    placeholder="e.g. HDFC Bank"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>
            ) : (
              <View style={styles.cashNoticeBox}>
                <Text style={styles.cashNoticeText}>
                  Cash Receipt Mode: Counter cash collected by {receivedBy || 'Staff'}.
                </Text>
              </View>
            )}

            {/* Remarks / Internal Notes */}
            <View style={styles.formGroup}>
              <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                Remarks / Internal Notes
              </Text>
              <TextInput
                style={[
                  styles.textarea,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                    color: isDark ? '#FFFFFF' : '#0F172A',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                  },
                ]}
                value={remarks}
                onChangeText={setRemarks}
                placeholder="Enter remarks..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />
            </View>

            {/* Invoice Line Item Details Table */}
            <View style={styles.itemsSection}>
              <View style={styles.itemsSectionHeader}>
                <Text style={[styles.itemsSectionTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                  Invoice Item Details
                </Text>
                <TouchableOpacity
                  style={styles.addItemBtn}
                  onPress={handleAddItem}
                  activeOpacity={0.7}
                >
                  <Plus size={13} color="#2563EB" />
                  <Text style={styles.addItemBtnText}>Add Item</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.itemsList}>
                {invoiceItems.map((item, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: isDark ? '#101726' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#E2E8F0',
                      },
                    ]}
                  >
                    <View style={styles.itemRowTop}>
                      <TextInput
                        style={[
                          styles.itemDescInput,
                          {
                            color: isDark ? '#FFFFFF' : '#0F172A',
                            backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                            borderColor: isDark ? '#334155' : '#E2E8F0',
                          },
                        ]}
                        value={item.description}
                        onChangeText={(txt) => {
                          setInvoiceItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, description: txt } : it))
                          );
                        }}
                        placeholder="Item Description"
                        placeholderTextColor="#94A3B8"
                      />
                      {invoiceItems.length > 1 && (
                        <TouchableOpacity
                          style={styles.removeItemBtn}
                          onPress={() => handleRemoveItem(idx)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Trash2 size={15} color="#EF4444" />
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={styles.itemRowBottom}>
                      <View style={[styles.itemMiniCol, { flex: 1.2 }]}>
                        <Text style={styles.itemMiniLabel}>HSN</Text>
                        <TextInput
                          style={[
                            styles.itemMiniInput,
                            {
                              color: isDark ? '#FFFFFF' : '#0F172A',
                              backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                              borderColor: isDark ? '#334155' : '#E2E8F0',
                            },
                          ]}
                          value={item.hsn || item.hsn_code}
                          onChangeText={(txt) => {
                            setInvoiceItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, hsn: txt, hsn_code: txt } : it
                              )
                            );
                          }}
                          placeholder="998313"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>

                      <View style={[styles.itemMiniCol, { flex: 0.8 }]}>
                        <Text style={styles.itemMiniLabel}>Qty</Text>
                        <TextInput
                          style={[
                            styles.itemMiniInput,
                            {
                              color: isDark ? '#FFFFFF' : '#0F172A',
                              backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                              borderColor: isDark ? '#334155' : '#E2E8F0',
                            },
                          ]}
                          value={String(item.quantity || 1)}
                          onChangeText={(txt) => {
                            const q = parseInt(txt, 10) || 1;
                            setInvoiceItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, quantity: q, amount: q * (it.rate || 0) } : it
                              )
                            );
                          }}
                          keyboardType="numeric"
                        />
                      </View>

                      <View style={[styles.itemMiniCol, { flex: 1.5 }]}>
                        <Text style={styles.itemMiniLabel}>Rate (₹)</Text>
                        <TextInput
                          style={[
                            styles.itemMiniInput,
                            {
                              color: isDark ? '#FFFFFF' : '#0F172A',
                              backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                              borderColor: isDark ? '#334155' : '#E2E8F0',
                              fontWeight: '700',
                            },
                          ]}
                          value={String(item.rate || '')}
                          onChangeText={(txt) => {
                            const r = parseFloat(txt) || 0;
                            setInvoiceItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, rate: r, amount: r * (it.quantity || 1) } : it
                              )
                            );
                          }}
                          keyboardType="numeric"
                        />
                      </View>

                      <View style={[styles.itemMiniCol, { flex: 1.5, alignItems: 'flex-end' }]}>
                        <Text style={styles.itemMiniLabel}>Amount (₹)</Text>
                        <Text style={[styles.itemAmountVal, { color: isDark ? '#60A5FA' : '#1E3A8A' }]}>
                          {formatInr(item.amount || item.rate || 0)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>

          {/* Error Banner */}
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={15} color="#DC2626" />
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Footer Actions */}
          <View style={[styles.footerActions, { borderTopColor: isDark ? '#1E293B' : '#E2E8F0' }]}>
            <TouchableOpacity style={styles.cancelBtn} onPress={handleClose} activeOpacity={0.7}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, submitting && { opacity: 0.7 }]}
              onPress={handleSaveInvoice}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.saveBtnText}>Generate & Save Invoice</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Date Picker Modal */}
      <DatePickerModal
        visible={showDatePicker}
        title="Select Invoice Date"
        initialDate={invoiceDate}
        allowFuture={true}
        allowPast={true}
        onClose={() => setShowDatePicker(false)}
        onSelectDate={(d) => {
          setInvoiceDate(d);
          clearFieldError('invoiceDate');
          setShowDatePicker(false);
        }}
      />

      {/* Deal Picker Modal */}
      <DealPickerModal
        visible={dealPickerVisible}
        deals={allDeals}
        selectedDealId={selectedDeal?.id}
        onClose={() => setDealPickerVisible(false)}
        onSelectDeal={handleDealSelected}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 14,
  },
  container: {
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 14,
  },
  formGroup: {
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  req: {
    color: '#EF4444',
  },
  dueHint: {
    fontSize: 10,
    fontWeight: '600',
    color: '#DC2626',
  },
  lockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lockedPillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  lockedDealBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  lockedDealText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dealPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 8,
  },
  dealPickerText: {
    flex: 1,
    fontSize: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  gridCol: {
    flex: 1,
    position: 'relative',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  selector: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dropdownMenu: {
    position: 'absolute',
    top: 58,
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    zIndex: 999,
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  dropdownItemText: {
    fontSize: 12,
    fontWeight: '600',
  },
  wordsBox: {
    backgroundColor: 'rgba(88, 99, 42, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    marginBottom: 10,
  },
  wordsText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#58632A',
    fontStyle: 'italic',
  },
  cashNoticeBox: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  cashNoticeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  particularsBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  particularsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  particularsTitle: {
    flex: 1,
    minWidth: 160,
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  stagePill: {
    backgroundColor: '#58632A',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  stagePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  particularsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    marginBottom: 12,
  },
  metaCell: {
    width: '50%',
  },
  metaLabel: {
    fontSize: 9,
    color: '#64748B',
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  metaVal: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 1,
  },
  insuranceTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginTop: 2,
  },
  insuranceTagText: {
    fontSize: 9,
    fontWeight: '700',
  },
  particularsFinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  finCol: {
    alignItems: 'center',
  },
  finColLabel: {
    fontSize: 9,
    color: '#64748B',
    marginBottom: 2,
  },
  finColVal: {
    fontSize: 13,
    fontWeight: '900',
  },
  itemsSection: {
    marginTop: 4,
    marginBottom: 10,
  },
  itemsSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemsSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
  },
  addItemBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  itemsList: {
    gap: 8,
  },
  itemCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  itemRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  itemDescInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
  },
  removeItemBtn: {
    padding: 4,
  },
  itemRowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemMiniCol: {},
  itemMiniLabel: {
    fontSize: 9,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 2,
  },
  itemMiniInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    fontSize: 12,
    textAlign: 'center',
  },
  itemAmountVal: {
    fontSize: 13,
    fontWeight: '800',
    paddingVertical: 5,
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 55,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#58632A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

