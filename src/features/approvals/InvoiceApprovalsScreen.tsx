import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Check, CheckCircle2, Receipt, Search, User, X } from 'lucide-react-native';
import { appStorage } from '../../core/storage/storage';
import { normalizeAppRole } from '../../core/utils/roleUtils';
import {
  extractApiErrorMessage,
  getApiResponseError,
} from '../../core/utils/followUpOptions';
import { triggerHaptic } from '../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../core/utils/toast';
import { dealService } from '../deals/dealService';
import { leadApi } from '../leads/leadService';
import { CustomerLead } from '../leads/types';
import { LeadProfileModal } from '../leads/components/LeadProfileModal';

export const InvoiceApprovalsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [activeProfileLead, setActiveProfileLead] = useState<CustomerLead | null>(null);

  const handleCustomerPress = async (item: any) => {
    triggerHaptic('selection');
    const leadId = Number(item.lead_id || item.deal?.lead_id || item.lead?.id || 0);
    if (leadId) {
      try {
        const res = await leadApi.getById(leadId);
        const fullLead = res?.data || res;
        if (fullLead && (fullLead.name || fullLead.id)) {
          setActiveProfileLead(fullLead);
          setProfileModalVisible(true);
          return;
        }
      } catch {
        // Fallback to synthetic lead
      }
    }
    const syntheticLead: CustomerLead = {
      id: leadId || Number(item.deal_id || item.id || 0),
      name: item.deal?.customer_name || item.lead?.name || item.customer_name || 'Customer',
      phone: item.deal?.customer_phone || item.lead?.phone || item.customer_phone || '',
      email: item.deal?.customer_email || '',
      city: item.deal?.customer_city || '',
      vehicle_segment: '4 Wheeler',
      model_variant: item.deal?.model_variant || item.model_variant || '',
      priority: 'Hot',
      status_name: item.deal?.deal_status || 'Deal Confirmed',
      assigned_user_name: item.recorded_by_name || item.recorded_by?.name || '',
    };
    setActiveProfileLead(syntheticLead);
    setProfileModalVisible(true);
  };

  useEffect(() => {
    appStorage.getUserProfile().then(p => {
      setIsAdmin(normalizeAppRole(p?.role) === 'Super Admin');
    });
  }, []);

  const fetchPending = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const profile = await appStorage.getUserProfile();
      const role = normalizeAppRole(profile?.role);
      const targetStage =
        role === 'Super Admin'
          ? 'admin_pending'
          : role === 'Accountant'
            ? 'accountant_pending'
            : '';
      if (!targetStage) {
        setPayments([]);
        return;
      }
      const res: any = await dealService.getAllPayments({
        approval_stage: targetStage,
        page: 1,
        per_page: 200,
      });
      const raw = res?.data?.data || res?.data || [];
      let list = Array.isArray(raw) ? raw : [];
      const pag = res?.pagination || res?.data?.pagination || res?.meta;
      const lastPage = Number(pag?.last_page || 1);
      if (lastPage > 1) {
        const rest = await Promise.all(
          Array.from({ length: lastPage - 1 }, (_, i) => i + 2).map(p =>
            dealService.getAllPayments({ approval_stage: targetStage, page: p, per_page: 200 }).catch(() => null),
          ),
        );
        rest.forEach((r: any) => {
          const items = r?.data?.data || r?.data;
          if (Array.isArray(items)) list = [...list, ...items];
        });
      }
      const pending = list.filter((p: any) => {
        const st = String(p.approval_stage || '').toLowerCase();
        return st === targetStage;
      });
      setPayments(pending);
    } catch (err: any) {
      showErrorToast(
        'Load Failed',
        extractApiErrorMessage(err, 'Could not load invoice approvals.'),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const handleApprove = async (payment: any) => {
    triggerHaptic('impactMedium');
    setActionLoadingId(payment.id);
    try {
      const res = await dealService.approveInvoicePayment(payment.id);
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Approval Failed', apiErr || 'Could not approve invoice.');
        return;
      }
      showSuccessToast(
        'Approved',
        res?.message || 'Invoice payment approved successfully!',
      );
      setPayments(prev => prev.filter(p => p.id !== payment.id));
    } catch (err: any) {
      showErrorToast(
        'Approval Failed',
        extractApiErrorMessage(err, 'Could not approve invoice.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    triggerHaptic('notificationWarning');
    setActionLoadingId(rejectTarget.id);
    try {
      const res = await dealService.rejectInvoicePayment(
        rejectTarget.id,
        rejectReason.trim() || 'Invoice rejected',
      );
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Reject Failed', apiErr || 'Could not reject invoice.');
        return;
      }
      showSuccessToast('Rejected', res?.message || 'Invoice payment rejected.');
      setPayments(prev => prev.filter(p => p.id !== rejectTarget.id));
      setRejectTarget(null);
      setRejectReason('');
    } catch (err: any) {
      showErrorToast(
        'Reject Failed',
        extractApiErrorMessage(err, 'Could not reject invoice.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const fmt = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

  const filteredPayments = payments.filter((p: any) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const customer = String(p.deal?.customer_name || p.customer_name || '').toLowerCase();
    const dealNo = String(p.deal?.deal_number || '').toLowerCase();
    const invNo = String(p.invoice_no || p.invoice_number || p.receipt_number || '').toLowerCase();
    const sender = String(
      p.recorded_by_name ||
        p.recorded_by?.name ||
        p.requested_by_name ||
        p.created_by_name ||
        p.user?.name ||
        '',
    ).toLowerCase();
    const phone = String(p.deal?.customer_phone || p.customer_phone || '').toLowerCase();
    return (
      customer.includes(q) ||
      dealNo.includes(q) ||
      invNo.includes(q) ||
      sender.includes(q) ||
      phone.includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredPayments}
        keyExtractor={item => `ia-${item.id}`}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 12,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchPending(true)}
            tintColor="#0D1527"
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <View style={styles.headerBox}>
              <View style={styles.headerIcon}>
                <Receipt size={18} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>Invoice Approvals</Text>
                <Text style={styles.headerSub}>
                  {isAdmin
                    ? 'Awaiting Admin Final Approval'
                    : 'Awaiting Accountant Review'}
                </Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>
                  {filteredPayments.length} Requests
                </Text>
              </View>
            </View>

            <View style={styles.searchBox}>
              <Search size={15} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search invoice, customer, sender..."
                placeholderTextColor="#94A3B8"
                value={searchTerm}
                onChangeText={setSearchTerm}
              />
              {!!searchTerm && (
                <TouchableOpacity onPress={() => setSearchTerm('')}>
                  <X size={15} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color="#0D1527" />
              <Text style={styles.emptySub}>Loading invoice approvals...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <CheckCircle2 size={36} color="#16A34A" />
              <Text style={styles.emptyTitle}>All Invoices Verified</Text>
              <Text style={styles.emptySub}>
                No pending invoice payments awaiting approval.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const isProcessing = actionLoadingId === item.id;
          const stage = String(item.approval_stage || '').toLowerCase();
          const customer =
            item.deal?.customer_name || item.customer_name || 'Customer';
          const phone = item.deal?.customer_phone || item.customer_phone || '';
          const vehicle =
            item.deal?.model_variant || item.model_variant || '';
          const dealNo = item.deal?.deal_number || `DEAL-${item.deal_id}`;
          const invNo =
            item.invoice_no || item.invoice_number || item.receipt_number || `#${item.id}`;
          const invDate =
            item.payment_date || item.created_at?.slice(0, 10) || '-';
          const modeLabel = String(item.payment_mode || 'CASH').toUpperCase();
          const refOrRec =
            item.transaction_reference || item.received_by || '';
          const payTypeLabel = String(item.payment_type || 'Installment')
            .replace(/_/g, ' ')
            .replace(/\b\w/g, c => c.toUpperCase());
          const reqByName =
            item.recorded_by_name ||
            item.recorded_by?.name ||
            item.requested_by_name ||
            item.created_by_name ||
            item.user?.name ||
            'Staff';
          const reqByRole =
            item.recorded_by?.role ||
            item.requested_by_role ||
            item.user?.role ||
            '';

          return (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.dealNum}>{invNo}</Text>
                    <Text style={styles.dateSub}>{invDate}</Text>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleCustomerPress(item)}
                  >
                    <Text
                      style={[
                        styles.customerName,
                        { color: '#2563EB', textDecorationLine: 'underline' },
                      ]}
                    >
                      {customer}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.metaText}>
                    {dealNo}
                    {phone ? ` • ${phone}` : ''}
                  </Text>
                  {!!vehicle && (
                    <Text style={styles.vehicleText} numberOfLines={1}>
                      {vehicle}
                    </Text>
                  )}
                </View>
                <View
                  style={[
                    styles.stagePill,
                    {
                      backgroundColor:
                        stage === 'accountant_pending' ? '#FEF3C7' : '#DBEAFE',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stageText,
                      {
                        color:
                          stage === 'accountant_pending' ? '#B45309' : '#1D4ED8',
                      },
                    ]}
                  >
                    {stage === 'accountant_pending'
                      ? 'Accountant Pending'
                      : 'Admin Pending'}
                  </Text>
                </View>
              </View>

              <View style={styles.amountBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.amountLbl}>MODE &amp; REF</Text>
                  <View style={styles.modePill}>
                    <Text style={styles.modePillText}>{modeLabel}</Text>
                  </View>
                  {!!refOrRec && (
                    <Text style={styles.metaText} numberOfLines={1}>
                      {refOrRec}
                    </Text>
                  )}
                </View>

                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={styles.amountLbl}>AMOUNT</Text>
                  <Text style={styles.amountVal}>
                    {fmt(Number(item.amount || 0))}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    {payTypeLabel}
                  </Text>
                </View>

                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={styles.amountLbl}>REQUESTED BY</Text>
                  {!!reqByName ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
                      <User size={11} color="#2563EB" />
                      <Text style={styles.reqNameText} numberOfLines={1}>
                        {reqByName}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.metaText}>—</Text>
                  )}
                  {!!reqByRole && (
                    <Text style={styles.metaText} numberOfLines={1}>
                      {reqByRole}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.btn, styles.rejectBtn]}
                  onPress={() => {
                    setRejectTarget(item);
                    setRejectReason('');
                  }}
                  disabled={isProcessing}
                >
                  <X size={14} color="#DC2626" />
                  <Text style={styles.rejectText}>Reject</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.approveBtn]}
                  onPress={() => handleApprove(item)}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Check size={14} color="#FFFFFF" />
                      <Text style={styles.approveText}>
                        {isAdmin ? 'Final Approve' : 'Verify & Send to Admin'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Invoice Payment</Text>
            <Text style={styles.modalSub}>
              Amount: {fmt(Number(rejectTarget?.amount || 0))}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter rejection reason..."
              placeholderTextColor="#94A3B8"
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
            />
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.btn, styles.cancelBtn]}
                onPress={() => setRejectTarget(null)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: '#DC2626', flex: 1.3 }]}
                onPress={handleConfirmReject}
              >
                <Text style={styles.approveText}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <LeadProfileModal
        visible={profileModalVisible}
        lead={activeProfileLead}
        onClose={() => setProfileModalVisible(false)}
        onCall={phone => {
          const cleaned = String(phone || '').replace(/[^\d+]/g, '');
          if (cleaned) {
            Linking.openURL(`tel:${cleaned}`).catch(() => {});
          }
        }}
        onConvertToDeal={() => setProfileModalVisible(false)}
        onSendQuotation={ld => {
          setProfileModalVisible(false);
          navigation.navigate('send-quotation', { leadId: ld?.id });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  headerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  dealNum: { fontSize: 11, fontWeight: '800', color: '#2563EB' },
  customerName: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  metaText: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  stagePill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  stageText: { fontSize: 10.5, fontWeight: '700' },
  amountBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  amountLbl: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  amountVal: { fontSize: 16, fontWeight: '800', color: '#16A34A', marginTop: 2 },
  dateVal: { fontSize: 12.5, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 10,
  },
  rejectBtn: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FECACA' },
  rejectText: { fontSize: 12.5, fontWeight: '700', color: '#DC2626' },
  approveBtn: { flex: 1.5, backgroundColor: '#0D1527' },
  approveText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 12, color: '#64748B' },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    minHeight: 70,
    textAlignVertical: 'top',
    color: '#0F172A',
  },
  cancelBtn: { borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  cancelText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  countPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  countPillText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A', paddingVertical: 0 },
  dateSub: { fontSize: 10.5, color: '#64748B', fontWeight: '600' },
  vehicleText: { fontSize: 11.5, fontWeight: '700', color: '#334155', marginTop: 2 },
  modePill: {
    alignSelf: 'flex-start',
    marginTop: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  modePillText: { fontSize: 10, fontWeight: '800', color: '#0F172A' },
  reqNameText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
});
