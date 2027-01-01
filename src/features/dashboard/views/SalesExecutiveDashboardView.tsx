import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Filter,
  MessageCircle,
  PhoneCall,
  PhoneForwarded,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react-native';
import { api } from '../../../core/api/client';
import { ScreenName } from '../../../core/navigation/Drawer';
import { appStorage } from '../../../core/storage/storage';
import { followUpService } from '../../followups/followUpService';
import {
  extractApiErrorMessage,
  getApiResponseError,
} from '../../../core/utils/followUpOptions';
import { triggerHaptic } from '../../../core/utils/haptics';
import { openWhatsAppChat } from '../../../core/utils/whatsapp';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { BookingKpiCards } from '../components/BookingKpiCards';

interface Props {
  onNavigate: (screen: ScreenName, params?: any) => void;
  refreshTrigger?: number;
}

const CALL_OUTCOMES = [
  'Connected - Interested',
  'Connected - Negotiation',
  'Connected - Quotation Requested',
  'Not Reachable / Busy',
  'Callback Scheduled',
  'Lost',
];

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

const getGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

export const SalesExecutiveDashboardView: React.FC<Props> = ({
  onNavigate,
  refreshTrigger = 0,
}) => {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [upcomingFollowUps, setUpcomingFollowUps] = useState<any[]>([]);
  const [isLoadingUpcoming, setIsLoadingUpcoming] = useState(true);

  // Call Log Modal State
  const [showCallModal, setShowCallModal] = useState(false);
  const [selectedCallLead, setSelectedCallLead] = useState<any>(null);
  const [callOutcome, setCallOutcome] = useState('Connected - Interested');
  const [callNotes, setCallNotes] = useState('');
  const [savingCall, setSavingCall] = useState(false);

  const fetchDashboardStats = useCallback(async (userObj?: any) => {
    setIsLoadingStats(true);
    setIsLoadingUpcoming(true);
    try {
      const profile = userObj ?? (await appStorage.getUserProfile());
      if (profile && !userObj) {
        setCurrentUser(profile);
      }
      const userId = profile?.id;
      const queryParam = userId ? `?sales_executive_id=${userId}` : '';

      let res: any;
      try {
        res = await api.get(`/dashboard/sales-executive-stats${queryParam}`);
      } catch {
        res = await api.get(`/dashboard/stats${queryParam}`);
      }

      const payload = res?.data?.data || res?.data || null;
      if (payload) {
        setStats(payload);
      }

      if (Array.isArray(payload?.upcoming_follow_ups)) {
        setUpcomingFollowUps(payload.upcoming_follow_ups);
      } else {
        try {
          const upRes = await followUpService.getAll({
            tab: 'upcoming',
            due_filter: 'upcoming',
            per_page: 50,
          });
          const list = Array.isArray(upRes?.data) ? upRes.data : [];
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const sevenDaysLater = new Date(today);
          sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

          const filtered = list
            .filter((item: any) => {
              const rawDate = String(item.next_follow_up_date || '').split('T')[0];
              if (!rawDate) return false;
              const d = new Date(`${rawDate}T00:00:00`);
              if (isNaN(d.getTime())) return false;
              return d > today && d <= sevenDaysLater;
            })
            .sort((a: any, b: any) =>
              String(a.next_follow_up_date || '').localeCompare(
                String(b.next_follow_up_date || ''),
              ),
            );
          setUpcomingFollowUps(filtered);
        } catch {
          setUpcomingFollowUps([]);
        }
      }
    } catch (e) {
      console.log('Failed to fetch sales executive dashboard stats:', e);
    } finally {
      setIsLoadingStats(false);
      setIsLoadingUpcoming(false);
    }
  }, []);

  useEffect(() => {
    appStorage.getUserProfile().then(profile => {
      setCurrentUser(profile);
      fetchDashboardStats(profile);
    });
  }, [fetchDashboardStats, refreshTrigger]);

  const handleDirectCall = (lead: any) => {
    const cleaned = String(lead?.phone || '').replace(/[^\d+]/g, '');
    if (!cleaned) {
      showErrorToast('No Phone', `Phone number not available for ${lead?.name || 'Customer'}`);
      return;
    }
    triggerHaptic('impactLight');
    Linking.openURL(`tel:${cleaned}`).catch(() => {
      showErrorToast('Dialer Error', `Could not initiate call to ${cleaned}`);
    });
  };

  const handleOpenFollowUpCreate = (lead: any) => {
    triggerHaptic('impactMedium');
    onNavigate('follow-ups', {
      openLogForLead: {
        id: lead?.id,
        lead_id: lead?.lead_id || lead?.id,
        customer_name: lead?.name || 'Customer',
        phone: lead?.phone || '',
        vehicle: lead?.model || '',
        status: lead?.status || 'Interested / Call Back',
        notes: lead?.notes || '',
      },
      _ts: Date.now(),
    });
  };

  const handleOpenCallModal = (lead: any) => {
    triggerHaptic('impactLight');
    setSelectedCallLead(lead);
    setCallOutcome('Connected - Interested');
    setCallNotes('');
    setShowCallModal(true);
  };

  const handleSaveCallNote = async () => {
    if (!selectedCallLead?.lead_id) {
      showErrorToast('Error', 'Lead reference not found for this follow-up.');
      return;
    }
    setSavingCall(true);
    try {
      const res = await api.post(
        `/leads/${selectedCallLead.lead_id}/follow-ups`,
        {
          type: 'Telephonic',
          status: callOutcome,
          notes: callNotes,
        },
      );
      const apiErr = getApiResponseError(res?.data, '');
      if (res?.data?.status === false || apiErr) {
        showErrorToast(
          'Failed',
          apiErr || 'Failed to record follow-up interaction.',
        );
        return;
      }
      showSuccessToast(
        'Follow-up Saved',
        res?.data?.message || 'Follow-up recorded successfully!',
      );
      setShowCallModal(false);
      fetchDashboardStats(currentUser);
    } catch (err: any) {
      showErrorToast(
        'Failed',
        extractApiErrorMessage(err, 'Failed to record follow-up interaction.'),
      );
    } finally {
      setSavingCall(false);
    }
  };

  const userName = stats?.user_name || currentUser?.name || 'Sales Executive';
  const dateDisplay =
    stats?.date_display ||
    new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  const kpis = stats?.kpis || {};
  const pipeline = stats?.pipeline || {};
  const todayFollowups: any[] = stats?.today_followups || [];
  const recentQuotations: any[] = stats?.recent_quotations || [];
  const recentFollowups: any[] = stats?.recent_followups || [];
  const recentBookings: any[] = stats?.recent_bookings || [];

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
      label: 'Lost Inquiry',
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
      {/* 1. Header Greeting & Date Pill */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingTitle}>
            {getGreeting()}, {userName}
          </Text>
          <Text style={styles.greetingSub}>
            Sales Executive • {dateDisplay}
          </Text>
        </View>
        <View style={styles.datePill}>
          <Text style={styles.datePillText}>{dateDisplay}</Text>
        </View>
      </View>

      {/* 2. KPI Grid (8 Cards = 4 rows of 2) */}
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
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.successBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                  {kpis.lead_growth || '↑ 0%'}
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : kpis.total_leads ?? 0}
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
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                  Active
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : kpis.working_leads ?? 0}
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
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.info }]}>
              {isLoadingStats ? '...' : kpis.today_new_leads ?? 0}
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
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                  Today
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : kpis.today_follow_up ?? 0}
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
              <View
                style={[styles.kpiBadge, { backgroundColor: THEME.dangerBg }]}
              >
                <Text style={[styles.kpiBadgeText, { color: THEME.danger }]}>
                  Closed
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.danger }]}>
              {isLoadingStats
                ? '...'
                : kpis.total_drop_lost ??
                  (kpis.total_drop ?? 0) + (kpis.total_lost ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View
                style={[styles.kpiDot, { backgroundColor: THEME.danger }]}
              />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Dropped &amp; Lost
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3. QUICK ACTIONS (LEAD, FOLLOW-UP, QUOTATION, DEAL) */}
      <Text style={styles.sectionHeaderLabel}>QUICK ACTIONS</Text>
      <View style={styles.quickRow}>
        <TouchableOpacity
          style={styles.quickTile}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('leads');
          }}
          activeOpacity={0.8}
        >
          <Filter size={18} color={THEME.primaryNavy} />
          <Text style={styles.quickTileText}>INQUIRY</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickTile}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('follow-ups');
          }}
          activeOpacity={0.8}
        >
          <PhoneForwarded size={18} color={THEME.primaryNavy} />
          <Text style={styles.quickTileText}>FOLLOW-UP</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickTile}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('send-quotation');
          }}
          activeOpacity={0.8}
        >
          <FileSpreadsheet size={18} color={THEME.primaryNavy} />
          <Text style={styles.quickTileText}>QUOTATION</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickTile}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('deals');
          }}
          activeOpacity={0.8}
        >
          <Trophy size={18} color={THEME.primaryNavy} />
          <Text style={styles.quickTileText}>DEAL</Text>
        </TouchableOpacity>
      </View>

      {/* 4. TODAY'S FOLLOW-UPS */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>TODAY&apos;S FOLLOW-UPS</Text>
          {todayFollowups.length > 0 && (
            <View
              style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}
            >
              <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                {todayFollowups.length} Due Today
              </Text>
            </View>
          )}
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
            <Text style={styles.emptySubtitle}>
              Loading today&apos;s follow-up schedule...
            </Text>
          </View>
        ) : todayFollowups.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CalendarCheck size={28} color={THEME.success} />
            <Text style={styles.emptyTitle}>No follow-ups due today</Text>
            <Text style={styles.emptySubtitle}>
              You have no pending follow-up calls scheduled for today.
            </Text>
          </View>
        ) : (
          todayFollowups.map((lead, idx) => (
            <View
              key={lead.id ?? idx}
              style={[
                styles.followupItem,
                idx < todayFollowups.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={styles.followupTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{lead.name}</Text>
                  <Text style={styles.itemSub}>{lead.model}</Text>
                </View>
                <View
                  style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}
                >
                  <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>
                    {lead.time || 'Today'}
                  </Text>
                </View>
              </View>

              <View style={styles.noteRow}>
                <Clock size={12} color={THEME.textMuted} />
                <Text style={styles.noteText} numberOfLines={2}>
                  {lead.notes
                    ? `Note: ${lead.notes}`
                    : `Last contact: ${lead.lastContact || 'Recently'}`}
                </Text>
              </View>

              <View style={styles.actionBtnRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.callBtn]}
                  onPress={() => handleDirectCall(lead)}
                  activeOpacity={0.8}
                >
                  <PhoneCall size={14} color="#FFFFFF" />
                  <Text style={styles.callBtnText}>Call</Text>
                </TouchableOpacity>

                {!String(
                  lead.status ||
                    lead.status_name ||
                    lead.lead_status ||
                    lead.lead?.status_name ||
                    '',
                )
                  .toLowerCase()
                  .includes('booking') && (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.waBtn]}
                    onPress={() => handleOpenFollowUpCreate(lead)}
                    activeOpacity={0.8}
                  >
                    <PhoneForwarded size={14} color={THEME.success} />
                    <Text style={styles.waBtnText}>Follow-Up</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      {/* 4.5 UPCOMING FOLLOW-UPS (Next 7 Days) */}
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
            const vehicle = item.vehicle || item.model_variant || item.model || '';
            const phone = item.phone || '';
            const mappedLead = {
              id: item.id,
              lead_id: item.lead_id || item.id,
              name: customerName,
              phone,
              model: vehicle,
              status: item.status,
              notes: item.notes,
            };

            return (
              <View
                key={item.id ?? idx}
                style={[
                  styles.followupItem,
                  idx < Math.min(upcomingFollowUps.length, 6) - 1 &&
                    styles.itemBorder,
                ]}
              >
                <View style={styles.followupTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{customerName}</Text>
                    {vehicle ? <Text style={styles.itemSub}>{vehicle}</Text> : null}
                  </View>
                  <View
                    style={[
                      styles.kpiBadge,
                      { backgroundColor: THEME.warningBg },
                    ]}
                  >
                    <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                      {daysBadge}
                    </Text>
                  </View>
                </View>

                <View style={styles.noteRow}>
                  <Clock size={12} color={THEME.textMuted} />
                  <Text style={styles.noteText} numberOfLines={1}>
                    Next Follow-Up: {rawDate || 'N/A'}
                  </Text>
                </View>

                <View style={styles.actionBtnRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.callBtn]}
                    onPress={() => handleDirectCall(mappedLead)}
                    activeOpacity={0.8}
                  >
                    <PhoneCall size={14} color="#FFFFFF" />
                    <Text style={styles.callBtnText}>Call</Text>
                  </TouchableOpacity>

                  {!String(
                    item.status ||
                      item.lead_status ||
                      item.lead?.status_name ||
                      '',
                  )
                    .toLowerCase()
                    .includes('booking') && (
                    <TouchableOpacity
                      style={[styles.actionBtn, styles.waBtn]}
                      onPress={() => handleOpenFollowUpCreate(mappedLead)}
                      activeOpacity={0.8}
                    >
                      <PhoneForwarded size={14} color={THEME.success} />
                      <Text style={styles.waBtnText}>Follow-Up</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 5. MY SALES PIPELINE (6 Circle Stages) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <TrendingUp size={16} color={THEME.primaryNavy} />
            <Text style={styles.cardHeaderTitle}>My Sales Pipeline</Text>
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
                <View
                  style={[styles.stageCircle, { backgroundColor: stage.bg }]}
                >
                  <Text
                    style={[styles.stageNumber, { color: stage.textColor }]}
                  >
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

      {/* 6. FOLLOW-UPS (Recent 3) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>FOLLOW-UPS</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('follow-ups');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : recentFollowups.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No recent follow-up activity.
            </Text>
          </View>
        ) : (
          recentFollowups.map((fu, idx) => (
            <View
              key={fu.id ?? idx}
              style={[
                styles.compactRow,
                idx < recentFollowups.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{fu.name}</Text>
                <Text style={styles.itemSub}>{fu.model}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <View style={[styles.kpiBadge, { backgroundColor: '#F1F5F9' }]}>
                  <Text
                    style={[
                      styles.kpiBadgeText,
                      { color: THEME.textSecondary },
                    ]}
                  >
                    {fu.status}
                  </Text>
                </View>
                <Text style={styles.metaText}>{fu.time}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 7. RECENT QUOTATIONS */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>RECENT QUOTATIONS</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('send-quotation');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : recentQuotations.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No recent quotations found.
            </Text>
          </View>
        ) : (
          recentQuotations.map((q, idx) => (
            <View
              key={q.id ?? idx}
              style={[
                styles.compactRow,
                idx < recentQuotations.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={styles.iconCircle}>
                <FileSpreadsheet size={16} color={THEME.info} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{q.name}</Text>
                <Text style={styles.itemSub}>{q.model}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.itemTitle}>{q.amount}</Text>
                <Text style={styles.metaText}>{q.time}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 8. RECENT BOOKINGS */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>RECENT BOOKINGS</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('deals');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : recentBookings.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>No recent bookings found.</Text>
          </View>
        ) : (
          recentBookings.map((b, idx) => (
            <View
              key={b.id ?? idx}
              style={[
                styles.compactRow,
                idx < recentBookings.length - 1 && styles.itemBorder,
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: THEME.successBg },
                ]}
              >
                <CheckCircle2 size={16} color={THEME.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{b.name}</Text>
                <Text style={styles.itemSub}>{b.model}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <View
                  style={[
                    styles.kpiBadge,
                    { backgroundColor: THEME.successBg },
                  ]}
                >
                  <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                    {b.status}
                  </Text>
                </View>
                {b.amount ? (
                  <Text style={styles.metaText}>{b.amount}</Text>
                ) : null}
              </View>
            </View>
          ))
        )}
      </View>

      {/* Call Interaction Modal */}
      <Modal
        visible={showCallModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCallModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Call Interaction: {selectedCallLead?.name}
              </Text>
              <TouchableOpacity onPress={() => setShowCallModal(false)}>
                <X size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.modalSub}>
                {selectedCallLead?.phone} • {selectedCallLead?.model}
              </Text>

              <Text style={styles.inputLabel}>Call Outcome</Text>
              <View style={styles.outcomeWrap}>
                {CALL_OUTCOMES.map(o => {
                  const active = callOutcome === o;
                  return (
                    <TouchableOpacity
                      key={o}
                      style={[
                        styles.outcomeChip,
                        active && styles.outcomeChipActive,
                      ]}
                      onPress={() => setCallOutcome(o)}
                    >
                      <Text
                        style={[
                          styles.outcomeChipText,
                          active && styles.outcomeChipTextActive,
                        ]}
                      >
                        {o}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="Enter call summary or next step..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                value={callNotes}
                onChangeText={setCallNotes}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setShowCallModal(false)}
                  disabled={savingCall}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={handleSaveCallNote}
                  disabled={savingCall}
                >
                  {savingCall ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSaveText}>Save Follow-up</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greetingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: THEME.textPrimary,
  },
  greetingSub: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  datePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  datePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textPrimary,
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
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickTileText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.textPrimary,
    textAlign: 'center',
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
    paddingVertical: 16,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
    textAlign: 'center',
  },
  followupItem: {
    paddingVertical: 8,
    gap: 8,
  },
  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingBottom: 12,
  },
  followupTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  itemSub: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 1,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  noteText: {
    fontSize: 11.5,
    color: THEME.textMuted,
    flex: 1,
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  callBtn: {
    backgroundColor: THEME.primaryNavy,
  },
  callBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  waBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  waBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.success,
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
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.infoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaText: {
    fontSize: 11,
    color: THEME.textMuted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: THEME.primaryNavy,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  modalBody: {
    padding: 14,
    gap: 10,
  },
  modalSub: {
    fontSize: 12,
    color: THEME.textSecondary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  outcomeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  outcomeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: '#F8FAFC',
  },
  outcomeChipActive: {
    backgroundColor: THEME.primaryNavy,
    borderColor: THEME.primaryNavy,
  },
  outcomeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  outcomeChipTextActive: {
    color: '#FFFFFF',
  },
  notesInput: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    padding: 10,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 13,
    color: THEME.textPrimary,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textSecondary,
  },
  modalSaveBtn: {
    flex: 1.4,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: THEME.primaryNavy,
    alignItems: 'center',
  },
  modalSaveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
