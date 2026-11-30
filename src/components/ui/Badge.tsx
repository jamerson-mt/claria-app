import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, type ColorPalette } from '@/theme/tokens';

type BadgeTone = 'neutral' | 'cyan' | 'emerald' | 'amber';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', dot = false, style }: BadgeProps) {
  const { colors, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const textColor =
    tone === 'emerald'
      ? colors.statusEmeraldText
      : tone === 'amber'
        ? colors.statusAmberText
        : tone === 'cyan'
          ? colors.accentCyan
          : colors.textSecondaryCard;

  const dotColor =
    tone === 'emerald'
      ? colors.statusEmerald
      : tone === 'amber'
        ? colors.statusAmber
        : tone === 'cyan'
          ? colors.accentCyan
          : colors.textSecondary;

  return (
    <View style={[styles.base, styles[tone], style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text
        style={[
          styles.label,
          {
            color: textColor,
            fontFamily: bodyFont('semibold'),
            fontSize: scaleFont(12),
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radii.pill,
      borderWidth: 1,
      alignSelf: 'flex-start',
    },
    neutral: {
      backgroundColor: c.neutralTint,
      borderColor: c.borderSubtle,
    },
    cyan: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyanBorder,
    },
    emerald: {
      backgroundColor: c.statusEmeraldSoft,
      borderColor: c.statusEmeraldBorder,
    },
    amber: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 999,
    },
    label: {
      letterSpacing: 0.1,
    },
  });
