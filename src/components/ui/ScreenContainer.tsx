import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useClarIATheme } from '@/theme/ThemeContext';
import { spacing } from '@/theme/tokens';

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  maxWidth?: number;
  centered?: boolean;
  contentStyle?: ViewStyle;
}

export function ScreenContainer({
  children,
  scroll = false,
  maxWidth = 760,
  centered = false,
  contentStyle,
}: ScreenContainerProps) {
  const { colors } = useClarIATheme();
  const innerStyle: ViewStyle[] = [
    styles.inner,
    { maxWidth },
    centered ? styles.centered : undefined,
    contentStyle,
  ].filter(Boolean) as ViewStyle[];

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bgCanvas }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              centered && styles.scrollCentered,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={innerStyle}>{children}</View>
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.nonScrollWrap]}>
            <View style={[styles.flex, ...innerStyle]}>{children}</View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  nonScrollWrap: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  scrollCentered: {
    justifyContent: 'center',
  },
  inner: {
    width: '100%',
  },
  centered: {
    justifyContent: 'center',
  },
});
