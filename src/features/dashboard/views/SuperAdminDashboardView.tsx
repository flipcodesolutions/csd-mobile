import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  PhoneCall,
  Truck,
  X,
} from 'lucide-react-native';
import { api } from '../../../core/api/client';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  extractApiErrorMessage,
  formatAccessoriesDisplay,
  getApiResponseError,
  hasAccessoriesValue,
} from '../../../core/utils/followUpOptions';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { ScreenName } from '../../../core/navigation/Drawer';
import { dealService } from '../../deals/dealService';
import { BookingKpiCards } from '../components/BookingKpiCards';

// Design System Tokens (matching Web Admin panel)
const THEME = {
  primaryNavy: '#0D1554',
  primaryNavyLight: '#18227c',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  border: '#E5E7EB',
  borderLight: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',

  // Status Colors & Badge Backgrounds
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  info: '#4F46E5',
  infoBg: '#E0E7FF',
  grayCircleBg: '#F3F4F6',
  grayCircleText: '#1E293B',
};

// Data Interfaces
export interface DashboardStats {
  totalLeads: number;
  workingLeads: number;
  newLeads: number;
  totalLeadsGrowth: string;
  totalFollowUp: number;
  totalDealAndBooking: number;
  totalDrop: number;
  totalLost: number;
  todayNewLeads: number;
  todayFollowUp: number;
  totalDropLost: number;
  todayBookings: number;
  monthBookings: number;
}

export interface PipelineStage {
  id: string;
  label: string;
  count: number;
  bg: string;
  textColor: string;
}

export interface PendingApproval {
  id: number | string;
  deal_id?: number | string;
  deal_number?: string;
  customer_name: string;
  vehicle_model: string;
  request_type: 'DISCOUNT' | 'SOURCING' | string;
  cash_discount?: number;
  accessories_discount?: string | number;
  other_discount?: number;
  discount_amount: number;
  total_amount?: number;
  proposed_price?: number;
  reason: string;
  requested_by: string;
  approval_stage?: string;
  manager_action_by_name?: string | null;
  manager_action_at?: string | null;
  requested_by_name?: string | null;
  created_at?: string;
}

export interface UpcomingDelivery {
  id: number | string;
  customer_name: string;
  detail?: string;
  delivery_date?: string;
  city?: string;
  vehicle?: string;
  vehicle_variant?: string;
  status?: string;
  status_label?: string;
  badge_bg?: string;
  badge_color?: string;
}

export interface RecentActivity {
  id: number | string;
  text?: string;
  action?: string;
  description?: string;
  time_ago?: string;
  time?: string;
  dot_color?: string;
  dotColor?: string;
}

export type ActivityTimelineItem = RecentActivity;

interface Props {
  onNavigate: (screen: ScreenName, params?: any) => void;
  stats?: any;
  isLoading?: boolean;
  onSwitchRole?: (role: string) => void;
}

// Fallback Default Datasets
const DEFAULT_STATS: DashboardStats = {
  totalLeads: 0,
  workingLeads: 0,
  newLeads: 0,
  totalLeadsGrowth: '↑ 100%',
  totalFollowUp: 0,
  totalDealAndBooking: 0,
  totalDrop: 0,
  totalLost: 0,
  todayNewLeads: 0,
  todayFollowUp: 0,
  totalDropLost: 0,
  todayBookings: 0,
  monthBookings: 0,
};

const DEFAULT_PIPELINE: PipelineStage[] = [
  {
    id: 'interested',
    label: 'Interested',
    count: 0,
    bg: '#0D1554',
    textColor: '#FFFFFF',
  },
  {
    id: 'delivered',
    label: 'Delivered',
    count: 0,
    bg: '#F3F4F6',
    textColor: '#1E293B',
  },
  {
    id: 'negotiation',
    label: 'Negotiation',
    count: 0,
    bg: '#F3F4F6',
    textColor: '#1E293B',
  },
  {
    id: 'not_reachable',
    label: 'Not Reachable',
    count: 0,
    bg: '#FEF3C7',
    textColor: '#D97706',
  },
  {
    id: 'lost_lead',
    label: 'Lost Lead',
    count: 0,
    bg: '#FEE2E2',
    textColor: '#DC2626',
  },
  {
    id: 'deal_won',
    label: 'Booking Done',
    count: 0,
    bg: '#DCFCE7',
    textColor: '#16A34A',
  },
];

const DEFAULT_APPROVALS: PendingApproval[] = [];
const DEFAULT_DELIVERIES: UpcomingDelivery[] = [];
const DEFAULT_ACTIVITIES: ActivityTimelineItem[] = [];

