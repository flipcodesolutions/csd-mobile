import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { IndianRupee, X } from 'lucide-react-native';
import { useTheme } from '../../../core/theme/ThemeContext';
import {
  EMPTY_PRICE_BREAKDOWN,
  fetchVariantRtoRates,
  normalizePriceBreakdown,
  PRICE_BREAKDOWN_FIELDS,
  PriceBreakdown,
  sumPriceBreakdown,
} from '../../../core/utils/priceBreakdown';
import { extractApiErrorMessage, getApiResponseError } from '../../../core/utils/followUpOptions';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { dealService } from '../dealService';
import { Deal } from '../types';

interface UpdateDealPriceModalProps {
  visible: boolean;
  deal: Deal | null;
  isAdminUser?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const RTO_TYPES: { key: 'gujarat_rto' | 'bh_rto' | 'crtm'; label: string }[] = [
  { key: 'gujarat_rto', label: 'Gujarat RTO' },
  { key: 'bh_rto', label: 'BH RTO' },
  { key: 'crtm', label: 'CRTM' },
];

export const UpdateDealPriceModal: React.FC<UpdateDealPriceModalProps> = ({
  visible,
  deal,
  isAdminUser = false,
  onClose,
  onSuccess,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [breakdown, setBreakdown] = useState<PriceBreakdown>(EMPTY_PRICE_BREAKDOWN);
  const [reason, setReason] = useState('');
  const [rtoType, setRtoType] = useState<'gujarat_rto' | 'bh_rto' | 'crtm'>('gujarat_rto');
  const [variantRates, setVariantRates] = useState<{
    gujarat_rto: number;
    bh_rto: number;
    crtm: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !deal) return;
    const normalized = normalizePriceBreakdown(deal.price_breakdown, deal.total_amount);
    setBreakdown(normalized);
    setReason('');
    setRtoType('gujarat_rto');
    setVariantRates(null);

    let active = true;
    fetchVariantRtoRates({
      variantId: (deal as any).lead?.variant_id || (deal as any).variant_id,
      modelVariant: deal.model_variant,
    }).then(rates => {
      if (!active || !rates) return;
      setVariantRates(rates);
      const currentRto = Number(normalized.rto || 0);
      if (currentRto === rates.bh_rto && rates.bh_rto > 0) setRtoType('bh_rto');
      else if (currentRto === rates.crtm && rates.crtm > 0) setRtoType('crtm');
      else setRtoType('gujarat_rto');
    });

    return () => {
      active = false;
    };
  }, [visible, deal]);

  const handleRtoTypeChange = (nextType: 'gujarat_rto' | 'bh_rto' | 'crtm') => {
    triggerHaptic('selection');
    setRtoType(nextType);
    if (variantRates && variantRates[nextType] !== undefined) {
      const nextVal = Math.max(0, Number(variantRates[nextType]) || 0);
      setBreakdown(prev => ({ ...prev, rto: nextVal }));
    }
  };

  const totalVehiclePrice = sumPriceBreakdown(breakdown);

