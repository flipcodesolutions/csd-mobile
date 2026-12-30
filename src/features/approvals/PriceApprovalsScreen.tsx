import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CheckCircle2, Eye, Search, Tag, User, X } from 'lucide-react-native';
import { appStorage } from '../../core/storage/storage';
import { normalizeAppRole } from '../../core/utils/roleUtils';
import {
  extractApiErrorMessage,
  getApiResponseError,
} from '../../core/utils/followUpOptions';
import {
  normalizePriceBreakdown,
  PRICE_BREAKDOWN_FIELDS,
  sumPriceBreakdown,
} from '../../core/utils/priceBreakdown';
import { triggerHaptic } from '../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../core/utils/toast';
import { dealService } from '../deals/dealService';
import { Deal } from '../deals/types';

export const PriceApprovalsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<string>('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Reject Modal & View Breakup Modal
  const [searchTerm, setSearchTerm] = useState('');
  const [viewBreakupDeal, setViewBreakupDeal] = useState<Deal | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Deal | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    appStorage.getUserProfile().then(p => {
      const normalized = normalizeAppRole(p?.role);
      setUserRole(normalized);
      setIsAdmin(normalized === 'Super Admin');
    });
  }, []);

  const fetchPending = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const profile = await appStorage.getUserProfile();
      const role = normalizeAppRole(profile?.role || userRole);
      const targetStage =
        role === 'Super Admin'
          ? 'admin_pending'
          : role === 'Sales Manager'
            ? 'manager_pending'
            : '';
      if (!targetStage) {
        setDeals([]);
        return;
      }
      const res: any = await dealService.getAll({
        price_revision_status: targetStage,
        page: 1,
        per_page: 200,
      });
      let list: Deal[] = Array.isArray(res?.data?.data || res?.data)
        ? res?.data?.data || res?.data
        : [];
      const pag = res?.pagination || res?.data?.pagination || res?.meta;
      const lastPage = Number(pag?.last_page || 1);
      if (lastPage > 1) {
        const rest = await Promise.all(
          Array.from({ length: lastPage - 1 }, (_, i) => i + 2).map(p =>
            dealService.getAll({ price_revision_status: targetStage, page: p, per_page: 200 }).catch(() => null),
          ),
        );
        rest.forEach((r: any) => {
          const items = r?.data?.data || r?.data;
          if (Array.isArray(items)) list = [...list, ...items];
        });
      }
      const pending = list.filter(d => {
        const st = String(d.price_revision_status || '').toLowerCase();
        return st === targetStage;
      });
      setDeals(pending);
    } catch (err: any) {
      showErrorToast(
        'Load Failed',
        extractApiErrorMessage(err, 'Could not load price revision approvals.'),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const handleApprove = async (deal: Deal) => {
    triggerHaptic('impactMedium');
    setActionLoadingId(deal.id);
    try {
      const res = await dealService.approvePriceRevision(deal.id);
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Approval Failed', apiErr || 'Could not approve price revision.');
        return;
      }
      showSuccessToast(
        'Approved',
        res?.message || `Price revision approved for ${deal.deal_number}.`,
      );
      setDeals(prev => prev.filter(d => d.id !== deal.id));
    } catch (err: any) {
      showErrorToast(
        'Approval Failed',
        extractApiErrorMessage(err, 'Could not approve price revision.'),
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
      const res = await dealService.rejectPriceRevision(
        rejectTarget.id,
        rejectReason.trim() || 'Price revision rejected',
      );
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Reject Failed', apiErr || 'Could not reject price revision.');
        return;
      }
      showSuccessToast(
        'Rejected',
        res?.message || `Price revision rejected for ${rejectTarget.deal_number}.`,
      );
      setDeals(prev => prev.filter(d => d.id !== rejectTarget.id));
      setRejectTarget(null);
      setRejectReason('');
    } catch (err: any) {
      showErrorToast(
        'Reject Failed',
        extractApiErrorMessage(err, 'Could not reject price revision.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const fmt = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

  const filteredDeals = deals.filter(d => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const reqBy = String((d.pending_price_breakdown as any)?.requested_by_name || '').toLowerCase();
    return (
      String(d.deal_number || '').toLowerCase().includes(q) ||
      String(d.customer_name || '').toLowerCase().includes(q) ||
      String(d.customer_phone || '').toLowerCase().includes(q) ||
      String(d.model_variant || '').toLowerCase().includes(q) ||
      reqBy.includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredDeals}
        keyExtractor={item => `pa-${item.id}`}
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
                <Tag size={18} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>Deal Price Approvals</Text>
                <Text style={styles.headerSub}>
                  {isAdmin
                    ? 'Awaiting Admin Final Approval'
                    : 'Awaiting Manager Review'}
                </Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>
                  {filteredDeals.length} Requests
                </Text>
              </View>
            </View>

            <View style={styles.searchBox}>
              <Search size={15} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search customer, deal no, sender..."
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
              <Text style={styles.emptySub}>Loading price approvals...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <CheckCircle2 size={36} color="#16A34A" />
              <Text style={styles.emptyTitle}>All Price Approvals Cleared</Text>
              <Text style={styles.emptySub}>
                No pending price revision requests.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const isProcessing = actionLoadingId === item.id;
          const stage = String(item.price_revision_status || '').toLowerCase();
          const curBreakdown = normalizePriceBreakdown(item.price_breakdown, item.total_amount);
          const rawPending =
            (item.pending_price_breakdown as any)?.breakdown ||
            item.pending_price_breakdown;
          const propBreakdown = normalizePriceBreakdown(
            rawPending,
            (item.pending_price_breakdown as any)?.total_amount || 0,
          );
          const curSum = sumPriceBreakdown(curBreakdown) || Number(item.total_amount || 0);
          const propSum =
            Number((item.pending_price_breakdown as any)?.total_amount || 0) ||
            sumPriceBreakdown(propBreakdown);
          const diffSum = propSum - curSum;
          const changedFields = PRICE_BREAKDOWN_FIELDS.filter(({ key }) => {
            const oldVal = Number(curBreakdown[key] || 0);
            const newVal = Number(propBreakdown[key] || 0);
            return oldVal !== newVal;
          });
          const reqByName =
            (item.pending_price_breakdown as any)?.requested_by_name ||
            item.price_revision_requested_by ||
            '';
          const reqDate = (item.created_at || '').split('T')[0];

          return (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.dealNum}>{item.deal_number}</Text>
                    {!!reqDate && <Text style={styles.dateSub}>{reqDate}</Text>}
                  </View>
                  <Text style={styles.customerName}>
                    {item.customer_name}
                    {item.customer_phone ? ` (${item.customer_phone})` : ''}
                  </Text>
                  <Text style={styles.vehicleText}>
                    {item.model_variant}
                    {item.brand_name ? ` • ${item.brand_name}` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.stagePill,
                    {
                      backgroundColor:
                        stage === 'manager_pending' ? '#FEF3C7' : '#DBEAFE',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stageText,
                      {
                        color:
                          stage === 'manager_pending' ? '#B45309' : '#1D4ED8',
                      },
                    ]}
                  >
                    {stage === 'manager_pending'
                      ? 'Manager Pending'
                      : 'Admin Pending'}
                  </Text>
                </View>
              </View>

              {(!!reqByName || !!item.price_revision_reason) && (
                <View style={styles.reqMetaRow}>
                  {!!reqByName && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <User size={12} color="#2563EB" />
                      <Text style={styles.reqByText}>{reqByName}</Text>
                    </View>
                  )}
                  {!!item.price_revision_reason && (
                    <Text style={styles.reasonText} numberOfLines={2}>
                      {item.price_revision_reason}
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.totalsBox}>
                <View style={styles.totalCol}>
                  <Text style={styles.totalLbl}>CURRENT</Text>
                  <Text style={styles.totalVal}>{fmt(curSum)}</Text>
                </View>
                <View style={[styles.totalCol, styles.totalColBorder]}>
                  <Text style={styles.totalLbl}>NEW</Text>
                  <Text style={[styles.totalVal, { color: '#2563EB' }]}>
                    {fmt(propSum)}
                  </Text>
                </View>
                <View style={[styles.totalCol, styles.totalColBorder]}>
                  <Text style={styles.totalLbl}>DIFF</Text>
                  <Text
                    style={[
                      styles.totalVal,
                      { color: diffSum >= 0 ? '#16A34A' : '#DC2626' },
                    ]}
                  >
                    {diffSum >= 0 ? `+${fmt(diffSum)}` : `-${fmt(Math.abs(diffSum))}`}
                  </Text>
                </View>
              </View>

              {changedFields.length > 0 && (
                <View style={styles.diffBox}>
                  <Text style={styles.diffHeading}>Changed Heads:</Text>
                  {changedFields.map(({ key, label }) => (
                    <View key={key} style={styles.diffRow}>
                      <Text style={styles.diffLbl}>{label.replace(' (₹)', '')}</Text>
                      <Text style={styles.diffVal}>
                        {fmt(Number(curBreakdown[key] || 0))} →{' '}
                        <Text style={{ color: '#2563EB', fontWeight: '800' }}>
                          {fmt(Number(propBreakdown[key] || 0))}
                        </Text>
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.btnRow}>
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
                      <Text style={styles.approveText}>Approve</Text>
                    </>
                  )}
                </TouchableOpacity>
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
                  style={styles.viewEyeBtn}
                  onPress={() => setViewBreakupDeal(item)}
                  activeOpacity={0.75}
                >
                  <Eye size={16} color="#2563EB" />
                  <Text style={styles.viewEyeText}>View</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      {/* View 9-Head Price Breakup Modal */}
      <Modal
        visible={!!viewBreakupDeal}
        transparent
        animationType="slide"
        onRequestClose={() => setViewBreakupDeal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '80%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Price Breakup Comparison</Text>
                <Text style={styles.modalSub}>
                  {viewBreakupDeal?.deal_number} • {viewBreakupDeal?.customer_name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setViewBreakupDeal(null)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {viewBreakupDeal && (() => {
              const curB = normalizePriceBreakdown(
                viewBreakupDeal.price_breakdown,
                viewBreakupDeal.total_amount,
              );
              const rawP =
                (viewBreakupDeal.pending_price_breakdown as any)?.breakdown ||
                viewBreakupDeal.pending_price_breakdown;
              const propB = normalizePriceBreakdown(
                rawP,
                (viewBreakupDeal.pending_price_breakdown as any)?.total_amount || 0,
              );
              const curT = sumPriceBreakdown(curB) || Number(viewBreakupDeal.total_amount || 0);
              const propT =
                Number((viewBreakupDeal.pending_price_breakdown as any)?.total_amount || 0) ||
                sumPriceBreakdown(propB);

              return (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.tableHead}>
                    <Text style={[styles.thText, { flex: 1.5 }]}>HEAD</Text>
                    <Text style={[styles.thText, { flex: 1, textAlign: 'right' }]}>CURRENT</Text>
                    <Text style={[styles.thText, { flex: 1, textAlign: 'right' }]}>NEW</Text>
                  </View>
                  {PRICE_BREAKDOWN_FIELDS.map(({ key, label }) => {
                    const o = Number(curB[key] || 0);
                    const n = Number(propB[key] || 0);
                    const changed = o !== n;
                    return (
                      <View
                        key={key}
                        style={[
                          styles.tableRow,
                          changed && { backgroundColor: '#FEF3C7' },
                        ]}
                      >
                        <Text style={[styles.tdText, { flex: 1.5, fontWeight: changed ? '800' : '600' }]}>
                          {label.replace(' (₹)', '')}
                        </Text>
                        <Text style={[styles.tdText, { flex: 1, textAlign: 'right', color: '#64748B' }]}>
                          {fmt(o)}
                        </Text>
                        <Text
                          style={[
                            styles.tdText,
                            {
                              flex: 1,
                              textAlign: 'right',
                              fontWeight: '800',
                              color: changed ? '#2563EB' : '#0F172A',
                            },
                          ]}
                        >
                          {fmt(n)}
                        </Text>
                      </View>
                    );
                  })}
                  <View style={[styles.tableRow, { borderTopWidth: 1.5, borderTopColor: '#CBD5E1', marginTop: 4 }]}>
                    <Text style={[styles.tdText, { flex: 1.5, fontWeight: '900' }]}>ON-ROAD TOTAL</Text>
                    <Text style={[styles.tdText, { flex: 1, textAlign: 'right', fontWeight: '800' }]}>
                      {fmt(curT)}
                    </Text>
                    <Text style={[styles.tdText, { flex: 1, textAlign: 'right', fontWeight: '900', color: '#2563EB' }]}>
                      {fmt(propT)}
                    </Text>
                  </View>
                </ScrollView>
              );
            })()}
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Price Revision</Text>
            <Text style={styles.modalSub}>
              {rejectTarget?.deal_number} • {rejectTarget?.customer_name}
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
    backgroundColor: '#FEF3C7',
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
  vehicleText: { fontSize: 12, color: '#475569' },
  stagePill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  stageText: { fontSize: 10.5, fontWeight: '700' },
  totalsBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  totalCol: { flex: 1, alignItems: 'center' },
  totalColBorder: { borderLeftWidth: 1, borderLeftColor: '#E2E8F0' },
  totalLbl: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  totalVal: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  diffBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    gap: 4,
  },
  diffHeading: { fontSize: 11, fontWeight: '700', color: '#475569' },
  diffRow: { flexDirection: 'row', justifyContent: 'space-between' },
  diffLbl: { fontSize: 11.5, color: '#334155' },
  diffVal: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  reasonText: { fontSize: 12, color: '#475569', fontStyle: 'italic' },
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
  reqMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  reqByText: { fontSize: 11.5, fontWeight: '700', color: '#0F172A' },
  viewEyeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  viewEyeText: { fontSize: 12.5, fontWeight: '700', color: '#2563EB' },
  tableHead: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  thText: { fontSize: 10, fontWeight: '800', color: '#64748B' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  tdText: { fontSize: 12, color: '#0F172A' },
});
