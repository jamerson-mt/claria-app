import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, BookOpen, LogOut, Sparkles, Volume2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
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
import { CALIBRATION_LABELS, resolveStudentAudience } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const POLL_INTERVAL_MS = 4000;

type ModuleKey = 'experiencia' | 'leitura';

export default function StudentSessionScreen() {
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

  const replaySessionOverview = useCallback(() => {
    if (!student) return;
    const text = `Sessão pronta, ${student.preferred_name}. Você pode escolher Alfabeto e Palavras para letras, imagens e soletração, Leitura e Compreensão para textos, ou tocar em Ajustes.`;
    void speakPtBr(text, {
      studentId: student.id,
      cues: [
        { match: `Sessão pronta, ${student.preferred_name}`, targetId: 'heading' },
        { match: 'Alfabeto e Palavras', targetId: 'experiencia' },
        { match: 'Leitura e Compreensão', targetId: 'leitura' },
        { match: 'Ajustes', targetId: 'adjust' },
      ],
      onHighlightChange: setSpotlight,
      onDone: () => setSpotlight(null),
    });
  }, [student]);

  const buildVoiceRegistration = useCallback(
    () => ({
      screenKey: 'session',
      getUiContext: (): UIContext => ({
        current_screen: 'student_session',
        available_options: [
          {
            id: 'experiencia',
            label: 'alfabeto',
            text: 'Alfabeto e Palavras: vogais, letras A–Z com imagens e soletração',
          },
          {
            id: 'leitura',
            label: 'leitura',
            text: 'Leitura e Compreensão de textos do cotidiano',
          },
          { id: 'adjust', label: 'ajustes', text: 'Abrir ajustes de tela e voz' },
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

        // Execução autônoma multi-telas: avança para Ajustes, altera a opção visualmente,
        // aplica no perfil e retorna automaticamente para Estudos (ou rota solicitada)
        if (hasOptionCommands) {
          const returnRoute: '/student/session' | '/student/welcome' =
            navRoute === '/student/welcome' ? '/student/welcome' : '/student/session';
          enqueueCalibrationMacro({
            commands: prefCommands,
            returnRoute,
            autoApply: true,
          });
          setSpotlight('adjust');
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
          if (action.target_id === 'experiencia') {
            setSpotlight('experiencia');
            return {
              willNavigate: true,
              afterSpeechAction: () => {
                setSpotlight(null);
                router.push('/student/alphabet');
              },
            };
          }
          if (action.target_id === 'leitura') {
            setSpotlight('leitura');
            return {
              willNavigate: true,
              afterSpeechAction: () => {
                setSpotlight(null);
                router.push('/student/reading');
              },
            };
          }
          if (action.type === 'EXIT_ACTIVITY') {
            setUnlinkSheetOpen(true);
          } else if (action.type === 'REPEAT_AUDIO') {
            replaySessionOverview();
            return { skipDefaultSpeech: true };
          } else if (action.type === 'NAVIGATE') {
            if (navRoute === '/student/alphabet') {
              setSpotlight('experiencia');
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  setSpotlight(null);
                  router.push('/student/alphabet');
                },
              };
            }
            if (navRoute === '/student/reading') {
              setSpotlight('leitura');
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  setSpotlight(null);
                  router.push('/student/reading');
                },
              };
            }
            if (navRoute === '/student/calibration') {
              setSpotlight('adjust');
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  setSpotlight(null);
                  router.push('/student/calibration');
                },
              };
            }
            if (navRoute === '/student/welcome' || navRoute === 'back') {
              return {
                willNavigate: true,
                afterSpeechAction: () => router.replace('/student/welcome'),
              };
            }
          }
        }
        return {};
      },
    }),
    [enqueueCalibrationMacro, getAgentDialogueMetadata, replaySessionOverview, setColorScheme, student]
  );

  const registrationBuilderRef = useRef(buildVoiceRegistration);
  useEffect(() => {
    registrationBuilderRef.current = buildVoiceRegistration;
    updateScreenRegistration(buildVoiceRegistration());
  }, [buildVoiceRegistration, updateScreenRegistration]);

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

      void planEntryRef.current('session').then((plan) => {
        if (!active || unlinkingRef.current) return;
        if (!plan.shouldSpeak) {
          scheduleAutoListen(500);
          return;
        }
        void speakPtBr(plan.text, {
          studentId,
          cues: plan.cues,
          onHighlightChange: (target) => {
            if (active) setSpotlight(target);
          },
          onDone: () => {
            if (active) {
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

  const activeLabels =
    student.preferences.length > 0
      ? student.preferences.map((key) => CALIBRATION_LABELS[key] ?? key)
      : ['Modo padrão'];

  const handleModulePress = (key: ModuleKey) => {
    void cancelListening();
    void stopSpeaking();
    if (key === 'experiencia') {
      router.push('/student/alphabet');
      return;
    }
    router.push('/student/reading');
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
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void cancelListening();
              void stopSpeaking();
              router.replace('/student/welcome');
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela inicial do aluno"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Voltar</Text>
          </Pressable>

          <BrandWordmark size="sm" />

          <Pressable
            onPress={() => {
              void cancelListening();
              void stopSpeaking();
              router.push('/student/calibration');
            }}
            accessibilityRole="button"
            accessibilityLabel="Ajustar preferências de acessibilidade e tema"
            style={({ pressed }) => [
              styles.adjustBtn,
              spotlight === 'adjust' && styles.adjustBtnSpotlight,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.adjustText,
                spotlight === 'adjust' && styles.adjustTextSpotlight,
                { fontFamily: bodyFont('semibold') },
              ]}
            >
              Ajustes
            </Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View
            style={[
              styles.headingWrap,
              spotlight === 'heading' && styles.headingWrapSpotlight,
            ]}
          >
            <Text
              style={[
                styles.heading,
                spotlight === 'heading' && styles.headingSpotlight,
                {
                  fontFamily: displayFont('bold'),
                  fontSize: scaleFont(34),
                  lineHeight: scaleFont(42),
                },
              ]}
            >
              Sessão pronta, {student.preferred_name}.
            </Text>
          </View>

          <View style={styles.pillsRow}>
            {activeLabels.map((label) => (
              <Badge key={label} label={label} tone="cyan" />
            ))}
          </View>
        </View>

        <View style={styles.modulesGrid}>
          <Pressable
            onPress={() => handleModulePress('experiencia')}
            accessibilityRole="button"
            accessibilityState={{ selected: spotlight === 'experiencia' }}
            accessibilityLabel="Alfabeto e Palavras: vogais, letras com imagens e soletração guiada por voz"
            style={({ pressed }) => [
              styles.moduleCard,
              styles.moduleCardPrimary,
              spotlight === 'experiencia' && styles.moduleCardSpeaking,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.moduleIcon, styles.moduleIconPrimary]}>
              <Sparkles size={24} color={colors.accentInk} />
            </View>
            <View style={styles.moduleCopy}>
              <Text
                style={[
                  styles.moduleTitle,
                  { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                ]}
              >
                Alfabeto e Palavras
              </Text>
              <Text
                style={[
                  styles.moduleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Vogais, letras A–Z com imagens e soletração guiada por voz.
              </Text>
            </View>
            <View
              style={[
                styles.speakIndicator,
                spotlight === 'experiencia' && styles.speakIndicatorActive,
              ]}
            >
              <Volume2
                size={18}
                color={
                  spotlight === 'experiencia' ? colors.accentInk : colors.textSecondaryCard
                }
              />
            </View>
          </Pressable>

          <Pressable
            onPress={() => handleModulePress('leitura')}
            accessibilityRole="button"
            accessibilityState={{ selected: spotlight === 'leitura' }}
            accessibilityLabel="Leitura e Compreensão: textos do cotidiano com áudio guiado"
            style={({ pressed }) => [
              styles.moduleCard,
              spotlight === 'leitura' && styles.moduleCardSpeaking,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.moduleIcon}>
              <BookOpen size={24} color={colors.accentCyan} />
            </View>
            <View style={styles.moduleCopy}>
              <Text
                style={[
                  styles.moduleTitle,
                  { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                ]}
              >
                Leitura e Compreensão
              </Text>
              <Text
                style={[
                  styles.moduleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Textos do cotidiano com leitura sincronizada e modo foco.
              </Text>
            </View>
            <View
              style={[
                styles.speakIndicator,
                spotlight === 'leitura' && styles.speakIndicatorActive,
              ]}
            >
              <Volume2
                size={18}
                color={spotlight === 'leitura' ? colors.accentInk : colors.textSecondaryCard}
              />
            </View>
          </Pressable>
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
      gap: spacing.xl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: touchTargets.student,
    },
    backBtn: {
      minHeight: touchTargets.student,
      paddingHorizontal: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backText: {
      color: c.textSecondaryCard,
      fontSize: 15,
    },
    adjustBtn: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    adjustBtnSpotlight: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
      transform: [{ scale: 1.04 }],
    },
    adjustText: {
      color: c.textPrimary,
      fontSize: 14,
    },
    adjustTextSpotlight: {
      color: c.accentInk,
    },
    hero: {
      alignItems: 'center',
      gap: spacing.md,
      paddingTop: spacing.xs,
    },
    headingWrap: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    headingWrapSpotlight: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    heading: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.6,
    },
    headingSpotlight: {
      color: c.accentCyan,
    },
    pillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    modulesGrid: {
      gap: spacing.md,
    },
    moduleCard: {
      minHeight: 108,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
    },
    moduleCardPrimary: {
      borderColor: c.accentCyanBorder,
    },
    moduleCardSpeaking: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2.5,
      transform: [{ scale: 1.015 }],
    },
    moduleIcon: {
      width: 56,
      height: 56,
      borderRadius: radii.lg,
      backgroundColor: c.accentCyanSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moduleIconPrimary: {
      backgroundColor: c.accentCyan,
    },
    moduleCopy: {
      flex: 1,
      gap: 4,
    },
    moduleTitle: {
      color: c.textPrimary,
    },
    moduleDesc: {
      color: c.textSecondaryCard,
      lineHeight: 20,
    },
    speakIndicator: {
      width: 40,
      height: 40,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speakIndicatorActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    footer: {
      alignItems: 'flex-start',
      paddingTop: spacing.md,
      paddingBottom: 92,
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
      opacity: 0.85,
    },
  });