  const handleSubmit = async () => {
    if (!deal) return;
    if (totalVehiclePrice <= 0) {
      showErrorToast('Invalid Price', 'Total vehicle price must be greater than 0.');
      return;
    }

    setSubmitting(true);
    triggerHaptic('impactMedium');
    try {
      const res = await dealService.update(deal.id, {
        price_breakdown: breakdown,
        total_amount: totalVehiclePrice,
        price_revision_reason: reason.trim() || 'Deal price updated',
      });
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Update Failed', apiErr || 'Failed to update deal price.');
        return;
      }
      showSuccessToast(
        'Price Updated',
        res?.message || 'Deal price updated successfully!',
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      showErrorToast(
        'Update Failed',
        extractApiErrorMessage(err, 'Failed to update deal price.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!deal) return null;

  const bgSheet = isDark ? '#0F172A' : '#FFFFFF';
  const bgInput = isDark ? '#1E293B' : '#F8FAFC';
  const borderCol = isDark ? '#334155' : '#E2E8F0';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <View style={[styles.sheet, { backgroundColor: bgSheet, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <View style={styles.iconWrap}>
                <IndianRupee size={16} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: textMain }]} numberOfLines={1}>
                  Update Deal Price
                </Text>
                <Text style={[styles.subtitle, { color: textMuted }]} numberOfLines={1}>
                  {deal.deal_number} • {deal.customer_name}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={20} color={textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* RTO Type Selector */}
            <Text style={[styles.sectionLabel, { color: textMuted }]}>RTO / REGISTRATION TYPE</Text>
            <View style={styles.rtoRow}>
              {RTO_TYPES.map(rt => {
                const active = rtoType === rt.key;
                const rateVal = variantRates ? variantRates[rt.key] : undefined;
                return (
                  <TouchableOpacity
                    key={rt.key}
                    style={[
                      styles.rtoChip,
                      {
                        backgroundColor: active ? colors.primary : bgInput,
                        borderColor: active ? colors.primary : borderCol,
                      },
                    ]}
                    onPress={() => handleRtoTypeChange(rt.key)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.rtoLabel, { color: active ? '#FFFFFF' : textMain }]}>
                      {rt.label}
                    </Text>
                    {rateVal !== undefined && rateVal > 0 && (
                      <Text style={[styles.rtoRate, { color: active ? '#E0E7FF' : textMuted }]}>
                        ₹{rateVal.toLocaleString('en-IN')}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 9-Head Price Breakdown Inputs */}
            <Text style={[styles.sectionLabel, { color: textMuted, marginTop: 12 }]}>
              9-HEAD PRICE BREAKDOWN
            </Text>
            <View style={styles.grid}>
              {PRICE_BREAKDOWN_FIELDS.map(field => (
                <View key={field.key} style={styles.gridItem}>
                  <Text style={[styles.fieldLabel, { color: textMuted }]}>{field.label}</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: bgInput, borderColor: borderCol, color: textMain },
                    ]}
                    keyboardType="numeric"
                    value={breakdown[field.key] ? String(breakdown[field.key]) : ''}
                    placeholder="0"
                    placeholderTextColor={textMuted}
                    onChangeText={val => {
                      const num = Math.max(0, Number(val.replace(/[^0-9.]/g, '')) || 0);
                      setBreakdown(prev => ({ ...prev, [field.key]: num }));
                    }}
                  />
                </View>
              ))}
            </View>

            {/* Total Preview */}
            <View
              style={[
                styles.totalBox,
                { backgroundColor: isDark ? '#1E293B' : '#EFF6FF', borderColor: isDark ? '#334155' : '#BFDBFE' },
              ]}
            >
              <Text style={[styles.totalLabel, { color: textMuted }]}>NEW TOTAL VEHICLE PRICE</Text>
              <Text style={[styles.totalValue, { color: isDark ? '#60A5FA' : '#1D4ED8' }]}>
                ₹{totalVehiclePrice.toLocaleString('en-IN')}
              </Text>
            </View>

            {/* Reason */}
            <Text style={[styles.sectionLabel, { color: textMuted, marginTop: 12 }]}>
              PRICE REVISION REASON
            </Text>
            <TextInput
              style={[
                styles.reasonInput,
                { backgroundColor: bgInput, borderColor: borderCol, color: textMain },
              ]}
              placeholder="Enter reason for price update..."
              placeholderTextColor={textMuted}
              value={reason}
              onChangeText={setReason}
              multiline
            />

            <Text style={[styles.hintText, { color: textMuted }]}>
              {isAdminUser
                ? 'Direct Admin Update: Price change applies immediately.'
                : 'Submitting sends a price revision approval request to Sales Manager / Super Admin.'}
            </Text>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: borderCol }]}>
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: borderCol }]}
              onPress={onClose}
              disabled={submitting}
            >
              <Text style={[styles.cancelText, { color: textMuted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>
                  {isAdminUser ? 'Save Price' : 'Request Price Update'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '88%' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 1 },
  body: { paddingHorizontal: 16, paddingTop: 12 },
  sectionLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4, marginBottom: 6 },
  rtoRow: { flexDirection: 'row', gap: 8 },
  rtoChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  rtoLabel: { fontSize: 11.5, fontWeight: '700' },
  rtoRate: { fontSize: 10.5, fontWeight: '600', marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gridItem: { width: '48.5%' },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '700',
  },
  totalBox: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { fontSize: 11, fontWeight: '800' },
  totalValue: { fontSize: 17, fontWeight: '900' },
  reasonInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  hintText: { fontSize: 11, marginTop: 8, marginBottom: 16 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 13.5, fontWeight: '700' },
  saveBtn: {
    flex: 1.5,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});

export default UpdateDealPriceModal;
