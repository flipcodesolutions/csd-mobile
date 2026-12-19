import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  Phone,
  UserCheck,
  X,
} from 'lucide-react-native';
import { api } from '../../../core/api/client';
import { ScreenName } from '../../../core/navigation/Drawer';
import {
  extractApiErrorMessage,
  getApiResponseError,
} from '../../../core/utils/followUpOptions';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showErrorToast, showSuccessToast } from '../../../core/utils/toast';
import { DropdownField } from '../../../shared';
import { BookingKpiCards } from '../components/BookingKpiCards';

interface Props {
  onNavigate: (screen: ScreenName, params?: any) => void;
  refreshTrigger?: number;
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

export const ReceptionistDashboardView: React.FC<Props> = ({
  onNavigate,
  refreshTrigger = 0,
}) => {
  const [stats, setStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  // Assign Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedLeadToAssign, setSelectedLeadToAssign] = useState<any>(null);
  const [selectedExecutiveId, setSelectedExecutiveId] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  const fetchDashboardStats = useCallback(async () => {
    setIsLoadingStats(true);
    try {
      let res: any;
      try {
        res = await api.get('/dashboard/receptionist-stats');
      } catch {
        res = await api.get('/dashboard/stats?role=Receptionist');
      }

      if (res?.data?.status && res?.data?.data) {
        setStats(res.data.data);
      } else if (res?.data?.data) {
        setStats(res.data.data);
      }
    } catch (e) {
      console.log('Failed to fetch receptionist dashboard stats:', e);
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardStats();
  }, [fetchDashboardStats, refreshTrigger]);

  const handleOpenAssignModal = (lead: any) => {
    triggerHaptic('impactLight');
    setSelectedLeadToAssign(lead);
    setSelectedExecutiveId('');
    setAssignRemarks('');
    setShowAssignModal(true);
  };

  const handleConfirmAssign = async () => {
    if (!selectedLeadToAssign || !selectedExecutiveId) {
      showErrorToast('Validation', 'Please select a sales executive to assign.');
      return;
    }

    setIsSubmittingAssign(true);
    try {
      const executivesList: any[] = stats?.executives || [];
      const exec = executivesList.find(
        ex => String(ex.id) === String(selectedExecutiveId),
      );
      const execName = exec ? exec.name : 'Sales Executive';

      const res = await api.post('/leads/bulk-assign', {
        ids: [selectedLeadToAssign.id],
        assigned_to: selectedExecutiveId,
        assigned_user_name: execName,
        remarks: assignRemarks || 'Assigned via Backoffice',
      });

      const apiErr = getApiResponseError(res?.data, '');
      if (res?.data?.status === false || apiErr) {
        showErrorToast('Assign Failed', apiErr || 'Failed to assign lead.');
        return;
      }

      showSuccessToast(
        'Lead Assigned',
        `Lead "${selectedLeadToAssign.name}" assigned to ${execName}!`,
      );
      setShowAssignModal(false);
      setSelectedLeadToAssign(null);
      setAssignRemarks('');
      fetchDashboardStats();
    } catch (err: any) {
      showErrorToast(
        'Assign Failed',
        extractApiErrorMessage(err, 'Failed to assign lead. Please try again.'),
      );
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  const kpis = stats?.kpis || {};
  const unassignedLeads: any[] = stats?.unassigned_leads || [];
  const inquiries: any[] = stats?.recent_inquiries || [];
  const todayFollowups: any[] = stats?.today_followups || [];
  const executives: any[] = stats?.executives || [];

  return (
    <View style={styles.container}>
      {/* 1. Header */}
      <View>
        <Text style={styles.pageTitle}>Backoffice Desk</Text>
        <Text style={styles.pageSubtitle}>
          Live overview of incoming traffic and immediate actions.
        </Text>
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
                TOTAL LEADS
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

          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'New', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                NEW LEADS
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.infoBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.info }]}>New</Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.info }]}>
              {isLoadingStats ? '...' : (kpis.new_leads ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.info }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Fresh Inquiries
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 2: TOTAL FOLLOW-UP & BOOKING DONE */}
        <View style={styles.kpiRow}>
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
                TOTAL FOLLOW-UP
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                  Active
                </Text>
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoadingStats ? '...' : (kpis.total_follow_up ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.warning }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Call Pipeline
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'Booking Done', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                BOOKING DONE
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.successBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                  Done
                </Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.success }]}>
              {isLoadingStats ? '...' : (kpis.total_deal_booking ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.success }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Booked
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 3: TOTAL DROP & TOTAL LOST */}
        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'Drop', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL DROP
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: '#FFF7ED' }]}>
                <Text style={[styles.kpiBadgeText, { color: '#C2410C' }]}>Drop</Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: '#C2410C' }]}>
              {isLoadingStats ? '...' : (kpis.total_drop ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: '#C2410C' }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Dropped
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.kpiCardCol}
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads', { status: 'Lost', _ts: Date.now() });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.kpiCardTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL LOST
              </Text>
              <View style={[styles.kpiBadge, { backgroundColor: THEME.dangerBg }]}>
                <Text style={[styles.kpiBadgeText, { color: THEME.danger }]}>Lost</Text>
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.danger }]}>
              {isLoadingStats ? '...' : (kpis.total_lost ?? 0)}
            </Text>
            <View style={styles.kpiBottomRow}>
              <View style={[styles.kpiDot, { backgroundColor: THEME.danger }]} />
              <Text style={styles.kpiSubtext} numberOfLines={1}>
                Closed
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 4: TODAY'S BOOKINGS & THIS MONTH BOOKINGS */}
        <BookingKpiCards
          onNavigate={onNavigate}
          todayBookings={Number(kpis.today_bookings ?? 0)}
          monthBookings={Number(kpis.month_bookings ?? 0)}
          isLoading={isLoadingStats}
        />
      </View>

      {/* 3. UNASSIGNED LEADS (Action Required) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderTitleGroup}>
            <AlertTriangle size={16} color={THEME.danger} strokeWidth={2.2} />
            <Text style={styles.cardHeaderTitle}>Unassigned Leads</Text>
          </View>
          {unassignedLeads.length > 0 ? (
            <View style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}>
              <Text style={[styles.kpiBadgeText, { color: THEME.warning }]}>
                {unassignedLeads.length} Action Required
              </Text>
            </View>
          ) : (
            <View style={[styles.kpiBadge, { backgroundColor: THEME.successBg }]}>
              <Text style={[styles.kpiBadgeText, { color: THEME.success }]}>
                All Assigned
              </Text>
            </View>
          )}
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
            <Text style={styles.emptySubtitle}>Loading unassigned leads...</Text>
          </View>
        ) : unassignedLeads.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CheckCircle2 size={28} color={THEME.success} />
            <Text style={styles.emptyTitle}>No unassigned leads</Text>
            <Text style={styles.emptySubtitle}>
              All incoming leads have been assigned to sales executives.
            </Text>
          </View>
        ) : (
          unassignedLeads.slice(0, 3).map((lead, idx) => (
            <View
              key={lead.id ?? idx}
              style={[
                styles.unassignedCard,
                idx < Math.min(unassignedLeads.length, 3) - 1 && styles.itemBorder,
              ]}
            >
              <View style={styles.unassignedRow}>
                <View style={styles.avatarBox}>
                  <Text style={styles.avatarText}>
                    {lead.initials || String(lead.name || 'L').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{lead.name}</Text>
                  <Text style={styles.itemSub} numberOfLines={1}>
                    {lead.vehicle} • {lead.source}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    Created {lead.time}
                    {lead.phone ? ` • ${lead.phone}` : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.assignBtn}
                  onPress={() => handleOpenAssignModal(lead)}
                  activeOpacity={0.8}
                >
                  <UserCheck size={14} color={THEME.primaryNavy} />
                  <Text style={styles.assignBtnText}>Assign</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 4. RECENT INQUIRIES */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>Recent Inquiries</Text>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('leads');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingStats ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
            <Text style={styles.emptySubtitle}>Loading inquiries...</Text>
          </View>
        ) : inquiries.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>No recent inquiries found.</Text>
          </View>
        ) : (
          inquiries.map((inq, idx) => (
            <View
              key={inq.id ?? idx}
              style={[
                styles.inquiryRow,
                idx < inquiries.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{inq.contact}</Text>
                <Text style={styles.itemSub} numberOfLines={1}>
                  {inq.vehicle}
                </Text>
                <Text style={styles.metaText}>
                  {inq.source} • {inq.time}
                </Text>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: inq.statusBadge?.bg || '#F4F8E8',
                    borderColor: inq.statusBadge?.border || '#E2E8F0',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: inq.statusBadge?.color || '#4D5D25' },
                  ]}
                >
                  {inq.status}
                </Text>
              </View>
            </View>
          ))
        )}

        <TouchableOpacity
          style={styles.footerLinkBtn}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('leads');
          }}
        >
          <Text style={styles.footerLinkText}>View All Inquiries</Text>
        </TouchableOpacity>
      </View>

      {/* 5. TODAY'S FOLLOW-UPS */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeaderTitle}>Today&apos;s Follow-ups</Text>
          {todayFollowups.length > 0 && (
            <View style={[styles.kpiBadge, { backgroundColor: THEME.warningBg }]}>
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
              Loading today&apos;s follow-ups...
            </Text>
          </View>
        ) : todayFollowups.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CalendarCheck size={28} color={THEME.success} />
            <Text style={styles.emptyTitle}>No follow-ups due today</Text>
            <Text style={styles.emptySubtitle}>
              All scheduled follow-ups for today are clear.
            </Text>
          </View>
        ) : (
          todayFollowups.map((item, idx) => {
            const isDone = item.type === 'done';
            return (
              <View key={item.id ?? idx} style={styles.timelineRow}>
                <Text style={styles.timelineTime}>{item.time}</Text>
                <View
                  style={[
                    styles.timelineDot,
                    isDone ? styles.timelineDotDone : styles.timelineDotActive,
                  ]}
                >
                  {isDone ? <Check size={11} color={THEME.success} /> : null}
                </View>
                <View
                  style={[
                    styles.timelineContent,
                    item.type === 'active' && styles.timelineContentActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.itemTitle,
                      isDone && { color: THEME.textMuted, fontWeight: '600' },
                    ]}
                  >
                    {item.name}
                  </Text>
                  <Text style={styles.itemSub}>
                    {item.vehicle}
                    {item.note ? ` • ${item.note}` : ''}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Assign Lead Modal */}
      <Modal
        visible={showAssignModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAssignModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Lead to Sales Executive</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowAssignModal(false);
                  setSelectedLeadToAssign(null);
                }}
              >
                <X size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {selectedLeadToAssign && (
                <View style={styles.leadSummaryBox}>
                  <Text style={styles.itemTitle}>{selectedLeadToAssign.name}</Text>
                  <Text style={styles.itemSub}>
                    {selectedLeadToAssign.vehicle} • {selectedLeadToAssign.source}
                  </Text>
                  {selectedLeadToAssign.phone ? (
                    <View style={styles.phoneRow}>
                      <Phone size={12} color={THEME.textMuted} />
                      <Text style={styles.metaText}>{selectedLeadToAssign.phone}</Text>
                    </View>
                  ) : null}
                </View>
              )}

              <View>
                <Text style={styles.inputLabel}>Select Sales Executive *</Text>
                <DropdownField
                  label="Select Sales Executive"
                  placeholder="-- Choose Sales Executive --"
                  value={selectedExecutiveId}
                  options={executives.map(exec => ({
                    label: `${exec.name} (${exec.role || 'Sales Executive'})`,
                    value: String(exec.id),
                  }))}
                  onSelect={val => setSelectedExecutiveId(val)}
                />
              </View>

              <View>
                <Text style={styles.inputLabel}>Assignment Notes / Remarks</Text>
                <TextInput
                  style={styles.notesInput}
                  placeholder="e.g. Interested in finance, walk-in customer..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={2}
                  value={assignRemarks}
                  onChangeText={setAssignRemarks}
                />
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => {
                    setShowAssignModal(false);
                    setSelectedLeadToAssign(null);
                  }}
                  disabled={isSubmittingAssign}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalSaveBtn,
                    (!selectedExecutiveId || isSubmittingAssign) && { opacity: 0.6 },
                  ]}
                  onPress={handleConfirmAssign}
                  disabled={isSubmittingAssign || !selectedExecutiveId}
                >
                  {isSubmittingAssign ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSaveText}>Confirm Assignment</Text>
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
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: THEME.textPrimary,
  },
  pageSubtitle: {
    fontSize: 12.5,
    color: THEME.textSecondary,
    marginTop: 2,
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
    fontSize: 13.5,
    fontWeight: '800',
    color: THEME.textPrimary,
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
  unassignedCard: {
    paddingVertical: 8,
  },
  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingBottom: 10,
  },
  unassignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: THEME.textSecondary,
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
  metaText: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 2,
  },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  assignBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.primaryNavy,
  },
  inquiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  footerLinkBtn: {
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 10,
    alignItems: 'center',
  },
  footerLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.primaryNavy,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timelineTime: {
    width: 58,
    fontSize: 11.5,
    fontWeight: '700',
    color: THEME.textSecondary,
    textAlign: 'right',
    paddingTop: 4,
  },
  timelineDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  timelineDotDone: {
    backgroundColor: THEME.successBg,
    borderColor: THEME.success,
  },
  timelineDotActive: {
    backgroundColor: THEME.infoBg,
    borderColor: THEME.info,
  },
  timelineContent: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
  },
  timelineContentActive: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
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
    gap: 12,
  },
  leadSummaryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 10,
    gap: 2,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginBottom: 4,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    padding: 10,
    minHeight: 60,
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
    flex: 1.5,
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
