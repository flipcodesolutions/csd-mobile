import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ScreenName } from '../../../core/navigation/Drawer';
import { triggerHaptic } from '../../../core/utils/haptics';

interface BookingKpiCardsProps {
  onNavigate: (screen: ScreenName, params?: any) => void;
  todayBookings?: number;
  monthBookings?: number;
  isLoading?: boolean;
}

const formatLocalYmd = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const SHORT_MONTHS = [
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

export const BookingKpiCards: React.FC<BookingKpiCardsProps> = ({
  onNavigate,
  todayBookings = 0,
  monthBookings = 0,
  isLoading = false,
}) => {
  const now = new Date();
  const todayStr = formatLocalYmd(now);
  const monthStartStr = formatLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEndStr = formatLocalYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const monthShortLabel = SHORT_MONTHS[now.getMonth()] || '';

  return (
    <View style={styles.kpiRow}>
      {/* TODAY'S BOOKINGS */}
      <TouchableOpacity
        style={styles.kpiCardCol}
        onPress={() => {
          triggerHaptic('impactLight');
          onNavigate('deals', {
            start_date: todayStr,
            end_date: todayStr,
            _ts: Date.now(),
          });
        }}
        activeOpacity={0.85}
      >
        <View style={styles.kpiCardTopRow}>
          <Text style={styles.kpiLabel} numberOfLines={1}>
            TODAY&apos;S BOOKINGS
          </Text>
          <View style={[styles.kpiBadge, { backgroundColor: '#E0F2FE' }]}>
            <Text style={[styles.kpiBadgeText, { color: '#0284C7' }]}>
              Today
            </Text>
          </View>
        </View>
        <Text style={[styles.kpiValue, { color: '#0284C7' }]}>
          {isLoading ? '...' : todayBookings}
        </Text>
        <View style={styles.kpiBottomRow}>
          <View style={[styles.kpiDot, { backgroundColor: '#0284C7' }]} />
          <Text style={styles.kpiSubtext} numberOfLines={1}>
            View Today&apos;s Deals
          </Text>
        </View>
      </TouchableOpacity>

      {/* THIS MONTH BOOKINGS */}
      <TouchableOpacity
        style={styles.kpiCardCol}
        onPress={() => {
          triggerHaptic('impactLight');
          onNavigate('deals', {
            start_date: monthStartStr,
            end_date: monthEndStr,
            _ts: Date.now(),
          });
        }}
        activeOpacity={0.85}
      >
        <View style={styles.kpiCardTopRow}>
          <Text style={styles.kpiLabel} numberOfLines={1}>
            THIS MONTH BOOKINGS
          </Text>
          <View style={[styles.kpiBadge, { backgroundColor: '#EEF2FF' }]}>
            <Text style={[styles.kpiBadgeText, { color: '#4F46E5' }]}>
              {monthShortLabel}
            </Text>
          </View>
        </View>
        <Text style={[styles.kpiValue, { color: '#4F46E5' }]}>
          {isLoading ? '...' : monthBookings}
        </Text>
        <View style={styles.kpiBottomRow}>
          <View style={[styles.kpiDot, { backgroundColor: '#4F46E5' }]} />
          <Text style={styles.kpiSubtext} numberOfLines={1}>
            Monthly Bookings
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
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
    borderColor: '#E2E8F0',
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
    color: '#64748B',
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
    color: '#64748B',
    flexShrink: 1,
  },
});
