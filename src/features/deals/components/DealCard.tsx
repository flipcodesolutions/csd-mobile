import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Calendar,
  ExternalLink,
  IndianRupee,
  MapPin,
  MoreVertical,
  Pencil,
  Percent,
  Phone,
  PlusCircle,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import { Deal } from '../types';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  formatAccessoriesDisplay,
  hasAccessoriesValue,
  normalizeAccessoriesDiscount,
  parseAccessoriesNumeric,
} from '../../../core/utils/followUpOptions';
import { isDealInsured } from '../../insurance/insuranceService';

interface DealCardProps {
  deal: Deal;
  isTrashView?: boolean;
  isAdminUser?: boolean;
  onCustomerPress: (deal: Deal) => void;
  onUpdateStage: (deal: Deal) => void;
  onUpdatePrice?: (deal: Deal) => void;
  onUpdateDiscount?: (deal: Deal) => void;
  onViewLedger: (deal: Deal) => void;
  onAddInvoice: (deal: Deal) => void;
  onRefundCancel?: (deal: Deal) => void;
  onRestore?: (deal: Deal) => void;
  onDelete?: (deal: Deal) => void;
  onSaveDiscount?: (
    deal: Deal,
    payload: {
      cash_discount: number;
      accessories_discount: string | number;
      other_discount: number;
      discount_amount: number;
    }
  ) => Promise<void>;
}

