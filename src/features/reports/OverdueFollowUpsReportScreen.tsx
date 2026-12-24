import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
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
import { useNavigation } from '@react-navigation/native';
import {
  AlertTriangle,
  CalendarX2,
  ChevronRight,
  Phone,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react-native';
import { api } from '../../core/api/client';
import { useTheme } from '../../core/theme/ThemeContext';
import { extractApiErrorMessage } from '../../core/utils/followUpOptions';
import { triggerHaptic } from '../../core/utils/haptics';
import { showErrorToast } from '../../core/utils/toast';
import { leadApi } from '../leads/leadService';
import { CustomerLead } from '../leads/types';
import { LeadProfileModal } from '../leads/components/LeadProfileModal';

interface OverdueFollowUpRow {
  lead_id: number;
  customer_name: string;
  customer_phone?: string;
  model_variant?: string;
  priority?: string;
  executive_name?: string;
  last_follow_up_date?: string;
  last_follow_up_status?: string;
  next_follow_up_date?: string;
  overdue_days: number;
  last_notes?: string;
}

interface StaffOption {
  id: number | string;
  name: string;
  role?: string;
}

interface OverdueSummary {
  all_overdue: number;
  days_5_plus: number;
  days_10_plus: number;
  days_15_plus: number;
  days_30_plus: number;
}

const PRIORITY_OPTIONS = [
  { label: 'All Priorities', value: 'all' },
  { label: 'Hot', value: 'hot' },
  { label: 'Warm', value: 'warm' },
  { label: 'Cold', value: 'cold' },
];

const formatDDMMYYYY = (value?: string): string => {
  if (!value) return '—';
  const raw = String(value).split('T')[0];
  const parts = raw.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return raw;
};

export const OverdueFollowUpsReportScreen: React.FC = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [minDays, setMinDays] = useState<number>(5);
  const [minDaysInput, setMinDaysInput] = useState<string>('5');
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  const [rows, setRows] = useState<OverdueFollowUpRow[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [summary, setSummary] = useState<OverdueSummary>({
    all_overdue: 0,
    days_5_plus: 0,
    days_10_plus: 0,
    days_15_plus: 0,
    days_30_plus: 0,
  });

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lastPage, setLastPage] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const [showStaffPicker, setShowStaffPicker] = useState<boolean>(false);
  const [showPriorityPicker, setShowPriorityPicker] = useState<boolean>(false);
  const [profileModalVisible, setProfileModalVisible] = useState<boolean>(false);
  const [activeProfileLead, setActiveProfileLead] = useState<CustomerLead | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchOverdue = useCallback(
    async (pageToLoad = 1, isRefresh = false) => {
      if (pageToLoad === 1 && !isRefresh) setLoading(true);
      if (pageToLoad > 1) setLoadingMore(true);

      try {
        const params: Record<string, any> = {
          min_days: minDays,
          user_id: staffFilter,
          priority: priorityFilter,
          page: pageToLoad,
          per_page: 20,
        };
        if (debouncedSearch) params.search = debouncedSearch;

        const res = await api.get('/reports/overdue-followups', { params });
        const payload = res?.data;
        if (payload?.status) {
          const list = Array.isArray(payload.data) ? payload.data : [];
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
            setTotalCount(Number(payload.pagination.total || list.length));
          } else {
            setTotalCount(list.length);
          }
        }
      } catch (err: any) {
        showErrorToast(
          'Load Failed',
          extractApiErrorMessage(
            err,
            'Failed to load overdue follow-ups report.',
          ),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [minDays, staffFilter, priorityFilter, debouncedSearch],
  );

  useEffect(() => {
    fetchOverdue(1);
  }, [fetchOverdue]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchOverdue(1, true);
  };

  const handleLoadMore = () => {
    if (!loading && !loadingMore && currentPage < lastPage) {
      fetchOverdue(currentPage + 1);
    }
  };

  const handleReset = () => {
    triggerHaptic('selection');
    setMinDays(1);
    setMinDaysInput('1');
    setStaffFilter('all');
    setPriorityFilter('all');
    setSearchTerm('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const handleCustomerPress = async (item: OverdueFollowUpRow) => {
    triggerHaptic('selection');
    const targetId = Number(item.lead_id || (item as any).id || 0);
    if (targetId) {
      try {
        const res = await leadApi.getById(targetId);
        const fullLead = res?.data || res;
        if (fullLead && (fullLead.name || fullLead.id)) {
          setActiveProfileLead(fullLead);
          setProfileModalVisible(true);
          return;
        }
      } catch {
        // Fallback to synthetic lead below
      }
    }
    const syntheticLead: CustomerLead = {
      id: targetId,
      name: item.customer_name || 'Customer',
      phone: item.customer_phone || '',
      vehicle_segment: '4 Wheeler',
      model_variant: item.model_variant || '',
      priority: (item.priority as any) || 'Warm',
      status_name: item.last_follow_up_status || 'In Follow-Up',
      assigned_user_name: item.executive_name || '',
    };
    setActiveProfileLead(syntheticLead);
    setProfileModalVisible(true);
  };

  const bgMain = isDark ? '#0B1120' : '#F8FAFC';
  const bgCard = isDark ? '#111827' : '#FFFFFF';
  const borderCol = isDark ? '#1F2937' : '#E2E8F0';
  const textMain = isDark ? '#F9FAFB' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';

  const agingBuckets = [
    { days: 1, label: 'All (1+d)', count: summary.all_overdue },
    { days: 5, label: '5+ Days', count: summary.days_5_plus },
    { days: 10, label: '10+ Days', count: summary.days_10_plus },
    { days: 15, label: '15+ Days', count: summary.days_15_plus },
    { days: 30, label: '30+ Days', count: summary.days_30_plus },
  ];

  const selectedStaffName =
    staffFilter === 'all'
      ? 'All Staff'
      : staffOptions.find(s => String(s.id) === staffFilter)?.name || 'Staff';

  const selectedPriorityLabel =
    PRIORITY_OPTIONS.find(p => p.value === priorityFilter)?.label ||
    'All Priorities';

  const getPriorityBadgeStyle = (priority?: string) => {
    const p = String(priority || '').toLowerCase();
    if (p === 'hot') return { bg: '#FEE2E2', color: '#B91C1C', label: 'HOT' };
    if (p === 'warm') return { bg: '#FEF3C7', color: '#B45309', label: 'WARM' };
    if (p === 'cold') return { bg: '#E0F2FE', color: '#0369A1', label: 'COLD' };
    return {
      bg: isDark ? '#1E293B' : '#F1F5F9',
      color: textMuted,
      label: (priority || 'NORMAL').toUpperCase(),
    };
  };

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        {/* <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: textMain }]}>
            Overdue Follow-Ups
          </Text>
          <Text style={[styles.subtitle, { color: textMuted }]}>
            Inquiries with missed Next Follow-Up Date ({totalCount} pending)
          </Text>
        </View> */}
      </View>

      {/* Aging Buckets (Single Horizontal Line) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.bucketRow}
      >
        {agingBuckets.map(b => {
          const active = minDays === b.days;
          return (
            <TouchableOpacity
              key={b.days}
              style={[
                styles.bucketChip,
                {
                  backgroundColor: active ? '#DC2626' : bgCard,
                  borderColor: active ? '#DC2626' : borderCol,
                },
              ]}
              onPress={() => {
                triggerHaptic('selection');
                setMinDays(b.days);
                setMinDaysInput(String(b.days));
                setCurrentPage(1);
              }}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.bucketLabel,
                  { color: active ? '#FFFFFF' : textMain },
                ]}
              >
                {b.label}
              </Text>
              <View
                style={[
                  styles.bucketCountBadge,
                  {
                    backgroundColor: active
                      ? '#FFFFFF'
                      : isDark
                      ? '#1E293B'
                      : '#F1F5F9',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bucketCountText,
                    { color: active ? '#DC2626' : textMain },
                  ]}
                >
                  {b.count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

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
          placeholder="Search customer, phone, vehicle or executive..."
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

      {/* Filter Row: Min Days, Staff, Priority */}
      <View style={styles.filterRow}>
        <View
          style={[
            styles.minDaysBox,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
        >
          <Text style={[styles.filterTinyLabel, { color: textMuted }]}>
            MIN DAYS
          </Text>
          <TextInput
            style={[styles.minDaysInput, { color: textMain }]}
            keyboardType="number-pad"
            value={minDaysInput}
            onChangeText={val => {
              setMinDaysInput(val);
              const parsed = Math.max(1, parseInt(val, 10) || 1);
              setMinDays(parsed);
              setCurrentPage(1);
            }}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.pickerBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setShowStaffPicker(true)}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterTinyLabel, { color: textMuted }]}>
            STAFF
          </Text>
          <View style={styles.pickerValRow}>
            <Text
              style={[styles.pickerValText, { color: textMain }]}
              numberOfLines={1}
            >
              {selectedStaffName}
            </Text>
            <ChevronRight size={14} color={textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.pickerBtn,
            { backgroundColor: bgCard, borderColor: borderCol },
          ]}
          onPress={() => setShowPriorityPicker(true)}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterTinyLabel, { color: textMuted }]}>
            PRIORITY
          </Text>
          <View style={styles.pickerValRow}>
            <Text
              style={[styles.pickerValText, { color: textMain }]}
              numberOfLines={1}
            >
              {selectedPriorityLabel}
            </Text>
            <ChevronRight size={14} color={textMuted} />
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: OverdueFollowUpRow }) => {
    const pBadge = getPriorityBadgeStyle(item.priority);
    return (
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: bgCard, borderColor: borderCol },
        ]}
        activeOpacity={0.8}
        onPress={() => handleCustomerPress(item)}
      >
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => handleCustomerPress(item)}
            >
              <Text
                style={[
                  styles.customerName,
                  {
                    color: isDark ? '#60A5FA' : '#2563EB',
                    textDecorationLine: 'underline',
                  },
                ]}
              >
                {item.customer_name || 'Customer'}
              </Text>
            </TouchableOpacity>
            {!!item.customer_phone && (
              <View style={styles.phoneRow}>
                <Phone size={12} color={textMuted} />
                <Text style={[styles.phoneText, { color: textMuted }]}>
                  {item.customer_phone}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.overdueBadge}>
            <AlertTriangle size={12} color="#DC2626" />
            <Text style={styles.overdueBadgeText}>
              {item.overdue_days}d overdue
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          {!!item.model_variant && (
            <Text
              style={[styles.vehicleText, { color: textMain }]}
              numberOfLines={1}
            >
              {item.model_variant}
            </Text>
          )}
          <View style={[styles.priorityBadge, { backgroundColor: pBadge.bg }]}>
            <Text style={[styles.priorityBadgeText, { color: pBadge.color }]}>
              {pBadge.label}
            </Text>
          </View>
        </View>

        <View style={[styles.datesGrid, { borderTopColor: borderCol }]}>
          <View style={styles.dateCol}>
            <Text style={[styles.dateLabel, { color: textMuted }]}>
              EXECUTIVE
            </Text>
            <View style={styles.execRow}>
              <User size={11} color={colors.primary} />
              <Text
                style={[styles.dateVal, { color: textMain }]}
                numberOfLines={1}
              >
                {item.executive_name || 'Unassigned'}
              </Text>
            </View>
          </View>

          <View style={styles.dateCol}>
            <Text style={[styles.dateLabel, { color: textMuted }]}>
              LAST FOLLOW-UP
            </Text>
            <Text style={[styles.dateVal, { color: textMain }]}>
              {formatDDMMYYYY(item.last_follow_up_date)}
            </Text>
            {!!item.last_follow_up_status && (
              <View
                style={{
                  alignSelf: 'flex-start',
                  marginTop: 3,
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                  borderColor: borderCol,
                  borderWidth: 1,
                  borderRadius: 5,
                  paddingHorizontal: 5,
                  paddingVertical: 1.5,
                }}
              >
                <Text
                  style={{
                    fontSize: 9.5,
                    fontWeight: '700',
                    color: textMain,
                  }}
                  numberOfLines={2}
                >
                  {item.last_follow_up_status}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.dateCol}>
            <Text style={[styles.dateLabel, { color: '#DC2626' }]}>
              MISSED DUE DATE
            </Text>
            <Text
              style={[styles.dateVal, { color: '#DC2626', fontWeight: '800' }]}
            >
              {formatDDMMYYYY(item.next_follow_up_date)}
            </Text>
          </View>
        </View>

        {!!item.last_notes && (
          <Text
            style={[styles.notesText, { color: textMuted }]}
            numberOfLines={2}
          >
            Note: {item.last_notes}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bgMain }]}>
      <FlatList
        data={rows}
        keyExtractor={(item, idx) => `overdue-${item.lead_id}-${idx}`}
        ListHeaderComponent={renderHeader()}
        renderItem={renderItem}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: insets.bottom + 32,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: 14 }}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.emptyText, { color: textMuted }]}>
                Loading overdue follow-ups...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <CalendarX2 size={40} color={textMuted} />
              <Text style={[styles.emptyText, { color: textMuted }]}>
                No overdue follow-ups found for {minDays}+ days.
              </Text>
            </View>
          )
        }
      />

      {/* Staff Picker Modal */}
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
                Select Staff Member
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
              renderItem={({ item }) => {
                const selected = String(item.id) === staffFilter;
                return (
                  <TouchableOpacity
                    style={[
                      styles.modalOption,
                      {
                        borderBottomColor: borderCol,
                        backgroundColor: selected
                          ? isDark
                            ? '#1E293B'
                            : '#EFF6FF'
                          : 'transparent',
                      },
                    ]}
                    onPress={() => {
                      setStaffFilter(String(item.id));
                      setCurrentPage(1);
                      setShowStaffPicker(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.modalOptionText,
                        { color: selected ? colors.primary : textMain },
                      ]}
                    >
                      {item.name}
                      {item.role ? ` (${item.role})` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Priority Picker Modal */}
      <Modal
        visible={showPriorityPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPriorityPicker(false)}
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
                Select Priority
              </Text>
              <TouchableOpacity onPress={() => setShowPriorityPicker(false)}>
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>
            {PRIORITY_OPTIONS.map(opt => {
              const selected = opt.value === priorityFilter;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.modalOption,
                    {
                      borderBottomColor: borderCol,
                      backgroundColor: selected
                        ? isDark
                          ? '#1E293B'
                          : '#EFF6FF'
                        : 'transparent',
                    },
                  ]}
                  onPress={() => {
                    setPriorityFilter(opt.value);
                    setCurrentPage(1);
                    setShowPriorityPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      { color: selected ? colors.primary : textMain },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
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
        onConvertToDeal={() => {
          setProfileModalVisible(false);
        }}
        onSendQuotation={ld => {
          setProfileModalVisible(false);
          navigation.navigate('send-quotation', { leadId: ld?.id });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBlock: { marginBottom: 12 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  resetBtnText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  bucketRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  bucketChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  bucketLabel: { fontSize: 11.5, fontWeight: '700' },
  bucketCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  bucketCountText: { fontSize: 11, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  filterRow: { flexDirection: 'row', gap: 8 },
  minDaysBox: {
    width: 78,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterTinyLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.4 },
  minDaysInput: {
    fontSize: 13,
    fontWeight: '700',
    paddingVertical: 0,
    marginTop: 2,
  },
  pickerValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  pickerValText: { fontSize: 12.5, fontWeight: '700', flex: 1 },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  customerName: { fontSize: 15, fontWeight: '800' },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  phoneText: { fontSize: 12, fontWeight: '500' },
  overdueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  overdueBadgeText: { fontSize: 11, fontWeight: '800', color: '#DC2626' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  vehicleText: { fontSize: 12.5, fontWeight: '600', flex: 1 },
  priorityBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  priorityBadgeText: { fontSize: 10, fontWeight: '800' },
  datesGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dateCol: { flex: 1 },
  dateLabel: { fontSize: 9.5, fontWeight: '700', marginBottom: 2 },
  execRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateVal: { fontSize: 11.5, fontWeight: '700' },
  notesText: { fontSize: 11.5, marginTop: 8, fontStyle: 'italic' },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
  },
  emptyText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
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
});

export default OverdueFollowUpsReportScreen;
