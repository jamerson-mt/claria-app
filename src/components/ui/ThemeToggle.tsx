import { Moon, Sun } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';
import {
  radii,
  spacing,
  touchTargets,
  type ColorPalette,
  type ColorSchemeMode,
} from '@/theme/tokens';

interface ThemeToggleProps {
  size?: 'teacher' | 'student';
  onChange?: (mode: ColorSchemeMode) => void;
}

export function ThemeToggle({ size = 'teacher', onChange }: ThemeToggleProps) {
  const { colorScheme, colors, setColorScheme, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const minHeight = touchTargets[size];

  const handleSelect = (mode: ColorSchemeMode) => {
    if (mode === colorScheme) return;
    setColorScheme(mode);
    onChange?.(mode);
  };

  return (
    <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel="Tema da tela">
      <Pressable
        onPress={() => handleSelect('dark')}
        accessibilityRole="radio"
        accessibilityState={{ checked: colorScheme === 'dark' }}
        accessibilityLabel="Tema escuro"
        style={({ pressed }) => [
          styles.option,
          { minHeight },
          colorScheme === 'dark' && styles.optionActive,
          pressed && styles.pressed,
        ]}
      >
        <Moon
          size={18}
          color={colorScheme === 'dark' ? colors.accentCyan : colors.textSecondaryCard}
        />
        <Text
          style={[
            styles.label,
            colorScheme === 'dark' && styles.labelActive,
            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(15) },
          ]}
        >
          Escuro
        </Text>
      </Pressable>

      <Pressable
        onPress={() => handleSelect('light')}
        accessibilityRole="radio"
        accessibilityState={{ checked: colorScheme === 'light' }}
        accessibilityLabel="Tema claro"
        style={({ pressed }) => [
          styles.option,
          { minHeight },
          colorScheme === 'light' && styles.optionActive,
          pressed && styles.pressed,
        ]}
      >
        <Sun
          size={18}
          color={colorScheme === 'light' ? colors.accentCyan : colors.textSecondaryCard}
        />
        <Text
          style={[
            styles.label,
            colorScheme === 'light' && styles.labelActive,
            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(15) },
          ]}
        >
          Claro
        </Text>
      </Pressable>
    </View>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1,
      borderColor: c.borderMedium,
      gap: 6,
    },
    option: {
      flex: 1,
      borderRadius: radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    optionActive: {
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.accentCyan,
    },
    label: {
      color: c.textSecondaryCard,
    },
    labelActive: {
      color: c.textPrimary,
    },
    pressed: {
      opacity: 0.84,
    },
  });
