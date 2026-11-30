import { Check, Mic, Sparkles, Volume2, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStudentVoice } from '@/features/speech/StudentVoiceContext';
import { isCapturingPhase } from '@/features/speech/useVoiceInteraction';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const WAVE_WEIGHTS = [0.45, 0.82, 1.0, 0.72, 0.42] as const;

export function FloatingVoiceDock() {
  const { voice, isDockVisible, isEmphasized } = useStudentVoice();
  const { colors, bodyFont, scaleFont } = useClarIATheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!isDockVisible) {
    return null;
  }

  const { phase, audioLevel, statusText, transcriptWasCorrected } = voice;
  const isIdle = phase === 'idle';
  const isListening = phase === 'listening';
  const isSpeech = phase === 'speech';
  const isEnding = phase === 'ending';
  const isCapturing = isCapturingPhase(phase);
  const isProcessing = phase === 'processing';
  const isSpeaking = phase === 'speaking';
  const isError = phase === 'error';

  const compactLabel = isSpeech
    ? 'Ouvindo...'
    : isEnding
      ? 'Concluindo...'
      : isListening
        ? 'Escutando...'
        : isProcessing
          ? 'Avaliando...'
          : isSpeaking
            ? 'ClarIA falando'
            : isError
              ? 'Tentar falar'
              : 'Falar com a ClarIA';

  const bottomOffset = Math.max(insets.bottom, 10) + 12;
  const useSolidAccent = isSpeech || isEnding || (isIdle && isEmphasized);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: bottomOffset }]}
    >
      {statusText ? (
        <View
          pointerEvents="none"
          style={[
            styles.captionBubble,
            isError && styles.captionBubbleAmber,
          ]}
        >
          {transcriptWasCorrected ? (
            <Sparkles size={14} color={colors.accentCyan} />
          ) : null}
          <Text
            style={[
              styles.captionText,
              isError && styles.captionTextAmber,
              { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
            ]}
            numberOfLines={2}
            accessibilityLiveRegion="polite"
          >
            {statusText}
          </Text>
        </View>
      ) : null}

      <View pointerEvents="box-none" style={styles.controlsRow}>
        {isCapturing ? (
          <Pressable
            onPress={() => void voice.cancelListening()}
            accessibilityRole="button"
            accessibilityLabel="Parar de escutar"
            style={({ pressed }) => [styles.cancelOrb, pressed && styles.pressed]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        ) : null}

        {isIdle ? (
          <Pressable
            onPress={() => void voice.toggleListening()}
            accessibilityRole="button"
            accessibilityLabel="Falar com a ClarIA por voz"
            style={({ pressed }) => [
              styles.idleOrb,
              isEmphasized && styles.idleOrbEmphasized,
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.idleOrbRing,
                isEmphasized && styles.idleOrbRingEmphasized,
              ]}
            >
              <Mic
                size={26}
                color={isEmphasized ? colors.accentInk : colors.accentCyan}
              />
            </View>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void voice.toggleListening()}
            disabled={isProcessing}
            accessibilityRole="button"
            accessibilityLabel={compactLabel}
            accessibilityState={{ busy: isProcessing, selected: isCapturing }}
            style={({ pressed }) => [
              styles.activePill,
              useSolidAccent && styles.activePillSolid,
              isListening && styles.activePillListening,
              isSpeaking && styles.activePillSpeaking,
              isError && styles.activePillError,
              pressed && !isProcessing && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.pillIconWrap,
                useSolidAccent && styles.pillIconWrapSolid,
                isListening && styles.pillIconWrapListening,
                isSpeaking && styles.pillIconWrapSpeaking,
                isError && styles.pillIconWrapError,
              ]}
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color={colors.accentCyan} />
              ) : isEnding ? (
                <Check size={18} color={colors.accentCyan} />
              ) : isSpeaking ? (
                <Volume2 size={18} color={colors.accentInk} />
              ) : (
                <Mic
                  size={18}
                  color={
                    useSolidAccent
                      ? colors.accentCyan
                      : isListening
                        ? colors.accentInk
                        : isError
                          ? colors.statusAmberText
                          : colors.accentCyan
                  }
                />
              )}
            </View>

            <Text
              style={[
                styles.pillLabel,
                useSolidAccent && styles.pillLabelSolid,
                { fontFamily: bodyFont('bold'), fontSize: scaleFont(15) },
              ]}
              numberOfLines={1}
            >
              {compactLabel}
            </Text>

            {isCapturing ? (
              <View style={styles.waveRow} accessible={false}>
                {WAVE_WEIGHTS.map((weight, idx) => {
                  const floor = isSpeech ? 0.3 : isEnding ? 0.16 : 0.12;
                  const boosted = Math.min(1, floor + audioLevel * 0.95 * weight);
                  const barHeight = Math.round(6 + boosted * 16);
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.waveBar,
                        {
                          height: barHeight,
                          backgroundColor: useSolidAccent
                            ? colors.accentInk
                            : colors.accentCyan,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            ) : null}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const floatingShadow = Platform.select({
  ios: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
  },
  android: {
    elevation: 8,
  },
  default: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
  },
});

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      right: spacing.lg,
      left: spacing.lg,
      alignItems: 'flex-end',
      gap: spacing.xs,
      zIndex: 40,
    },
    captionBubble: {
      maxWidth: 310,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1.25,
      borderColor: c.borderMedium,
      ...floatingShadow,
    },
    captionBubbleAmber: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
    },
    captionText: {
      flexShrink: 1,
      color: c.textPrimary,
      lineHeight: 19,
    },
    captionTextAmber: {
      color: c.statusAmberText,
    },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    idleOrb: {
      width: touchTargets.studentPrimary,
      height: touchTargets.studentPrimary,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 2,
      borderColor: c.accentCyan,
      alignItems: 'center',
      justifyContent: 'center',
      ...floatingShadow,
    },
    idleOrbEmphasized: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    idleOrbRing: {
      width: 52,
      height: 52,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyanSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    idleOrbRingEmphasized: {
      backgroundColor: 'transparent',
    },
    activePill: {
      minHeight: touchTargets.student,
      maxWidth: 280,
      paddingLeft: spacing.xs + 2,
      paddingRight: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 2,
      borderColor: c.accentCyanBorder,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      ...floatingShadow,
    },
    activePillSolid: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    activePillListening: {
      backgroundColor: c.bgSurfaceElevated,
      borderColor: c.accentCyan,
    },
    activePillSpeaking: {
      backgroundColor: c.bgSurfaceElevated,
      borderColor: c.accentCyan,
    },
    activePillError: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
    },
    pillIconWrap: {
      width: 38,
      height: 38,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyanSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillIconWrapSolid: {
      backgroundColor: c.accentInk,
    },
    pillIconWrapListening: {
      backgroundColor: c.accentCyan,
    },
    pillIconWrapSpeaking: {
      backgroundColor: c.accentCyan,
    },
    pillIconWrapError: {
      backgroundColor: c.bgSurface,
    },
    pillLabel: {
      color: c.textPrimary,
      flexShrink: 1,
    },
    pillLabelSolid: {
      color: c.accentInk,
    },
    waveRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 22,
    },
    waveBar: {
      width: 3,
      borderRadius: radii.pill,
    },
    cancelOrb: {
      width: 48,
      height: 48,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
      ...floatingShadow,
    },
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.97 }],
    },
  });
