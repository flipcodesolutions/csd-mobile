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
import {
  Award,
  Calendar,
  ChevronRight,
  Eye,
  Phone,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react-native';
import { api } from '../../core/api/client';
import { useTheme } from '../../core/theme/ThemeContext';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { triggerHaptic } from '../../core/utils/haptics';
import { showErrorToast } from '../../core/utils/toast';
import { DatePickerModal } from '../leads/components/DatePickerModal';

type PresetKey =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'last_month';

interface StaffRow {
  user_id: number;
  name: string;
  role?: string;
  phone?: string;
  new_inquiries: number;
  total_follow_ups: number;
  interested_count?: number;
  quotation_req_count?: number;
  negotiation_count?: number;
  call_follow_ups: number;
  recordings_uploaded: number;
  quotations_sent: number;
  quotations_amount: number;
  deals_booked: number;
  deals_amount: number;
  delivered_count: number;
  lost_drop_inquiries: number;
  conversion_pct?: number;
}

interface SummaryData {
  new_inquiries: number;
  lost_drop_inquiries: number;
  total_follow_ups: number;
  call_follow_ups: number;
  recordings_uploaded: number;
  quotations_sent: number;
  quotations_amount: number;
  deals_booked: number;
  deals_amount: number;
  delivered_count: number;
}

const PRESETS: { key: PresetKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
];

const ROLE_OPTIONS = [
  { label: 'All Roles', value: 'all' },
  { label: 'Sales Executive', value: 'Sales Executive' },
  { label: 'Sales Manager', value: 'Sales Manager' },
  { label: 'Receptionist', value: 'Receptionist' },
];

const toLocalIso = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatINR = (n?: number | string) =>
  '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

export const StaffPerformanceReportScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [preset, setPreset] = useState<PresetKey>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [staffFilter, setStaffFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [rows, setRows] = useState<StaffRow[]>([]);
  const [staffOptions, setStaffOptions] = useState<
    Array<{ id: number; name: string; role?: string }>
  >([]);
  const [summary, setSummary] = useState<SummaryData>({
    new_inquiries: 0,
    lost_drop_inquiries: 0,
    total_follow_ups: 0,
    call_follow_ups: 0,
    recordings_uploaded: 0,
    quotations_sent: 0,
    quotations_amount: 0,
    deals_booked: 0,
    deals_amount: 0,
    delivered_count: 0,
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [datePickerTarget, setDatePickerTarget] = useState<
    'from' | 'to' | null
  >(null);
  const [showRolePicker, setShowRolePicker] = useState(false);
  const [showStaffPicker, setShowStaffPicker] = useState(false);

  // Drill-down detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<
    'inquiries' | 'follow_ups' | 'quotations' | 'deals'
  >('inquiries');
  const [detailData, setDetailData] = useState<{
    staff: { id: number; name: string; role?: string; phone?: string } | null;
    inquiries: any[];
    follow_ups: any[];
    quotations: any[];
    deals: any[];
  }>({
    staff: null,
    inquiries: [],
    follow_ups: [],
    quotations: [],
    deals: [],
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const applyPreset = (key: PresetKey) => {
    triggerHaptic('selection');
    const now = new Date();
    setPreset(key);
    setCurrentPage(1);
    if (key === 'today') {
      const t = toLocalIso(now);
      setFromDate(t);
      setToDate(t);
    } else if (key === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = toLocalIso(y);
      setFromDate(yStr);
      setToDate(yStr);
    } else if (key === 'this_week') {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const mon = new Date(now);
      mon.setDate(now.getDate() - diff);
      setFromDate(toLocalIso(mon));
      setToDate(toLocalIso(now));
    } else if (key === 'this_month') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setFromDate(toLocalIso(first));
      setToDate(toLocalIso(now));
    } else if (key === 'last_month') {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      setFromDate(toLocalIso(first));
      setToDate(toLocalIso(last));
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  const handleReset = () => {
    triggerHaptic('selection');
    setPreset('all');
    setFromDate('');
    setToDate('');
    setRoleFilter('all');
    setStaffFilter('all');
    setSearchTerm('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const fetchReport = useCallback(
    async (pageToLoad = 1, isRefresh = false) => {
      if (pageToLoad === 1 && !isRefresh) setLoading(true);
      if (pageToLoad > 1) setLoadingMore(true);

      try {
        const params: Record<string, any> = {
          role: roleFilter,
          user_id: staffFilter,
          page: pageToLoad,
          per_page: 15,
        };
        if (fromDate) params.from_date = fromDate;
        if (toDate) params.to_date = toDate;
        if (!fromDate && !toDate) params.all_dates = 1;
        if (debouncedSearch) params.search = debouncedSearch;

        const res = await api.get('/reports/staff-performance', { params });
        const payload = res?.data;
        if (payload?.status) {
          const list: StaffRow[] = Array.isArray(payload.data)
            ? payload.data
            : [];
          setRows(prev => (pageToLoad === 1 ? list : [...prev, ...list]));
          if (payload.summary) setSummary(payload.summary);
          if (Array.isArray(payload.staff_options)) {
            setStaffOptions(payload.staff_options);
          }
          if (payload.pagination) {
            setCurrentPage(
              Number(payload.pagination.current_page || pageToLoad),
            );
            setLastPage(Number(payload.pagination.last_page || 1));
          }
        }
      } catch (err: any) {
        showErrorToast(
          'Report Error',
          extractApiErrorMessage(
            err,
            'Could not load staff performance report.',
          ),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [fromDate, toDate, roleFilter, staffFilter, debouncedSearch],
  );

  useEffect(() => {
    fetchReport(1);
  }, [fetchReport]);

  const openStaffDetail = async (row: StaffRow) => {
    triggerHaptic('selection');
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailTab('inquiries');
    setDetailData({
      staff: {
        id: row.user_id,
        name: row.name,
        role: row.role,
        phone: row.phone,
      },
      inquiries: [],
      follow_ups: [],
      quotations: [],
      deals: [],
    });
    try {
      const params: Record<string, any> = {};
      if (fromDate) params.from_date = fromDate;
      if (toDate) params.to_date = toDate;
      if (!fromDate && !toDate) params.all_dates = 1;
      const res = await api.get(`/reports/staff-performance/${row.user_id}`, {
        params,
      });
      if (res?.data?.status) {
        setDetailData({
          staff: res.data.staff || {
            id: row.user_id,
            name: row.name,
            role: row.role,
          },
          inquiries: Array.isArray(res.data.inquiries)
            ? res.data.inquiries
            : [],
          follow_ups: Array.isArray(res.data.follow_ups)
            ? res.data.follow_ups
            : [],
          quotations: Array.isArray(res.data.quotations)
            ? res.data.quotations
            : [],
          deals: Array.isArray(res.data.deals) ? res.data.deals : [],
        });
      }
    } catch (err: any) {
      showErrorToast(
        'Detail Error',
        extractApiErrorMessage(err, 'Failed to load staff activity details.'),
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const bgMain = isDark ? '#0B1120' : '#F8FAFC';
  const bgCard = isDark ? '#111827' : '#FFFFFF';
  const borderCol = isDark ? '#1F2937' : '#E2E8F0';
  const textMain = isDark ? '#F9FAFB' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';

  const selectedRoleLabel =
    ROLE_OPTIONS.find(r => r.value === roleFilter)?.label || 'All Roles';
  const selectedStaffLabel =
    staffFilter === 'all'
      ? 'All Staff'
      : staffOptions.find(s => String(s.id) === staffFilter)?.name || 'Staff';

  const renderHeader = () => (
    <View style={{ gap: 10, marginBottom: 4 }}>
      {/* Title & Reset */}

      {/* Date Presets */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
      >
        {PRESETS.map(p => {
          const active = preset === p.key;
          return (
            <TouchableOpacity
              key={p.key}
              style={[
                styles.presetChip,
                {
                  backgroundColor: active ? colors.primary : bgCard,
                  borderColor: active ? colors.primary : borderCol,
                },
              ]}
              onPress={() => applyPreset(p.key)}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: active ? '#FFFFFF' : textMain },
                ]}
              >
                {p.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* From / To Date Pickers */}
      <View style={styles.row2}>
        <TouchableOpacity
          style={[
            styles.dateBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setDatePickerTarget('from')}
        >
          <Calendar size={14} color={colors.primary} />
          <Text
            style={[
              styles.dateBtnText,
              { color: fromDate ? textMain : textMuted },
            ]}
          >
            {fromDate || 'From Date'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.dateBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setDatePickerTarget('to')}
        >
          <Calendar size={14} color={colors.primary} />
          <Text
            style={[
              styles.dateBtnText,
              { color: toDate ? textMain : textMuted },
            ]}
          >
            {toDate || 'To Date'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Role & Staff Pickers */}
      <View style={styles.row2}>
        <TouchableOpacity
          style={[
            styles.pickerBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setShowRolePicker(true)}
        >
          <Text style={[styles.pickerLabel, { color: textMuted }]}>ROLE</Text>
          <View style={styles.pickerValRow}>
            <Text
              style={[styles.pickerVal, { color: textMain }]}
              numberOfLines={1}
            >
              {selectedRoleLabel}
            </Text>
            <ChevronRight size={14} color={textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.pickerBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setShowStaffPicker(true)}
        >
          <Text style={[styles.pickerLabel, { color: textMuted }]}>STAFF</Text>
          <View style={styles.pickerValRow}>
            <Text
              style={[styles.pickerVal, { color: textMain }]}
              numberOfLines={1}
            >
              {selectedStaffLabel}
            </Text>
            <ChevronRight size={14} color={textMuted} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: bgCard, borderColor: borderCol },
        ]}
      >
        <Search size={16} color={textMuted} />
        <TextInput
          style={[styles.searchInput, { color: textMain }]}
          placeholder="Search staff name or phone..."
          placeholderTextColor={textMuted}
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
        {!!searchTerm && (
          <TouchableOpacity onPress={() => setSearchTerm('')}>
            <X size={16} color={textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Summary KPI Strip (Single Horizontal Line like Leads) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.summaryStrip}
      >
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>
            NEW INQUIRIES
          </Text>
          <Text style={[styles.sumVal, { color: '#2563EB' }]}>
            {summary.new_inquiries}
          </Text>
        </View>
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>
            FOLLOW-UPS (REC)
          </Text>
          <Text style={[styles.sumVal, { color: textMain }]}>
            {summary.total_follow_ups}{' '}
            <Text style={{ fontSize: 11, color: textMuted }}>
              ({summary.recordings_uploaded}/{summary.call_follow_ups})
            </Text>
          </Text>
        </View>
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>
            QUOTATIONS
          </Text>
          <Text style={[styles.sumVal, { color: '#0284C7' }]}>
            {summary.quotations_sent}{' '}
            <Text style={{ fontSize: 11, color: textMuted }}>
              ({formatINR(summary.quotations_amount)})
            </Text>
          </Text>
        </View>
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>
            DEALS BOOKED
          </Text>
          <Text style={[styles.sumVal, { color: '#16A34A' }]}>
            {summary.deals_booked}{' '}
            <Text style={{ fontSize: 11, color: textMuted }}>
              ({formatINR(summary.deals_amount)})
            </Text>
          </Text>
        </View>
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>DELIVERED</Text>
          <Text style={[styles.sumVal, { color: textMain }]}>
            {summary.delivered_count}
          </Text>
        </View>
        <View
          style={[
            styles.sumCard,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.sumLabel, { color: textMuted }]}>
            LOST / DROP
          </Text>
          <Text style={[styles.sumVal, { color: '#DC2626' }]}>
            {summary.lost_drop_inquiries}
          </Text>
        </View>
      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: bgMain }]}>
      <FlatList
        data={rows}
        keyExtractor={(item, idx) => `sp-${item.user_id || idx}`}
        contentContainerStyle={{
          padding: 14,
          paddingBottom: Math.max(insets.bottom + 24, 32),
          gap: 10,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchReport(1, true);
            }}
            tintColor={colors.primary}
          />
        }
        onEndReached={() => {
          if (!loading && !loadingMore && currentPage < lastPage) {
            fetchReport(currentPage + 1);
          }
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={renderHeader()}
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: 12 }}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.emptySub, { color: textMuted }]}>
                Loading staff performance...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Users size={34} color={textMuted} />
              <Text style={[styles.emptySub, { color: textMuted }]}>
                No staff performance records found.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const recOk =
            item.call_follow_ups === 0 ||
            item.recordings_uploaded >= item.call_follow_ups;
          return (
            <TouchableOpacity
              style={[
                styles.card,
                { backgroundColor: bgCard, borderColor: borderCol },
              ]}
              onPress={() => openStaffDetail(item)}
              activeOpacity={0.8}
            >
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: textMain }]}>
                    {item.name}
                  </Text>
                  <View style={styles.rolePhoneRow}>
                    <Text style={[styles.role, { color: colors.primary }]}>
                      {item.role || 'Staff'}
                    </Text>
                    {!!item.phone && (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <Phone size={10} color={textMuted} />
                        <Text style={{ fontSize: 11, color: textMuted }}>
                          {item.phone}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : '#EFF6FF',
                    borderColor: isDark ? '#3B82F6' : '#BFDBFE',
                    borderWidth: 1,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                  }}
                >
                  <Eye size={13} color={isDark ? '#60A5FA' : '#2563EB'} />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: isDark ? '#60A5FA' : '#2563EB',
                    }}
                  >
                    View
                  </Text>
                </View>
              </View>

              <View style={styles.metricsRow}>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: textMuted }]}>
                    INQUIRIES
                  </Text>
                  <Text style={[styles.metricVal, { color: '#2563EB' }]}>
                    {item.new_inquiries}
                  </Text>
                </View>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: textMuted }]}>
                    FOLLOW-UPS
                  </Text>
                  <Text style={[styles.metricVal, { color: textMain }]}>
                    {item.total_follow_ups}
                  </Text>
                </View>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: textMuted }]}>
                    QUOTES
                  </Text>
                  <Text style={[styles.metricVal, { color: '#0284C7' }]}>
                    {item.quotations_sent}
                  </Text>
                </View>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: textMuted }]}>
                    BOOKED
                  </Text>
                  <Text style={[styles.metricVal, { color: '#16A34A' }]}>
                    {item.deals_booked}
                  </Text>
                </View>
              </View>

              <View style={[styles.bottomBar, { borderTopColor: borderCol }]}>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color: recOk ? '#16A34A' : '#DC2626',
                  }}
                >
                  Rec: {item.recordings_uploaded}/{item.call_follow_ups}
                </Text>
                <Text style={{ fontSize: 11, color: textMuted }}>
                  Del:{' '}
                  <Text style={{ fontWeight: '700', color: textMain }}>
                    {item.delivered_count}
                  </Text>{' '}
                  • Lost:{' '}
                  <Text style={{ fontWeight: '700', color: '#DC2626' }}>
                    {item.lost_drop_inquiries}
                  </Text>
                </Text>
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '800',
                    color: '#16A34A',
                  }}
                >
                  {formatINR(item.deals_amount)}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <DatePickerModal
        visible={datePickerTarget !== null}
        title={
          datePickerTarget === 'from' ? 'Select From Date' : 'Select To Date'
        }
        initialDate={datePickerTarget === 'from' ? fromDate : toDate}
        onClose={() => setDatePickerTarget(null)}
        onSelectDate={date => {
          setPreset('all');
          setCurrentPage(1);
          if (datePickerTarget === 'from') setFromDate(date);
          else setToDate(date);
          setDatePickerTarget(null);
        }}
      />

      {/* Role Picker */}
      <Modal
        visible={showRolePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowRolePicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: bgCard, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: borderCol }]}
            >
              <Text style={[styles.modalTitle, { color: textMain }]}>
                Select Role
              </Text>
              <TouchableOpacity onPress={() => setShowRolePicker(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            {ROLE_OPTIONS.map(opt => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.modalOption, { borderBottomColor: borderCol }]}
                onPress={() => {
                  setRoleFilter(opt.value);
                  setCurrentPage(1);
                  setShowRolePicker(false);
                }}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    {
                      color:
                        roleFilter === opt.value ? colors.primary : textMain,
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Staff Picker */}
      <Modal
        visible={showStaffPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStaffPicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: bgCard, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: borderCol }]}
            >
              <Text style={[styles.modalTitle, { color: textMain }]}>
                Select Staff
              </Text>
              <TouchableOpacity onPress={() => setShowStaffPicker(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={[
                { id: 'all', name: 'All Staff Members', role: '' },
                ...staffOptions,
              ]}
              keyExtractor={item => String(item.id)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.modalOption, { borderBottomColor: borderCol }]}
                  onPress={() => {
                    setStaffFilter(String(item.id));
                    setCurrentPage(1);
                    setShowStaffPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      {
                        color:
                          String(item.id) === staffFilter
                            ? colors.primary
                            : textMain,
                      },
                    ]}
                  >
                    {item.name}
                    {item.role ? ` (${item.role})` : ''}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Staff Activity Detail Modal */}
      <Modal
        visible={detailOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.detailSheet,
              { backgroundColor: bgCard, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: borderCol }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: textMain }]}>
                  {detailData.staff?.name || 'Staff Activity'}
                </Text>
                <Text style={{ fontSize: 11.5, color: textMuted }}>
                  {detailData.staff?.role || ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailOpen(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>

            <View style={[styles.detailTabs, { borderBottomColor: borderCol }]}>
              {(
                [
                  {
                    key: 'inquiries',
                    label: `Inquiries (${detailData.inquiries.length})`,
                  },
                  {
                    key: 'follow_ups',
                    label: `Follow-Ups (${detailData.follow_ups.length})`,
                  },
                  {
                    key: 'quotations',
                    label: `Quotes (${detailData.quotations.length})`,
                  },
                  { key: 'deals', label: `Deals (${detailData.deals.length})` },
                ] as const
              ).map(t => {
                const active = detailTab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[
                      styles.detailTabBtn,
                      active && {
                        borderBottomWidth: 2,
                        borderBottomColor: colors.primary,
                      },
                    ]}
                    onPress={() => setDetailTab(t.key)}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: active ? colors.primary : textMuted,
                      }}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {detailLoading ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : (
              <ScrollView style={{ padding: 14 }}>
                {(detailData[detailTab] || []).length === 0 ? (
                  <Text
                    style={{
                      textAlign: 'center',
                      color: textMuted,
                      paddingVertical: 24,
                    }}
                  >
                    No {detailTab.replace('_', ' ')} found for this period.
                  </Text>
                ) : (
                  (detailData[detailTab] || []).map((entry: any, i: number) => (
                    <View
                      key={entry.id || i}
                      style={[styles.detailItem, { borderColor: borderCol }]}
                    >
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: '800',
                          color: textMain,
                        }}
                      >
                        {entry.customer_name ||
                          entry.name ||
                          entry.deal_number ||
                          entry.quotation_no ||
                          `#${entry.id}`}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: textMuted,
                          marginTop: 2,
                        }}
                      >
                        {entry.model_variant ||
                          entry.vehicle ||
                          entry.status ||
                          entry.notes ||
                          ''}
                      </Text>
                      {entry.grand_total ||
                      entry.total_amount ||
                      entry.net_amount ? (
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: '#16A34A',
                            marginTop: 3,
                          }}
                        >
                          {formatINR(
                            entry.net_amount ||
                              entry.grand_total ||
                              entry.total_amount,
                          )}
                        </Text>
                      ) : null}
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  headerSub: { fontSize: 11.5, marginTop: 2 },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  resetText: { fontSize: 11.5, fontWeight: '700', color: '#DC2626' },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
  presetText: { fontSize: 11.5, fontWeight: '700' },
  row2: { flexDirection: 'row', gap: 8 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  dateBtnText: { fontSize: 12.5, fontWeight: '600' },
  pickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pickerLabel: { fontSize: 9.5, fontWeight: '700' },
  pickerValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  pickerVal: { fontSize: 12.5, fontWeight: '700', flex: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  summaryStrip: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  sumCard: {
    minWidth: 132,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sumLabel: { fontSize: 9.5, fontWeight: '800' },
  sumVal: { fontSize: 16, fontWeight: '900', marginTop: 3 },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
  },
  emptySub: { fontSize: 13, fontWeight: '600' },
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  name: { fontSize: 15, fontWeight: '800' },
  rolePhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  role: { fontSize: 11.5, fontWeight: '700' },
  convBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  convText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  metricsRow: { flexDirection: 'row', gap: 6 },
  metricBox: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: 'center',
  },
  metricLabel: { fontSize: 9, fontWeight: '700' },
  metricVal: { fontSize: 14.5, fontWeight: '900', marginTop: 2 },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '65%',
  },
  detailSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    height: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 15, fontWeight: '800' },
  modalOption: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalOptionText: { fontSize: 14, fontWeight: '600' },
  detailTabs: { flexDirection: 'row', borderBottomWidth: 1 },
  detailTabBtn: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  detailItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
});

export default StaffPerformanceReportScreen;
