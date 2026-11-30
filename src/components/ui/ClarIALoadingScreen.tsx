import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useClarIATheme } from '@/theme/ThemeContext';
import { darkColors, radii, spacing, type ColorPalette } from '@/theme/tokens';

interface ClarIALoadingScreenProps {
  message?: string;
  subtitle?: string;
  /** Quando true, não depende de ThemeProvider nem SafeAreaProvider (usado no boot inicial). */
  standalone?: boolean;
}

function LoadingBody({
  colors,
  displayFontFamily,
  bodyFontFamily,
  message,
  subtitle,
  paddingTop,
  paddingBottom,
}: {
  colors: ColorPalette;
  displayFontFamily?: string;
  bodyFontFamily?: string;
  message: string;
  subtitle?: string;
  paddingTop: number;
  paddingBottom: number;
}) {
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [pulse] = useState(() => new Animated.Value(0));
  const [dot1] = useState(() => new Animated.Value(0.3));
  const [dot2] = useState(() => new Animated.Value(0.3));
  const [dot3] = useState(() => new Animated.Value(0.3));

  useEffect(() => {
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0.28,
            duration: 520,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 420 - delay)),
        ])
      );

    const d1 = makeDotLoop(dot1, 0);
    const d2 = makeDotLoop(dot2, 160);
    const d3 = makeDotLoop(dot3, 320);

    haloLoop.start();
    d1.start();
    d2.start();
    d3.start();

    return () => {
      haloLoop.stop();
      d1.stop();
      d2.stop();
      d3.stop();
    };
  }, [dot1, dot2, dot3, pulse]);

  const haloScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.08],
  });
  const haloOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.78],
  });

  return (
    <View
      style={[
        styles.container,
        { paddingTop: paddingTop + spacing.xl, paddingBottom: paddingBottom + spacing.xl },
      ]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.brandMarkWrap}>
        <Animated.View
          style={[
            styles.haloRing,
            {
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />
        <View style={styles.coreOrb}>
          <View style={styles.coreDot} />
        </View>
      </View>

      <Text
        style={[
          styles.wordmark,
          displayFontFamily ? { fontFamily: displayFontFamily } : undefined,
        ]}
      >
        Clar<Text style={styles.wordmarkAccent}>IA</Text>
      </Text>

      <View style={styles.dotsRow} accessible={false}>
        {[dot1, dot2, dot3].map((dotVal, idx) => (
          <Animated.View
            key={idx}
            style={[
              styles.dot,
              {
                opacity: dotVal,
                transform: [
                  {
                    scale: dotVal.interpolate({
                      inputRange: [0.28, 1],
                      outputRange: [0.85, 1.18],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}
      </View>

      <View style={styles.copyWrap}>
        <Text
          style={[
            styles.message,
            bodyFontFamily ? { fontFamily: bodyFontFamily } : undefined,
          ]}
        >
          {message}
        </Text>
        {subtitle ? (
          <Text
            style={[
              styles.subtitle,
              bodyFontFamily ? { fontFamily: bodyFontFamily } : undefined,
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ThemedLoadingScreen({
  message = 'Carregando...',
  subtitle,
}: Omit<ClarIALoadingScreenProps, 'standalone'>) {
  const { colors, displayFont, bodyFont } = useClarIATheme();
  const insets = useSafeAreaInsets();
  return (
    <LoadingBody
      colors={colors}
      displayFontFamily={displayFont('extrabold')}
      bodyFontFamily={bodyFont('medium')}
      message={message}
      subtitle={subtitle}
      paddingTop={insets.top}
      paddingBottom={insets.bottom}
    />
  );
}

export function ClarIALoadingScreen({
  message = 'Preparando a ClarIA...',
  subtitle,
  standalone = false,
}: ClarIALoadingScreenProps) {
  if (standalone) {
    return (
      <LoadingBody
        colors={darkColors}
        message={message}
        subtitle={subtitle}
        paddingTop={0}
        paddingBottom={0}
      />
    );
  }
  return <ThemedLoadingScreen message={message} subtitle={subtitle} />;
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.bgCanvas,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
      gap: spacing.lg,
    },
    brandMarkWrap: {
      width: 84,
      height: 84,
      alignItems: 'center',
      justifyContent: 'center',
    },
    haloRing: {
      position: 'absolute',
      width: 84,
      height: 84,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyanSoft,
      borderWidth: 1.5,
      borderColor: c.accentCyanBorder,
    },
    coreOrb: {
      width: 48,
      height: 48,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 2,
      borderColor: c.accentCyan,
      alignItems: 'center',
      justifyContent: 'center',
    },
    coreDot: {
      width: 14,
      height: 14,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyan,
    },
    wordmark: {
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: -1,
      color: c.textPrimary,
    },
    wordmarkAccent: {
      color: c.accentCyan,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      height: 16,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyan,
    },
    copyWrap: {
      alignItems: 'center',
      gap: spacing.xxs,
      maxWidth: 320,
    },
    message: {
      fontSize: 16,
      fontWeight: '500',
      color: c.textSecondaryCard,
      textAlign: 'center',
      lineHeight: 23,
    },
    subtitle: {
      fontSize: 13,
      color: c.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
  });
