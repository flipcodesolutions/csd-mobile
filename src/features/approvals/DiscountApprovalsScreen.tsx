import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CheckCircle2, Percent, Search, User, X } from 'lucide-react-native';
import { api } from '../../core/api/client';
import { appStorage } from '../../core/storage/storage';
import { normalizeAppRole } from '../../core/utils/roleUtils';
import {
  extractApiErrorMessage,
  formatAccessoriesDisplay,
  getApiResponseError,
  hasAccessoriesValue,
} from '../../core/utils/followUpOptions';
import { triggerHaptic } from '../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../core/utils/toast';

export const DiscountApprovalsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  useEffect(() => {
    appStorage.getUserProfile().then(profile => {
      const role = normalizeAppRole(profile?.role);
      setIsManager(role === 'Sales Manager');
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchPending = useCallback(
    async (pageNum = 1, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      try {
        const params: any = { page: pageNum, per_page: 15 };
        if (debouncedSearch) params.search = debouncedSearch;
        const res = await api.get('/discount-approvals/pending', { params });
        const payload = res?.data;
        const list = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];
        if (pageNum === 1) {
          setApprovals(list);
        } else {
          setApprovals(prev => {
            const seen = new Set(prev.map(i => i.id));
            return [...prev, ...list.filter((i: any) => !seen.has(i.id))];
          });
        }
        const pag = payload?.pagination;
        if (pag) {
          setHasMore(Number(pag.current_page || pageNum) < Number(pag.last_page || 1));
        } else {
          setHasMore(false);
        }
        setPage(pageNum);
      } catch (err: any) {
        showErrorToast(
          'Load Failed',
          extractApiErrorMessage(err, 'Could not load pending discount approvals.'),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [debouncedSearch],
  );

  useEffect(() => {
    fetchPending(1);
  }, [fetchPending]);

  const handleAction = async (item: any, action: 'approve' | 'reject') => {
    if (actionLoadingId) return;
    triggerHaptic(action === 'approve' ? 'impactMedium' : 'notificationWarning');
    setActionLoadingId(item.id);
    try {
      const res = await api.post(`/discount-approvals/${item.id}/action`, { action });
      const apiErr = getApiResponseError(res?.data, '');
      if (res?.data?.status === false || apiErr) {
        showErrorToast('Action Failed', apiErr || 'Could not process discount approval.');
        return;
      }
      const name = item.customer_name || item.name || 'Customer';
      showSuccessToast(
        action === 'approve' ? (isManager ? 'Forwarded to Admin' : 'Approved') : 'Rejected',
        res?.data?.message ||
          (action === 'approve'
            ? isManager
              ? `Discount approved for ${name} and forwarded to Admin!`
              : `Approved discount for ${name}!`
            : `Rejected discount for ${name}.`),
      );
      setApprovals(prev => prev.filter(a => a.id !== item.id));
    } catch (err: any) {
      showErrorToast(
        'Action Failed',
        extractApiErrorMessage(err, 'Failed to process discount approval.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const fmt = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

  return (
    <View style={styles.container}>
      <FlatList
        data={approvals}
        keyExtractor={item => `da-${item.id}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 12,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchPending(1, true)}
            tintColor="#58632A"
          />
        }
        onEndReached={() => {
          if (!loading && !loadingMore && hasMore) fetchPending(page + 1);
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.bannerCard}>
              <View style={styles.bannerIcon}>
                <Percent size={20} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>Discount Approvals</Text>
                <Text style={styles.bannerSub}>
                  {isManager
                    ? 'Pending discount requests awaiting Sales Manager review before Admin.'
                    : 'Manager-approved discount requests awaiting Final Admin approval.'}
                </Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>{approvals.length}</Text>
              </View>
            </View>

            <View style={styles.searchBox}>
              <Search size={15} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={searchTerm}
                onChangeText={setSearchTerm}
                placeholder="Search customer, deal no, vehicle, rep..."
                placeholderTextColor="#94A3B8"
              />
              {searchTerm ? (
                <TouchableOpacity onPress={() => setSearchTerm('')}>
                  <X size={15} color="#64748B" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color="#58632A" />
              <Text style={styles.emptySub}>Loading discount approvals...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <CheckCircle2 size={40} color="#16A34A" />
              <Text style={styles.emptyTitle}>No Pending Discount Approvals</Text>
              <Text style={styles.emptySub}>
                All discount approval requests have been reviewed.
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator size="small" color="#58632A" style={{ marginVertical: 12 }} />
          ) : undefined
        }
        renderItem={({ item }) => {
          const isBusy = actionLoadingId === item.id;
          const cashDisc = Number(item.cash_discount || 0);
          const accDisc = item.accessories_discount ?? 0;
          const otherDisc = Number(item.other_discount || 0);
          const totalDisc = Number(
            item.requested_discount ?? item.discount_amount ?? item.demanded_discount ?? 0,
          );
          const hasBreakdown = cashDisc > 0 || hasAccessoriesValue(accDisc) || otherDisc > 0;
          const customerName = item.customer_name || item.name || item.lead?.name || 'Customer';
          const vehicle =
            item.vehicle_name || item.vehicle || item.vehicle_model || 'Vehicle';
          const reqBy = item.requested_by_name || item.requested_by || item.user?.name || '';

          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.customerName}>{customerName}</Text>
                  <Text style={styles.vehicleText}>{vehicle}</Text>
                  {item.manager_action_by_name ? (
                    <View style={styles.mgrBadge}>
                      <Text style={styles.mgrBadgeText}>
                        ✓ Manager Approved: {item.manager_action_by_name}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.dealPill}>
                  <Text style={styles.dealPillText}>
                    {item.deal_number ? `DEAL ${item.deal_number}` : 'DISCOUNT'}
                  </Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                {reqBy ? (
                  <View style={styles.metaItem}>
                    <User size={12} color="#64748B" />
                    <Text style={styles.metaText}>By: {reqBy}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.breakdownBox}>
                {hasBreakdown ? (
                  <View style={styles.breakdownGrid}>
                    <View style={styles.breakdownCol}>
                      <Text style={styles.breakdownLbl}>Cash Disc.</Text>
                      <Text style={styles.breakdownVal}>{fmt(cashDisc)}</Text>
                    </View>
                    <View style={[styles.breakdownCol, styles.breakdownMid]}>
                      <Text style={styles.breakdownLbl}>Accessories</Text>
                      <Text style={styles.breakdownVal}>{formatAccessoriesDisplay(accDisc)}</Text>
                    </View>
                    <View style={styles.breakdownCol}>
                      <Text style={styles.breakdownLbl}>Other Disc.</Text>
                      <Text style={styles.breakdownVal}>{fmt(otherDisc)}</Text>
                    </View>
                  </View>
                ) : null}
                <View style={styles.totalRow}>
                  <View>
                    <Text style={styles.breakdownLbl}>Total Discount</Text>
                    <Text style={styles.totalDisc}>{fmt(totalDisc)}</Text>
                  </View>
                  {item.proposed_price != null ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.breakdownLbl}>Net Deal Price</Text>
                      <Text style={styles.netPrice}>{fmt(Number(item.proposed_price))}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {item.reason ? (
                <Text style={styles.reasonText}>
                  <Text style={{ fontWeight: '700' }}>Reason: </Text>
                  {item.reason}
                </Text>
              ) : null}

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.btn, styles.rejectBtn]}
                  onPress={() => handleAction(item, 'reject')}
                  disabled={isBusy}
                  activeOpacity={0.8}
                >
                  <X size={14} color="#DC2626" strokeWidth={2.4} />
                  <Text style={styles.rejectText}>Reject</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.approveBtn]}
                  onPress={() => handleAction(item, 'approve')}
                  disabled={isBusy}
                  activeOpacity={0.8}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                      <Text style={styles.approveText}>
                        {isManager ? 'Approve & Forward' : 'Final Approve'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  headerBlock: { gap: 12, marginBottom: 4 },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  bannerSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  countPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countPillText: { fontSize: 13, fontWeight: '800', color: '#DC2626' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  customerName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  vehicleText: { fontSize: 12.5, color: '#475569', marginTop: 2 },
  mgrBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mgrBadgeText: { fontSize: 10.5, fontWeight: '700', color: '#15803D' },
  dealPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  dealPillText: { fontSize: 10.5, fontWeight: '800', color: '#DC2626' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  breakdownBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 8,
  },
  breakdownGrid: { flexDirection: 'row', gap: 6 },
  breakdownCol: { flex: 1, alignItems: 'center' },
  breakdownMid: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#FDE68A' },
  breakdownLbl: { fontSize: 10, color: '#92400E', fontWeight: '600' },
  breakdownVal: { fontSize: 12, color: '#78350F', fontWeight: '800', marginTop: 2 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
    paddingTop: 6,
  },
  totalDisc: { fontSize: 14, fontWeight: '800', color: '#DC2626' },
  netPrice: { fontSize: 14, fontWeight: '800', color: '#16A34A' },
  reasonText: { fontSize: 12, color: '#475569' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  rejectBtn: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  rejectText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
  approveBtn: { backgroundColor: '#58632A' },
  approveText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
