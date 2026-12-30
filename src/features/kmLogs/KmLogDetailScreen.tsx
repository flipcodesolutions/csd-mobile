import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  CreditCard,
  Edit2,
  Lock,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react-native';
import { colors } from '../../core/theme/colors';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { DatePickerModal } from '../leads/components/DatePickerModal';
import { showErrorToast, showSuccessToast, showWarningToast } from '../../core/utils/toast';
import { kmLogsService } from './kmLogsService';
import {
  KmLogEntry,
  KmLogExecutiveDetailSummary,
  KmLogPagination,
} from './types';

interface KmLogDetailScreenProps {
  route: { params: { userId: number; userName?: string } };
  navigation: any;
}

const formatINR = (val: number | string | undefined | null) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const PAYMENT_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque'];

export const KmLogDetailScreen: React.FC<KmLogDetailScreenProps> = ({
  route,
  navigation,
}) => {
  const { userId, userName } = route.params;
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [executiveName, setExecutiveName] = useState(
    userName || `Sales Executive #${userId}`,
  );
  const [logs, setLogs] = useState<KmLogEntry[]>([]);
  const [summary, setSummary] = useState<KmLogExecutiveDetailSummary>({
    total_entries: 0,
    total_km: 0,
    total_amount: 0,
    unpaid_count: 0,
    unpaid_km: 0,
    unpaid_amount: 0,
    paid_amount: 0,
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);
  const [statusFilter, setStatusFilter] = useState<'unpaid' | 'paid' | 'All'>('unpaid');
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<KmLogPagination>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  // Payment Scope & Form
  const [payScope, setPayScope] = useState<'all_filtered' | 'selected'>('all_filtered');
  const [selectedLogIds, setSelectedLogIds] = useState<number[]>([]);
  const [showPayModal, setShowPayModal] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    payment_type: 'Cash',
    payment_date: new Date().toISOString().split('T')[0],
    reference_no: '',
    remark: '',
  });

  // Edit Modal
  const [editingItem, setEditingItem] = useState<KmLogEntry | null>(null);
  const [editForm, setEditForm] = useState({ date: '', km: '', remark: '' });
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
    setPayScope('all_filtered');
    setSelectedLogIds([]);
  }, [debouncedSearch, fromDate, toDate, statusFilter]);

  const fetchExecutiveLogs = useCallback(
    async (pageToLoad = currentPage, isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      try {
        const res = await kmLogsService.getLogs({
          user_id: userId,
          page: pageToLoad,
          per_page: 20,
          search: debouncedSearch || undefined,
          from_date: fromDate || undefined,
          to_date: toDate || undefined,
          payment_status: statusFilter,
        });
        const list = Array.isArray(res?.data) ? res.data : [];
        setLogs(prev => (pageToLoad === 1 ? list : [...prev, ...list]));
        if (res?.executive?.name) {
          setExecutiveName(res.executive.name);
        } else if (list[0]?.user_name) {
          setExecutiveName(list[0].user_name);
        }
        if (res?.summary && !debouncedSearch && !fromDate && !toDate) {
          setSummary(prev => ({ ...prev, ...res.summary }));
        }
        if (res?.pagination) {
          setPagination(res.pagination);
        }
        if (pageToLoad === 1) setSelectedLogIds([]);
      } catch (err) {
        if (pageToLoad === 1) setLogs([]);
        showErrorToast(extractApiErrorMessage(err, 'Failed to load executive KM logs.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, currentPage, debouncedSearch, fromDate, toDate, statusFilter],
  );

  useEffect(() => {
    fetchExecutiveLogs(currentPage);
  }, [fetchExecutiveLogs, currentPage]);

  const onRefresh = () => {
    setRefreshing(true);
    setCurrentPage(1);
    fetchExecutiveLogs(1, true);
  };

  const handleLoadMore = () => {
    if (!loading && pagination.current_page < pagination.last_page) {
      setCurrentPage(prev => prev + 1);
    }
  };

  const pageUnpaidLogs = useMemo(
    () => logs.filter(l => (l.payment_status || 'unpaid').toLowerCase() !== 'paid'),
    [logs],
  );

  const checkedPageUnpaidLogs = useMemo(
    () => pageUnpaidLogs.filter(l => selectedLogIds.includes(l.id)),
    [pageUnpaidLogs, selectedLogIds],
  );

  const toggleSelectLog = (logId: number) => {
    triggerHaptic('selection');
    setPayScope('selected');
    setSelectedLogIds(prev =>
      prev.includes(logId) ? prev.filter(id => id !== logId) : [...prev, logId],
    );
  };

  const toggleSelectAllUnpaid = () => {
    triggerHaptic('selection');
    setPayScope('selected');
    if (selectedLogIds.length === pageUnpaidLogs.length && pageUnpaidLogs.length > 0) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(pageUnpaidLogs.map(l => l.id));
    }
  };

  const payCount =
    payScope === 'all_filtered'
      ? Number(summary.unpaid_count || 0)
      : checkedPageUnpaidLogs.length;
  const payKm =
    payScope === 'all_filtered'
      ? Number(summary.unpaid_km || 0)
      : checkedPageUnpaidLogs.reduce((sum, l) => sum + Number(l.km || 0), 0);
  const payAmount =
    payScope === 'all_filtered'
      ? Number(summary.unpaid_amount || 0)
      : checkedPageUnpaidLogs.reduce((sum, l) => sum + Number(l.amount || 0), 0);

  const handleCompletePayment = async () => {
    if (payCount === 0) {
      showWarningToast('No unpaid KM entries selected for payment.');
      return;
    }
    setIsPaying(true);
    try {
      const payload: any = {
        user_id: Number(userId),
        payment_type: paymentForm.payment_type,
        payment_date: paymentForm.payment_date,
        reference_no:
          paymentForm.payment_type === 'Cash'
            ? null
            : paymentForm.reference_no.trim() || null,
        remark: paymentForm.remark.trim() || null,
      };
      if (payScope === 'selected') {
        payload.log_ids = checkedPageUnpaidLogs.map(l => l.id);
      } else {
        if (fromDate) payload.from_date = fromDate;
        if (toDate) payload.to_date = toDate;
        if (debouncedSearch) payload.search = debouncedSearch;
      }

      const res = await kmLogsService.payLogs(payload);
      if (res?.status === false) {
        showErrorToast(res?.message || 'Failed to process payment.');
        return;
      }
      showSuccessToast(res?.message || 'KM travel payment completed successfully!');
      setShowPayModal(false);
      setPaymentForm(prev => ({ ...prev, reference_no: '', remark: '' }));
      setPayScope('all_filtered');
      setCurrentPage(1);
      fetchExecutiveLogs(1, true);
    } catch (err) {
      showErrorToast(extractApiErrorMessage(err, 'Failed to process payment.'));
    } finally {
      setIsPaying(false);
    }
  };

  const handleOpenEdit = (item: KmLogEntry) => {
    if ((item.payment_status || 'unpaid').toLowerCase() === 'paid') {
      showWarningToast('Paid KM entry cannot be edited.');
      return;
    }
    setEditingItem(item);
    setEditForm({
      date: item.date || '',
      km: String(item.km ?? ''),
      remark: item.remark || '',
    });
  };

  const handleEditSubmit = async () => {
    if (!editingItem) return;
    if (!editForm.km || Number(editForm.km) <= 0) {
      showErrorToast('Please enter valid kilometers (greater than 0).');
      return;
    }
    setIsUpdating(true);
    try {
      const res = await kmLogsService.updateLog(editingItem.id, {
        date: editForm.date.trim(),
        km: Number(editForm.km),
        remark: editForm.remark.trim(),
      });
      if (res?.status === false) {
        showErrorToast(res?.message || 'Failed to update KM entry.');
        return;
      }
      showSuccessToast(res?.message || 'KM entry updated successfully!');
      setEditingItem(null);
      setCurrentPage(1);
      fetchExecutiveLogs(1, true);
    } catch (err) {
      showErrorToast(extractApiErrorMessage(err, 'Failed to update KM entry.'));
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = (item: KmLogEntry) => {
    if ((item.payment_status || 'unpaid').toLowerCase() === 'paid') {
      showWarningToast('Paid KM entry cannot be deleted.');
      return;
    }
    Alert.alert(
      'Delete KM Entry',
      `Delete ${item.km} km entry on ${item.date}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await kmLogsService.deleteLog(item.id);
              if (res?.status === false) {
                showErrorToast(res?.message || 'Failed to delete KM entry.');
                return;
              }
              showSuccessToast(res?.message || 'KM entry deleted successfully!');
              setCurrentPage(1);
              fetchExecutiveLogs(1, true);
            } catch (err) {
              showErrorToast(extractApiErrorMessage(err, 'Failed to delete KM entry.'));
            }
          },
        },
      ],
    );
  };

  const bgMain = isDark ? '#0F172A' : '#F8FAFC';
  const bgCard = isDark ? '#1E293B' : '#FFFFFF';
  const borderCol = isDark ? '#334155' : '#E2E8F0';
  const textMain = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';

  const renderHeader = () => (
    <View style={styles.headerSection}>
      {/* Summary KPIs */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Total KM</Text>
          <Text style={[styles.kpiValue, { color: colors.primary }]}>
            {Number(summary.total_km || 0).toFixed(1)} km
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Paid</Text>
          <Text style={[styles.kpiValue, { color: '#10B981' }]}>
            ₹{formatINR(summary.paid_amount)}
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Unpaid</Text>
          <Text style={[styles.kpiValue, { color: '#EF4444' }]}>
            ₹{formatINR(summary.unpaid_amount)}
          </Text>
        </View>
      </View>

      {/* Search */}
      <View style={[styles.searchBox, { backgroundColor: bgCard, borderColor: borderCol }]}>
        <Search size={18} color={textMuted} />
        <TextInput
          style={[styles.searchInput, { color: textMain }]}
          placeholder="Search remark or date..."
          placeholderTextColor={textMuted}
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
        {searchTerm.length > 0 && (
          <TouchableOpacity onPress={() => setSearchTerm('')}>
            <X size={18} color={textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Date Range (Calendar Picker) */}
      <View style={styles.dateRow}>
        <TouchableOpacity
          style={[
            styles.dateInput,
            {
              backgroundColor: bgCard,
              borderColor: borderCol,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            },
          ]}
          onPress={() => setDatePickerTarget('from')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} color={colors.primary} />
            <Text style={{ fontSize: 12.5, color: fromDate ? textMain : textMuted }}>
              {fromDate || 'From Date'}
            </Text>
          </View>
          {!!fromDate && (
            <TouchableOpacity
              onPress={() => setFromDate('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={14} color={textMuted} />
            </TouchableOpacity>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.dateInput,
            {
              backgroundColor: bgCard,
              borderColor: borderCol,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            },
          ]}
          onPress={() => setDatePickerTarget('to')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} color={colors.primary} />
            <Text style={{ fontSize: 12.5, color: toDate ? textMain : textMuted }}>
              {toDate || 'To Date'}
            </Text>
          </View>
          {!!toDate && (
            <TouchableOpacity
              onPress={() => setToDate('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={14} color={textMuted} />
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </View>

      {/* Status Filter & Select All Unpaid */}
      <View style={styles.filterToolbar}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['unpaid', 'paid', 'All'] as const).map(st => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: active ? colors.primary : bgCard,
                    borderColor: active ? colors.primary : borderCol,
                  },
                ]}
                onPress={() => setStatusFilter(st)}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: active ? '#FFFFFF' : textMuted },
                  ]}
                >
                  {st === 'All' ? 'All' : st === 'unpaid' ? 'Unpaid' : 'Paid'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {pageUnpaidLogs.length > 0 && (
          <TouchableOpacity
            style={styles.selectAllBtn}
            onPress={toggleSelectAllUnpaid}
          >
            <Text style={[styles.selectAllText, { color: colors.primary }]}>
              {selectedLogIds.length === pageUnpaidLogs.length
                ? 'Clear Page'
                : 'Select Page'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Payment Scope Toggle */}
      <View style={[styles.scopeBar, { backgroundColor: bgCard, borderColor: borderCol }]}>
        <TouchableOpacity
          style={[
            styles.scopeBtn,
            payScope === 'all_filtered' && { backgroundColor: colors.primary },
          ]}
          onPress={() => setPayScope('all_filtered')}
        >
          <Text
            style={[
              styles.scopeBtnText,
              { color: payScope === 'all_filtered' ? '#FFFFFF' : textMuted },
            ]}
          >
            All Unpaid ({summary.unpaid_count || 0})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.scopeBtn,
            payScope === 'selected' && { backgroundColor: colors.primary },
          ]}
          onPress={() => setPayScope('selected')}
        >
          <Text
            style={[
              styles.scopeBtnText,
              { color: payScope === 'selected' ? '#FFFFFF' : textMuted },
            ]}
          >
            Selected ({checkedPageUnpaidLogs.length})
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderLogItem = ({ item }: { item: KmLogEntry }) => {
    const isPaid = (item.payment_status || 'unpaid').toLowerCase() === 'paid';
    const isChecked = selectedLogIds.includes(item.id);

    return (
      <View style={[styles.card, { backgroundColor: bgCard, borderColor: borderCol }]}>
        <View style={styles.cardTopRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!isPaid && (
              <TouchableOpacity onPress={() => toggleSelectLog(item.id)}>
                {isChecked ? (
                  <CheckSquare size={20} color={colors.primary} />
                ) : (
                  <Square size={20} color={textMuted} />
                )}
              </TouchableOpacity>
            )}
            <Calendar size={14} color={colors.primary} />
            <Text style={[styles.dateText, { color: textMain }]}>{item.date}</Text>
          </View>

          <View
            style={[
              styles.badge,
              {
                backgroundColor: isPaid
                  ? 'rgba(16,185,129,0.12)'
                  : 'rgba(245,158,11,0.12)',
              },
            ]}
          >
            {isPaid ? (
              <CheckCircle2 size={12} color="#10B981" />
            ) : (
              <Clock size={12} color="#D97706" />
            )}
            <Text
              style={[
                styles.badgeText,
                { color: isPaid ? '#10B981' : '#D97706' },
              ]}
            >
              {isPaid ? 'Paid' : 'Unpaid'}
            </Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Distance</Text>
            <Text style={[styles.metricValue, { color: colors.primary }]}>
              {Number(item.km || 0).toFixed(1)} km
            </Text>
          </View>
          <View>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Rate</Text>
            <Text style={[styles.metricValue, { color: textMain }]}>
              ₹{formatINR(item.rate_per_km)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Amount</Text>
            <Text style={[styles.metricValue, { color: '#10B981' }]}>
              ₹{formatINR(item.amount)}
            </Text>
          </View>
        </View>

        {!!item.remark && (
          <Text style={[styles.remarkText, { color: textMuted }]}>{item.remark}</Text>
        )}

        {isPaid && item.payment && (
          <Text style={[styles.paymentMeta, { color: textMuted }]}>
            {item.payment.payment_type}
            {item.payment.payment_date ? ` • ${item.payment.payment_date}` : ''}
            {item.payment.reference_no ? ` • Ref: ${item.payment.reference_no}` : ''}
          </Text>
        )}

        <View style={[styles.cardFooter, { borderTopColor: borderCol }]}>
          {isPaid ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Lock size={14} color={textMuted} />
              <Text style={{ fontSize: 12, color: textMuted, fontWeight: '600' }}>
                Locked
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: colors.primary }]}
                onPress={() => handleOpenEdit(item)}
              >
                <Edit2 size={14} color={colors.primary} />
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                  Edit
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: '#EF4444' }]}
                onPress={() => handleDelete(item)}
              >
                <Trash2 size={14} color="#EF4444" />
                <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>
                  Delete
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bgMain }]}>
      {/* Custom Top Header */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: 10,
            backgroundColor: bgCard,
            borderBottomColor: borderCol,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={textMain} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.topTitle, { color: textMain }]} numberOfLines={1}>
            {executiveName}
          </Text>
          <Text style={[styles.topSubtitle, { color: textMuted }]}>
            Petrol Allowance & Payment
          </Text>
        </View>
      </View>

      <FlatList
        data={logs}
        keyExtractor={item => `detail-log-${item.id}`}
        ListHeaderComponent={renderHeader()}
        renderItem={renderLogItem}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 100,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ color: textMuted }}>Loading records...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={{ color: textMuted, fontWeight: '600' }}>
                No KM travel logs found.
              </Text>
            </View>
          )
        }
      />

      {/* Sticky Bottom Pay Bar */}
      {payCount > 0 && (
        <View
          style={[
            styles.payFooterBar,
            {
              paddingBottom: insets.bottom + 12,
              backgroundColor: bgCard,
              borderTopColor: borderCol,
            },
          ]}
        >
          <View>
            <Text style={[styles.payFooterMeta, { color: textMuted }]}>
              {payCount} entries • {payKm.toFixed(1)} km
            </Text>
            <Text style={[styles.payFooterAmount, { color: '#10B981' }]}>
              ₹{formatINR(payAmount)}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.payNowBtn}
            onPress={() => setShowPayModal(true)}
          >
            <CreditCard size={16} color="#FFFFFF" />
            <Text style={styles.payNowBtnText}>Process Payment</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Payment Modal */}
      <Modal
        visible={showPayModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPayModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: bgCard }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <Text style={[styles.modalTitle, { color: textMain }]}>
                Complete KM Payment
              </Text>
              <TouchableOpacity onPress={() => setShowPayModal(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={styles.modalBody}>
              <View style={[styles.paySummaryBox, { backgroundColor: bgMain, borderColor: borderCol }]}>
                <Text style={{ color: textMuted, fontSize: 12 }}>
                  Settling {payCount} entries ({payKm.toFixed(1)} km)
                </Text>
                <Text style={{ color: '#10B981', fontSize: 18, fontWeight: '800' }}>
                  ₹{formatINR(payAmount)}
                </Text>
              </View>

              <Text style={[styles.fieldLabel, { color: textMain }]}>Payment Mode</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {PAYMENT_MODES.map(mode => {
                  const active = paymentForm.payment_type === mode;
                  return (
                    <TouchableOpacity
                      key={mode}
                      style={[
                        styles.modeChip,
                        {
                          backgroundColor: active ? colors.primary : bgMain,
                          borderColor: active ? colors.primary : borderCol,
                        },
                      ]}
                      onPress={() => setPaymentForm(p => ({ ...p, payment_type: mode }))}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFFFFF' : textMain,
                        }}
                      >
                        {mode}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: textMain }]}>Payment Date</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={paymentForm.payment_date}
                onChangeText={val => setPaymentForm(p => ({ ...p, payment_date: val }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={textMuted}
              />

              {paymentForm.payment_type !== 'Cash' && (
                <>
                  <Text style={[styles.fieldLabel, { color: textMain }]}>
                    Reference / UTR No.
                  </Text>
                  <TextInput
                    style={[
                      styles.fieldInput,
                      { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                    ]}
                    value={paymentForm.reference_no}
                    onChangeText={val => setPaymentForm(p => ({ ...p, reference_no: val }))}
                    placeholder="Optional UTR / Cheque No."
                    placeholderTextColor={textMuted}
                  />
                </>
              )}

              <Text style={[styles.fieldLabel, { color: textMain }]}>Remark</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={paymentForm.remark}
                onChangeText={val => setPaymentForm(p => ({ ...p, remark: val }))}
                placeholder="Optional payment remark"
                placeholderTextColor={textMuted}
              />

              <TouchableOpacity
                style={[styles.submitBtn, isPaying && { opacity: 0.6 }]}
                onPress={handleCompletePayment}
                disabled={isPaying}
              >
                <Text style={styles.submitBtnText}>
                  {isPaying ? 'Processing...' : 'Confirm & Pay'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Unpaid Entry Modal */}
      <Modal
        visible={!!editingItem}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingItem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: bgCard }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <Text style={[styles.modalTitle, { color: textMain }]}>Edit KM Entry</Text>
              <TouchableOpacity onPress={() => setEditingItem(null)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.modalBody}>
              <Text style={[styles.fieldLabel, { color: textMain }]}>Date</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={editForm.date}
                onChangeText={val => setEditForm(p => ({ ...p, date: val }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={textMuted}
              />
              <Text style={[styles.fieldLabel, { color: textMain }]}>Distance (KM)</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={editForm.km}
                onChangeText={val => setEditForm(p => ({ ...p, km: val }))}
                keyboardType="decimal-pad"
                placeholderTextColor={textMuted}
              />
              <Text style={[styles.fieldLabel, { color: textMain }]}>Remark</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={editForm.remark}
                onChangeText={val => setEditForm(p => ({ ...p, remark: val }))}
                placeholderTextColor={textMuted}
              />
              <TouchableOpacity
                style={[styles.submitBtn, isUpdating && { opacity: 0.6 }]}
                onPress={handleEditSubmit}
                disabled={isUpdating}
              >
                <Text style={styles.submitBtnText}>
                  {isUpdating ? 'Updating...' : 'Save Changes'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DatePickerModal
        visible={datePickerTarget !== null}
        title={datePickerTarget === 'from' ? 'Select From Date' : 'Select To Date'}
        initialDate={datePickerTarget === 'from' ? fromDate : toDate}
        allowFuture={true}
        allowPast={true}
        onClose={() => setDatePickerTarget(null)}
        onSelectDate={(dateStr) => {
          if (datePickerTarget === 'from') setFromDate(dateStr);
          else if (datePickerTarget === 'to') setToDate(dateStr);
          setDatePickerTarget(null);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { padding: 4 },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSubtitle: { fontSize: 12 },
  headerSection: { paddingTop: 12, paddingBottom: 8, gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1 },
  kpiLabel: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
  kpiValue: { fontSize: 14, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
  },
  filterToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  selectAllBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  selectAllText: { fontSize: 12, fontWeight: '700' },
  scopeBar: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  scopeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  scopeBtnText: { fontSize: 12, fontWeight: '700' },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  dateText: { fontSize: 14, fontWeight: '700' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  metricLabel: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
  metricValue: { fontSize: 14, fontWeight: '800' },
  remarkText: { fontSize: 13, marginBottom: 6 },
  paymentMeta: { fontSize: 11, marginBottom: 6 },
  cardFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionBtnText: { fontSize: 12, fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  payFooterBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  payFooterMeta: { fontSize: 12, fontWeight: '600' },
  payFooterAmount: { fontSize: 18, fontWeight: '800' },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
  },
  payNowBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  modalBody: { padding: 16, gap: 10 },
  paySummaryBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  fieldInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
