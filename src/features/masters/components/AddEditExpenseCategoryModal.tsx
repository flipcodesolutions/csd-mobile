import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Tag, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../core/theme/ThemeContext';
import { triggerHaptic } from '../../../core/utils/haptics';
import { showErrorToast } from '../../../core/utils/toast';
import { extractApiErrorMessage } from '../../../core/utils/followUpOptions';
import { FieldValidationTip } from '../../../shared';
import {
  CreateExpenseCategoryPayload,
  ExpenseCategory,
  UpdateExpenseCategoryPayload,
} from '../types';

interface AddEditExpenseCategoryModalProps {
  visible: boolean;
  editingItem: ExpenseCategory | null;
  onClose: () => void;
  onSubmit: (
    payload: CreateExpenseCategoryPayload | UpdateExpenseCategoryPayload,
  ) => Promise<void>;
}

export const AddEditExpenseCategoryModal: React.FC<
  AddEditExpenseCategoryModalProps
> = ({ visible, editingItem, onClose, onSubmit }) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false),
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (editingItem) {
      setTitle(editingItem.title || editingItem.name || '');
      setDescription(editingItem.description || '');
      setStatus(
        editingItem.status === 'Inactive' || editingItem.status === 0 ? 0 : 1,
      );
    } else {
      setTitle('');
      setDescription('');
      setStatus(1);
    }
    setTitleError(null);
    setIsSubmitting(false);
  }, [editingItem, visible]);

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError('Please fill in this field.');
      triggerHaptic('notificationWarning');
      return;
    }
    setTitleError(null);

    try {
      setIsSubmitting(true);
      await onSubmit({
        name: trimmedTitle,
        description:
          description.trim() || 'General dealership showroom expense',
        status,
      });
      onClose();
    } catch (err: any) {
      console.log('Error saving expense category:', err);
      showErrorToast(
        'Save Failed',
        extractApiErrorMessage(err, 'Unable to save expense category.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: isDark ? '#101726' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
            ]}
          >
            <View style={styles.headerTitleWrap}>
              <View
                style={[
                  styles.headerIconBox,
                  {
                    backgroundColor: isDark
                      ? 'rgba(88, 99, 42, 0.2)'
                      : '#F5F8EE',
                  },
                ]}
              >
                <Tag size={18} color={colors.primary} strokeWidth={2.4} />
              </View>
              <View>
                <Text
                  style={[
                    styles.titleText,
                    { color: isDark ? '#F8FAFC' : '#0F172A' },
                  ]}
                >
                  {editingItem
                    ? 'Edit Expense Category'
                    : 'Add Expense Category'}
                </Text>
                <Text
                  style={[
                    styles.subtitleText,
                    { color: isDark ? '#94A3B8' : '#64748B' },
                  ]}
                >
                  Defence Autolink • Accounting Master
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X
                size={16}
                color={isDark ? '#CBD5E1' : '#64748B'}
                strokeWidth={2.4}
              />
            </TouchableOpacity>
          </View>

          {/* Form Scroll */}
          <ScrollView
            style={[styles.formScroll, { flexShrink: 1 }]}
            contentContainerStyle={[
              styles.formContent,
              keyboardVisible ? { paddingBottom: 60 } : undefined,
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Title Input */}
            <View style={styles.fieldGroup}>
              <Text
                style={[
                  styles.label,
                  { color: isDark ? '#CBD5E1' : '#334155' },
                ]}
              >
                EXPENSE TITLE <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                    borderColor: titleError
                      ? '#EA580C'
                      : isDark
                      ? '#334155'
                      : '#CBD5E1',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                  },
                ]}
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  if (titleError) setTitleError(null);
                }}
                placeholder="e.g. Office Rent, Electricity Bill ... "
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
              />
              <FieldValidationTip message={titleError} />
            </View>

            {/* 2. Description Textarea */}
            <View style={styles.fieldGroup}>
              <Text
                style={[
                  styles.label,
                  { color: isDark ? '#CBD5E1' : '#334155' },
                ]}
              >
                DESCRIPTION (OPTIONAL)
              </Text>
              <TextInput
                style={[
                  styles.textArea,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                  },
                ]}
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Dealership premises maintenance and utilities charges..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            {/* 3. Status Toggle */}
            <View style={styles.fieldGroup}>
              <Text
                style={[
                  styles.label,
                  { color: isDark ? '#CBD5E1' : '#334155' },
                ]}
              >
                STATUS
              </Text>
              <View style={styles.statusRow}>
                <TouchableOpacity
                  style={[
                    styles.statusOption,
                    status === 1 && styles.statusOptionActive,
                    {
                      backgroundColor:
                        status === 1
                          ? isDark
                            ? 'rgba(22, 163, 74, 0.2)'
                            : '#ECFDF5'
                          : isDark
                          ? '#1E293B'
                          : '#FFFFFF',
                      borderColor:
                        status === 1
                          ? '#10B981'
                          : isDark
                          ? '#334155'
                          : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setStatus(1);
                  }}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: status === 1 ? '#10B981' : '#94A3B8' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusOptionText,
                      {
                        color:
                          status === 1
                            ? '#10B981'
                            : isDark
                            ? '#94A3B8'
                            : '#64748B',
                        fontWeight: status === 1 ? '800' : '600',
                      },
                    ]}
                  >
                    Active
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.statusOption,
                    status === 0 && styles.statusOptionActive,
                    {
                      backgroundColor:
                        status === 0
                          ? isDark
                            ? 'rgba(148, 163, 184, 0.2)'
                            : '#F1F5F9'
                          : isDark
                          ? '#1E293B'
                          : '#FFFFFF',
                      borderColor:
                        status === 0
                          ? '#94A3B8'
                          : isDark
                          ? '#334155'
                          : '#CBD5E1',
                    },
                  ]}
                  onPress={() => {
                    triggerHaptic('selection');
                    setStatus(0);
                  }}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: status === 0 ? '#64748B' : '#94A3B8' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusOptionText,
                      {
                        color:
                          status === 0
                            ? isDark
                              ? '#CBD5E1'
                              : '#475569'
                            : isDark
                            ? '#94A3B8'
                            : '#64748B',
                        fontWeight: status === 0 ? '800' : '600',
                      },
                    ]}
                  >
                    Inactive
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
                backgroundColor: isDark ? '#101726' : '#FFFFFF',
                paddingBottom: keyboardVisible
                  ? 12
                  : Math.max(insets.bottom, 16),
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
            >
              <Text
                style={[
                  styles.cancelBtnText,
                  { color: isDark ? '#CBD5E1' : '#475569' },
                ]}
              >
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: colors.primary },
                isSubmitting && { opacity: 0.7 },
              ]}
              onPress={handleSave}
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={16} color="#FFFFFF" strokeWidth={2.8} />
                  <Text style={styles.saveBtnText}>
                    {editingItem ? 'Update Category' : 'Save Category'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBox: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitleText: {
    fontSize: 11,
    fontWeight: '500',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    maxHeight: 460,
  },
  formContent: {
    padding: 16,
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  required: {
    color: '#EF4444',
  },
  textInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 13.5,
    fontWeight: '600',
  },
  textArea: {
    height: 85,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    fontWeight: '500',
  },
  statusRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statusOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  statusOptionActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusOptionText: {
    fontSize: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: 16,
    borderTopWidth: 1,
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 8,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 8,
    gap: 8,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
