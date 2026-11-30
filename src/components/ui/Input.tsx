import React, { useMemo } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
} from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, type ColorPalette } from '@/theme/tokens';

interface InputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helperTag?: 'Obrigatório' | 'Opcional';
  warningMessage?: string | null;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  helperTag,
  warningMessage,
  secureTextEntry = false,
  autoCapitalize = 'sentences',
  keyboardType = 'default',
  returnKeyType = 'done',
  onSubmitEditing,
}: InputProps) {
  const { colors, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const hasWarning = Boolean(warningMessage);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text
          style={[
            styles.label,
            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
          ]}
        >
          {label}
        </Text>
        {helperTag ? (
          <Text
            style={[
              styles.helperTag,
              helperTag === 'Obrigatório' ? styles.requiredTag : styles.optionalTag,
              { fontFamily: bodyFont('medium'), fontSize: scaleFont(12) },
            ]}
          >
            {helperTag}
          </Text>
        ) : null}
      </View>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        keyboardType={keyboardType}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        accessibilityLabel={label}
        style={[
          styles.input,
          {
            fontFamily: bodyFont('regular'),
            fontSize: scaleFont(16),
          },
          hasWarning && styles.inputWarning,
        ]}
      />

      {hasWarning ? (
        <Text
          accessibilityRole="alert"
          style={[
            styles.warningText,
            { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
          ]}
        >
          {warningMessage}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    field: {
      gap: spacing.xs,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    label: {
      color: c.textPrimary,
    },
    helperTag: {
      letterSpacing: 0.1,
    },
    requiredTag: {
      color: c.accentCyan,
    },
    optionalTag: {
      color: c.textSecondary,
    },
    input: {
      minHeight: 52,
      borderRadius: radii.md,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1,
      borderColor: c.borderMedium,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      color: c.textPrimary,
    },
    inputWarning: {
      borderColor: c.statusAmber,
    },
    warningText: {
      color: c.statusAmberText,
    },
  });
