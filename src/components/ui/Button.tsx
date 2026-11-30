import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

type ButtonVariant = 'primary' | 'surface' | 'ghost' | 'outlineCyan' | 'amber';
type ButtonSize = 'teacher' | 'student' | 'studentPrimary';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'teacher',
  disabled = false,
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  accessibilityLabel,
  accessibilityHint,
  style,
}: ButtonProps) {
  const { colors, scaleFont, bodyFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const minHeight = touchTargets[size];
  const baseFontSize = size === 'studentPrimary' ? 18 : size === 'student' ? 17 : 15;
  const isDisabled = disabled || loading;

  const textColor =
    variant === 'primary'
      ? colors.accentInk
      : variant === 'outlineCyan'
        ? colors.accentCyan
        : variant === 'amber'
          ? colors.statusAmberText
          : variant === 'ghost'
            ? colors.textSecondary
            : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { minHeight },
        styles[variant],
        fullWidth && styles.fullWidth,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
          <Text
            style={[
              styles.label,
              {
                color: textColor,
                fontSize: scaleFont(baseFontSize),
                fontFamily: bodyFont(variant === 'primary' ? 'bold' : 'semibold'),
              },
            ]}
            numberOfLines={2}
          >
            {label}
          </Text>
          {rightIcon ? <View style={styles.iconSlot}>{rightIcon}</View> : null}
        </View>
      )}
    </Pressable>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    base: {
      borderRadius: radii.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
    },
    fullWidth: {
      width: '100%',
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
    },
    iconSlot: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      textAlign: 'center',
      letterSpacing: -0.1,
    },
    primary: {
      backgroundColor: c.accentCyan,
      borderWidth: 1,
      borderColor: c.accentCyan,
    },
    surface: {
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
    },
    ghost: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: 'transparent',
      paddingHorizontal: spacing.sm,
    },
    outlineCyan: {
      backgroundColor: c.accentCyanSoft,
      borderWidth: 1,
      borderColor: c.accentCyanBorder,
    },
    amber: {
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1,
      borderColor: c.statusAmberBorder,
    },
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.99 }],
    },
    disabled: {
      opacity: 0.48,
    },
  });
