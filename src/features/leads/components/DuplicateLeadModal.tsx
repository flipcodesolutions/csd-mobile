import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, X } from 'lucide-react-native';
import { useTheme } from '../../../core/theme/ThemeContext';

export interface DuplicateLeadInfo {
  id?: number;
  name?: string;
  phone?: string;
  model_name?: string;
  brand_name?: string;
  variant_name?: string;
  model_variant?: string;
  assigned_to_name?: string;
  assigned_user_name?: string;
  assigned_user?: { name?: string };
  in_trash?: boolean;
  deleted_at?: string | null;
}

interface DuplicateLeadModalProps {
  visible: boolean;
  duplicateLead: DuplicateLeadInfo | null;
  submittedPhone?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirmCreate: () => void;
}

export const DuplicateLeadModal: React.FC<DuplicateLeadModalProps> = ({
  visible,
  duplicateLead,
  submittedPhone,
  isSubmitting = false,
  onCancel,
  onConfirmCreate,
}) => {
  const { colors, isDark } = useTheme();

  if (!visible || !duplicateLead) return null;

  const isInTrash = Boolean(duplicateLead.in_trash || duplicateLead.deleted_at);

  const assignedName =
    duplicateLead.assigned_to_name ||
    duplicateLead.assigned_user_name ||
    duplicateLead.assigned_user?.name ||
    'Unassigned';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onCancel}
        />

        <View
          style={[
            styles.dialog,
            {
              backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <AlertTriangle size={18} color="#DCE9A2" strokeWidth={2.4} />
              <Text style={styles.headerTitle}>
                {isInTrash ? 'Lead Already Exists in Trash' : 'Lead Already Exists'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onCancel}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              disabled={isSubmitting}
            >
              <X size={18} color="#FFFFFF" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.body}>
            <Text style={[styles.introText, { color: colors.textSecondary }]}>
              This mobile number (
              <Text style={{ fontWeight: '700', color: colors.textPrimary }}>
                {duplicateLead.phone || submittedPhone}
              </Text>
              ){' '}
              {isInTrash
                ? 'is already registered in a deleted lead currently in Trash:'
                : 'is already registered in Leads Pipeline:'}
            </Text>

            <View
              style={[
                styles.detailsCard,
                {
                  backgroundColor: isDark ? '#101726' : '#F8FAFC',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
                  Name :
                </Text>
                <Text style={[styles.detailValueBold, { color: colors.textPrimary }]}>
                  {duplicateLead.name || '-'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
                  Model :
                </Text>
                <Text style={[styles.detailValue, { color: colors.textPrimary }]}>
                  {duplicateLead.model_name || duplicateLead.brand_name || '-'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
                  Variant :
                </Text>
                <Text style={[styles.detailValue, { color: colors.textPrimary }]}>
                  {duplicateLead.variant_name || duplicateLead.model_variant || '-'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
                  Assign To :
                </Text>
                <Text
                  style={[
                    styles.detailValueBold,
                    { color: isDark ? '#DCE9A2' : '#3F4912' },
                  ]}
                >
                  {assignedName}
                </Text>
              </View>
            </View>

            {isInTrash ? (
              <View
                style={[
                  styles.promptBanner,
                  {
                    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
                    borderColor: isDark ? '#EF4444' : '#FCA5A5',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.promptText,
                    { color: isDark ? '#FCA5A5' : '#991B1B' },
                  ]}
                >
                  Please restore this lead or permanently delete it from Trash before adding this number again.
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.promptBanner,
                  {
                    backgroundColor: isDark ? 'rgba(88, 99, 42, 0.2)' : '#F4F8E8',
                    borderColor: isDark ? '#58632A' : '#DCE9A2',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.promptText,
                    { color: isDark ? '#DCE9A2' : '#3F4912' },
                  ]}
                >
                  Do you still want to create this lead?
                </Text>
              </View>
            )}
          </View>

          {/* Footer */}
          <View
            style={[
              styles.footer,
              { borderTopColor: isDark ? '#1E293B' : '#E2E8F0' },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.noBtn,
                {
                  backgroundColor: isDark ? '#162030' : '#F1F5F9',
                  borderColor: isDark ? '#1E293B' : '#CBD5E1',
                },
              ]}
              onPress={onCancel}
              disabled={isSubmitting}
            >
              <Text style={[styles.noBtnText, { color: colors.textPrimary }]}>
                {isInTrash ? 'Close' : 'No'}
              </Text>
            </TouchableOpacity>

            {!isInTrash && (
              <TouchableOpacity
                style={styles.yesBtn}
                onPress={onConfirmCreate}
                disabled={isSubmitting}
                activeOpacity={0.85}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.yesBtnText}>Yes</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: '#131C27',
    borderBottomWidth: 2,
    borderBottomColor: '#58632A',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    padding: 16,
    gap: 12,
  },
  introText: {
    fontSize: 13,
    lineHeight: 18,
  },
  detailsCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  detailLabel: {
    width: 82,
    fontSize: 12.5,
    fontWeight: '600',
  },
  detailValue: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  detailValueBold: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
  },
  promptBanner: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  promptText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  noBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  yesBtn: {
    flex: 1,
    backgroundColor: '#58632A',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yesBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});

