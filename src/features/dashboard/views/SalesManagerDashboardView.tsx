import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MapPin,
  Phone,
  PhoneForwarded,
  Trophy,
  Truck,
  Users,
  X,
} from 'lucide-react-native';
import { api } from '../../../core/api/client';
import { ScreenName } from '../../../core/navigation/Drawer';
import { dealService } from '../../deals/dealService';
import { followUpService } from '../../followups/followUpService';
import {
  extractApiErrorMessage,
  formatAccessoriesDisplay,
  getApiResponseError,
  hasAccessoriesValue,
} from '../../../core/utils/followUpOptions';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { BookingKpiCards } from '../components/BookingKpiCards';

interface Props {
  onNavigate: (screen: ScreenName, params?: any) => void;
  refreshTrigger?: number;
}

interface ManagerPendingApproval {
  id: number | string;
  deal_number?: string;
  customer_name: string;
  customer_phone?: string;
  vehicle_name: string;
  requested_by_name: string;
  created_at?: string;
  cash_discount: number;
  accessories_discount: string | number;
  other_discount: number;
  discount_amount: number;
  proposed_price?: number | null;
  reason?: string;
}

interface RecentLeadItem {
  id: number | string;
  name: string;
  phone?: string;
  city?: string;
  state?: string;
  status_name?: string;
  model_variant?: string;
  model_name?: string;
  brand_name?: string;
  assigned_user_name?: string;
  assigned_to_display?: string;
  created_at?: string;
}

interface UpcomingDeliveryItem {
  id?: number | string;
  customer_name: string;
  vehicle?: string;
  detail?: string;
  delivery_time?: string;
  status_label?: string;
  badge_bg?: string;
  badge_color?: string;
}

const THEME = {
  primaryNavy: '#0D1527',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  info: '#2563EB',
  infoBg: '#E0E7FF',
};

