import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Receipt,
  ShieldCheck,
  TrendingUp,
  User,
  Wallet,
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
import { dealService } from '../../deals/dealService';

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

const formatINR = (val: any): string => {
  if (val === null || val === undefined) return '₹0';
  const num = Number(val);
  if (isNaN(num)) return '₹0';
  return '₹' + Math.round(num).toLocaleString('en-IN');
};

export const AccountantDashboardView: React.FC<Props> = ({
  onNavigate,
  refreshTrigger = 0,
}) => {
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingInvoices, setPendingInvoices] = useState<any[]>([]);
  const [isLoadingApprovals, setIsLoadingApprovals] = useState(true);
  const [actioningInvoiceId, setActioningInvoiceId] = useState<number | null>(null);

  const fetchPendingInvoices = useCallback(async () => {
    setIsLoadingApprovals(true);
    try {
      const res = await dealService.getAllPayments({
        approval_stage: 'accountant_pending',
        per_page: 200,
      });
      const raw = res?.data?.data || res?.data || [];
      const list = (Array.isArray(raw) ? raw : []).filter(
        (p: any) => String(p.approval_stage || '').toLowerCase() === 'accountant_pending',
      );
      setPendingInvoices(list);
    } catch {
      setPendingInvoices([]);
    } finally {
      setIsLoadingApprovals(false);
    }
  }, []);

  const handleInvoiceApprovalAction = async (
    payment: any,
    action: 'approve' | 'reject',
  ) => {
    if (actioningInvoiceId) return;
    triggerHaptic(action === 'approve' ? 'impactMedium' : 'notificationWarning');
    setActioningInvoiceId(payment.id);
    try {
      const res =
        action === 'approve'
          ? await dealService.approveInvoicePayment(payment.id)
          : await dealService.rejectInvoicePayment(
              payment.id,
              'Invoice rejected by Accountant',
            );
      const apiErr = getApiResponseError(res, '');
      if (res?.status === false || apiErr) {
        showErrorToast('Action Failed', apiErr || `Could not ${action} invoice.`);
        return;
      }
      showSuccessToast(
        action === 'approve' ? 'Forwarded to Admin' : 'Rejected',
        res?.message ||
          (action === 'approve'
            ? 'Invoice approved and forwarded to Admin!'
            : 'Invoice rejected.'),
      );
      setPendingInvoices(prev => prev.filter(p => p.id !== payment.id));
      fetchDashboardStats();
    } catch (err: any) {
      showErrorToast(
        'Action Failed',
        extractApiErrorMessage(err, `Failed to ${action} invoice.`),
      );
    } finally {
      setActioningInvoiceId(null);
    }
  };

  const fetchDashboardStats = useCallback(async () => {
    setIsLoading(true);
    try {
      let res: any;
      try {
        res = await api.get('/dashboard/accountant-stats');
      } catch {
        res = await api.get('/dashboard/stats?role=Accountant');
      }
      if (res?.data?.status && res?.data?.data) {
        setStats(res.data.data);
      } else if (res?.data?.data) {
        setStats(res.data.data);
      }
    } catch (e) {
      console.log('Failed to load accountant dashboard stats:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardStats();
    fetchPendingInvoices();
  }, [fetchDashboardStats, fetchPendingInvoices, refreshTrigger]);

  const kpis = stats?.kpis || {};
  const pendingCustomers: any[] = stats?.pending_customers || [];
  const recentTransactions: any[] = stats?.recent_transactions || [];
  const expenseBreakdown: any[] = stats?.expense_breakdown || [];
  const dateDisplay =
    stats?.date_display ||
    new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return (
    <View style={styles.container}>
      {/* 1. Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>Accounts & Financial Dashboard</Text>
          <Text style={styles.pageSubtitle}>
            Live Cashflow, Collections, Receivables & Expenses
          </Text>
        </View>
        <View style={styles.datePill}>
          <Text style={styles.datePillText}>{dateDisplay}</Text>
        </View>
      </View>

      {/* 2. 8 Primary Financial KPI Cards (4 rows of 2) */}
      <View style={styles.kpiGridWrap}>
        {/* Row 1: TOTAL RECEIVABLES & TOTAL COLLECTED */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL RECEIVABLES
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.infoBg }]}>
                <FileText size={14} color={THEME.info} />
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : (kpis.total_receivables_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              From {formatINR(kpis.total_deals_value)} deals
            </Text>
          </View>

          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL COLLECTED
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.successBg }]}>
                <IndianRupee size={14} color={THEME.success} />
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.success }]}>
              {isLoading ? '...' : (kpis.total_collected_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Cleared collections
            </Text>
          </View>
        </View>

        {/* Row 2: TODAY'S COLLECTION & MONTHLY COLLECTION */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TODAY&apos;S COLLEC.
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.infoBg }]}>
                <CalendarCheck size={14} color={THEME.info} />
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : (kpis.today_collection_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Recorded today
            </Text>
          </View>

          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                MONTHLY COLLEC.
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.successBg }]}>
                <TrendingUp size={14} color={THEME.success} />
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : (kpis.month_collection_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Current month inflow
            </Text>
          </View>
        </View>

        {/* Row 3: TOTAL EXPENSES & MONTH'S EXPENSES */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                TOTAL EXPENSES
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.dangerBg }]}>
                <Receipt size={14} color={THEME.danger} />
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: THEME.danger }]}>
              {isLoading ? '...' : (kpis.total_expenses_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Operational cost
            </Text>
          </View>

          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                MONTH&apos;S EXPENSES
              </Text>
              <View style={[styles.iconBox, { backgroundColor: THEME.warningBg }]}>
                <Receipt size={14} color={THEME.warning} />
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : (kpis.month_expenses_formatted || '₹0')}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Burn this month
            </Text>
          </View>
        </View>

        {/* Row 4: ACTIVE INVOICES & NET CASH FLOW */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCardCol}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel} numberOfLines={1}>
                ACTIVE INVOICES
              </Text>
              <View style={[styles.iconBox, { backgroundColor: '#F1F5F9' }]}>
                <FileText size={14} color={THEME.primaryNavy} />
              </View>
            </View>
            <Text style={styles.kpiValue}>
              {isLoading ? '...' : (kpis.active_tokens_count ?? 0)}
            </Text>
            <Text style={styles.kpiSubtext} numberOfLines={1}>
              Active billing ledgers
            </Text>
          </View>

          <View style={[styles.kpiCardCol, styles.netCashCard]}>
            <View style={styles.kpiTopRow}>
              <Text
                style={[styles.kpiLabel, { color: '#94A3B8' }]}
                numberOfLines={1}
              >
                NET CASH FLOW
              </Text>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: 'rgba(255,255,255,0.12)' },
                ]}
              >
                <Wallet size={14} color="#FFFFFF" />
              </View>
            </View>
            <Text style={[styles.kpiValue, { color: '#FFFFFF' }]}>
              {isLoading ? '...' : (kpis.net_cash_flow_formatted || '₹0')}
            </Text>
            <Text style={[styles.kpiSubtext, { color: '#CBD5E1' }]} numberOfLines={1}>
              Inflow minus Expenses
            </Text>
          </View>
        </View>
      </View>

      {/* 2.5 Pending Invoice Approvals (Latest 3 + View All) */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <ShieldCheck size={16} color={THEME.info} strokeWidth={2.2} />
            <Text style={styles.cardHeaderTitle}>Pending Invoice Approvals</Text>
            <View
              style={{
                backgroundColor: THEME.warningBg,
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: THEME.warning }}>
                {pendingInvoices.length}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('invoice-approvals');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingApprovals ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : pendingInvoices.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CheckCircle2 size={24} color={THEME.success} />
            <Text style={styles.emptySubtitle}>No pending invoice approvals.</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {pendingInvoices.slice(0, 3).map((pay: any) => {
              const custName =
                pay.deal?.customer_name ||
                pay.lead?.name ||
                pay.customer_name ||
                'Customer';
              const dealNo = pay.deal?.deal_number || '-';
              const invNo =
                pay.invoice_no || pay.receipt_number || `INV #${pay.id}`;
              const isBusy = actioningInvoiceId === pay.id;

              return (
                <View
                  key={pay.id}
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: THEME.border,
                    backgroundColor: '#F8FAFC',
                    padding: 12,
                    gap: 8,
                  }}
                >
                  <View style={styles.rowBetween}>
                    <Text
                      style={[styles.itemTitle, { flex: 1, marginRight: 8 }]}
                      numberOfLines={1}
                    >
                      {custName}
                    </Text>
                    <View
                      style={{
                        backgroundColor: THEME.warningBg,
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '700',
                          color: THEME.textPrimary,
                        }}
                      >
                        {invNo}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 12, color: THEME.textMuted }}>
                      {dealNo} • {pay.payment_mode || 'Payment'}
                    </Text>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '800',
                        color: THEME.success,
                      }}
                    >
                      {formatINR(pay.amount)}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        backgroundColor: '#58632A',
                        paddingVertical: 9,
                        borderRadius: 8,
                      }}
                      disabled={isBusy}
                      onPress={() => handleInvoiceApprovalAction(pay, 'approve')}
                      activeOpacity={0.8}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
                          <Text
                            style={{
                              color: '#FFFFFF',
                              fontSize: 12.5,
                              fontWeight: '700',
                            }}
                          >
                            Approve
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#FECACA',
                        paddingVertical: 9,
                        borderRadius: 8,
                      }}
                      disabled={isBusy}
                      onPress={() => handleInvoiceApprovalAction(pay, 'reject')}
                      activeOpacity={0.8}
                    >
                      <X size={14} color={THEME.danger} strokeWidth={2.2} />
                      <Text
                        style={{
                          color: THEME.danger,
                          fontSize: 12.5,
                          fontWeight: '700',
                        }}
                      >
                        Reject
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* 3. Showroom Expense Breakdown */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardHeaderTitle}>Showroom Expense Breakdown</Text>
            <Text style={styles.cardHeaderSub}>
              Categorized Operational Overhead
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('expense-details');
            }}
          >
            <Text style={styles.viewAllText}>Manage</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : expenseBreakdown.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No showroom expenses recorded yet.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {expenseBreakdown.map((item, idx) => (
              <View key={item.category_id ?? idx} style={styles.rowBetween}>
                <Text style={styles.itemTitle}>{item.category_name}</Text>
                <Text style={styles.expenseAmt}>-{formatINR(item.total)}</Text>
              </View>
            ))}
            <View style={styles.totalExpenseBanner}>
              <Text style={styles.totalExpenseLabel}>TOTAL EXPENSES</Text>
              <Text style={styles.totalExpenseValue}>
                {formatINR(kpis.total_expenses)}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* 4. Recent Cash Flow Journal */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardHeaderTitle}>Recent Cash Flow Journal</Text>
            <Text style={styles.cardHeaderSub}>
              Live customer receipts &amp; disbursements
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('reports-analytics');
            }}
          >
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : recentTransactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptySubtitle}>
              No transactions recorded yet.
            </Text>
          </View>
        ) : (
          recentTransactions.map((tx, idx) => {
            const isIncome = tx.type === 'income';
            return (
              <View
                key={tx.id ?? idx}
                style={[
                  styles.txRow,
                  idx < recentTransactions.length - 1 && styles.itemBorder,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {tx.title}
                  </Text>
                  <Text style={styles.metaText}>
                    {tx.date} • {tx.party_type} ({tx.mode})
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      styles.txAmount,
                      { color: isIncome ? THEME.success : THEME.danger },
                    ]}
                  >
                    {isIncome ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </Text>
                  {tx.ref ? <Text style={styles.metaText}>{tx.ref}</Text> : null}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* 5. Pending Customer Balances */}
      <View style={styles.sectionCard}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardHeaderTitle}>Pending Customer Balances</Text>
            <Text style={styles.cardHeaderSub}>
              Active deals with outstanding dues
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic('impactLight');
              onNavigate('generate-invoice');
            }}
          >
            <Text style={styles.viewAllText}>Invoicing</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color={THEME.primaryNavy} />
          </View>
        ) : pendingCustomers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <CheckCircle2 size={28} color={THEME.success} />
            <Text style={styles.emptyTitle}>All Customer Payments Cleared!</Text>
            <Text style={styles.emptySubtitle}>
              No outstanding balance due on any confirmed deals.
            </Text>
          </View>
        ) : (
          pendingCustomers.map((deal, idx) => (
            <View
              key={deal.id ?? idx}
              style={[
                styles.dealCard,
                idx < pendingCustomers.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={styles.dealTopRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.dealBadgeRow}>
                    {deal.deal_number ? (
                      <View style={styles.dealNumBadge}>
                        <Text style={styles.dealNumText}>{deal.deal_number}</Text>
                      </View>
                    ) : null}
                    <View style={styles.brandBadge}>
                      <Text style={styles.brandBadgeText}>
                        {deal.brand_name || 'Vehicle Deal'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.dealCustomer}>
                    {deal.customer_name || deal.name || 'Customer'}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    {deal.model_variant || deal.vehicle || 'Vehicle'}
                    {deal.customer_phone ? ` • ${deal.customer_phone}` : ''}
                  </Text>
                </View>
                <View style={styles.duePill}>
                  <Text style={styles.duePillText}>
                    DUE: {formatINR(deal.balance_due ?? deal.pending_amount ?? 0)}
                  </Text>
                </View>
              </View>

              <View style={styles.dealStatsBox}>
                <View style={styles.dealStatCol}>
                  <Text style={styles.dealStatLbl}>SALE VALUE</Text>
                  <Text style={styles.dealStatVal}>
                    {formatINR(deal.net_amount ?? 0)}
                  </Text>
                </View>
                <View style={[styles.dealStatCol, styles.dealStatMid]}>
                  <Text style={styles.dealStatLbl}>PAID</Text>
                  <Text style={[styles.dealStatVal, { color: THEME.success }]}>
                    {formatINR(deal.total_paid ?? 0)}
                  </Text>
                </View>
                <View style={styles.dealStatCol}>
                  <Text style={styles.dealStatLbl}>BALANCE DUE</Text>
                  <Text style={[styles.dealStatVal, { color: THEME.danger }]}>
                    {formatINR(deal.balance_due ?? deal.pending_amount ?? 0)}
                  </Text>
                </View>
              </View>

              <View style={styles.dealFooterRow}>
                <TouchableOpacity
                  style={styles.ledgerBtn}
                  onPress={() => {
                    triggerHaptic('impactLight');
                    onNavigate('generate-invoice');
                  }}
                  activeOpacity={0.8}
                >
                  <Receipt size={13} color={THEME.info} />
                  <Text style={styles.ledgerBtnText}>Open Invoice Ledger</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      {/* 6. Accounts Quick Actions (2x2 Grid) */}
      <Text style={styles.sectionHeaderLabel}>ACCOUNTS QUICK ACTIONS</Text>
      <View style={styles.quickGrid}>
        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('generate-invoice');
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.quickCircle, { backgroundColor: THEME.infoBg }]}>
            <Receipt size={18} color={THEME.info} />
          </View>
          <Text style={styles.quickTitle}>Generate Invoice</Text>
          <Text style={styles.quickSub} numberOfLines={1}>
            Create tokens &amp; bills
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('expense-master');
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.quickCircle, { backgroundColor: THEME.successBg }]}>
            <Wallet size={18} color={THEME.success} />
          </View>
          <Text style={styles.quickTitle}>Expense Master</Text>
          <Text style={styles.quickSub} numberOfLines={1}>
            Expense categories
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('expense-details');
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.quickCircle, { backgroundColor: THEME.warningBg }]}>
            <CreditCard size={18} color={THEME.warning} />
          </View>
          <Text style={styles.quickTitle}>Expense Details</Text>
          <Text style={styles.quickSub} numberOfLines={1}>
            Track disbursements
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => {
            triggerHaptic('impactLight');
            onNavigate('profile');
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.quickCircle, { backgroundColor: '#F1F5F9' }]}>
            <User size={18} color={THEME.primaryNavy} />
          </View>
          <Text style={styles.quickTitle}>My Profile</Text>
          <Text style={styles.quickSub} numberOfLines={1}>
            Manage account profile
          </Text>
        </TouchableOpacity>
      </View>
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
  pageTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: THEME.textPrimary,
  },
  pageSubtitle: {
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
  netCashCard: {
    backgroundColor: THEME.primaryNavy,
    borderColor: THEME.primaryNavy,
  },
  kpiTopRow: {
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
  iconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    color: THEME.textPrimary,
    marginBottom: 4,
  },
  kpiSubtext: {
    fontSize: 11,
    color: THEME.textMuted,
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
  cardHeaderTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: THEME.textPrimary,
  },
  cardHeaderSub: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 1,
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
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  expenseAmt: {
    fontSize: 13.5,
    fontWeight: '800',
    color: THEME.danger,
  },
  totalExpenseBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  totalExpenseLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.danger,
  },
  totalExpenseValue: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.danger,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingBottom: 10,
  },
  txAmount: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  metaText: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 2,
  },
  dealCard: {
    paddingVertical: 8,
    gap: 8,
  },
  dealTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  dealBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  dealNumBadge: {
    backgroundColor: THEME.infoBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  dealNumText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.info,
  },
  brandBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  brandBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  dealCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  duePill: {
    backgroundColor: THEME.dangerBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  duePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.danger,
  },
  dealStatsBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 10,
  },
  dealStatCol: {
    flex: 1,
    alignItems: 'center',
  },
  dealStatMid: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: THEME.border,
  },
  dealStatLbl: {
    fontSize: 9.5,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  dealStatVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: THEME.textPrimary,
    marginTop: 2,
  },
  dealFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  ledgerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  ledgerBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: THEME.info,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.textMuted,
    letterSpacing: 0.8,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  quickSub: {
    fontSize: 11,
    color: THEME.textMuted,
  },
});