export const DealCard: React.FC<DealCardProps> = ({
  deal,
  isTrashView = false,
  isAdminUser = false,
  onCustomerPress,
  onUpdateStage,
  onUpdatePrice,
  onUpdateDiscount,
  onViewLedger,
  onAddInvoice,
  onRefundCancel,
  onRestore,
  onDelete,
  onSaveDiscount,
}) => {
  const { colors, isDark } = useTheme();
  const [editingDiscount, setEditingDiscount] = useState(false);
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [cashDisc, setCashDisc] = useState(String(Number(deal.cash_discount || 0)));
  const [accDisc, setAccDisc] = useState(normalizeAccessoriesDiscount(deal.accessories_discount));
  const [otherDisc, setOtherDisc] = useState(String(Number(deal.other_discount || 0)));

  const formatInr = (val?: number | string) => {
    const num = Number(val || 0);
    return '₹' + num.toLocaleString('en-IN');
  };

  const rawStageStr = String(deal.raw_status || deal.delivery_stage || deal.deal_status || '').toLowerCase();
  const discountApprovalStatus = (() => {
    if (deal.discount_approval_status) return String(deal.discount_approval_status).toLowerCase();
    if (rawStageStr === 'discount_pending') return 'pending';
    if (rawStageStr === 'discount_rejected') return 'rejected';
    if (Number(deal.discount_amount || 0) > 0 || hasAccessoriesValue(deal.accessories_discount)) return 'approved';
    return 'none';
  })();
  const isDiscountPending = discountApprovalStatus === 'pending';
  const isDiscountApproved = discountApprovalStatus === 'approved';
  const isDiscountRejected = discountApprovalStatus === 'rejected';

  const cashAmt = Number(deal.cash_discount || 0);
  const accRaw = deal.accessories_discount ?? 0;
  const hasAccAmt = hasAccessoriesValue(accRaw);
  const otherAmt = Number(deal.other_discount || 0);
  const hasBreakdown = cashAmt > 0 || hasAccAmt || otherAmt > 0;

  const netAmount = Number(deal.net_amount || deal.total_amount || 0);
  const paidAmount = Number(deal.paid_amount || deal.total_paid || 0);
  const balanceDue = Number(
    deal.balance_due !== undefined
      ? deal.balance_due
      : deal.balance_amount !== undefined
        ? deal.balance_amount
        : Math.max(0, netAmount - paidAmount)
  );

  const percentPaid = netAmount > 0 ? Math.min(100, Math.round((paidAmount / netAmount) * 100)) : 0;
  const isFullyPaid = balanceDue <= 0 || deal.payment_status === 'fully_paid' || percentPaid >= 100;
  const isCancelled =
    deal.deal_status?.toLowerCase() === 'cancelled' ||
    (deal as any).status?.toLowerCase() === 'cancelled' ||
    (deal.delivery_stage && deal.delivery_stage.toLowerCase().includes('cancel'));

  // Initials for FollowUp-style Avatar
  const initials = deal.customer_name
    ? deal.customer_name
      .trim()
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()
    : 'DL';

  // Delivery Stage Badge Styling (aligned with csd-front DELIVERY_STAGE_OPTIONS)
  const getStageBadge = (stage?: string) => {
    const raw = String(stage || deal.deal_status || 'booking_confirmed').trim().toLowerCase();
    if (raw === 'delivered' || raw.includes('delivered')) {
      return { bg: '#DCFCE7', text: '#15803D', label: 'Delivered' };
    }
    if (raw === 'po_released' || raw.includes('ready')) {
      return { bg: '#DBEAFE', text: '#1D4ED8', label: raw === 'po_released' ? 'PO Released' : 'Ready for Delivery' };
    }
    if (raw === 'loan_payment_done') {
      return { bg: '#E0F2FE', text: '#0369A1', label: 'Loan Payment Done' };
    }
    if (raw === 'customer_payment_done') {
      return { bg: '#E0F2FE', text: '#0369A1', label: 'Customer Payment Done' };
    }
    if (raw === 'demand_approval_done') {
      return { bg: '#E0F2FE', text: '#0369A1', label: 'Demand Approval Done' };
    }
    if (raw === 'csd_id_done') {
      return { bg: '#FEF3C7', text: '#B45309', label: 'CSD ID Done' };
    }
    if (raw === 'loan_sanction_done') {
      return { bg: '#FEF3C7', text: '#B45309', label: 'Loan Sanction Done' };
    }
    if (raw === 'demand_done') {
      return { bg: '#FEF3C7', text: '#B45309', label: 'Demand Done' };
    }
    if (raw.includes('transit')) {
      return { bg: '#E0F2FE', text: '#0369A1', label: 'In Transit' };
    }
    if (raw.includes('cancel') || raw.includes('discount_rejected')) {
      return { bg: '#FEE2E2', text: '#B91C1C', label: raw.includes('cancel') ? 'Cancelled' : 'Discount Rejected' };
    }
    if (raw.includes('discount_pending')) {
      return { bg: '#FEF3C7', text: '#B45309', label: 'Discount Pending' };
    }
    return { bg: '#DBEAFE', text: '#1D4ED8', label: 'Booking Confirmed' };
  };

  const stageBadge = getStageBadge(deal.delivery_stage || deal.deal_status);
  const hasInsurance =
    deal.has_insurance === true ||
    deal.has_insurance === 'Yes' ||
    String(deal.has_insurance) === '1' ||
    deal.insurance === 'Yes' ||
    deal.insurance === true ||
    !!deal.insurance_company ||
    !!deal.policy_number ||
    isDealInsured(deal.id) ||
    (typeof deal.notes === 'string' &&
      (deal.notes.toLowerCase().includes('insurance included: yes') ||
        deal.notes.toLowerCase().includes('insurance: yes') ||
        /insurance.*yes/i.test(deal.notes)));

  const vehicleTitle =
    deal.model_variant ||
    `${deal.brand_name || ''} ${deal.model_name || ''} ${deal.variant_name || ''}`.trim() ||
    'Standard Vehicle';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark ? '#101726' : '#FFFFFF',
          borderColor: isDark ? '#1E293B' : '#E2E8F0',
        },
      ]}
    >
      {/* 1. Header: Avatar Initials + Customer Info + Deal Ref & Stage */}
      <View style={styles.headerRow}>
        <View style={styles.customerLeft}>
          <TouchableOpacity
            style={[
              styles.avatarBadge,
              {
                backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                borderColor: isDark ? '#334155' : '#E2E8F0',
              },
            ]}
            onPress={() => {
              triggerHaptic();
              onCustomerPress(deal);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.avatarText, { color: isDark ? '#CBD5E1' : '#131C27' }]}>
              {initials}
            </Text>
          </TouchableOpacity>

          <View style={{ flex: 1, marginLeft: 10 }}>
            {/* Customer Name (Clickable -> Lead Detail) */}
            <TouchableOpacity
              style={styles.customerNameBtn}
              onPress={() => {
                triggerHaptic();
                onCustomerPress(deal);
              }}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text
                style={[
                  styles.customerName,
                  { color: isDark ? '#60A5FA' : '#1E3A8A' },
                ]}
                numberOfLines={1}
              >
                {deal.customer_name || 'Customer'}
              </Text>
              <ExternalLink size={12} color={isDark ? '#60A5FA' : '#1E3A8A'} strokeWidth={2.4} />
            </TouchableOpacity>

            {/* Sub-row: Phone & City */}
            <View style={styles.contactSubRow}>
              {deal.customer_phone ? (
                <View style={styles.contactItem}>
                  <Phone size={11} color="#64748B" />
                  <Text style={styles.contactText}>{deal.customer_phone}</Text>
                </View>
              ) : null}

              {(deal.customer_city || deal.city) ? (
                <View style={styles.contactItem}>
                  <MapPin size={11} color="#64748B" />
                  <Text style={styles.contactText}>{deal.customer_city || deal.city}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* Right Header: Deal Number Box & Delivery Stage */}
        <View style={styles.headerRightCol}>
          <TouchableOpacity
            style={styles.dealNoBox}
            onPress={() => {
              triggerHaptic();
              onViewLedger(deal);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.dealNoText}>{deal.deal_number || `DEAL-${deal.id}`}</Text>
          </TouchableOpacity>

          <View style={[styles.stageBadge, { backgroundColor: stageBadge.bg }]}>
            <Text style={[styles.stageBadgeText, { color: stageBadge.text }]}>
              {stageBadge.label}
            </Text>
          </View>
        </View>
      </View>

      {/* Price Edit Revision Status Banner (if applicable) */}
      {(() => {
        const prStatus = String(deal.price_revision_status || 'none').toLowerCase();
        if (prStatus === 'approved') {
          return (
            <View
              style={{
                marginBottom: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                borderWidth: 1,
                backgroundColor: isDark ? 'rgba(22, 163, 74, 0.14)' : '#DCFCE7',
                borderColor: isDark ? '#166534' : '#86EFAC',
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: isDark ? '#4ADE80' : '#15803D' }}>
                Price Edit: Approved
              </Text>
              {!!deal.price_revision_reason && (
                <Text style={{ fontSize: 10.5, color: isDark ? '#CBD5E1' : '#334155', marginTop: 1 }}>
                  {deal.price_revision_reason}
                </Text>
              )}
            </View>
          );
        }
        if (prStatus === 'rejected') {
          return (
            <View
              style={{
                marginBottom: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                borderWidth: 1,
                backgroundColor: isDark ? 'rgba(220, 38, 38, 0.14)' : '#FEE2E2',
                borderColor: isDark ? '#991B1B' : '#FCA5A5',
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: isDark ? '#F87171' : '#B91C1C' }}>
                Price Edit: Rejected
              </Text>
              {!!deal.price_revision_reason && (
                <Text style={{ fontSize: 10.5, color: isDark ? '#CBD5E1' : '#334155', marginTop: 1 }}>
                  {deal.price_revision_reason}
                </Text>
              )}
            </View>
          );
        }
        if (prStatus !== 'manager_pending' && prStatus !== 'admin_pending') return null;
        if (isAdminUser && prStatus === 'manager_pending') return null;
        const reqTotal = Number((deal.pending_price_breakdown as any)?.total_amount || 0);
        return (
          <View
            style={{
              marginBottom: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              borderWidth: 1,
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
              borderColor: isDark ? '#B45309' : '#FCD34D',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: isDark ? '#FCD34D' : '#92400E' }}>
              {prStatus === 'manager_pending'
                ? 'Price Edit: Manager Pending'
                : 'Price Edit: Admin Pending'}
            </Text>
            {reqTotal > 0 && (
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: isDark ? '#60A5FA' : '#1D4ED8' }}>
                New: {formatInr(reqTotal)}
              </Text>
            )}
          </View>
        );
      })()}

      {/* 2. Vehicle Specification & Badges */}
      <View style={styles.vehicleBox}>
        <Text
          style={[styles.vehicleTitle, { color: isDark ? '#F1F5F9' : '#0F172A' }]}
          numberOfLines={1}
        >
          {vehicleTitle}
        </Text>
        <View style={styles.badgeTagsRow}>
          <View
            style={[
              styles.specPill,
              { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
            ]}
          >
            <Text style={styles.specPillText}>
              Color: {deal.color || 'Standard'}
            </Text>
          </View>

          <View
            style={[
              styles.specPill,
              hasInsurance
                ? { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' }
                : { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
            ]}
          >
            <Text
              style={[
                styles.specPillText,
                hasInsurance && { color: '#15803D', fontWeight: '700' },
              ]}
            >
              {hasInsurance ? 'Insurance: Yes' : 'Insurance: No'}
            </Text>
          </View>

          {deal.vin_chassis_number ? (
            <View
              style={[
                styles.specPill,
                { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
              ]}
            >
              <Text style={styles.specPillText} numberOfLines={1}>
                VIN: {deal.vin_chassis_number}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* 3. Financials & Payment Progress */}
      <View
        style={[
          styles.financialBox,
          {
            backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
            borderColor: isDark ? '#334155' : '#E2E8F0',
          },
        ]}
      >
        <View style={styles.financialTopRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.finLabel}>Deal Value</Text>
            <Text style={[styles.finValue, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
              {formatInr(netAmount)}
            </Text>
            {(Number(deal.discount_amount || 0) > 0 || hasAccAmt) && !isDiscountRejected && (
              <Text style={styles.discText}>
                Incl. {formatInr(deal.discount_amount)} disc.
                {hasBreakdown
                  ? ` (C: ${formatInr(cashAmt)} • A: ${formatAccessoriesDisplay(accRaw)} • O: ${formatInr(otherAmt)})`
                  : ''}
              </Text>
            )}
          </View>

          <View style={styles.paymentStatusCol}>
            <View
              style={[
                styles.paymentBadge,
                isFullyPaid ? styles.fullyPaidBadge : styles.partialBadge,
              ]}
            >
              <Text
                style={[
                  styles.paymentBadgeText,
                  isFullyPaid ? styles.fullyPaidText : styles.partialText,
                ]}
              >
                {isFullyPaid ? 'Fully Paid' : 'Partially Paid'}
              </Text>
            </View>
            <Text style={styles.percentText}>{percentPaid}%</Text>
          </View>
        </View>

        {/* Discount Approval Status Strip (aligned with csd-front 90640f4) */}
        <View
          style={{
            marginTop: 8,
            marginBottom: 4,
            paddingTop: 6,
            borderTopWidth: 1,
            borderTopColor: isDark ? '#1E293B' : '#E2E8F0',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {isDiscountPending ? (
                <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#B45309' }}>
                    ⏳ Discount Pending Approval
                  </Text>
                </View>
              ) : isDiscountApproved ? (
                <View style={{ backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#15803D' }}>
                    ✓ Discount Approved
                  </Text>
                </View>
              ) : isDiscountRejected ? (
                <View style={{ backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#B91C1C' }}>
                    ✕ Discount Rejected (Original Price)
                  </Text>
                </View>
              ) : (
                <View style={{ backgroundColor: isDark ? '#1E293B' : '#E2E8F0', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '600', color: isDark ? '#94A3B8' : '#475569' }}>
                    No Discount
                  </Text>
                </View>
              )}

              {isDiscountPending && (
                <Text style={{ fontSize: 10, fontWeight: '600', color: '#D97706' }}>
                  Add Bill locked
                </Text>
              )}
            </View>

            {(isAdminUser || isDiscountPending) && !isTrashView && !isCancelled && onSaveDiscount && (
              <TouchableOpacity
                onPress={() => {
                  triggerHaptic('selection');
                  setCashDisc(String(Number(deal.cash_discount || 0)));
                  setAccDisc(normalizeAccessoriesDiscount(deal.accessories_discount));
                  setOtherDisc(String(Number(deal.other_discount || 0)));
                  setEditingDiscount((prev) => !prev);
                }}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 6,
                  backgroundColor: isDark ? '#1E293B' : '#EFF6FF',
                  borderWidth: 1,
                  borderColor: isDark ? '#334155' : '#BFDBFE',
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#2563EB' }}>
                  {editingDiscount ? 'Close Edit' : 'Edit Discount'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {editingDiscount && (isAdminUser || isDiscountPending) && onSaveDiscount && (
            <View
              style={{
                marginTop: 8,
                padding: 8,
                borderRadius: 8,
                backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                borderWidth: 1,
                borderColor: isDark ? '#334155' : '#CBD5E1',
              }}
            >
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#64748B', marginBottom: 3 }}>
                    CASH (₹)
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: isDark ? '#475569' : '#CBD5E1',
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      fontSize: 12,
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    }}
                    value={cashDisc}
                    onChangeText={(t) => setCashDisc(t.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#64748B', marginBottom: 3 }}>
                    ACC. (₹ / Note)
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: isDark ? '#475569' : '#CBD5E1',
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      fontSize: 12,
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    }}
                    value={accDisc}
                    onChangeText={setAccDisc}
                    placeholder="0 or text"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#64748B', marginBottom: 3 }}>
                    OTHER (₹)
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: isDark ? '#475569' : '#CBD5E1',
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      fontSize: 12,
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    }}
                    value={otherDisc}
                    onChangeText={(t) => setOtherDisc(t.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <TouchableOpacity
                  onPress={() => setEditingDiscount(false)}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: isDark ? '#334155' : '#E2E8F0' }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: isDark ? '#E2E8F0' : '#334155' }}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={savingDiscount}
                  onPress={async () => {
                    const c = Math.max(0, Number(cashDisc || 0));
                    const accNormalized = normalizeAccessoriesDiscount(accDisc);
                    const aNum = parseAccessoriesNumeric(accNormalized);
                    const o = Math.max(0, Number(otherDisc || 0));
                    const sum = c + aNum + o;
                    if (sum > Number(deal.total_amount || 0)) {
                      Alert.alert('Invalid Discount', 'Total discount cannot exceed Deal Total Amount.');
                      return;
                    }
                    try {
                      setSavingDiscount(true);
                      await onSaveDiscount(deal, {
                        cash_discount: c,
                        accessories_discount: accNormalized,
                        other_discount: o,
                        discount_amount: sum,
                      });
                      setEditingDiscount(false);
                    } finally {
                      setSavingDiscount(false);
                    }
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 6, backgroundColor: '#2563EB' }}
                >
                  {savingDiscount ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                      Save Discount
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Progress Bar */}
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressBar,
              {
                width: `${percentPaid}%`,
                backgroundColor: isFullyPaid ? '#16A34A' : '#D97706',
              },
            ]}
          />
        </View>

        <View style={styles.paidDueRow}>
          <Text style={styles.paidAmountText}>
            Paid: <Text style={{ fontWeight: '700' }}>{formatInr(paidAmount)}</Text>
          </Text>
          <Text
            style={[
              styles.dueAmountText,
              balanceDue > 0 && { color: '#DC2626', fontWeight: '700' },
            ]}
          >
            Due: {formatInr(balanceDue)}
          </Text>
        </View>
      </View>

      {/* 4. Delivery Date Footnote */}
      <View style={styles.deliveryDateRow}>
        <Calendar size={12} color="#64748B" />
        <Text style={styles.deliveryDateText}>
          Delivery:{' '}
          <Text style={{ fontWeight: '700', color: isDark ? '#CBD5E1' : '#334155' }}>
            {deal.expected_delivery_date || 'Pending Allocation'}
          </Text>
        </Text>
      </View>

      {/* 5. Bottom Action Buttons Toolbar */}
      <View
        style={[
          styles.actionsBar,
          { borderTopColor: isDark ? '#1E293B' : '#F1F5F9' },
        ]}
      >
        {!isTrashView ? (
          <>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onViewLedger(deal)}
              activeOpacity={0.7}
            >
              <Receipt size={12} color="#059669" />
              <Text style={[styles.actionBtnText, { color: '#059669' }]} numberOfLines={1}>
                Ledger
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.actionBtn,
                {
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                  borderColor: isDark ? '#334155' : '#CBD5E1',
                  borderWidth: 1,
                  borderRadius: 8,
                  paddingHorizontal: 12,
                },
              ]}
              onPress={() => {
                triggerHaptic('selection');
                setShowActionMenu(true);
              }}
              activeOpacity={0.7}
            >
              <MoreVertical size={13} color={isDark ? '#E2E8F0' : '#0F172A'} />
              <Text
                style={[
                  styles.actionBtnText,
                  { color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: '800' },
                ]}
              >
                Actions
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            {onRestore && (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onRestore(deal)}
                activeOpacity={0.7}
              >
                <RotateCcw size={13} color="#2563EB" />
                <Text style={[styles.actionBtnText, { color: '#2563EB' }]}>Restore</Text>
              </TouchableOpacity>
            )}
            {onDelete && (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onDelete(deal)}
                activeOpacity={0.7}
              >
                <Trash2 size={13} color="#EF4444" />
                <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* 3-Dot Actions Menu Modal */}
      <Modal
        visible={showActionMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowActionMenu(false)}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.45)',
            justifyContent: 'flex-end',
          }}
          activeOpacity={1}
          onPress={() => setShowActionMenu(false)}
        >
          <View
            style={{
              backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              paddingBottom: 28,
              gap: 4,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: isDark ? '#1E293B' : '#E2E8F0',
                marginBottom: 6,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: isDark ? '#F8FAFC' : '#0F172A' }}>
                {deal.deal_number || `DEAL-${deal.id}`} • Actions
              </Text>
              <TouchableOpacity onPress={() => setShowActionMenu(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
              onPress={() => {
                setShowActionMenu(false);
                onUpdateStage(deal);
              }}
            >
              <Pencil size={17} color="#1E3A8A" />
              <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#E2E8F0' : '#0F172A' }}>
                Update Deal &amp; Delivery Stage
              </Text>
            </TouchableOpacity>

            {onUpdatePrice && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                onPress={() => {
                  setShowActionMenu(false);
                  onUpdatePrice(deal);
                }}
              >
                <IndianRupee size={17} color="#0284C7" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#E2E8F0' : '#0F172A' }}>
                  Update Deal Price
                </Text>
              </TouchableOpacity>
            )}

            {(onUpdateDiscount || onSaveDiscount) && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                onPress={() => {
                  setShowActionMenu(false);
                  if (onUpdateDiscount) {
                    onUpdateDiscount(deal);
                  } else {
                    setCashDisc(String(Number(deal.cash_discount || 0)));
                    setAccDisc(normalizeAccessoriesDiscount(deal.accessories_discount));
                    setOtherDisc(String(Number(deal.other_discount || 0)));
                    setEditingDiscount(true);
                  }
                }}
              >
                <Percent size={17} color="#D97706" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#E2E8F0' : '#0F172A' }}>
                  Update Deal Discount
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
              onPress={() => {
                setShowActionMenu(false);
                onViewLedger(deal);
              }}
            >
              <Receipt size={17} color="#059669" />
              <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#E2E8F0' : '#0F172A' }}>
                View Ledger
              </Text>
            </TouchableOpacity>

            {!isFullyPaid && balanceDue > 0 && !isDiscountPending && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                onPress={() => {
                  setShowActionMenu(false);
                  onAddInvoice(deal);
                }}
              >
                <PlusCircle size={17} color="#EE6800" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#EE6800' }}>
                  + Add Bill
                </Text>
              </TouchableOpacity>
            )}

            {!isFullyPaid && !isCancelled && onRefundCancel && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                onPress={() => {
                  setShowActionMenu(false);
                  onRefundCancel(deal);
                }}
              >
                <RotateCcw size={17} color="#DC2626" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#DC2626' }}>
                  Cancel Deal / Money Return
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  customerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  avatarBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  customerNameBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customerName: {
    fontSize: 14,
    fontWeight: '800',
    maxWidth: 160,
  },
  contactSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  contactText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  headerRightCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  dealNoBox: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  dealNoText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  stageBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stageBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
  vehicleBox: {
    marginBottom: 10,
  },
  vehicleTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 5,
  },
  badgeTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  specPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  specPillText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  financialBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
  },
  financialTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  finLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  finValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 1,
  },
  discText: {
    fontSize: 10,
    color: '#059669',
    fontWeight: '600',
    marginTop: 1,
  },
  paymentStatusCol: {
    alignItems: 'flex-end',
  },
  paymentBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fullyPaidBadge: {
    backgroundColor: '#DCFCE7',
  },
  partialBadge: {
    backgroundColor: '#FEF3C7',
  },
  paymentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  fullyPaidText: {
    color: '#15803D',
  },
  partialText: {
    color: '#B45309',
  },
  percentText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
    marginTop: 2,
  },
  progressTrack: {
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
    marginVertical: 6,
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
  paidDueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  paidAmountText: {
    fontSize: 11,
    color: '#059669',
  },
  dueAmountText: {
    fontSize: 11,
    color: '#64748B',
  },
  deliveryDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  deliveryDateText: {
    fontSize: 11,
    color: '#64748B',
  },
  actionsBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 4.5,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
  },
  actionBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  addBillBtn: {
    backgroundColor: 'rgba(238, 104, 0, 0.08)',
  },
  cancelRefundBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
});