export const SalesManagerDashboardView: React.FC<Props> = ({
  onNavigate,
  refreshTrigger = 0,
}) => {
  const [stats, setStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [pendingApprovals, setPendingApprovals] = useState<ManagerPendingApproval[]>([]);
  const [priceApprovals, setPriceApprovals] = useState<any[]>([]);
  const [isLoadingApprovals, setIsLoadingApprovals] = useState(true);
  const [recentLeads, setRecentLeads] = useState<RecentLeadItem[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(true);
  const [upcomingFollowUps, setUpcomingFollowUps] = useState<any[]>([]);
  const [isLoadingUpcoming, setIsLoadingUpcoming] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | string | null>(null);

  const fetchAll = useCallback(async () => {
    setIsLoadingStats(true);
    setIsLoadingApprovals(true);
    setIsLoadingLeads(true);
    setIsLoadingUpcoming(true);

    const [statsRes, approvalsRes, leadsRes, upcomingRes, priceRes] = await Promise.allSettled([
      api.get('/dashboard/stats'),
      api.get('/discount-approvals/pending'),
      api.get('/leads', { params: { per_page: 4 } }),
      followUpService.getAll({ tab: 'upcoming', due_filter: 'upcoming', per_page: 50 }),
      dealService.getAll({ price_revision_status: 'manager_pending', per_page: 200 }),
    ]);

    let backendUpcoming: any[] | null = null;
    if (statsRes.status === 'fulfilled' && statsRes.value?.data) {
      const payload = statsRes.value.data?.data || statsRes.value.data;
      setStats(payload || null);
      if (Array.isArray(payload?.upcoming_follow_ups)) {
        backendUpcoming = payload.upcoming_follow_ups;
      }
    }
    setIsLoadingStats(false);

    if (backendUpcoming) {
      setUpcomingFollowUps(backendUpcoming);
    } else if (upcomingRes.status === 'fulfilled' && Array.isArray(upcomingRes.value?.data)) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const sevenDaysLater = new Date(today);
      sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

      const filtered = upcomingRes.value.data
        .filter((item: any) => {
          const rawDate = String(item.next_follow_up_date || '').split('T')[0];
          if (!rawDate) return false;
          const d = new Date(`${rawDate}T00:00:00`);
          if (isNaN(d.getTime())) return false;
          return d > today && d <= sevenDaysLater;
        })
        .sort((a: any, b: any) =>
          String(a.next_follow_up_date || '').localeCompare(String(b.next_follow_up_date || '')),
        );
      setUpcomingFollowUps(filtered);
    } else {
      setUpcomingFollowUps([]);
    }
    setIsLoadingUpcoming(false);

    if (approvalsRes.status === 'fulfilled' && approvalsRes.value?.data) {
      const raw = approvalsRes.value.data?.data || approvalsRes.value.data;
      if (Array.isArray(raw)) {
        setPendingApprovals(
          raw.map((item: any) => ({
            id: item.id,
            deal_number: item.deal_number || item.deal?.deal_number,
            customer_name:
              item.customer_name || item.name || item.lead?.customer_name || 'Customer',
            customer_phone: item.customer_phone || item.lead?.phone,
            vehicle_name:
              item.vehicle_name ||
              item.vehicle ||
              item.vehicle_model ||
              item.lead?.vehicle_model ||
              'Vehicle',
            requested_by_name:
              item.requested_by_name ||
              item.requested_by ||
              item.user?.name ||
              'Sales Executive',
            created_at: item.created_at,
            cash_discount: Number(item.cash_discount || 0),
            accessories_discount: item.accessories_discount ?? 0,
            other_discount: Number(item.other_discount || 0),
            discount_amount: Number(
              item.requested_discount ?? item.discount_amount ?? item.demanded_discount ?? 0,
            ),
            proposed_price:
              item.proposed_price != null ? Number(item.proposed_price) : null,
            reason: item.reason || item.notes || '',
          })),
        );
      } else {
        setPendingApprovals([]);
      }
    }
    setIsLoadingApprovals(false);

    if (priceRes.status === 'fulfilled') {
      const rawP = priceRes.value?.data?.data || priceRes.value?.data || [];
      setPriceApprovals(
        (Array.isArray(rawP) ? rawP : []).filter(
          (d: any) => String(d.price_revision_status || '').toLowerCase() === 'manager_pending',
        ),
      );
    } else {
      setPriceApprovals([]);
    }

    if (leadsRes.status === 'fulfilled' && leadsRes.value?.data) {
      const rawLeads = leadsRes.value.data?.data ?? leadsRes.value.data;
      const list = Array.isArray(rawLeads) ? rawLeads : [];
      setRecentLeads(list.slice(0, 4));
    }
    setIsLoadingLeads(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshTrigger]);

  // Handle Approve (Level-1 Manager Approve -> Forwards to Super Admin) / Reject
  const handleApprovalAction = async (
    item: ManagerPendingApproval,
    action: 'approve' | 'reject',
  ) => {
    triggerHaptic(action === 'approve' ? 'impactMedium' : 'notificationWarning');
    setActionLoadingId(item.id);
    setPendingApprovals(prev => prev.filter(a => a.id !== item.id));

    try {
      const res = await api.post(`/discount-approvals/${item.id}/action`, { action });
      const apiErr = getApiResponseError(res?.data, 'Failed to process approval.');
      if (apiErr) {
        setPendingApprovals(prev => [item, ...prev]);
        showErrorToast('Action Failed', apiErr);
        return;
      }
      const msg =
        res?.data?.message ||
        (action === 'approve'
          ? `Discount approved for ${item.customer_name || 'Customer'} and forwarded to Admin!`
          : `Rejected discount request for ${item.customer_name || 'Customer'}.`);
      showSuccessToast(
        action === 'approve' ? 'Forwarded to Admin' : 'Discount Rejected',
        msg,
      );
      fetchAll();
    } catch (err: any) {
      setPendingApprovals(prev => [item, ...prev]);
      showErrorToast(
        'Action Failed',
        extractApiErrorMessage(err, 'Failed to update discount approval.'),
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const kpis = stats?.kpis || {};
  const pipeline = stats?.pipeline || {};
  const upcomingDeliveries: UpcomingDeliveryItem[] = stats?.upcoming_deliveries || [];

  const pipelineStages = [
    {
      id: 'interested',
      label: 'Interested',
      count: Number(pipeline.interested ?? 0),
      bg: '#0D1554',
      textColor: '#FFFFFF',
    },
    {
      id: 'delivered',
      label: 'Delivered',
      count: Number(pipeline.quotation_requested ?? pipeline.delivered ?? 0),
      bg: '#F3F4F6',
      textColor: '#1E293B',
    },
    {
      id: 'negotiation',
      label: 'Negotiation',
      count: Number(pipeline.negotiation ?? 0),
      bg: '#F3F4F6',
      textColor: '#1E293B',
    },
    {
      id: 'not_reachable',
      label: 'Not Reachable',
      count: Number(pipeline.not_reachable ?? 0),
      bg: '#FEF3C7',
      textColor: '#D97706',
    },
    {
      id: 'lost',
      label: 'Lost Lead',
      count: Number(pipeline.lost ?? 0),
      bg: '#FEE2E2',
      textColor: '#DC2626',
    },
    {
      id: 'deal_won',
      label: 'Booking Done',
      count: Number(pipeline.deal_won ?? 0),
      bg: '#DCFCE7',
      textColor: '#16A34A',
    },
  ];

  return (
    <View style={styles.container}>
      {/* 1. PERFORMANCE OVERVIEW */}
      <Text style={styles.sectionHeaderLabel}>PERFORMANCE OVERVIEW</Text>

      <View style={styles.kpiGridWrap}>
        {/* Row 1: TOTAL LEADS & NEW LEADS */}
        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'all', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL INQUIRIES
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.successBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                  {kpis.lead_growth || '↑ 0%'}
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : (kpis.total_leads ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.info }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                All Inquiries
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.kpiCardCol}>
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                OPEN INQUIRY
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>Active</Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : (kpis.working_leads ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.info }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                New, Follow-Up &amp; Quoted
              </Text>
            </View>
          </View>
        </View>

        {/* Row 2: TODAY INQUIRY & TODAY FOLLOW-UP */}
        <View style={styles.kpiRow}>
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
              <View style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.info }]}>
              {isLoadingStats ? '...' : (kpis.today_new_leads ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.info }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Fresh Inquiries Today
              </Text>
            </View>
          </TouchableOpacity>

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
              <View style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : (kpis.today_follow_up ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.warning }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Today&apos;s Calls
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 3: TODAY'S BOOKINGS & THIS MONTH BOOKINGS */}
        <BookingKpiCards
          onNavigate={onNavigate}
          todayBookings={Number(kpis.today_bookings ?? 0)}
          monthBookings={Number(kpis.month_bookings ?? 0)}
          isLoading={isLoadingStats}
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
              <View style={[styles.kpiBadge, { backgroundColor: THEME.dangerBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.danger }]}>Closed</Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.danger }]}>
              {isLoadingStats
                ? '...'
                : (kpis.total_drop_lost ?? ((kpis.total_drop ?? 0) + (kpis.total_lost ?? 0)))}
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

      {/* 2. PENDING APPROVALS (Discount + Update Price Approvals) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <AlertTriangle size={16} color={THEME.danger} strokeWidth={2.2} />
            <Text style={[styles.cardHeaderTitle, { color: THEME.danger }]}>
              PENDING APPROVALS ({pendingApprovals.length + priceApprovals.length})
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('discount-approvals');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: 6,
            marginBottom: 6,
            borderBottomWidth: 1,
            borderBottomColor: '#F1F5F9',
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: THEME.textPrimary }}>
            Discount Approvals ({pendingApprovals.length})
          </Text>
          <TouchableOpacity onPress={() => onNavigate('discount-approvals')}>
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingApprovals ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : pendingApprovals.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CheckCircle2 size={30} color={THEME.success} strokeWidth={2} />
            <Text style={styles.emptySubtitle}>
              All customer discount and negotiation requests resolved!
            </Text>
          </View>
        ) : (
          pendingApprovals.map((item, idx) => {
            const isProcessing = actionLoadingId === item.id;
            const hasBreakdown =
              item.cash_discount > 0 ||
              hasAccessoriesValue(item.accessories_discount) ||
              item.other_discount > 0;

            return (
              <View
                key={item.id}
                style={[
                  styles.approvalItem,
                  idx < pendingApprovals.length - 1 && styles.approvalItemBorder,
                ]}
              >
                <View style={styles.approvalTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.approvalCustomer}>{item.customer_name}</Text>
                    <Text style={styles.approvalVehicle}>
                      {item.vehicle_name}
                      {item.customer_phone ? ` (${item.customer_phone})` : ''}
                    </Text>
                  </View>
                  <View style={styles.discountBadge}>
                    <Text style={styles.discountBadgeText}>
                      {item.deal_number ? `DEAL ${item.deal_number}` : 'DISCOUNT REQ'}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>Rep: {item.requested_by_name}</Text>
                  <Text style={styles.metaText}>
                    {item.created_at
                      ? new Date(item.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })
                      : 'Today'}
                  </Text>
                </View>

                <View style={styles.breakdownBox}>
                  {hasBreakdown && (
                    <View style={styles.breakdownRow}>
                      <View style={styles.breakdownCol}>
                        <Text style={styles.breakdownLbl}>Cash Disc.</Text>
                        <Text style={styles.breakdownVal}>
                          ₹{item.cash_discount.toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <View style={[styles.breakdownCol, styles.breakdownColMid]}>
                        <Text style={styles.breakdownLbl}>Accessories</Text>
                        <Text style={styles.breakdownVal}>
                          {formatAccessoriesDisplay(item.accessories_discount)}
                        </Text>
                      </View>
                      <View style={styles.breakdownCol}>
                        <Text style={styles.breakdownLbl}>Other Disc.</Text>
                        <Text style={styles.breakdownVal}>
                          ₹{item.other_discount.toLocaleString('en-IN')}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={styles.totalRow}>
                    <View>
                      <Text style={styles.breakdownLbl}>Total Discount</Text>
                      <Text style={styles.totalDiscVal}>
                        ₹{item.discount_amount.toLocaleString('en-IN')}
                      </Text>
                    </View>
                    {item.proposed_price != null && (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.breakdownLbl}>Net Deal Price</Text>
                        <Text style={styles.netPriceVal}>
                          ₹{item.proposed_price.toLocaleString('en-IN')}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {item.reason ? (
                  <View style={styles.reasonBox}>
                    <Text style={styles.reasonText}>
                      <Text style={{ fontWeight: '700' }}>Reason: </Text>
                      {item.reason}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.approvalBtnRow}>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.rejectBtn]}
                    onPress={() => handleApprovalAction(item, 'reject')}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <X size={14} color={THEME.danger} strokeWidth={2.2} />
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.approveBtn]}
                    onPress={() => handleApprovalAction(item, 'approve')}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    {isProcessing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                        <Text style={styles.approveBtnText}>
                          Approve &amp; Send to Admin
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Update Price Approvals (Latest 3) */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 10,
            paddingBottom: 6,
            marginTop: 8,
            marginBottom: 6,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: '#F1F5F9',
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: THEME.textPrimary }}>
            Update Price Approvals ({priceApprovals.length})
          </Text>
          <TouchableOpacity onPress={() => onNavigate('price-approvals')}>
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {priceApprovals.length === 0 ? (
          <View style={{ paddingVertical: 8, alignItems: 'center' }}>
            <Text style={styles.emptySubtitle}>No pending price revision approvals.</Text>
          </View>
        ) : (
          priceApprovals.slice(0, 3).map((deal: any, idx: number) => {
            const busy = actionLoadingId === `price-${deal.id}`;
            return (
              <View
                key={`mgr-price-${deal.id}`}
                style={[
                  styles.approvalItem,
                  idx < Math.min(priceApprovals.length, 3) - 1 && styles.approvalItemBorder,
                ]}
              >
                <View style={styles.approvalTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.approvalCustomer}>{deal.customer_name || 'Customer'}</Text>
                    <Text style={styles.approvalVehicle}>
                      {deal.deal_number} • {deal.model_variant || 'Vehicle'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.primaryNavy }}>
                    ₹{Math.round(Number(deal.pending_total_amount || deal.net_amount || 0)).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.approvalBtnRow}>
                  <TouchableOpacity
                    style={[styles.approvalBtn, styles.rejectBtn]}
                    disabled={busy}
                    onPress={async () => {
                      setActionLoadingId(`price-${deal.id}`);
                      try {
                        const r = await dealService.rejectPriceRevision(deal.id, 'Rejected by Manager');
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
                          showSuccessToast('Approved', r?.message || 'Forwarded to Admin!');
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
                    <Text style={styles.approveBtnText}>Approve &amp; Send to Admin</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 3. SALES PIPELINE (6 Circle Metrics) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>SALES PIPELINE</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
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
                    {isLoadingStats ? '...' : stage.count}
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

      {/* 3.5 UPCOMING FOLLOW-UPS (Next 7 Days) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <Clock size={16} color={THEME.warning} strokeWidth={2.2} />
            <Text style={styles.cardHeaderTitle}>UPCOMING FOLLOW-UPS (7 DAYS)</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingUpcoming ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : upcomingFollowUps.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No follow-ups due in the next 7 days.
            </Text>
          </View>
        ) : (
          upcomingFollowUps.slice(0, 6).map((item: any, idx: number) => {
            const rawDate = String(item.next_follow_up_date || '').split('T')[0];
            let daysBadge = rawDate || 'Upcoming';
            if (rawDate) {
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const target = new Date(`${rawDate}T00:00:00`);
              if (!isNaN(target.getTime())) {
                const diffDays = Math.round(
                  (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
                );
                daysBadge =
                  diffDays === 1
                    ? 'Tomorrow'
                    : diffDays > 1
                      ? `In ${diffDays} days`
                      : rawDate;
              }
            }
            const customerName = item.customer_name || item.name || 'Customer';
            const phone = item.phone || '';
            const vehicle = item.vehicle || item.model_variant || item.model || '';
            const repName = item.rep || item.assigned_user_name || item.user_name || '';

            return (
              <TouchableOpacity
                key={item.id ?? idx}
                style={[
                  styles.leadItem,
                  idx < Math.min(upcomingFollowUps.length, 6) - 1 &&
                    styles.approvalItemBorder,
                ]}
                onPress={() => {
                  triggerHaptic('impactLight');
                  onNavigate('follow-ups');
                }}
                activeOpacity={0.75}
              >
                <View style={styles.leadTopRow}>
                  <Text style={styles.leadName} numberOfLines={1}>
                    {customerName}
                  </Text>
                  <View
                    style={[
                      styles.leadStatusBadge,
                      { backgroundColor: THEME.warningBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.leadStatusText,
                        { color: THEME.warning },
                      ]}
                    >
                      {daysBadge}
                    </Text>
                  </View>
                </View>
                {vehicle ? (
                  <View style={styles.leadMetaRow}>
                    <Car size={13} color={THEME.textSecondary} />
                    <Text style={styles.leadMetaText} numberOfLines={1}>
                      {vehicle}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.leadFooterRow}>
                  <Text style={styles.metaText}>
                    Next: {rawDate || 'N/A'}
                    {repName ? ` • ${repName}` : ''}
                  </Text>
                  {phone ? (
                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic('impactLight');
                        const cleaned = String(phone).replace(/[^\d+]/g, '');
                        if (cleaned) Linking.openURL(`tel:${cleaned}`).catch(() => {});
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Phone size={12} color={THEME.info} />
                      <Text style={[styles.metaText, { color: THEME.info, fontWeight: '700' }]}>
                        {phone}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      {/* 4. ACTIVE REQUIREMENTS (Latest 4 Leads) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>ACTIVE REQUIREMENTS</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'all', _ts: Date.now() });
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingLeads ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : recentLeads.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>No active leads found.</Text>
          </View>
        ) : (
          recentLeads.map((lead, idx) => (
            <TouchableOpacity
              key={lead.id}
              style={[
                styles.leadItem,
                idx < recentLeads.length - 1 && styles.approvalItemBorder,
              ]}
              onPress={() => {
                triggerHaptic('impactLight');
                onNavigate('leads', { status: 'all', _ts: Date.now() });
              }}
              activeOpacity={0.75}
            >
              <View style={styles.leadTopRow}>
                <Text style={styles.leadReqId}>REQ-{lead.id}</Text>
                <View style={styles.leadStatusBadge}>
                  <Text style={styles.leadStatusText}>
                    {lead.status_name ? lead.status_name.toUpperCase() : 'NEW LEAD'}
                  </Text>
                </View>
              </View>
              <Text style={styles.leadName}>{lead.name}</Text>
              <View style={styles.leadMetaRow}>
                <Car size={13} color={THEME.textSecondary} />
                <Text style={styles.leadMetaText} numberOfLines={1}>
                  {lead.model_variant ||
                    lead.model_name ||
                    lead.brand_name ||
                    'General Inquiry'}
                </Text>
              </View>
              <View style={styles.leadMetaRow}>
                <MapPin size={13} color={THEME.textSecondary} />
                <Text style={styles.leadMetaText} numberOfLines={1}>
                  {lead.city || lead.state || 'Location Pending'}
                  {lead.phone ? ` • ${lead.phone}` : ''}
                </Text>
              </View>
              <View style={styles.leadFooterRow}>
                <Text style={styles.metaText}>
                  Rep:{' '}
                  {lead.assigned_user_name ||
                    lead.assigned_to_display ||
                    'Sales Representative'}
                </Text>
                <Text style={styles.metaText}>
                  {lead.created_at
                    ? new Date(lead.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Recent'}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* 5. UPCOMING DELIVERIES */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <Truck size={16} color={THEME.primaryNavy} strokeWidth={2.2} />
            <Text style={styles.cardHeaderTitle}>UPCOMING DELIVERIES</Text>
          </View>
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : upcomingDeliveries.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No upcoming deliveries scheduled.
            </Text>
          </View>
        ) : (
          upcomingDeliveries.map((item, idx) => (
            <View
              key={item.id ?? idx}
              style={[
                styles.deliveryItem,
                idx < upcomingDeliveries.length - 1 && styles.approvalItemBorder,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.approvalCustomer}>{item.customer_name}</Text>
                <View style={styles.leadMetaRow}>
                  <Car size={13} color={THEME.textSecondary} />
                  <Text style={styles.leadMetaText}>
                    {item.vehicle || item.detail || 'Vehicle'}
                  </Text>
                </View>
                <View style={styles.leadMetaRow}>
                  <Calendar size={13} color={THEME.textMuted} />
                  <Text style={styles.metaText}>
                    {item.delivery_time || item.detail || 'Scheduled Delivery'}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.kpiBadge,
                  { backgroundColor: item.badge_bg || '#ECFDF5' },
                ]}
              >
                <Text
                  style={[
                    styles.kpiBadgeText,
                    { color: item.badge_color || THEME.success },
                  ]}
                >
                  {item.status_label || 'READY'}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 6. QUICK ACTIONS (Leads, Follow-Up, Quotation, Deals) */}
      <Text style={styles.sectionHeaderLabel}>QUICK ACTIONS</Text>
      <View style={styles.quickGrid}>
        <TouchableOpacity
          style={styles.quickBtn}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('leads');
          }}
          activeOpacity={0.8}
        >
          <Users size={20} color={THEME.primaryNavy} />
          <Text style={styles.quickBtnText}>Leads Pipeline</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickBtn}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('follow-ups');
          }}
          activeOpacity={0.8}
        >
          <PhoneForwarded size={20} color={THEME.primaryNavy} />
          <Text style={styles.quickBtnText}>Follow-Ups</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickBtn}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('send-quotation');
          }}
          activeOpacity={0.8}
        >
          <FileSpreadsheet size={20} color={THEME.primaryNavy} />
          <Text style={styles.quickBtnText}>Quotations</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickBtn}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('deals');
          }}
          activeOpacity={0.8}
        >
          <Trophy size={20} color={THEME.primaryNavy} />
          <Text style={styles.quickBtnText}>Deals &amp; Bookings</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.textMuted,
    letterSpacing: 0.8,
  },
  kpiGridWrap: {
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCardCol: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    shadowColor: '#0D1527',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  kpiCardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.textMuted,
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  kpiBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  kpiBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
    color: THEME.textPrimary,
    marginBottom: 6,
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
    fontWeight: '500',
    color: THEME.textMuted,
    flexShrink: 1,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: 0.5,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.info,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 6,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: 'center',
  },
  approvalItem: {
    paddingVertical: 8,
    gap: 8,
  },
  approvalItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingBottom: 12,
  },
  approvalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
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
    backgroundColor: THEME.warningBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  discountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.warning,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 11.5,
    color: THEME.textMuted,
  },
  breakdownBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 10,
    gap: 8,
  },
  breakdownRow: {
    flexDirection: 'row',
  },
  breakdownCol: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownColMid: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: THEME.border,
  },
  breakdownLbl: {
    fontSize: 10,
    color: THEME.textMuted,
    fontWeight: '600',
  },
  breakdownVal: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginTop: 2,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 8,
  },
  totalDiscVal: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.danger,
  },
  netPriceVal: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.success,
  },
  reasonBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
  },
  reasonText: {
    fontSize: 11.5,
    color: THEME.textSecondary,
  },
  approvalBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  approvalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 10,
  },
  rejectBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.danger,
  },
  approveBtn: {
    flex: 1.5,
    backgroundColor: THEME.primaryNavy,
  },
  approveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pipelineScroll: {
    gap: 14,
    paddingVertical: 4,
  },
  stageItem: {
    alignItems: 'center',
    width: 68,
    gap: 6,
  },
  stageCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageNumber: {
    fontSize: 15,
    fontWeight: '800',
  },
  stageLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textSecondary,
    textAlign: 'center',
  },
  leadItem: {
    paddingVertical: 8,
    gap: 4,
  },
  leadTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leadReqId: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  leadStatusBadge: {
    backgroundColor: THEME.infoBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  leadStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.info,
  },
  leadName: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  leadMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  leadMetaText: {
    fontSize: 12,
    color: THEME.textSecondary,
    flex: 1,
  },
  leadFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  deliveryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 8,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickBtn: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
});