export const SuperAdminDashboardView: React.FC<Props> = ({
  onNavigate,
  stats: _stats,
  isLoading: _propIsLoading,
  onSwitchRole: _onSwitchRole,
}) => {
  // Screen States
  const [statsData, setStatsData] = useState<DashboardStats>(DEFAULT_STATS);
  const [pipelineStages, setPipelineStages] =
    useState<PipelineStage[]>(DEFAULT_PIPELINE);
  const [approvals, setApprovals] =
    useState<PendingApproval[]>(DEFAULT_APPROVALS);
  const [priceApprovals, setPriceApprovals] = useState<any[]>([]);
  const [invoiceApprovals, setInvoiceApprovals] = useState<any[]>([]);
  const [deliveries, setDeliveries] =
    useState<UpcomingDelivery[]>(DEFAULT_DELIVERIES);
  const [activities, setActivities] =
    useState<ActivityTimelineItem[]>(DEFAULT_ACTIVITIES);
  const [dateDisplay, setDateDisplay] = useState<string>('');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<
    number | string | null
  >(null);

  // Formatted Current Date (e.g. 31 Oct 2026)
  const getFormattedDate = () => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Fetch Dashboard Stats & Pending Approvals
  const fetchDashboardData = useCallback(async (isPull = false) => {
    if (isPull) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const [statsRes, approvalsRes, priceRes, invoiceRes] = await Promise.allSettled([
        api.get('/dashboard/stats'),
        api.get('/discount-approvals/pending'),
        dealService.getAll({ price_revision_status: 'admin_pending', per_page: 200 }),
        dealService.getAllPayments({ approval_stage: 'admin_pending', per_page: 200 }),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value?.data) {
        const d = statsRes.value.data?.data || statsRes.value.data;
        const kpis = d?.kpis || d;

        if (d?.date_display) {
          setDateDisplay(d.date_display);
        }

        // Core KPI Counts (dynamic from backend /dashboard/stats)
        setStatsData({
          totalLeads: Number(kpis.total_leads ?? 0),
          workingLeads: Number(kpis.working_leads ?? 0),
          newLeads: Number(kpis.new_leads ?? 0),
          totalLeadsGrowth: kpis.lead_growth || kpis.leads_growth || '↑ 100%',
          totalFollowUp: Number(kpis.total_follow_up ?? kpis.total_follow_ups ?? 0),
          totalDealAndBooking: Number(
            kpis.total_deal_booking ??
            kpis.total_booking_done ??
            kpis.total_deals ??
            kpis.total_bookings ??
            0,
          ),
          totalDrop: Number(kpis.total_drop ?? 0),
          totalLost: Number(kpis.total_lost ?? 0),
          todayNewLeads: Number(kpis.today_new_leads ?? 0),
          todayFollowUp: Number(kpis.today_follow_up ?? 0),
          totalDropLost: Number(
            kpis.total_drop_lost ??
              (Number(kpis.total_drop ?? 0) + Number(kpis.total_lost ?? 0)),
          ),
          todayBookings: Number(kpis.today_bookings ?? 0),
          monthBookings: Number(kpis.month_bookings ?? 0),
        });

        // Pipeline Stages (dynamic from backend /dashboard/stats)
        if (d?.pipeline && typeof d.pipeline === 'object') {
          const pipe = d.pipeline;
          setPipelineStages([
            {
              id: 'interested',
              label: 'Interested',
              count: Number(pipe.interested ?? 0),
              bg: '#0D1554',
              textColor: '#FFFFFF',
            },
            {
              id: 'delivered',
              label: 'Delivered',
              count: Number(pipe.delivered ?? pipe.quotation_requested ?? pipe.quote_req ?? 0),
              bg: '#F3F4F6',
              textColor: '#1E293B',
            },
            {
              id: 'negotiation',
              label: 'Negotiation',
              count: Number(pipe.negotiation ?? 0),
              bg: '#F3F4F6',
              textColor: '#1E293B',
            },
            {
              id: 'not_reachable',
              label: 'Not Reachable',
              count: Number(pipe.not_reachable ?? 0),
              bg: '#FEF3C7',
              textColor: '#D97706',
            },
            {
              id: 'lost_lead',
              label: 'Lost Lead',
              count: Number(pipe.lost ?? pipe.lost_lead ?? 0),
              bg: '#FEE2E2',
              textColor: '#DC2626',
            },
            {
              id: 'deal_won',
              label: 'Booking Done',
              count: Number(pipe.deal_won ?? 0),
              bg: '#DCFCE7',
              textColor: '#16A34A',
            },
          ]);
        } else if (d.pipeline_stages && Array.isArray(d.pipeline_stages)) {
          setPipelineStages(prev =>
            prev.map(stage => {
              const matched = d.pipeline_stages.find(
                (s: any) =>
                  s.key === stage.id ||
                  s.label?.toLowerCase() === stage.label.toLowerCase(),
              );
              return matched ? { ...stage, count: matched.count } : stage;
            }),
          );
        }

        // upcoming_deliveries = response.data.data.upcoming_deliveries (Array)
        const rawDeliveries = d?.upcoming_deliveries;
        if (Array.isArray(rawDeliveries)) {
          if (rawDeliveries.length > 0) {
            setDeliveries(
              rawDeliveries.map((item: any, idx: number) => ({
                id: item.id || idx + 1,
                customer_name: item.customer_name || item.name || 'Customer',
                detail:
                  item.detail ||
                  [
                    item.delivery_date ||
                    item.date ||
                    item.expected_delivery_date,
                    item.city || item.location,
                  ]
                    .filter(Boolean)
                    .join(' • ') ||
                  '02 Nov • Dealership',
                vehicle:
                  item.vehicle ||
                  item.vehicle_variant ||
                  item.variant ||
                  item.model ||
                  'Vehicle Model',
                status_label:
                  item.status_label || item.status || 'Ready for Delivery',
                badge_bg: item.badge_bg || '#DCFCE7',
                badge_color: item.badge_color || '#16A34A',
              })),
            );
          } else {
            setDeliveries([]);
          }
        }

        // recent_activities = response.data.data.recent_activities (Array)
        const rawActivities = d?.recent_activities;
        if (Array.isArray(rawActivities)) {
          if (rawActivities.length > 0) {
            setActivities(
              rawActivities.map((act: any, idx: number) => ({
                id: act.id || idx + 1,
                text:
                  act.text ||
                  act.description ||
                  act.action ||
                  'System Activity',
                time_ago: act.time_ago || act.time || 'Just now',
                dot_color: act.dot_color || '#2563EB',
              })),
            );
          } else {
            setActivities([]);
          }
        }
      }

      // 2. Request Pending Approvals
      if (approvalsRes.status === 'fulfilled' && approvalsRes.value?.data) {
        const apData = approvalsRes.value.data?.data || approvalsRes.value.data;
        if (Array.isArray(apData)) {
          setApprovals(
            apData.map((item: any) => ({
              id: item.id,
              deal_id: item.deal_id,
              deal_number: item.deal_number || item.deal?.deal_number,
              customer_name:
                item.customer_name ||
                item.name ||
                item.lead?.customer_name ||
                'Customer',
              vehicle_model:
                item.vehicle_name ||
                item.vehicle ||
                item.vehicle_model ||
                item.lead?.vehicle_model ||
                item.model?.name ||
                'Vehicle',
              request_type: (
                item.request_type ||
                item.badge ||
                'DISCOUNT'
              ).toUpperCase(),
              cash_discount: Number(item.cash_discount || 0),
              accessories_discount: item.accessories_discount ?? 0,
              other_discount: Number(item.other_discount || 0),
              discount_amount: Number(
                item.requested_discount ??
                item.discount_amount ??
                item.demanded_discount ??
                0,
              ),
              total_amount:
                item.total_amount != null ? Number(item.total_amount) : undefined,
              reason: item.reason || item.notes || 'Approval requested',
            requested_by:
                item.requested_by_name ||
                item.requested_by ||
                item.user?.name ||
                'Sales Executive',
              proposed_price:
                item.proposed_price != null ? Number(item.proposed_price) : undefined,
              approval_stage: item.approval_stage || 'admin_pending',
              manager_action_by_name: item.manager_action_by_name || null,
              manager_action_at: item.manager_action_at || null,
              requested_by_name: item.requested_by_name || null,
            })),
          );
        } else {
          setApprovals([]);
        }
      }

      if (priceRes.status === 'fulfilled') {
        const rawP = priceRes.value?.data?.data || priceRes.value?.data || [];
        const pList = (Array.isArray(rawP) ? rawP : []).filter(
          (d: any) => String(d.price_revision_status || '').toLowerCase() === 'admin_pending',
        );
        setPriceApprovals(pList);
      } else {
        setPriceApprovals([]);
      }

      if (invoiceRes.status === 'fulfilled') {
        const rawI = invoiceRes.value?.data?.data || invoiceRes.value?.data || [];
        const iList = (Array.isArray(rawI) ? rawI : []).filter(
          (p: any) => String(p.approval_stage || '').toLowerCase() === 'admin_pending',
        );
        setInvoiceApprovals(iList);
      } else {
        setInvoiceApprovals([]);
      }
    } catch (error) {
      console.log('Dashboard stats fetch fallback to local defaults:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Handle Approve or Reject with Optimistic UI updates
  const handleApprovalAction = async (
    id: number | string,
    action: 'approve' | 'reject',
  ) => {
    triggerHaptic(
      action === 'approve' ? 'impactMedium' : 'notificationWarning',
    );
    setActionLoadingId(id);

    const target = approvals.find(a => a.id === id);
    setApprovals(prev => prev.filter(a => a.id !== id));

    try {
      const res = await api.post(`/discount-approvals/${id}/action`, { action });
      const apiErr = getApiResponseError(res?.data, 'Failed to process approval.');
      if (apiErr) {
        if (target) setApprovals(prev => [target, ...prev]);
        showErrorToast('Action Failed', apiErr);
        return;
      }
      const msg =
        res?.data?.message ||
        (action === 'approve'
          ? `Request for ${target?.customer_name || 'customer'} approved — Booking Done.`
          : `Request for ${target?.customer_name || 'customer'} rejected — original price applies.`);
      showSuccessToast(
        action === 'approve' ? 'Approval Approved' : 'Approval Rejected',
        msg,
      );
    } catch (err: any) {
      if (target) setApprovals(prev => [target, ...prev]);
      showErrorToast(
        'Action Failed',
        extractApiErrorMessage(err, 'Failed to update discount approval.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => fetchDashboardData(true)}
          tintColor={THEME.primaryNavy}
          colors={[THEME.primaryNavy]}
        />
      }
    >
      {/* 1. Header & Live Date Pill Badge */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextGroup}>
          <Text style={styles.pageTitle}>Business Overview</Text>
          <Text style={styles.pageSubtitle}>
            {"Here's your live business overview for today"}
          </Text>
        </View>
        <View style={styles.dateBadge}>
          <Calendar size={13} color={THEME.textSecondary} strokeWidth={2} />
          <Text style={styles.dateBadgeText}>{dateDisplay || getFormattedDate()}</Text>
        </View>
      </View>

      {/* 2. Horizontal Quick Action Bar */}
      <View style={styles.quickActionsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickActionsScroll}
        >
          {/* Action 1: Lead (Primary Navy Solid Button) */}
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnPrimary]}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads');
            }}
            activeOpacity={0.8}
          >
            <Filter size={15} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.quickBtnTextPrimary}>Lead</Text>
          </TouchableOpacity>

          {/* Action 2: Quote (Bordered Button) */}
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnBordered]}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('send-quotation');
            }}
            activeOpacity={0.7}
          >
            <FileText size={15} color={THEME.primaryNavy} strokeWidth={2} />
            <Text style={styles.quickBtnTextBordered}>Quote</Text>
          </TouchableOpacity>

          {/* Action 3: Follow-Ups (Bordered Button) */}
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnBordered]}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
            activeOpacity={0.7}
          >
            <PhoneCall size={15} color={THEME.primaryNavy} strokeWidth={2} />
            <Text style={styles.quickBtnTextBordered}>Follow-Ups</Text>
          </TouchableOpacity>

          {/* Action 4: Bookings (Bordered Button) */}
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnBordered]}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('deals');
            }}
            activeOpacity={0.7}
          >
            <Truck size={15} color={THEME.primaryNavy} strokeWidth={2} />
            <Text style={styles.quickBtnTextBordered}>Bookings</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* 3. Core KPI Stat Cards (6 Cards: 3 Rows of 2 Cards Each, 1:1 with Web) */}
      <View style={styles.kpiGridContainer}>
        {/* Row 1: TOTAL LEADS & NEW LEADS */}
        <View style={styles.kpiRow}>
          {/* 1. TOTAL LEADS */}
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'All', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL INQUIRIES
              </Text>
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.successBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                  {statsData.totalLeadsGrowth}
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : statsData.totalLeads}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View
                style={[styles.kpiDot, { backgroundColor: THEME.success }]}
              />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                All Inquiries
              </Text>
            </View>
          </TouchableOpacity>

          {/* 2. OPEN INQUIRY */}
          <View style={styles.kpiCardCol}>
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                OPEN INQUIRY
              </Text>
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                  Active
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : statsData.workingLeads}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View
                style={[styles.kpiDot, { backgroundColor: THEME.info }]}
              />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                New, Follow-Up &amp; Quoted
              </Text>
            </View>
          </View>
        </View>

        {/* Row 2: TODAY INQUIRY & TODAY FOLLOW-UP */}
        <View style={styles.kpiRow}>
          {/* 3. TODAY INQUIRY */}
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              const today = new Date().toISOString().split('T')[0];
              onNavigate('leads', {
                status: 'New',
                start_date: today,
                end_date: today,
                _ts: Date.now(),
              });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TODAY INQUIRY
              </Text>
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.info }]}>
              {isLoading ? '...' : statsData.todayNewLeads}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View
                style={[styles.kpiDot, { backgroundColor: THEME.info }]}
              />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Fresh Inquiries Today
              </Text>
            </View>
          </TouchableOpacity>

          {/* 4. TODAY FOLLOW-UP */}
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TODAY FOLLOW-UP
              </Text>
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : statsData.todayFollowUp}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View
                style={[styles.kpiDot, { backgroundColor: THEME.warning }]}
              />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Today&apos;s Calls
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 3: TODAY'S BOOKINGS & THIS MONTH BOOKINGS */}
        <BookingKpiCards
          onNavigate={onNavigate}
          todayBookings={statsData.todayBookings}
          monthBookings={statsData.monthBookings}
          isLoading={isLoading}
        />

        {/* Row 4: DROP & LOST */}
        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'Drop,Lost', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                DROP &amp; LOST
              </Text>
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.dangerBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.danger }]}>
                  Closed
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.danger }]}>
              {isLoading ? '...' : statsData.totalDropLost}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.danger }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Dropped &amp; Lost
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* 4. Follow-Up Pipeline Stages (6 Circle Metrics) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <Text style={styles.cardHeaderTitle}>Follow-Up Pipeline</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
            style={styles.viewAllRow}
            activeOpacity={0.7}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <ArrowRight size={13} color={THEME.info} strokeWidth={2.4} />
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pipelineScroll}
        >
          {pipelineStages.map(stage => {
            const outcomeMap: Record<string, string> = {
              interested: 'Interested / Call Back',
              delivered: 'Delivered',
              negotiation: 'Negotiation / Price Discussion',
              not_reachable: 'Not Reachable / Busy',
              lost_lead: 'Lost to Competitor',
              lost: 'Lost to Competitor',
              deal_won: 'Booking Done',
            };
            return (
              <TouchableOpacity
                key={stage.id}
                style={styles.stageItem}
                onPress={() => {
                  triggerHaptic('impactLight');
                  onNavigate('follow-ups', {
                    outcome: outcomeMap[stage.id] || stage.label,
                    _ts: Date.now(),
                  });
                }}
                activeOpacity={0.75}
              >
              <View style={[styles.stageCircle, { backgroundColor: stage.bg }]}>
                <Text style={[styles.stageNumber, { color: stage.textColor }]}>
                  {stage.count}
                </Text>
              </View>
              <Text style={styles.stageLabel} numberOfLines={2}>
                {stage.label}
              </Text>
            </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 5. Pending Approvals Queue (Discount, Update Price, Invoice Approvals) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <AlertCircle size={17} color={THEME.danger} strokeWidth={2.2} />
            <Text style={styles.cardHeaderTitle}>Pending Approvals</Text>
          </View>
          <View style={[styles.kpiBadge, { backgroundColor: THEME.dangerBg }]}>
            <Text style={[styles.kpiBadgeText, { color: THEME.danger }]}>
              {approvals.length + priceApprovals.length + invoiceApprovals.length} pending
            </Text>
          </View>
        </View>

        {/* Sub-section 1: Discount Approvals Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: 8,
            marginBottom: 8,
            borderBottomWidth: 1,
            borderBottomColor: THEME.borderLight,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: THEME.textPrimary }}>
              Discount Approvals
            </Text>
            <View style={{ backgroundColor: '#FEE2E2', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626' }}>
                {approvals.length}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('discount-approvals');
            }}
            style={styles.viewAllRow}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <ArrowRight size={12} color={THEME.info} />
          </TouchableOpacity>
        </View>

        {approvals.length === 0 ? (
          <View style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Text style={styles.emptySubtitle}>
              No pending discount approvals.
            </Text>
          </View>
        ) : (
          approvals.slice(0, 3).map((item, index) => {
            const isProcessing = actionLoadingId === item.id;
            return (
              <View
                key={item.id}
                style={[
                  styles.approvalItem,
                  index < Math.min(approvals.length, 3) - 1 && styles.approvalItemBorder,
                ]}
              >
                {/* Top: Customer & Vehicle + Request Type Badge */}
                <View style={styles.approvalTopRow}>
                  <View style={styles.itemTextContainer}>
                    <Text style={styles.approvalCustomer}>
                      {item.customer_name}
                    </Text>
                    <Text style={styles.approvalVehicle}>
                      {item.vehicle_model}
                    </Text>
                    {item.manager_action_by_name ? (
                      <View
                        style={{
                          alignSelf: 'flex-start',
                          marginTop: 4,
                          backgroundColor: '#DCFCE7',
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 999,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            color: '#15803D',
                          }}
                        >
                          ✓ Manager Approved: {item.manager_action_by_name}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.discountBadge}>
                    <Text style={styles.discountBadgeText}>
                      {item.deal_number
                        ? `DEAL ${item.deal_number}`
                        : item.request_type}
                    </Text>
                  </View>
                </View>

                {/* Middle: 3-Discount Breakdown + Total Disc & Net Deal Price */}
                {((item.cash_discount || 0) > 0 ||
                  hasAccessoriesValue(item.accessories_discount) ||
                  (item.other_discount || 0) > 0) && (
                    <View
                      style={{
                        flexDirection: 'row',
                        gap: 6,
                        marginBottom: 6,
                      }}
                    >
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: '#FFFBEB',
                          borderRadius: 6,
                          paddingVertical: 4,
                          paddingHorizontal: 6,
                        }}
                      >
                        <Text style={{ fontSize: 9.5, color: '#B45309', fontWeight: '600' }}>
                          Cash Disc.
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#78350F', fontWeight: '800' }}>
                          ₹{(item.cash_discount || 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: '#FFFBEB',
                          borderRadius: 6,
                          paddingVertical: 4,
                          paddingHorizontal: 6,
                        }}
                      >
                        <Text style={{ fontSize: 9.5, color: '#B45309', fontWeight: '600' }}>
                          Accessories Disc.
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#78350F', fontWeight: '800' }}>
                          {formatAccessoriesDisplay(item.accessories_discount)}
                        </Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: '#FFFBEB',
                          borderRadius: 6,
                          paddingVertical: 4,
                          paddingHorizontal: 6,
                        }}
                      >
                        <Text style={{ fontSize: 9.5, color: '#B45309', fontWeight: '600' }}>
                          Other Disc.
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#78350F', fontWeight: '800' }}>
                          ₹{(item.other_discount || 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    </View>
                  )}

                <Text style={styles.approvalDetails}>
                  Total Disc:{' '}
                  <Text style={styles.approvalAmount}>
                    ₹{item.discount_amount.toLocaleString('en-IN')}
                  </Text>
                  {item.proposed_price != null && (
                    <>
                      {'  •  Net Deal: '}
                      <Text style={{ fontWeight: '800', color: '#047857' }}>
                        ₹{Number(item.proposed_price).toLocaleString('en-IN')}
                      </Text>
                    </>
                  )}
                  {'\n"' + item.reason + '" '}
                  <Text style={styles.approvalBy}>
                    {'(By: ' + item.requested_by + ')'}
                  </Text>
                </Text>

                {/* Bottom Actions: Side-by-Side Approve & Reject */}
                <View style={styles.approvalActionsRow}>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.approveBtn]}
                    onPress={() => handleApprovalAction(item.id, 'approve')}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    {isProcessing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                        <Text style={styles.approveBtnText}>Final Approve</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.rejectBtn]}
                    onPress={() => handleApprovalAction(item.id, 'reject')}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <X size={14} color={THEME.danger} strokeWidth={2.2} />
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Sub-section 2: Update Price Approvals (Latest 3) */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 12,
            paddingBottom: 8,
            marginTop: 8,
            marginBottom: 8,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: THEME.borderLight,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: THEME.textPrimary }}>
              Update Price Approvals
            </Text>
            <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#D97706' }}>
                {priceApprovals.length}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('price-approvals');
            }}
            style={styles.viewAllRow}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <ArrowRight size={12} color={THEME.info} />
          </TouchableOpacity>
        </View>

        {priceApprovals.length === 0 ? (
          <View style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Text style={styles.emptySubtitle}>No pending price revision approvals.</Text>
          </View>
        ) : (
          priceApprovals.slice(0, 3).map((deal: any, idx: number) => {
            const busy = actionLoadingId === `price-${deal.id}`;
            return (
              <View
                key={`price-${deal.id}`}
                style={[
                  styles.approvalItem,
                  idx < Math.min(priceApprovals.length, 3) - 1 && styles.approvalItemBorder,
                ]}
              >
                <View style={styles.approvalTopRow}>
                  <View style={styles.itemTextContainer}>
                    <Text style={styles.approvalCustomer}>
                      {deal.customer_name || 'Customer'}
                    </Text>
                    <Text style={styles.approvalVehicle}>
                      {deal.deal_number} • {deal.model_variant || 'Vehicle'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.primaryNavy }}>
                    ₹{Math.round(Number(deal.pending_total_amount || deal.net_amount || 0)).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.approveBtn]}
                    disabled={busy}
                    onPress={async () => {
                      setActionLoadingId(`price-${deal.id}`);
                      try {
                        const r = await dealService.approvePriceRevision(deal.id);
                        if (r?.status === false) {
                          showErrorToast('Failed', r?.message || 'Could not approve price.');
                        } else {
                          showSuccessToast('Approved', r?.message || 'Price revision approved.');
                          setPriceApprovals(prev => prev.filter(p => p.id !== deal.id));
                        }
                      } catch (err: any) {
                        showErrorToast('Failed', extractApiErrorMessage(err, 'Could not approve price.'));
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                  >
                    <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                    <Text style={styles.approveBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.rejectBtn]}
                    disabled={busy}
                    onPress={async () => {
                      setActionLoadingId(`price-${deal.id}`);
                      try {
                        const r = await dealService.rejectPriceRevision(deal.id, 'Rejected from dashboard');
                        if (r?.status === false) {
                          showErrorToast('Failed', r?.message || 'Could not reject price.');
                        } else {
                          showSuccessToast('Rejected', r?.message || 'Price revision rejected.');
                          setPriceApprovals(prev => prev.filter(p => p.id !== deal.id));
                        }
                      } catch (err: any) {
                        showErrorToast('Failed', extractApiErrorMessage(err, 'Could not reject price.'));
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                  >
                    <X size={14} color={THEME.danger} strokeWidth={2.2} />
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Sub-section 3: Generate Invoice Approvals (Latest 3) */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 12,
            paddingBottom: 8,
            marginTop: 8,
            marginBottom: 8,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: THEME.borderLight,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: THEME.textPrimary }}>
              Generate Invoice Approvals
            </Text>
            <View style={{ backgroundColor: '#E0F2FE', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#0284C7' }}>
                {invoiceApprovals.length}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('invoice-approvals');
            }}
            style={styles.viewAllRow}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <ArrowRight size={12} color={THEME.info} />
          </TouchableOpacity>
        </View>

        {invoiceApprovals.length === 0 ? (
          <View style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Text style={styles.emptySubtitle}>No pending invoice approvals.</Text>
          </View>
        ) : (
          invoiceApprovals.slice(0, 3).map((pay: any, idx: number) => {
            const busy = actionLoadingId === `inv-${pay.id}`;
            return (
              <View
                key={`inv-${pay.id}`}
                style={[
                  styles.approvalItem,
                  idx < Math.min(invoiceApprovals.length, 3) - 1 && styles.approvalItemBorder,
                ]}
              >
                <View style={styles.approvalTopRow}>
                  <View style={styles.itemTextContainer}>
                    <Text style={styles.approvalCustomer}>
                      {pay.deal?.lead?.name || pay.customer_name || 'Customer'}
                    </Text>
                    <Text style={styles.approvalVehicle}>
                      {pay.invoice_no || pay.receipt_number || `INV #${pay.id}`}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.success }}>
                    ₹{Math.round(Number(pay.amount || 0)).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.approveBtn]}
                    disabled={busy}
                    onPress={async () => {
                      setActionLoadingId(`inv-${pay.id}`);
                      try {
                        const r = await dealService.approveInvoicePayment(pay.id);
                        if (r?.status === false) {
                          showErrorToast('Failed', r?.message || 'Could not approve invoice.');
                        } else {
                          showSuccessToast('Approved', r?.message || 'Invoice approved.');
                          setInvoiceApprovals(prev => prev.filter(p => p.id !== pay.id));
                        }
                      } catch (err: any) {
                        showErrorToast('Failed', extractApiErrorMessage(err, 'Could not approve invoice.'));
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                  >
                    <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                    <Text style={styles.approveBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.rejectBtn]}
                    disabled={busy}
                    onPress={async () => {
                      setActionLoadingId(`inv-${pay.id}`);
                      try {
                        const r = await dealService.rejectInvoicePayment(pay.id, 'Rejected from dashboard');
                        if (r?.status === false) {
                          showErrorToast('Failed', r?.message || 'Could not reject invoice.');
                        } else {
                          showSuccessToast('Rejected', r?.message || 'Invoice rejected.');
                          setInvoiceApprovals(prev => prev.filter(p => p.id !== pay.id));
                        }
                      } catch (err: any) {
                        showErrorToast('Failed', extractApiErrorMessage(err, 'Could not reject invoice.'));
                      } finally {
                        setActionLoadingId(null);
                      }
                    }}
                  >
                    <X size={14} color={THEME.danger} strokeWidth={2.2} />
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 6. Upcoming Deliveries Card */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <Truck size={17} color={THEME.primaryNavy} strokeWidth={2.2} />
            <Text
              style={[styles.cardHeaderTitle, { color: THEME.primaryNavy }]}
            >
              Upcoming Deliveries
            </Text>
          </View>
        </View>

        {deliveries.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No upcoming deliveries scheduled.
            </Text>
          </View>
        ) : (
          deliveries.map((item, index) => {
            const subtitle = item.detail
              ? `${item.detail} • ${item.vehicle}`
              : item.vehicle;

            return (
              <View
                key={item.id}
                style={[
                  styles.deliveryItem,
                  index < deliveries.length - 1 && styles.deliveryItemBorder,
                ]}
              >
                <View style={styles.itemTextContainer}>
                  <Text style={styles.deliveryCustomer}>
                    {item.customer_name}
                  </Text>
                  <Text style={styles.deliverySubtext} numberOfLines={2}>
                    {subtitle}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadgePill,
                    { backgroundColor: item.badge_bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgePillText,
                      { color: item.badge_color },
                    ]}
                  >
                    {item.status_label}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 7. Recent Activities Timeline */}
      <View style={[styles.sectionCard, styles.recentActivityCard]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <Clock size={17} color={THEME.primaryNavy} strokeWidth={2.2} />
            <Text
              style={[styles.cardHeaderTitle, { color: THEME.primaryNavy }]}
            >
              Recent Activity
            </Text>
          </View>
        </View>

        {activities.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No recent activities recorded.
            </Text>
          </View>
        ) : (
          <View style={styles.timelineContainer}>
            {activities.map((item, index) => {
              const isLast = index === activities.length - 1;
              return (
                <View
                  key={item.id}
                  style={[styles.timelineRow, isLast && styles.timelineRowLast]}
                >
                  {/* Vertical Line with Dot Indicator */}
                  <View style={styles.timelineAxis}>
                    <View
                      style={[
                        styles.timelineDot,
                        { backgroundColor: item.dot_color || '#2563EB' },
                      ]}
                    />
                    {!isLast && <View style={styles.timelineLine} />}
                  </View>

                  {/* Activity Description & Time Ago */}
                  <View style={styles.timelineContent}>
                    <Text style={styles.timelineAction} numberOfLines={2}>
                      {item.text}
                    </Text>
                    <Text style={styles.timelineTime}>{item.time_ago}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  itemTextContainer: {
    flex: 1,
    paddingRight: 8,
  },
  timelineContentLast: {
    paddingBottom: 2,
  },
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  scrollContent: {
    paddingTop: 16,
    paddingBottom: 20,
  },

  // 1. Header Styles
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  headerTextGroup: {
    flex: 1,
    paddingRight: 12,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 13,
    color: THEME.textSecondary,
    marginTop: 3,
    fontWeight: '400',
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textPrimary,
  },

  // 2. Quick Action Bar Styles
  quickActionsContainer: {
    marginBottom: 16,
  },
  quickActionsScroll: {
    paddingHorizontal: 16,
    gap: 10,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  quickBtnPrimary: {
    backgroundColor: THEME.primaryNavy,
  },
  quickBtnBordered: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  quickBtnTextPrimary: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  quickBtnTextBordered: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textPrimary,
  },

  // 3. Core KPI Stat Cards Styles (2 per row, last 1 full width)
  kpiGridContainer: {
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiCardCol: {
    flex: 1,
    backgroundColor: THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 2,
  },
  kpiCardFull: {
    backgroundColor: THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 2,
  },
  kpiCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.textMuted,
    letterSpacing: 0.4,
    flex: 1,
    paddingRight: 4,
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  kpiBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
  },
  kpiBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  kpiBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kpiDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kpiSubtext: {
    fontSize: 11,
    color: THEME.textSecondary,
    fontWeight: '500',
  },

  // 4. Section Card Shared Styles
  sectionCard: {
    backgroundColor: THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.info,
  },

  // Pipeline Stages
  pipelineScroll: {
    gap: 12,
    paddingVertical: 4,
  },
  stageItem: {
    alignItems: 'center',
    width: 64,
  },
  stageCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  stageNumber: {
    fontSize: 16,
    fontWeight: '800',
  },
  stageLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textSecondary,
    textAlign: 'center',
  },

  // 5. Approvals List Styles
  approvalItem: {
    paddingVertical: 12,
  },
  approvalItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderLight,
  },
  approvalTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  approvalCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  approvalVehicle: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  discountBadge: {
    backgroundColor: THEME.dangerBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.danger,
    letterSpacing: 0.3,
  },
  approvalDetails: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginVertical: 6,
    lineHeight: 17,
  },
  approvalAmount: {
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  approvalBy: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  approvalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  approvalBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  approveBtn: {
    backgroundColor: THEME.primaryNavy,
  },
  approveBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  rejectBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  rejectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.danger,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
  },

  // 6. Deliveries Styles
  deliveryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  deliveryItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderLight,
  },
  deliveryCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  deliverySubtext: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  statusBadgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timelineRowLast: {
    marginBottom: 0,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // 7. Recent Activity Timeline Styles
  recentActivityCard: {
    marginBottom: 12,
  },
  timelineContainer: {
    paddingTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    minHeight: 52,
  },
  timelineAxis: {
    width: 20,
    alignItems: 'center',
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: THEME.borderLight,
    marginVertical: 4,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 8,
    paddingBottom: 10,
  },
  timelineAction: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textPrimary,
    lineHeight: 18,
  },
  timelineTime: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 2,
  },
});
