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
import { Percent, X } from 'lucide-react-native';
import { useTheme } from '../../../core/theme/ThemeContext';
import {
  extractApiErrorMessage,
  getApiResponseError,
  normalizeAccessoriesDiscount,
  parseAccessoriesNumeric,
} from '../../../core/utils/followUpOptions';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { dealService } from '../dealService';
import { Deal } from '../types';

interface UpdateDealDiscountModalProps {
  visible: boolean;
  deal: Deal | null;
  isAdminUser?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const UpdateDealDiscountModal: React.FC<UpdateDealDiscountModalProps> = ({
  visible,
  deal,
  isAdminUser = false,
  onClose,
  onSuccess,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [cashDiscount, setCashDiscount] = useState('0');
  const [accessoriesDiscount, setAccessoriesDiscount] = useState('0');
  const [otherDiscount, setOtherDiscount] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !deal) return;
    setCashDiscount(String(Number(deal.cash_discount ?? 0)));
    setAccessoriesDiscount(normalizeAccessoriesDiscount(deal.accessories_discount));
    setOtherDiscount(String(Number(deal.other_discount ?? 0)));
  }, [visible, deal]);

  if (!deal) return null;

  const cashNum = Math.max(0, Number(cashDiscount) || 0);
  const accStr = normalizeAccessoriesDiscount(accessoriesDiscount);
  const accNum = parseAccessoriesNumeric(accStr);
  const otherNum = Math.max(0, Number(otherDiscount) || 0);
  const totalDisc = Math.round((cashNum + accNum + otherNum) * 100) / 100;
  const totalAmt = Number(deal.total_amount || 0);
  const totalPaid = Number(deal.paid_amount ?? deal.total_paid ?? 0);
  const netPreview = Math.max(0, totalAmt - totalDisc);

  const handleSubmit = async () => {
    if (totalAmt > 0 && totalDisc > totalAmt) {
      showErrorToast('Invalid Discount', 'Total discount cannot exceed total deal amount.');
      return;
    }
    if (!isAdminUser && totalAmt > 0 && netPreview < totalPaid) {
      showErrorToast(
        'Invalid Discount',
        'Net deal amount after discount cannot be less than total paid amount.',
      );
      return;
    }

    setSubmitting(true);
    triggerHaptic('impactMedium');
    try {
      const res = await dealService.update(deal.id, {
        cash_discount: cashNum,
        accessories_discount: accStr || 0,
        other_discount: otherNum,
        discount_amount: totalDisc,
      });
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Update Failed', apiErr || 'Failed to update deal discount.');
        return;
      }
      showSuccessToast(
        'Discount Updated',
        res?.message ||
          (isAdminUser
            ? 'Deal discount updated!'
            : 'Discount approval request sent!'),
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      showErrorToast(
        'Update Failed',
        extractApiErrorMessage(err, 'Failed to update deal discount.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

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
                <Percent size={16} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: textMain }]} numberOfLines={1}>
                  Update Deal Discount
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
            contentContainerStyle={{ paddingBottom: 20 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.fieldLabel, { color: textMuted }]}>CASH DISCOUNT (₹)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: bgInput, borderColor: borderCol, color: textMain }]}
              keyboardType="numeric"
              value={cashDiscount}
              onChangeText={v => setCashDiscount(v.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              placeholderTextColor={textMuted}
            />

            <Text style={[styles.fieldLabel, { color: textMuted, marginTop: 12 }]}>
              ACCESSORIES DISCOUNT (₹ OR ITEM)
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: bgInput, borderColor: borderCol, color: textMain }]}
              value={accessoriesDiscount}
              onChangeText={setAccessoriesDiscount}
              placeholder="e.g. 5000 or Matting"
              placeholderTextColor={textMuted}
            />

            <Text style={[styles.fieldLabel, { color: textMuted, marginTop: 12 }]}>
              OTHER DISCOUNT (₹)
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: bgInput, borderColor: borderCol, color: textMain }]}
              keyboardType="numeric"
              value={otherDiscount}
              onChangeText={v => setOtherDiscount(v.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              placeholderTextColor={textMuted}
            />

            <View
              style={[
                styles.previewBox,
                { backgroundColor: isDark ? '#1E293B' : '#F8FAFC', borderColor: borderCol },
              ]}
            >
              <View>
                <Text style={[styles.previewLabel, { color: textMuted }]}>TOTAL DISCOUNT</Text>
                <Text style={[styles.previewVal, { color: '#DC2626' }]}>
                  ₹{totalDisc.toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.previewLabel, { color: textMuted }]}>NET DEAL VALUE</Text>
                <Text style={[styles.previewVal, { color: '#16A34A' }]}>
                  ₹{netPreview.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            <Text style={[styles.hintText, { color: textMuted }]}>
              {isAdminUser
                ? 'Direct Admin Approval: Discount changes will be approved immediately with no approval request.'
                : 'Submitting discount sends an approval request to Sales Manager / Super Admin.'}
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
                  {isAdminUser ? 'Save Discount' : 'Send Discount Request'}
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
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%' },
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
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 1 },
  body: { paddingHorizontal: 16, paddingTop: 14 },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
  },
  previewBox: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewLabel: { fontSize: 10, fontWeight: '700' },
  previewVal: { fontSize: 16, fontWeight: '900', marginTop: 2 },
  hintText: { fontSize: 11, marginTop: 10, marginBottom: 16 },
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

export default UpdateDealDiscountModal;
