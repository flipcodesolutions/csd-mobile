import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Fuel,
  Square,
} from 'lucide-react-native';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import {
  PRICE_FIELDS,
  PriceBreakdownRow,
  PriceFieldKey,
  VehicleVariant,
} from '../types';
import { formatINR } from './VariantCard';

interface PriceCardProps {
  item: VehicleVariant;
  isSelected: boolean;
  rowValues: PriceBreakdownRow;
  isSaving: boolean;
  onToggleSelect: (id: number) => void;
  onChangeField: (id: number, field: PriceFieldKey, val: string) => void;
  onSavePrice: (variant: VehicleVariant) => void;
}

const getStoredVal = (v: VehicleVariant, key: PriceFieldKey): number => {
  if (key === 'csd_price') {
    const ex = Number(v.ex_showroom_price || 0);
    return ex > 0 ? ex : Number(v.price || 0);
  }
  return Number((v as any)[key] ?? 0);
};

const toNum = (val?: string): number => {
  const cleaned = String(val || '').replace(/[^0-9.]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) || n < 0 ? 0 : n;
};

export const PriceCard: React.FC<PriceCardProps> = ({
  item,
  isSelected,
  rowValues,
  isSaving,
  onToggleSelect,
  onChangeField,
  onSavePrice,
}) => {
  const { colors, isDark } = useTheme();
  const [expanded, setExpanded] = useState(false);

  const originalCsd = getStoredVal(item, 'csd_price');

  const isChanged = useMemo(
    () => PRICE_FIELDS.some((f) => toNum(rowValues[f.key]) !== getStoredVal(item, f.key)),
    [rowValues, item],
  );

  const liveOnRoad = useMemo(
    () => PRICE_FIELDS.reduce((sum, f) => sum + toNum(rowValues[f.key]), 0),
    [rowValues],
  );

  const brandName = item.brand?.name || 'Generic OEM';
  const modelName = item.model?.name || 'Model';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isSelected
            ? isDark
              ? 'rgba(88, 99, 42, 0.15)'
              : '#F7F9EE'
            : isChanged
            ? isDark
              ? 'rgba(234, 179, 8, 0.12)'
              : '#FEFCE8'
            : isDark
            ? '#101726'
            : '#FFFFFF',
          borderColor: isSelected
            ? colors.primary
            : isChanged
            ? '#EAB308'
            : isDark
            ? '#1E293B'
            : '#E2E8F0',
        },
      ]}
    >
      {/* Header Row: Checkbox + Trim Name + Brand/Model Pill + Expand Toggle */}
      <View style={styles.topRow}>
        <TouchableOpacity
          style={styles.checkTouch}
          onPress={() => {
            triggerHaptic('selection');
            onToggleSelect(item.id);
          }}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {isSelected ? (
            <CheckSquare size={18} color={colors.primary} strokeWidth={2.4} />
          ) : (
            <Square size={18} color={isDark ? '#64748B' : '#CBD5E1'} strokeWidth={2} />
          )}
        </TouchableOpacity>

        <View style={[styles.headerInfo, { minWidth: 0, flex: 1 }]}>
          <View style={styles.titleLine}>
            <Text
              style={[
                styles.trimName,
                { color: isDark ? '#F8FAFC' : '#0F172A' },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {item.name}
            </Text>
            {item.fuel_type ? (
              <View
                style={[
                  styles.fuelBadge,
                  {
                    backgroundColor: isDark
                      ? 'rgba(2, 132, 199, 0.15)'
                      : '#F0F9FF',
                    borderColor: isDark ? '#0369A1' : '#BAE6FD',
                  },
                ]}
              >
                <Fuel size={8} color="#0284C7" strokeWidth={2.4} />
                <Text style={styles.fuelBadgeText}>{item.fuel_type}</Text>
              </View>
            ) : null}
          </View>

          <Text
            style={[
              styles.modelText,
              { color: isDark ? '#94A3B8' : '#64748B' },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {brandName} • {modelName}
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.expandBtn,
            {
              backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
              borderColor: isDark ? '#334155' : '#CBD5E1',
            },
          ]}
          onPress={() => {
            triggerHaptic('selection');
            setExpanded((prev) => !prev);
          }}
          activeOpacity={0.75}
        >
          <Text style={[styles.expandBtnText, { color: isDark ? '#E2E8F0' : '#334155' }]}>
            {expanded ? 'Hide' : '11 Fields'}
          </Text>
          {expanded ? (
            <ChevronUp size={13} color={isDark ? '#E2E8F0' : '#334155'} />
          ) : (
            <ChevronDown size={13} color={isDark ? '#E2E8F0' : '#334155'} />
          )}
        </TouchableOpacity>
      </View>

      {/* Inline CSD Price Adjuster */}
      <View style={styles.priceRow}>
        <View style={styles.prevPriceBlock}>
          <Text
            style={[
              styles.rateSub,
              { color: isDark ? '#64748B' : '#94A3B8' },
            ]}
          >
            CURRENT CSD
          </Text>
          <Text
            style={[
              styles.prevRateText,
              { color: isDark ? '#CBD5E1' : '#475569' },
            ]}
          >
            {formatINR(originalCsd)}
          </Text>
        </View>

        <View style={styles.revisedInputBlock}>
          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                borderColor: isChanged
                  ? '#EAB308'
                  : isDark
                  ? '#334155'
                  : '#CBD5E1',
              },
            ]}
          >
            <Text style={styles.currencyPrefix}>₹</Text>
            <TextInput
              style={[
                styles.rateInput,
                { color: isDark ? '#F8FAFC' : '#0F172A' },
              ]}
              value={rowValues.csd_price}
              onChangeText={(val) => onChangeField(item.id, 'csd_price', val)}
              placeholder={String(originalCsd)}
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
            />
          </View>

          {isChanged && (
            <TouchableOpacity
              style={[styles.quickSaveBtn, isSaving && { opacity: 0.7 }]}
              onPress={() => {
                triggerHaptic('notificationSuccess');
                onSavePrice(item);
              }}
              disabled={isSaving}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Check size={14} color="#FFFFFF" strokeWidth={3} />
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Expandable 11-Field Breakdown Editor */}
      {expanded && (
        <View
          style={[
            styles.breakdownBox,
            {
              borderTopColor: isDark ? '#1E293B' : '#E2E8F0',
              backgroundColor: isDark ? '#0B111E' : '#F8FAFC',
            },
          ]}
        >
          <View style={styles.breakdownGrid}>
            {PRICE_FIELDS.map((field) => {
              const fieldChanged = toNum(rowValues[field.key]) !== getStoredVal(item, field.key);
              return (
                <View key={field.key} style={styles.breakdownCol}>
                  <Text
                    style={[
                      styles.breakdownLabel,
                      { color: isDark ? '#94A3B8' : '#475569' },
                    ]}
                    numberOfLines={1}
                  >
                    {field.label}
                  </Text>
                  <View
                    style={[
                      styles.breakdownInputWrap,
                      {
                        backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                        borderColor: fieldChanged
                          ? '#EAB308'
                          : isDark
                          ? '#334155'
                          : '#CBD5E1',
                      },
                    ]}
                  >
                    <Text style={styles.currencyPrefixSmall}>₹</Text>
                    <TextInput
                      style={[
                        styles.breakdownInput,
                        { color: isDark ? '#F8FAFC' : '#0F172A' },
                      ]}
                      value={rowValues[field.key]}
                      onChangeText={(val) => onChangeField(item.id, field.key, val)}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.breakdownFooter}>
            <View>
              <Text style={[styles.onRoadLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                CALCULATED ON ROAD
              </Text>
              <Text style={styles.onRoadTotal}>{formatINR(liveOnRoad)}</Text>
            </View>
            <TouchableOpacity
              style={[
                styles.saveRowBtn,
                { backgroundColor: isChanged ? '#EAB308' : colors.primary },
                isSaving && { opacity: 0.7 },
              ]}
              onPress={() => {
                triggerHaptic('notificationSuccess');
                onSavePrice(item);
              }}
              disabled={isSaving}
              activeOpacity={0.8}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={13} color="#FFFFFF" strokeWidth={2.8} />
                  <Text style={styles.saveRowBtnText}>Save Row</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkTouch: {
    padding: 2,
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trimName: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  fuelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    gap: 2,
  },
  fuelBadgeText: {
    fontSize: 9,
    color: '#0284C7',
    fontWeight: '700',
  },
  modelText: {
    fontSize: 11,
    fontWeight: '600',
  },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  expandBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
    gap: 10,
  },
  prevPriceBlock: {
    flex: 1,
  },
  rateSub: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  prevRateText: {
    fontSize: 13,
    fontWeight: '700',
  },
  revisedInputBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1.3,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 8,
    gap: 3,
  },
  currencyPrefix: {
    fontSize: 12,
    fontWeight: '800',
    color: '#16A34A',
  },
  rateInput: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    height: '100%',
    padding: 0,
  },
  quickSaveBtn: {
    width: 34,
    height: 34,
    borderRadius: 7,
    backgroundColor: '#EAB308',
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownBox: {
    marginTop: 10,
    paddingTop: 10,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderRadius: 8,
    gap: 10,
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  breakdownCol: {
    width: '48%',
    gap: 3,
  },
  breakdownLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  breakdownInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 7,
    gap: 2,
  },
  currencyPrefixSmall: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16A34A',
  },
  breakdownInput: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    height: '100%',
    padding: 0,
  },
  breakdownFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.25)',
  },
  onRoadLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  onRoadTotal: {
    fontSize: 14,
    fontWeight: '900',
    color: '#16A34A',
  },
  saveRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
  },
  saveRowBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
});
