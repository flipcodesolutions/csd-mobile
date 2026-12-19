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
  CheckCircle2,
  FileText,
  IndianRupee,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { api } from '../../../core/api/client';
import { ScreenName } from '../../../core/navigation/Drawer';
import { triggerHaptic } from '../../../core/utils/haptics';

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
  }, [fetchDashboardStats, refreshTrigger]);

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
                styles.txRow,
                idx < pendingCustomers.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>
                  {deal.customer_name || deal.name || 'Customer'}
                </Text>
                <Text style={styles.metaText} numberOfLines={1}>
                  {deal.vehicle || deal.model_variant || deal.deal_number || 'Deal'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.txAmount, { color: THEME.danger }]}>
                  {formatINR(deal.balance_due ?? deal.pending_amount ?? 0)}
                </Text>
                <Text style={styles.metaText}>Balance Due</Text>
              </View>
            </View>
          ))
        )}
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
});
