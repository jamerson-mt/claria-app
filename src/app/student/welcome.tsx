import { router, useFocusEffect } from 'expo-router';
import { ArrowRight, LogOut, Volume2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import type { AgentInteractionResponse, UIContext } from '@/features/agent/types';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import {
  extractCalibrationCommands,
  useStudentVoice,
} from '@/features/speech/StudentVoiceContext';
import type { VoiceActionOutcome } from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { resolveStudentAudience } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const POLL_INTERVAL_MS = 3500;

export default function StudentWelcomeScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setColorScheme } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    isRestoringSession,
    isDisconnecting,
    refreshStatus,
    planAndRecordScreenEntry,
    getAgentDialogueMetadata,
    unlinkSelf,
  } = useStudentSession();
  const {
    registerScreen,
    updateScreenRegistration,
    enqueueCalibrationMacro,
    scheduleAutoListen,
    cancelListening,
  } = useStudentVoice();

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [unlinkSheetOpen, setUnlinkSheetOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const unlinkingRef = useRef(false);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;

  const planEntryRef = useRef(planAndRecordScreenEntry);
  useEffect(() => {
    planEntryRef.current = planAndRecordScreenEntry;
  }, [planAndRecordScreenEntry]);

  useEffect(() => {
    if (isRestoringSession || isDisconnecting || unlinkingRef.current || !isFocused) return;
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void cancelListening();
      void stopSpeaking();
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/student');
    }
  }, [cancelListening, isDisconnecting, isFocused, isRestoringSession, studentId, tabletStatus]);

  const replayWelcome = useCallback(() => {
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
  }, [student]);

  const buildVoiceRegistration = useCallback(
    () => ({
      screenKey: 'welcome',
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
          'SET_PREFERENCE',
          'REPEAT_AUDIO',
          'REQUEST_HINT',
          'HIGHLIGHT_ELEMENT',
          'EXIT_ACTIVITY',
          'TOGGLE_MIC',
        ],
        extra: {
          student_name: student?.preferred_name ?? '',
          audience_profile: resolveStudentAudience(student?.age_group),
          age_group: student?.age_group ?? '',
          difficulties: student?.difficulties ?? [],
          is_calibrated: Boolean(student?.calibrated),
          active_preferences: student?.preferences ?? [],
          dialogue_memory: getAgentDialogueMetadata(),
        },
      }),
      onResponse: (response: AgentInteractionResponse): VoiceActionOutcome => {
        const prefCommands = extractCalibrationCommands(response.frontend_actions);
        const hasOptionCommands = prefCommands.some((cmd) => cmd.kind === 'option');
        const navAction = response.frontend_actions.find((a) => a.type === 'NAVIGATE');
        const navRoute = String(navAction?.params?.route ?? '');

        // Se o aluno pediu para ativar/desativar ouvir, ler-maior ou falar estando no início,
        // a ClarIA avança até Ajustes, executa visualmente, aplica e retorna automaticamente!
        if (hasOptionCommands) {
          const returnRoute: '/student/session' | '/student/welcome' =
            navRoute === '/student/session' ? '/student/session' : '/student/welcome';
          enqueueCalibrationMacro({
            commands: prefCommands,
            returnRoute,
            autoApply: true,
          });
          setSpotlight('cta');
          return {
            willNavigate: true,
            afterSpeechAction: () => {
              setSpotlight(null);
              router.push('/student/calibration');
            },
          };
        }

        for (const cmd of prefCommands) {
          if (cmd.kind === 'theme') {
            setColorScheme(cmd.mode);
          }
        }

        for (const action of response.frontend_actions) {
          if (action.type === 'EXIT_ACTIVITY') {
            setUnlinkSheetOpen(true);
          } else if (action.type === 'REPEAT_AUDIO') {
            replayWelcome();
            return { skipDefaultSpeech: true };
          } else if (action.type === 'NAVIGATE') {
            if (navRoute === '/student/session' || navRoute === '/student/calibration') {
              setSpotlight('cta');
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  setSpotlight(null);
                  router.push(navRoute);
                },
              };
            }
          }
        }
        return {};
      },
    }),
    [enqueueCalibrationMacro, getAgentDialogueMetadata, replayWelcome, setColorScheme, student]
  );

  const registrationBuilderRef = useRef(buildVoiceRegistration);
  useEffect(() => {
    registrationBuilderRef.current = buildVoiceRegistration;
    updateScreenRegistration(buildVoiceRegistration());
  }, [buildVoiceRegistration, updateScreenRegistration]);

  // Registra no fone flutuante global e planeja orientação contextual ao focar a tela
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      if (!studentId || unlinkingRef.current) {
        return () => {
          setIsFocused(false);
        };
      }
      let active = true;
      const unregister = registerScreen(registrationBuilderRef.current());

      const pollIntervalId = setInterval(() => {
        if (!unlinkingRef.current) {
          void refreshStatus();
        }
      }, POLL_INTERVAL_MS);

      void planEntryRef.current('welcome').then((plan) => {
        if (!active || unlinkingRef.current) return;
        if (!plan.shouldSpeak) {
          scheduleAutoListen(500);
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
              scheduleAutoListen(500);
            }
          },
        });
      });

      return () => {
        active = false;
        setIsFocused(false);
        clearInterval(pollIntervalId);
        setIsSpeaking(false);
        setSpotlight(null);
        unregister();
        void stopSpeaking();
      };
    }, [refreshStatus, registerScreen, scheduleAutoListen, studentId])
  );

  if (isRestoringSession) {
    return <ClarIALoadingScreen message="Retomando sua aula..." />;
  }

  if (unlinking || isDisconnecting || !student || !tabletStatus) {
    return <ClarIALoadingScreen message="Encerrando sua sessão..." />;
  }

  const handleContinue = () => {
    void stopSpeaking();
    void cancelListening();
    if (student.calibrated) {
      router.push('/student/session');
    } else {
      router.push('/student/calibration');
    }
  };

  const handleConfirmUnlink = async () => {
    if (unlinkingRef.current) return;
    unlinkingRef.current = true;
    setUnlinking(true);
    setUnlinkSheetOpen(false);
    // Aguarda o fechamento nativo do Modal no Android antes de desmontar a tela
    await new Promise((resolve) => setTimeout(resolve, 140));
    await cancelListening();
    await unlinkSelf();
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace('/student');
  };

  return (
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <BrandWordmark size="md" />
          <Pressable
            onPress={replayWelcome}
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

        {/* Alinhado à esquerda com respiro inferior para nunca colidir com o fone flutuante */}
        <View style={styles.footer}>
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
      alignItems: 'flex-start',
      paddingBottom: spacing.xs,
      paddingRight: 84,
    },
    unlinkLink: {
      minHeight: touchTargets.teacher,
      paddingHorizontal: spacing.sm,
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
