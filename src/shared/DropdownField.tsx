import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import { useTheme } from '../core/theme/ThemeContext';
import { colors } from '../core/theme/colors';
import { triggerHaptic } from '../core/utils/haptics';

export interface DropdownOption {
  label: string;
  value: string;
  subtitle?: string;
}

export interface DropdownFieldProps {
  label?: string;
  required?: boolean;
  value: string;
  options: DropdownOption[];
  placeholder?: string;
  modalTitle?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  hasError?: boolean;
  onSelect: (value: string) => void;
  compact?: boolean;
}

export const DropdownField: React.FC<DropdownFieldProps> = ({
  label,
  required = false,
  value,
  options,
  placeholder = 'Select...',
  modalTitle,
  searchable = false,
  searchPlaceholder = 'Search...',
  allowClear = false,
  clearLabel = 'All',
  disabled = false,
  hasError = false,
  onSelect,
  compact = false,
}) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find(opt => String(opt.value) === String(value)),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      opt =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q)),
    );
  }, [options, query, searchable]);

  const bgInput = isDark ? '#131B2E' : '#FFFFFF';
  const bgCard = isDark ? '#1E293B' : '#FFFFFF';
  const bgMain = isDark ? '#0F172A' : '#F8FAFC';
  const borderCol = hasError
    ? '#EA580C'
    : isDark
    ? '#334155'
    : '#CBD5E1';
  const textMain = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';

  const handleOpen = () => {
    if (disabled) return;
    triggerHaptic('selection');
    setQuery('');
    setOpen(true);
  };

  const handlePick = (val: string) => {
    triggerHaptic('selection');
    onSelect(val);
    setOpen(false);
  };

  return (
    <View>
      {!!label && (
        <Text style={[styles.label, { color: isDark ? '#CBD5E1' : '#334155' }]}>
          {label} {required && <Text style={styles.req}>*</Text>}
        </Text>
      )}

      <TouchableOpacity
        activeOpacity={0.75}
        disabled={disabled}
        onPress={handleOpen}
        style={[
          styles.trigger,
          compact && styles.triggerCompact,
          {
            backgroundColor: bgInput,
            borderColor: borderCol,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.triggerText,
            compact && styles.triggerTextCompact,
            { color: selectedOption ? textMain : textMuted },
          ]}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <View style={styles.rightIcons}>
          {allowClear && !!value && !disabled && (
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('selection');
                onSelect('');
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={15} color={textMuted} />
            </TouchableOpacity>
          )}
          <ChevronDown size={16} color={textMuted} />
        </View>
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={styles.backdrop}
            activeOpacity={1}
            onPress={() => setOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: bgCard,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            <View style={[styles.header, { borderBottomColor: borderCol }]}>
              <Text style={[styles.title, { color: textMain }]} numberOfLines={1}>
                {modalTitle || label || 'Select Option'}
              </Text>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={20} color={textMuted} />
              </TouchableOpacity>
            </View>

            {searchable && (
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: bgMain, borderColor: borderCol },
                ]}
              >
                <Search size={16} color={textMuted} />
                <TextInput
                  style={[styles.searchInput, { color: textMain }]}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={searchPlaceholder}
                  placeholderTextColor={textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {query.length > 0 && (
                  <TouchableOpacity onPress={() => setQuery('')}>
                    <X size={16} color={textMuted} />
                  </TouchableOpacity>
                )}
              </View>
            )}

            <FlatList
              data={filteredOptions}
              keyExtractor={(item, idx) => `${item.value}-${idx}`}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListHeaderComponent={
                allowClear ? (
                  <TouchableOpacity
                    style={[styles.row, { borderBottomColor: borderCol }]}
                    onPress={() => handlePick('')}
                  >
                    <Text
                      style={[
                        styles.rowLabel,
                        {
                          color: !value ? colors.primary : textMain,
                          fontWeight: !value ? '700' : '500',
                        },
                      ]}
                    >
                      {clearLabel}
                    </Text>
                    {!value && <Check size={16} color={colors.primary} />}
                  </TouchableOpacity>
                ) : undefined
              }
              renderItem={({ item }) => {
                const isSelected = String(item.value) === String(value);
                return (
                  <TouchableOpacity
                    style={[
                      styles.row,
                      { borderBottomColor: borderCol },
                      isSelected && {
                        backgroundColor: isDark
                          ? 'rgba(59,130,246,0.12)'
                          : '#EFF6FF',
                      },
                    ]}
                    onPress={() => handlePick(item.value)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowLabel,
                          {
                            color: isSelected ? colors.primary : textMain,
                            fontWeight: isSelected ? '700' : '500',
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {!!item.subtitle && (
                        <Text style={[styles.rowSub, { color: textMuted }]}>
                          {item.subtitle}
                        </Text>
                      )}
                    </View>
                    {isSelected && <Check size={16} color={colors.primary} />}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Text style={[styles.emptyText, { color: textMuted }]}>
                    No matching options found
                  </Text>
                </View>
              }
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  req: { color: '#EF4444' },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  triggerCompact: {
    height: 38,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  triggerText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  triggerTextCompact: {
    fontSize: 12.5,
  },
  rightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  backdrop: { flex: 1 },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '75%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: '800', flex: 1, marginRight: 8 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  list: { maxHeight: 380 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  rowLabel: { fontSize: 14 },
  rowSub: { fontSize: 11.5, marginTop: 2 },
  empty: { paddingVertical: 32, alignItems: 'center' },
  emptyText: { fontSize: 13.5, fontWeight: '600' },
});
