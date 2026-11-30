import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, type ColorPalette } from '@/theme/tokens';

type CardTone = 'default' | 'elevated' | 'cyan' | 'emerald' | 'amber';

interface CardProps {
  children: React.ReactNode;
  tone?: CardTone;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, tone = 'default', padded = true, style }: CardProps) {
  const { colors, surfaceBorder } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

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

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    base: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.lg,
      borderWidth: 1,
    },
    padded: {
      padding: spacing.lg,
    },
    elevated: {
      backgroundColor: c.bgSurfaceElevated,
      borderColor: c.borderMedium,
    },
    cyan: {
      backgroundColor: c.bgSurface,
      borderColor: c.accentCyanBorder,
    },
    emerald: {
      backgroundColor: c.bgSurface,
      borderColor: c.statusEmeraldBorder,
    },
    amber: {
      backgroundColor: c.bgSurface,
      borderColor: c.statusAmberBorder,
    },
  });
