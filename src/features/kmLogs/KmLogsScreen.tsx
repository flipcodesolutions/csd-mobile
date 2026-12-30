import React, { useCallback, useEffect, useState } from 'react';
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
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit2,
  Gauge,
  IndianRupee,
  Lock,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import { colors } from '../../core/theme/colors';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { normalizeAppRole } from '../../core/utils/roleUtils';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { showErrorToast, showSuccessToast, showWarningToast } from '../../core/utils/toast';
import { userApi } from '../masters/masterService';
import { DatePickerModal } from '../leads/components/DatePickerModal';
import { kmLogsService } from './kmLogsService';
import {
  KmLogEntry,
  KmLogExecutiveSummaryRow,
  KmLogPagination,
} from './types';

interface KmLogsScreenProps {
  navigation?: any;
  userRole?: string;
}

const formatINR = (val: number | string | undefined | null) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const KmLogsScreen: React.FC<KmLogsScreenProps> = ({
  navigation,
  userRole,
}) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const normalizedRole = normalizeAppRole(userRole);
  const isAdmin = normalizedRole === 'Super Admin';
  const isManager = normalizedRole === 'Sales Manager';
  const isExecutive = normalizedRole === 'Sales Executive';
  const canFilterByUser = isAdmin || isManager;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Executive entries OR Admin/Manager summary rows
  const [entries, setEntries] = useState<KmLogEntry[]>([]);
  const [summaryRows, setSummaryRows] = useState<KmLogExecutiveSummaryRow[]>([]);
  const [salesExecutives, setSalesExecutives] = useState<Array<{ id: number; name: string }>>([]);

  const [totalKm, setTotalKm] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [perKmRate, setPerKmRate] = useState(0);
  const [rateInput, setRateInput] = useState('');
  const [isSavingRate, setIsSavingRate] = useState(false);

  // Filters & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<KmLogPagination>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  // Executive Picker Modal (for Admin/Manager)
  const [showExecPicker, setShowExecPicker] = useState(false);

  // Add / Edit Modal (for Executive)
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<KmLogEntry | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    km: '',
    remark: '',
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, selectedUserId, statusFilter, fromDate, toDate]);

  const fetchSalesExecutives = useCallback(async () => {
    if (!canFilterByUser) return;
    try {
      const res = await userApi.getAll({ per_page: 500 });
      const list = res?.data || res?.users || (Array.isArray(res) ? res : []);
      const execs = list
        .filter((u: any) => {
          const r = normalizeAppRole(u?.role);
          return r === 'Sales Executive' || r === 'Sales Manager';
        })
        .map((u: any) => ({
          id: Number(u.id),
          name: u.name || u.full_name || u.username || `Executive #${u.id}`,
        }));
      setSalesExecutives(execs);
    } catch {
      setSalesExecutives([]);
    }
  }, [canFilterByUser]);

  const fetchData = useCallback(
    async (pageToLoad = currentPage, isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      const isFiltered =
        Boolean(debouncedSearch) ||
        Boolean(selectedUserId) ||
        statusFilter !== 'All' ||
        Boolean(fromDate) ||
        Boolean(toDate);

      try {
        if (isExecutive) {
          const res = await kmLogsService.getLogs({
            page: pageToLoad,
            per_page: 20,
            search: debouncedSearch || undefined,
            from_date: fromDate || undefined,
            to_date: toDate || undefined,
            payment_status: statusFilter,
          });
          const list = Array.isArray(res?.data) ? res.data : [];
          setEntries(prev => (pageToLoad === 1 ? list : [...prev, ...list]));
          if (!isFiltered) {
            setTotalKm(Number(res?.summary?.total_km ?? res?.total_km ?? 0));
            setTotalAmount(Number(res?.summary?.total_amount ?? 0));
          }
          if (res?.pagination) setPagination(res.pagination);
          if (res?.per_km_rate !== undefined && res?.per_km_rate !== null) {
            const r = Number(res.per_km_rate) || 0;
            setPerKmRate(r);
            setRateInput(String(r));
          }
        } else {
          const res = await kmLogsService.getSummary({
            page: pageToLoad,
            per_page: 20,
            search: debouncedSearch || undefined,
            user_id: selectedUserId || undefined,
            status: statusFilter,
          });
          const list = Array.isArray(res?.data) ? res.data : [];
          setSummaryRows(prev => (pageToLoad === 1 ? list : [...prev, ...list]));
          if (!isFiltered) {
            setTotalKm(Number(res?.total_km ?? 0));
          }
          if (res?.pagination) setPagination(res.pagination);
          if (res?.per_km_rate !== undefined && res?.per_km_rate !== null) {
            const r = Number(res.per_km_rate) || 0;
            setPerKmRate(r);
            setRateInput(String(r));
          }
        }
      } catch (err) {
        if (pageToLoad === 1) {
          setEntries([]);
          setSummaryRows([]);
        }
        showErrorToast(extractApiErrorMessage(err, 'Failed to load KM travel logs.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      currentPage,
      isExecutive,
      debouncedSearch,
      fromDate,
      toDate,
      statusFilter,
      selectedUserId,
    ],
  );

  useEffect(() => {
    fetchData(currentPage);
  }, [fetchData, currentPage]);

  useEffect(() => {
    fetchSalesExecutives();
  }, [fetchSalesExecutives]);

  const onRefresh = () => {
    setRefreshing(true);
    setCurrentPage(1);
    fetchData(1, true);
  };

  const handleLoadMore = () => {
    if (!loading && pagination.current_page < pagination.last_page) {
      setCurrentPage(prev => prev + 1);
    }
  };

  const handleSaveRate = async () => {
    const numericRate = Number(rateInput);
    if (rateInput.trim() === '' || Number.isNaN(numericRate) || numericRate < 0) {
      showErrorToast('Please enter a valid per-KM rate (0 or greater).');
      return;
    }
    triggerHaptic('impactLight');
    setIsSavingRate(true);
    try {
      const res = await kmLogsService.updateRate(numericRate);
      if (res?.status === false) {
        showErrorToast(res?.message || 'Failed to update per-KM rate.');
        return;
      }
      const savedRate = Number(res?.data?.per_km_rate ?? numericRate);
      setPerKmRate(savedRate);
      setRateInput(String(savedRate));
      showSuccessToast(res?.message || 'Per-KM rate updated successfully!');
    } catch (err) {
      showErrorToast(extractApiErrorMessage(err, 'Failed to update per-KM rate.'));
    } finally {
      setIsSavingRate(false);
    }
  };

  const handleOpenAdd = () => {
    triggerHaptic('impactLight');
    setEditingItem(null);
    setFormData({
      date: new Date().toISOString().split('T')[0],
      km: '',
      remark: '',
    });
    setShowModal(true);
  };

  const handleOpenEdit = (item: KmLogEntry) => {
    if ((item.payment_status || 'unpaid').toLowerCase() === 'paid') {
      showWarningToast('Paid KM entry cannot be edited.');
      return;
    }
    triggerHaptic('impactLight');
    setEditingItem(item);
    setFormData({
      date: item.date || new Date().toISOString().split('T')[0],
      km: String(item.km ?? ''),
      remark: item.remark || '',
    });
    setShowModal(true);
  };

  const handleSubmitEntry = async () => {
    if (!formData.date.trim()) {
      showErrorToast('Please enter a valid date (YYYY-MM-DD).');
      return;
    }
    if (!formData.km || Number(formData.km) <= 0) {
      showErrorToast('Please enter valid kilometers (greater than 0).');
      return;
    }
    if (!formData.remark.trim()) {
      showErrorToast('Please enter a remark.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        date: formData.date.trim(),
        km: Number(formData.km),
        remark: formData.remark.trim(),
      };

      if (editingItem) {
        const res = await kmLogsService.updateLog(editingItem.id, payload);
        if (res?.status === false) {
          showErrorToast(res?.message || 'Failed to update KM entry.');
          return;
        }
        showSuccessToast(res?.message || 'KM entry updated successfully!');
      } else {
        const res = await kmLogsService.createLog(payload);
        if (res?.status === false) {
          showErrorToast(res?.message || 'Failed to log KM entry.');
          return;
        }
        showSuccessToast(res?.message || 'KM entry logged successfully!');
      }
      setShowModal(false);
      setCurrentPage(1);
      fetchData(1, true);
    } catch (err) {
      showErrorToast(extractApiErrorMessage(err, 'Failed to save KM entry.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEntry = (item: KmLogEntry) => {
    if ((item.payment_status || 'unpaid').toLowerCase() === 'paid') {
      showWarningToast('Paid KM entry cannot be deleted.');
      return;
    }
    Alert.alert(
      'Delete KM Entry',
      `Are you sure you want to delete the ${item.km} km entry on ${item.date}?`,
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
              fetchData(1, true);
            } catch (err) {
              showErrorToast(extractApiErrorMessage(err, 'Failed to delete KM entry.'));
            }
          },
        },
      ],
    );
  };

  const handleOpenDetail = (exec: KmLogExecutiveSummaryRow) => {
    triggerHaptic('impactLight');
    const parentNav = navigation?.getParent?.() || navigation;
    parentNav?.navigate('KmLogDetail', {
      userId: exec.user_id,
      userName: exec.user_name,
    });
  };

  const bgMain = isDark ? '#0F172A' : '#F8FAFC';
  const bgCard = isDark ? '#1E293B' : '#FFFFFF';
  const borderCol = isDark ? '#334155' : '#E2E8F0';
  const textMain = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';

  const statusTabs = isExecutive
    ? [
        { key: 'All', label: 'All' },
        { key: 'unpaid', label: 'Unpaid' },
        { key: 'paid', label: 'Paid' },
      ]
    : [
        { key: 'All', label: 'All' },
        { key: 'unpaid', label: 'Unpaid' },
        { key: 'paid', label: 'Paid' },
        { key: 'partial', label: 'Partial' },
      ];

  const activeModalRate = editingItem
    ? Number(editingItem.rate_per_km ?? perKmRate)
    : perKmRate;
  const activeModalKm = Number(formData.km) > 0 ? Number(formData.km) : 0;
  const activeModalAmount = Math.round(activeModalKm * activeModalRate * 100) / 100;

  const selectedExecLabel =
    salesExecutives.find(e => String(e.id) === selectedUserId)?.name ||
    'All Executives';

  const renderExecutiveHeader = () => (
    <View style={styles.headerSection}>
      {/* Summary Badges */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Rate / KM</Text>
          <Text style={[styles.kpiValue, { color: colors.primary }]}>
            ₹{formatINR(perKmRate)}
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Total Distance</Text>
          <Text style={[styles.kpiValue, { color: textMain }]}>
            {totalKm.toFixed(1)} km
          </Text>
        </View>
        {isExecutive && (
          <View style={[styles.kpiCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
            <Text style={[styles.kpiLabel, { color: textMuted }]}>Total Amount</Text>
            <Text style={[styles.kpiValue, { color: '#10B981' }]}>
              ₹{formatINR(totalAmount)}
            </Text>
          </View>
        )}
      </View>

      {/* Admin Per-KM Rate Config */}
      {isAdmin && (
        <View style={[styles.rateCard, { backgroundColor: bgCard, borderColor: borderCol }]}>
          <View style={styles.rateHeader}>
            <IndianRupee size={16} color={colors.primary} />
            <Text style={[styles.rateTitle, { color: textMain }]}>
              Per-KM Travel Rate (₹ / KM)
            </Text>
          </View>
          <Text style={[styles.rateHint, { color: textMuted }]}>
            Applies to new KM entries. Older records retain their locked rate.
          </Text>
          <View style={styles.rateInputRow}>
            <TextInput
              style={[
                styles.rateInput,
                { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
              ]}
              value={rateInput}
              onChangeText={setRateInput}
              keyboardType="decimal-pad"
              placeholder="e.g. 5"
              placeholderTextColor={textMuted}
            />
            <TouchableOpacity
              style={[styles.saveRateBtn, isSavingRate && { opacity: 0.6 }]}
              onPress={handleSaveRate}
              disabled={isSavingRate}
            >
              <Text style={styles.saveRateBtnText}>
                {isSavingRate ? 'Saving...' : 'Save Rate'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Search Bar */}
      <View style={[styles.searchBox, { backgroundColor: bgCard, borderColor: borderCol }]}>
        <Search size={18} color={textMuted} />
        <TextInput
          style={[styles.searchInput, { color: textMain }]}
          placeholder="Search executive, remark, date..."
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

      {/* Sales Executive Dropdown Filter (Admin & Manager) */}
      {canFilterByUser && (
        <TouchableOpacity
          style={[styles.execFilterBtn, { backgroundColor: bgCard, borderColor: borderCol }]}
          onPress={() => setShowExecPicker(true)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <User size={16} color={colors.primary} />
            <Text style={[styles.execFilterText, { color: textMain }]}>
              {selectedExecLabel}
            </Text>
          </View>
          {selectedUserId ? (
            <TouchableOpacity
              onPress={() => setSelectedUserId('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color={textMuted} />
            </TouchableOpacity>
          ) : (
            <ChevronRight size={16} color={textMuted} />
          )}
        </TouchableOpacity>
      )}

      {/* Executive Date Range Filters (Calendar Picker) */}
      {isExecutive && (
        <View style={styles.dateFilterRow}>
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
      )}

      {/* Status Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.statusRow}
      >
        {statusTabs.map(tab => {
          const active = statusFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.statusPill,
                {
                  backgroundColor: active ? colors.primary : bgCard,
                  borderColor: active ? colors.primary : borderCol,
                },
              ]}
              onPress={() => {
                triggerHaptic('selection');
                setStatusFilter(tab.key);
              }}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: active ? '#FFFFFF' : textMuted },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderExecutiveItem = ({ item }: { item: KmLogEntry }) => {
    const isPaid = (item.payment_status || 'unpaid').toLowerCase() === 'paid';
    return (
      <View style={[styles.card, { backgroundColor: bgCard, borderColor: borderCol }]}>
        <View style={styles.cardTopRow}>
          <View style={styles.dateBadge}>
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
          <Text style={[styles.remarkText, { color: textMuted }]}>
            {item.remark}
          </Text>
        )}

        {isPaid && item.payment && (
          <Text style={[styles.paymentMeta, { color: textMuted }]}>
            {item.payment.payment_type}
            {item.payment.payment_date ? ` • ${item.payment.payment_date}` : ''}
          </Text>
        )}

        <View style={[styles.cardFooter, { borderTopColor: borderCol }]}>
          {isPaid ? (
            <View style={styles.lockedRow}>
              <Lock size={14} color={textMuted} />
              <Text style={[styles.lockedText, { color: textMuted }]}>Locked</Text>
            </View>
          ) : (
            <View style={styles.actionsRow}>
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
                onPress={() => handleDeleteEntry(item)}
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

  const renderSummaryItem = ({ item }: { item: KmLogExecutiveSummaryRow }) => {
    const status = item.overall_status || 'Unpaid';
    const statusColor =
      status === 'Paid' ? '#10B981' : status === 'Partial' ? '#0284C7' : '#D97706';
    const statusBg =
      status === 'Paid'
        ? 'rgba(16,185,129,0.12)'
        : status === 'Partial'
        ? 'rgba(2,132,199,0.12)'
        : 'rgba(245,158,11,0.12)';

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        style={[styles.card, { backgroundColor: bgCard, borderColor: borderCol }]}
        onPress={() => handleOpenDetail(item)}
      >
        <View style={styles.cardTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.execName, { color: textMain }]}>
              {item.user_name}
            </Text>
            {!!item.latest_date && (
              <Text style={[styles.latestDate, { color: textMuted }]}>
                Latest entry: {item.latest_date} • {item.total_entries} entries
              </Text>
            )}
          </View>
          <View style={[styles.badge, { backgroundColor: statusBg }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>{status}</Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Total KM</Text>
            <Text style={[styles.metricValue, { color: colors.primary }]}>
              {Number(item.total_km || 0).toFixed(1)} km
            </Text>
          </View>
          <View>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Paid</Text>
            <Text style={[styles.metricValue, { color: '#10B981' }]}>
              ₹{formatINR(item.paid_amount)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Unpaid</Text>
            <Text style={[styles.metricValue, { color: '#EF4444' }]}>
              ₹{formatINR(item.unpaid_amount)}
            </Text>
          </View>
        </View>

        <View style={[styles.cardFooter, { borderTopColor: borderCol }]}>
          <Text style={[styles.viewDetailLink, { color: colors.primary }]}>
            View Records & Process Payment
          </Text>
          <ChevronRight size={16} color={colors.primary} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bgMain }]}>
      <FlatList
        data={(isExecutive ? entries : summaryRows) as any[]}
        keyExtractor={(item: any, idx) =>
          isExecutive ? `log-${item.id}` : `exec-${item.user_id || idx}`
        }
        ListHeaderComponent={renderExecutiveHeader()}
        renderItem={
          isExecutive
            ? ({ item }) => renderExecutiveItem({ item })
            : ({ item }) => renderSummaryItem({ item })
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 84,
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
              <Text style={[styles.emptyText, { color: textMuted }]}>
                Loading KM travel logs...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Gauge size={42} color={textMuted} />
              <Text style={[styles.emptyText, { color: textMuted }]}>
                No KM travel logs found.
              </Text>
            </View>
          )
        }
      />

      {/* Sales Executive / Manager FAB to Log KM Entry */}
      {(isExecutive || isManager) && (
        <TouchableOpacity
          style={[styles.fab, { bottom: insets.bottom + 20 }]}
          onPress={handleOpenAdd}
          activeOpacity={0.85}
        >
          <Plus size={24} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Sales Executive Picker Modal */}
      <Modal
        visible={showExecPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowExecPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: bgCard }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <Text style={[styles.modalTitle, { color: textMain }]}>
                Filter by Sales Executive
              </Text>
              <TouchableOpacity onPress={() => setShowExecPicker(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              <TouchableOpacity
                style={[styles.pickerRow, { borderBottomColor: borderCol }]}
                onPress={() => {
                  setSelectedUserId('');
                  setShowExecPicker(false);
                }}
              >
                <Text style={[styles.pickerRowText, { color: textMain }]}>
                  All Sales Executives
                </Text>
              </TouchableOpacity>
              {salesExecutives.map(exec => (
                <TouchableOpacity
                  key={exec.id}
                  style={[styles.pickerRow, { borderBottomColor: borderCol }]}
                  onPress={() => {
                    setSelectedUserId(String(exec.id));
                    setShowExecPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerRowText,
                      {
                        color:
                          String(exec.id) === selectedUserId
                            ? colors.primary
                            : textMain,
                        fontWeight:
                          String(exec.id) === selectedUserId ? '700' : '500',
                      },
                    ]}
                  >
                    {exec.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit KM Entry Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: bgCard }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <Text style={[styles.modalTitle, { color: textMain }]}>
                {editingItem ? 'Edit KM Entry' : 'Log KM Entry'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.fieldLabel, { color: textMain }]}>Date *</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={formData.date}
                onChangeText={val => setFormData(p => ({ ...p, date: val }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={textMuted}
              />

              <Text style={[styles.fieldLabel, { color: textMain }]}>
                Distance (KM) *
              </Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={formData.km}
                onChangeText={val => setFormData(p => ({ ...p, km: val }))}
                keyboardType="decimal-pad"
                placeholder="e.g. 42.5"
                placeholderTextColor={textMuted}
              />

              <Text style={[styles.fieldLabel, { color: textMain }]}>Remark *</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  styles.textArea,
                  { backgroundColor: bgMain, borderColor: borderCol, color: textMain },
                ]}
                value={formData.remark}
                onChangeText={val => setFormData(p => ({ ...p, remark: val }))}
                placeholder="Client visit / showroom / field travel details..."
                placeholderTextColor={textMuted}
                multiline
              />

              <View
                style={[
                  styles.previewBox,
                  { backgroundColor: bgMain, borderColor: borderCol },
                ]}
              >
                <Text style={[styles.previewText, { color: textMuted }]}>
                  Rate: ₹{formatINR(activeModalRate)} / km
                </Text>
                <Text style={[styles.previewAmount, { color: '#10B981' }]}>
                  Estimated: ₹{formatINR(activeModalAmount)}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, isSubmitting && { opacity: 0.6 }]}
                onPress={handleSubmitEntry}
                disabled={isSubmitting}
              >
                <Text style={styles.submitBtnText}>
                  {isSubmitting
                    ? 'Saving...'
                    : editingItem
                    ? 'Update Entry'
                    : 'Submit KM Entry'}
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
  headerSection: { paddingTop: 12, paddingBottom: 8, gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  kpiLabel: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
  kpiValue: { fontSize: 15, fontWeight: '800' },
  rateCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rateHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rateTitle: { fontSize: 13, fontWeight: '700' },
  rateHint: { fontSize: 11, marginTop: 2, marginBottom: 10 },
  rateInputRow: { flexDirection: 'row', gap: 8 },
  rateInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
  },
  saveRateBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  saveRateBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  execFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  execFilterText: { fontSize: 14, fontWeight: '600' },
  dateFilterRow: { flexDirection: 'row', gap: 8 },
  dateInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
  },
  statusRow: { gap: 8, paddingVertical: 2 },
  statusPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 12, fontWeight: '700' },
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
  dateBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateText: { fontSize: 14, fontWeight: '700' },
  execName: { fontSize: 15, fontWeight: '700' },
  latestDate: { fontSize: 12, marginTop: 2 },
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
    justifyContent: 'space-between',
  },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lockedText: { fontSize: 12, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', gap: 8 },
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
  viewDetailLink: { fontSize: 13, fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  emptyText: { fontSize: 14, fontWeight: '600' },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  modalBody: { padding: 16, gap: 8 },
  pickerRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  pickerRowText: { fontSize: 14 },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  fieldInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: { minHeight: 72, textAlignVertical: 'top' },
  previewBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  previewText: { fontSize: 12, fontWeight: '600' },
  previewAmount: { fontSize: 15, fontWeight: '800' },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
