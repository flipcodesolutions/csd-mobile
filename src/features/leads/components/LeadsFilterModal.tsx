import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, Check, RotateCcw, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import { BrandItem, UserItem } from '../types';
import { DropdownField } from '../../../shared';
import { DatePickerModal } from './DatePickerModal';

interface LeadsFilterModalProps {
  visible: boolean;
  onClose: () => void;
  segment: 'All' | '4 Wheeler' | '2 Wheeler';
  setSegment: (val: 'All' | '4 Wheeler' | '2 Wheeler') => void;
  priority: 'All' | 'Hot' | 'Warm' | 'Cold';
  setPriority: (val: 'All' | 'Hot' | 'Warm' | 'Cold') => void;
  stage: string;
  setStage: (val: string) => void;
  selectedBrand: string;
  setSelectedBrand: (val: string) => void;
  selectedUser: number | null;
  setSelectedUser: (val: number | null) => void;
  fromDate: string;
  setFromDate: (val: string) => void;
  toDate: string;
  setToDate: (val: string) => void;
  brands: BrandItem[];
  users: UserItem[];
  stageCounts: Record<string, number>;
  activeFiltersCount: number;
  onReset: () => void;
  onApply: () => void;
}

export const LeadsFilterModal: React.FC<LeadsFilterModalProps> = ({
  visible,
  onClose,
  segment,
  setSegment,
  priority,
  setPriority,
  stage,
  setStage,
  selectedBrand,
  setSelectedBrand,
  selectedUser,
  setSelectedUser,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  brands,
  users,
  stageCounts,
  activeFiltersCount,
  onReset,
  onApply,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);

  const stagesList = [
    'All',
    'New',
    'Follow-up',
    'Quotation Sent',
    'Booking Done',
    'Drop',
    'Lost',
  ];

  if (!visible) return null;

  return (
    <>
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
          {/* Grab Handle */}
          <View style={styles.grabHandleRow}>
            <View
              style={[
                styles.grabHandle,
                { backgroundColor: isDark ? '#334155' : '#CBD5E1' },
              ]}
            />
          </View>
          <View style={styles.modalContent}>
        {/* Modal Header */}
        <View
          style={[
            styles.headerRow,
            { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
          ]}
        >
          <View style={styles.headerLeft}>
            <Text
              style={[
                styles.headerTitle,
                { color: colors.textPrimary },
              ]}
            >
              Filter Pipeline
            </Text>
            {activeFiltersCount > 0 && (
              <View
                style={[
                  styles.activeCountBadge,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={styles.activeCountText}>
                  {activeFiltersCount} active
                </Text>
              </View>
            )}
          </View>

          <View style={styles.headerRight}>
            {activeFiltersCount > 0 && (
              <TouchableOpacity
                onPress={() => {
                  triggerHaptic('impactLight');
                  onReset();
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.resetBtn}
              >
                <RotateCcw size={13} color={colors.textSecondary} strokeWidth={2} />
                <Text
                  style={[
                    styles.resetText,
                    { color: colors.textSecondary },
                  ]}
                >
                  Reset
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('impactLight');
                onClose();
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
              ]}
            >
              <X size={18} color={colors.textSecondary} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable Filter Options */}
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Vehicle Segment Dropdown */}
          <View style={styles.sectionBlock}>
            <DropdownField
              label="VEHICLE SEGMENT"
              placeholder="All Segments"
              modalTitle="Select Vehicle Segment"
              value={segment}
              options={[
                { label: 'All Segments', value: 'All' },
                { label: '4W Passenger (4 Wheeler)', value: '4 Wheeler' },
                { label: '2W Motorbikes (2 Wheeler)', value: '2 Wheeler' },
              ]}
              onSelect={(val) =>
                setSegment((val || 'All') as 'All' | '4 Wheeler' | '2 Wheeler')
              }
            />
          </View>

          {/* 2. Priority / Urgency Dropdown */}
          <View style={styles.sectionBlock}>
            <DropdownField
              label="PRIORITY & URGENCY"
              placeholder="All Priority"
              modalTitle="Select Priority"
              value={priority}
              options={[
                { label: 'All Priority', value: 'All' },
                { label: 'Hot Leads', value: 'Hot' },
                { label: 'Warm Leads', value: 'Warm' },
                { label: 'Cold Leads', value: 'Cold' },
              ]}
              onSelect={(val) =>
                setPriority((val || 'All') as 'All' | 'Hot' | 'Warm' | 'Cold')
              }
            />
          </View>

          {/* 3. Pipeline Stage */}
          {/* 3. Lead Stage / Status Dropdown */}
          <View style={styles.sectionBlock}>
            <DropdownField
              label="LEAD STATUS / STAGE"
              placeholder="All"
              value={stage}
              options={stagesList.map((st) => {
                const count =
                  st === 'All'
                    ? Object.values(stageCounts || {}).reduce((a, b) => a + b, 0)
                    : (stageCounts && stageCounts[st]) || 0;
                return {
                  label: st,
                  value: st,
                  subtitle: `${count} leads`,
                };
              })}
              onSelect={(val) => setStage(val || 'All')}
            />
          </View>

          {/* 4. Assigned User Filter (Searchable Dropdown) */}
          {users.length > 0 && (
            <View style={styles.sectionBlock}>
              <DropdownField
                label="ASSIGNED SALES EXECUTIVE"
                searchable
                searchPlaceholder="Search executive..."
                placeholder="All Team"
                allowClear
                clearLabel="All Team"
                value={selectedUser !== null ? String(selectedUser) : ''}
                options={users.map((u) => ({
                  label: u.name,
                  value: String(u.id),
                  subtitle: u.role_name || (u as any).role || undefined,
                }))}
                onSelect={(val) => setSelectedUser(val ? Number(val) : null)}
              />
            </View>
          )}

          {/* Date Range Filter */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              CREATED DATE RANGE
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[
                  styles.dateFieldBtn,
                  {
                    backgroundColor: isDark ? '#131B2E' : '#F8FAFC',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
                onPress={() => setDatePickerTarget('from')}
                activeOpacity={0.75}
              >
                <Calendar size={14} color={colors.primary} />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '600',
                    color: fromDate ? colors.textPrimary : colors.textSecondary,
                    flex: 1,
                  }}
                >
                  {fromDate || 'From Date'}
                </Text>
                {!!fromDate && (
                  <TouchableOpacity onPress={() => setFromDate('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <X size={14} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.dateFieldBtn,
                  {
                    backgroundColor: isDark ? '#131B2E' : '#F8FAFC',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
                onPress={() => setDatePickerTarget('to')}
                activeOpacity={0.75}
              >
                <Calendar size={14} color={colors.primary} />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '600',
                    color: toDate ? colors.textPrimary : colors.textSecondary,
                    flex: 1,
                  }}
                >
                  {toDate || 'To Date'}
                </Text>
                {!!toDate && (
                  <TouchableOpacity onPress={() => setToDate('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <X size={14} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>

        {/* Modal Footer Actions */}
        <View
          style={[
            styles.footerRow,
            {
              borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
              backgroundColor: isDark ? '#0D1322' : '#FFFFFF',
              paddingBottom: Math.max(insets.bottom, 24) + 10,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.resetFooterBtn,
              {
                borderColor: isDark ? '#1E293B' : '#E2E8F0',
                backgroundColor: isDark ? '#131B2E' : '#F8FAFC',
              },
            ]}
            onPress={() => {
              triggerHaptic('impactLight');
              onReset();
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.resetFooterText,
                { color: colors.textSecondary },
              ]}
            >
              Reset
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.applyFooterBtn,
              { backgroundColor: colors.primary },
            ]}
            onPress={() => {
              triggerHaptic('impactMedium');
              onApply();
              onClose();
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.applyFooterText}>Apply Filters</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
    </View>
    </Modal>

    <DatePickerModal
      visible={datePickerTarget !== null}
      title={datePickerTarget === 'from' ? 'Select From Date' : 'Select To Date'}
      initialDate={datePickerTarget === 'from' ? fromDate : toDate}
      onClose={() => setDatePickerTarget(null)}
      onSelectDate={(date) => {
        if (datePickerTarget === 'from') setFromDate(date);
        else setToDate(date);
        setDatePickerTarget(null);
      }}
    />
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    height: '85%',
    maxHeight: '90%',
    width: '100%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  grabHandleRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  grabHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  modalContent: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  activeCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  activeCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sectionBlock: {
    marginBottom: 20,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  stageChip: {
    justifyContent: 'space-between',
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipText: {
    fontSize: 13,
  },
  countPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    marginLeft: 4,
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
  },
  horizontalPills: {
    gap: 8,
    paddingVertical: 2,
  },
  dateFieldBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  resetFooterBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetFooterText: {
    fontSize: 14,
    fontWeight: '700',
  },
  applyFooterBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyFooterText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
