import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { fonts } from '@/theme/tokens';

interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 18,
  md: 22,
  lg: 28,
  xl: 36,
} as const;

export function BrandWordmark({ size = 'md' }: BrandWordmarkProps) {
  const { colors } = useClarIATheme();
  const fontSize = SIZE_MAP[size];
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel="ClarIA">
      <Text style={[styles.base, { fontSize, color: colors.textPrimary }]}>Clar</Text>
      <Text style={[styles.accent, { fontSize, color: colors.accentCyan }]}>IA</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  base: {
    fontFamily: fonts.displayBold,
    letterSpacing: -0.6,
  },
  accent: {
    fontFamily: fonts.displayExtraBold,
    letterSpacing: -0.6,
  },
});
