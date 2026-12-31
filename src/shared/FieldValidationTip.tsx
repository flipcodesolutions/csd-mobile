import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../core/theme/ThemeContext';

interface FieldValidationTipProps {
  message?: string | null;
}

/**
 * Compact inline validation hint styled like web browser native validation tooltips.
 */
export const FieldValidationTip: React.FC<FieldValidationTipProps> = ({ message }) => {
  const { isDark } = useTheme();
  if (!message) return null;

  return (
    <View style={styles.wrapper} pointerEvents="none">
      <View
        style={[
          styles.arrow,
          {
            borderBottomColor: isDark ? '#451A03' : '#FFFBEB',
          },
        ]}
      />
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isDark ? '#451A03' : '#FFFBEB',
            borderColor: isDark ? '#B45309' : '#F59E0B',
          },
        ]}
      >
        <View style={styles.iconBox}>
          <Text style={styles.iconText}>!</Text>
        </View>
        <Text
          style={[
            styles.message,
            { color: isDark ? '#FEF3C7' : '#1E293B' },
          ]}
        >
          {message}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginTop: 4,
  },
  arrow: {
    width: 0,
    height: 0,
    marginLeft: 12,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  iconBox: {
    width: 15,
    height: 15,
    borderRadius: 3,
    backgroundColor: '#EA580C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
    lineHeight: 12,
  },
  message: {
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
});

