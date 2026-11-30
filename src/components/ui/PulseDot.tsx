import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useClarIATheme } from '@/theme/ThemeContext';

interface PulseDotProps {
  tone?: 'amber' | 'emerald' | 'cyan';
  size?: number;
}

export function PulseDot({ tone = 'amber', size = 10 }: PulseDotProps) {
  const { colors } = useClarIATheme();
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 950,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 950,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const fill =
    tone === 'emerald'
      ? colors.statusEmerald
      : tone === 'cyan'
        ? colors.accentCyan
        : colors.statusAmber;

  return (
    <View style={[styles.wrap, { width: size + 8, height: size + 8 }]}>
      <Animated.View
        style={[
          styles.halo,
          {
            width: size + 8,
            height: size + 8,
            borderRadius: (size + 8) / 2,
            backgroundColor: fill,
            opacity: Animated.multiply(opacity, 0.25),
          },
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fill,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
  },
});
