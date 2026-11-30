import { router, useFocusEffect } from 'expo-router';
import { ArrowRight, LogOut, Volume2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { VoiceAssistantBar } from '@/components/ui/VoiceAssistantBar';
import type { AgentInteractionResponse, UIContext } from '@/features/agent/types';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import {
  useVoiceInteraction,
  type VoiceActionOutcome,
} from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const POLL_INTERVAL_MS = 3500;

export default function StudentWelcomeScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setColorScheme } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    isVoiceInputPreferred,
    refreshStatus,
    planAndRecordScreenEntry,
    getAgentDialogueMetadata,
    unlinkSelf,
  } = useStudentSession();

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [unlinkSheetOpen, setUnlinkSheetOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;

  const planEntryRef = useRef(planAndRecordScreenEntry);
  const autoListenRef = useRef<() => void>(() => {});
  const cancelVoiceRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    planEntryRef.current = planAndRecordScreenEntry;
  }, [planAndRecordScreenEntry]);

  useEffect(() => {
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [studentId, tabletStatus]);

  // Planeja orientação contextual sempre que a tela ganha foco (inclusive ao retornar via Voltar)
  useFocusEffect(
    useCallback(() => {
      if (!studentId) return undefined;
      let active = true;

      void planEntryRef.current('welcome').then((plan) => {
        if (!active) return;
        if (!plan.shouldSpeak) {
          autoListenRef.current();
          return;
        }
        void speakPtBr(plan.text, {
          studentId,
          cues: plan.cues,
          onStart: () => {
            if (active) setIsSpeaking(true);
          },
          onHighlightChange: (target) => {
            if (active) setSpotlight(target);
          },
          onDone: () => {
            if (active) {
              setIsSpeaking(false);
              setSpotlight(null);
              autoListenRef.current();
            }
          },
        });
      });

      return () => {
        active = false;
        setIsSpeaking(false);
        setSpotlight(null);
        void cancelVoiceRef.current();
        void stopSpeaking();
      };
    }, [studentId])
  );

  useEffect(() => {
    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [refreshStatus]);

  const replayWelcome = () => {
    if (!student) return;
    const ctaPhrase = student.calibrated ? 'continuar estudos' : 'começar';
    const greeting = `Olá, ${student.preferred_name}! Tudo pronto para começarmos. Toque em ${ctaPhrase} quando quiser.`;
    void speakPtBr(greeting, {
      studentId: student.id,
      cues: [
        { match: `Olá, ${student.preferred_name}`, targetId: 'heading' },
        { match: 'Tudo pronto para começarmos', targetId: 'subtitle' },
        { match: ctaPhrase, targetId: 'cta' },
      ],
      onStart: () => setIsSpeaking(true),
      onHighlightChange: setSpotlight,
      onDone: () => {
        setIsSpeaking(false);
        setSpotlight(null);
      },
    });
  };

  const voice = useVoiceInteraction({
    studentId,
    autoListenEnabled: isVoiceInputPreferred,
    getUiContext: (): UIContext => ({
      current_screen: 'student_welcome',
      available_options: [
        {
          id: 'cta',
          label: student?.calibrated ? 'continuar' : 'começar',
          text: student?.calibrated ? 'Continuar estudos' : 'Começar',
        },
        { id: 'calibration', label: 'ajustes', text: 'Abrir ajustes de tela e voz' },
        { id: 'theme-light', label: 'claro', text: 'Tema claro' },
        { id: 'theme-dark', label: 'escuro', text: 'Tema escuro' },
      ],
      available_actions: [
        'SELECT_OPTION',
        'NAVIGATE',
        'REPEAT_AUDIO',
        'REQUEST_HINT',
        'HIGHLIGHT_ELEMENT',
        'EXIT_ACTIVITY',
        'TOGGLE_MIC',
      ],
      extra: {
        student_name: student?.preferred_name ?? '',
        is_calibrated: Boolean(student?.calibrated),
        dialogue_memory: getAgentDialogueMetadata(),
      },
    }),
    onResponse: (response: AgentInteractionResponse): VoiceActionOutcome => {
      for (const action of response.frontend_actions) {
        if (action.target_id === 'theme-light') {
          setColorScheme('light');
        } else if (action.target_id === 'theme-dark') {
          setColorScheme('dark');
        } else if (action.type === 'EXIT_ACTIVITY') {
          setUnlinkSheetOpen(true);
        } else if (action.type === 'REPEAT_AUDIO') {
          replayWelcome();
          return { skipDefaultSpeech: true };
        } else if (action.type === 'NAVIGATE') {
          const route = String(action.params?.route ?? '');
          if (route === '/student/session' || route === '/student/calibration') {
            setSpotlight('cta');
            return {
              willNavigate: true,
              afterSpeechAction: () => {
                setSpotlight(null);
                router.push(route);
              },
            };
          }
        }
      }
      return {};
    },
  });

  const { cancelListening, scheduleAutoListen } = voice;
  useEffect(() => {
    autoListenRef.current = () => scheduleAutoListen(500);
    cancelVoiceRef.current = cancelListening;
  }, [cancelListening, scheduleAutoListen]);

  if (!student || !tabletStatus) {
    return null;
  }

  const handleReplay = () => {
    replayWelcome();
  };

  const handleContinue = () => {
    void stopSpeaking();
    void voice.cancelListening();
    if (student.calibrated) {
      router.push('/student/session');
    } else {
      router.push('/student/calibration');
    }
  };

  const handleConfirmUnlink = async () => {
    setUnlinking(true);
    try {
      await voice.cancelListening();
      await unlinkSelf();
      setUnlinkSheetOpen(false);
      router.replace('/student');
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <BrandWordmark size="md" />
          <Pressable
            onPress={handleReplay}
            accessibilityRole="button"
            accessibilityLabel="Ouvir a saudação novamente"
            accessibilityState={{ selected: isSpeaking }}
            style={({ pressed }) => [
              styles.iconBtn,
              isSpeaking && styles.iconBtnActive,
              pressed && styles.pressed,
            ]}
          >
            <Volume2
              size={22}
              color={isSpeaking ? colors.accentInk : colors.textPrimary}
            />
          </Pressable>
        </View>

        <View style={styles.center}>
          <View
            style={[
              styles.spotlightWrap,
              spotlight === 'heading' && styles.spotlightTextBox,
            ]}
          >
            <Text
              style={[
                styles.heading,
                spotlight === 'heading' && styles.headingSpotlight,
                {
                  fontFamily: displayFont('bold'),
                  fontSize: scaleFont(40),
                  lineHeight: scaleFont(48),
                },
              ]}
            >
              Olá, {student.preferred_name}.
            </Text>
          </View>

          <View
            style={[
              styles.spotlightWrap,
              spotlight === 'subtitle' && styles.spotlightTextBox,
            ]}
          >
            <Text
              style={[
                styles.subtitle,
                spotlight === 'subtitle' && styles.subtitleSpotlight,
                {
                  fontFamily: bodyFont('regular'),
                  fontSize: scaleFont(20),
                  lineHeight: scaleFont(28),
                },
              ]}
            >
              Tudo pronto para começarmos.
            </Text>
          </View>

          <Button
            label={student.calibrated ? 'Continuar estudos' : 'Começar'}
            onPress={handleContinue}
            variant="primary"
            size="studentPrimary"
            rightIcon={<ArrowRight size={22} color={colors.accentInk} />}
            style={[styles.cta, spotlight === 'cta' && styles.ctaSpotlight]}
          />
        </View>

        <View style={styles.footer}>
          <VoiceAssistantBar
            phase={voice.phase}
            audioLevel={voice.audioLevel}
            durationSeconds={voice.durationSeconds}
            statusText={voice.statusText}
            emphasized={isVoiceInputPreferred}
            onPressMain={() => void voice.toggleListening()}
            onCancel={() => void voice.cancelListening()}
          />

          <Pressable
            onPress={() => setUnlinkSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Sair da conta e encerrar este número"
            style={({ pressed }) => [styles.unlinkLink, pressed && styles.pressed]}
          >
            <LogOut size={16} color={colors.textSecondary} />
            <Text
              style={[
                styles.unlinkText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
              ]}
            >
              Sair da conta
            </Text>
          </Pressable>
        </View>
      </View>

      <BottomSheet
        visible={unlinkSheetOpen}
        title="Sair da sua conta?"
        subtitle="O número atual será encerrado e este tablet ficará livre para o próximo acesso."
        onClose={() => setUnlinkSheetOpen(false)}
      >
        <Button
          label="Sim, desvincular conta"
          variant="amber"
          size="student"
          loading={unlinking}
          onPress={() => void handleConfirmUnlink()}
          fullWidth
        />
        <Button
          label="Continuar na aula"
          variant="surface"
          size="student"
          onPress={() => setUnlinkSheetOpen(false)}
          fullWidth
        />
      </BottomSheet>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    layout: {
      flex: 1,
      justifyContent: 'space-between',
      gap: spacing.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: 56,
    },
    iconBtn: {
      width: touchTargets.student,
      height: touchTargets.student,
      borderRadius: radii.md,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.sm,
    },
    spotlightWrap: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    spotlightTextBox: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    heading: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.8,
    },
    headingSpotlight: {
      color: c.accentCyan,
    },
    subtitle: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      maxWidth: 440,
    },
    subtitleSpotlight: {
      color: c.textPrimary,
    },
    cta: {
      width: '100%',
      maxWidth: 340,
      marginTop: spacing.md,
      borderRadius: radii.lg,
    },
    ctaSpotlight: {
      backgroundColor: c.accentCyanHover,
      borderWidth: 2.5,
      borderColor: c.textPrimary,
      transform: [{ scale: 1.02 }],
    },
    footer: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingBottom: spacing.xs,
    },
    unlinkLink: {
      minHeight: touchTargets.teacher,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    unlinkText: {
      color: c.textSecondary,
    },
    pressed: {
      opacity: 0.82,
    },
  });
