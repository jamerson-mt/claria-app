import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing } from '@/theme/tokens';

type CardTone = 'default' | 'elevated' | 'cyan' | 'emerald' | 'amber';

interface CardProps {
  children: React.ReactNode;
  tone?: CardTone;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, tone = 'default', padded = true, style }: CardProps) {
  const { surfaceBorder } = useClarIATheme();

  return (
    <View
      style={[
        styles.base,
        { borderColor: surfaceBorder },
        tone === 'elevated' && styles.elevated,
        tone === 'cyan' && styles.cyan,
        tone === 'emerald' && styles.emerald,
        tone === 'amber' && styles.amber,
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.bgSurface,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  padded: {
    padding: spacing.lg,
  },
  elevated: {
    backgroundColor: colors.bgSurfaceElevated,
    borderColor: colors.borderMedium,
  },
  cyan: {
    backgroundColor: colors.bgSurface,
    borderColor: colors.accentCyanBorder,
  },
  emerald: {
    backgroundColor: colors.bgSurface,
    borderColor: colors.statusEmeraldBorder,
  },
  amber: {
    backgroundColor: colors.bgSurface,
    borderColor: colors.statusAmberBorder,
  },
});
