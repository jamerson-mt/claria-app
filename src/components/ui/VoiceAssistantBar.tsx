import { Mic, SendHorizontal, Volume2, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { VoiceInteractionPhase } from '@/features/speech/useVoiceInteraction';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

interface VoiceAssistantBarProps {
  phase: VoiceInteractionPhase;
  audioLevel: number;
  durationSeconds: number;
  statusText: string | null;
  /** Destaca o botão como ação principal quando o aluno escolheu "Falar com a ClarIA". */
  emphasized?: boolean;
  onPressMain: () => void;
  onCancel?: () => void;
}

const WAVE_WEIGHTS = [0.45, 0.8, 1.0, 0.72, 0.42] as const;

function formatSeconds(total: number): string {
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function VoiceAssistantBar({
  phase,
  audioLevel,
  durationSeconds,
  statusText,
  emphasized = false,
  onPressMain,
  onCancel,
}: VoiceAssistantBarProps) {
  const { colors, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isListening = phase === 'listening';
  const isSpeech = phase === 'speech';
  const isCapturing = isListening || isSpeech;
  const isProcessing = phase === 'processing';
  const isSpeaking = phase === 'speaking';
  const isError = phase === 'error';

  const label = isSpeech
    ? 'Ouvindo você...'
    : isListening
      ? 'Escutando... pode falar'
      : isProcessing
        ? 'Entendendo sua fala...'
        : isSpeaking
          ? 'ClarIA falando... toque para responder'
          : isError
            ? 'Tentar falar novamente'
            : 'Falar com a ClarIA';

  const useSolidAccent = isSpeech || (emphasized && phase === 'idle');

  return (
    <View style={styles.wrapper}>
      {statusText ? (
        <Text
          style={[
            styles.statusCaption,
            isError && styles.statusCaptionAmber,
            { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
          ]}
          numberOfLines={2}
          accessibilityLiveRegion="polite"
        >
          {statusText}
        </Text>
      ) : null}

      <View style={styles.row}>
        <Pressable
          onPress={onPressMain}
          disabled={isProcessing}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy: isProcessing, selected: isCapturing }}
          style={({ pressed }) => [
            styles.mainButton,
            useSolidAccent && styles.mainButtonSolid,
            isListening && styles.mainButtonListening,
            isSpeaking && styles.mainButtonSpeaking,
            isError && styles.mainButtonError,
            pressed && !isProcessing && styles.pressed,
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              useSolidAccent && styles.iconCircleSolid,
              isListening && styles.iconCircleListening,
              isSpeaking && styles.iconCircleSpeaking,
              isError && styles.iconCircleError,
            ]}
          >
            {isProcessing ? (
              <ActivityIndicator size="small" color={colors.accentCyan} />
            ) : isSpeech ? (
              <SendHorizontal size={19} color={colors.accentCyan} />
            ) : isSpeaking ? (
              <Volume2 size={20} color={colors.accentInk} />
            ) : (
              <Mic
                size={20}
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
              styles.mainLabel,
              useSolidAccent && styles.mainLabelSolid,
              { fontFamily: bodyFont('bold'), fontSize: scaleFont(16) },
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>

          {isCapturing ? (
            <View style={styles.liveRight}>
              <View style={styles.waveRow} accessible={false}>
                {WAVE_WEIGHTS.map((weight, idx) => {
                  const floor = isSpeech ? 0.28 : 0.14;
                  const boosted = Math.min(1, floor + audioLevel * 0.95 * weight);
                  const barHeight = Math.round(7 + boosted * 18);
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
              <Text
                style={[
                  styles.timerText,
                  !useSolidAccent && styles.timerTextListening,
                  { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                ]}
              >
                {formatSeconds(durationSeconds)}
              </Text>
            </View>
          ) : null}
        </Pressable>

        {isCapturing && onCancel ? (
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Parar de escutar agora"
            style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    wrapper: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
      gap: spacing.xs,
    },
    statusCaption: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      paddingHorizontal: spacing.sm,
      lineHeight: 20,
    },
    statusCaptionAmber: {
      color: c.statusAmberText,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    mainButton: {
      flex: 1,
      minHeight: touchTargets.student,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1.75,
      borderColor: c.accentCyanBorder,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
    },
    mainButtonSolid: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    mainButtonListening: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2,
    },
    mainButtonSpeaking: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    mainButtonError: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
    },
    iconCircle: {
      width: 40,
      height: 40,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyanSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconCircleSolid: {
      backgroundColor: c.accentInk,
    },
    iconCircleListening: {
      backgroundColor: c.accentCyan,
    },
    iconCircleSpeaking: {
      backgroundColor: c.accentCyan,
    },
    iconCircleError: {
      backgroundColor: c.bgSurface,
    },
    mainLabel: {
      flex: 1,
      color: c.textPrimary,
    },
    mainLabelSolid: {
      color: c.accentInk,
    },
    liveRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    waveRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 26,
    },
    waveBar: {
      width: 3,
      borderRadius: radii.pill,
    },
    timerText: {
      color: c.accentInk,
      fontVariant: ['tabular-nums'],
    },
    timerTextListening: {
      color: c.accentCyan,
    },
    cancelBtn: {
      width: touchTargets.student,
      height: touchTargets.student,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.99 }],
    },
  });
