import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Check, Mic, Type, Volume2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { accessApi } from '@/features/access/api';
import { agentApi } from '@/features/agent/api';
import type {
  AgentInteractionResponse,
  InteractionMode,
  LiteracyLevel,
  UIContext,
} from '@/features/agent/types';
import { playAgentSpeech, speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import {
  extractCalibrationCommands,
  useStudentVoice,
} from '@/features/speech/StudentVoiceContext';
import type { VoiceActionOutcome } from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import {
  CALIBRATION_OPTIONS,
  resolveStudentAudience,
  type CalibrationOptionKey,
} from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import {
  radii,
  spacing,
  touchTargets,
  type ColorPalette,
  type ColorSchemeMode,
} from '@/theme/tokens';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSelectedSet(
  prefs?: string[] | null,
  calibrated?: boolean
): Set<CalibrationOptionKey> {
  const initial = new Set<CalibrationOptionKey>();
  if (prefs) {
    for (const pref of prefs) {
      if (pref === 'ouvir' || pref === 'ler-maior' || pref === 'falar') {
        initial.add(pref);
      }
    }
  }
  // No primeiro acesso (antes de calibrar), "Ouvir a ClarIA" já vem marcado como ativo
  if (calibrated === false) {
    initial.add('ouvir');
  }
  return initial;
}

export default function StudentCalibrationScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setAdaptive, setColorScheme } =
    useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    isRestoringSession,
    isDisconnecting,
    isVoiceCompanionActive,
    applyStudentUpdate,
    planAndRecordScreenEntry,
    markDialogueFacts,
    getAgentDialogueMetadata,
  } = useStudentSession();
  const {
    registerScreen,
    updateScreenRegistration,
    consumeCalibrationMacro,
    scheduleAutoListen,
    cancelListening,
  } = useStudentVoice();

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;

  const [selected, setSelected] = useState<Set<CalibrationOptionKey>>(() =>
    buildSelectedSet(student?.preferences, student?.calibrated)
  );
  const [ouvirTouched, setOuvirTouched] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const handoffSpeechToSessionRef = useRef(false);
  const hasStudent = Boolean(student);

  const planEntryRef = useRef(planAndRecordScreenEntry);
  useEffect(() => {
    planEntryRef.current = planAndRecordScreenEntry;
  }, [planAndRecordScreenEntry]);

  useEffect(() => {
    if (isRestoringSession || isDisconnecting || !isFocused) return;
    if (!hasStudent) {
      void cancelListening();
      void stopSpeaking();
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/student');
    }
  }, [cancelListening, hasStudent, isDisconnecting, isFocused, isRestoringSession]);

  const applyAdaptivePreview = useCallback(
    (nextSet: Set<CalibrationOptionKey>) => {
      setAdaptive({
        fontScale: nextSet.has('ler-maior') ? 1.22 : 1,
        useHyperlegible: nextSet.has('ler-maior'),
        highContrast: nextSet.has('ler-maior'),
      });
    },
    [setAdaptive]
  );

  const setOptionExplicit = useCallback(
    (optionKey: CalibrationOptionKey, enabled: boolean) => {
      if (optionKey === 'ouvir') {
        setOuvirTouched(true);
      }
      setSelected((prev) => {
        const next = new Set(prev);
        if (enabled) {
          next.add(optionKey);
        } else {
          next.delete(optionKey);
        }
        applyAdaptivePreview(next);
        if (optionKey === 'ouvir' && !enabled) {
          void stopSpeaking();
        }
        return next;
      });
    },
    [applyAdaptivePreview]
  );

  const applyToggleOption = useCallback(
    (optionKey: CalibrationOptionKey, voiceFeedback?: string) => {
      if (optionKey === 'ouvir') {
        setOuvirTouched(true);
      }
      setSelected((prev) => {
        const next = new Set(prev);
        const willSelect = !next.has(optionKey);
        if (willSelect) {
          next.add(optionKey);
        } else {
          next.delete(optionKey);
        }

        applyAdaptivePreview(next);

        const canSpeakNow = next.has('ouvir');
        if (optionKey === 'ouvir' && !willSelect) {
          void stopSpeaking();
          setSpotlight(null);
        } else if (voiceFeedback && student && canSpeakNow) {
          if (willSelect) {
            void speakPtBr(voiceFeedback, {
              studentId: student.id,
              onLoading: () => setSpotlight(optionKey),
              onStart: () => setSpotlight(optionKey),
              onDone: () => setSpotlight((curr) => (curr === optionKey ? null : curr)),
            });
          } else {
            void stopSpeaking();
            setSpotlight((curr) => (curr === optionKey ? null : curr));
          }
        }
        return next;
      });
    },
    [applyAdaptivePreview, student]
  );

  const replayCalibrationGuide = useCallback(() => {
    if (!student || !selected.has('ouvir')) return;
    const text =
      'Aqui nos ajustes você pode escolher Ouvir a ClarIA, Ler maior, ou Falar com a ClarIA. Também pode trocar a aparência da tela entre claro e escuro, e tocar em Aplicar e continuar.';
    void speakPtBr(text, {
      studentId: student.id,
      cues: [
        { match: 'Ouvir a ClarIA', targetId: 'ouvir' },
        { match: 'Ler maior', targetId: 'ler-maior' },
        { match: 'Falar com a ClarIA', targetId: 'falar' },
        { match: 'aparência da tela', targetId: 'theme' },
        { match: 'Aplicar e continuar', targetId: 'finish' },
      ],
      onHighlightChange: setSpotlight,
      onDone: () => setSpotlight(null),
    });
  }, [selected, student]);

  const saveAndFinish = useCallback(
    async (
      explicitPrefs?: CalibrationOptionKey[],
      destinationRoute:
        | '/student/session'
        | '/student/welcome'
        | '/student/alphabet'
        | '/student/reading' = '/student/session'
    ) => {
      if (!student) return;
      setSubmitting(true);
      setSpotlight(null);
      await cancelListening();
      await stopSpeaking();

      const finalPrefs = explicitPrefs ?? Array.from(selected);
      const wantsHearing = finalPrefs.includes('ouvir');
      const wantsSpeakingInput = finalPrefs.includes('falar');
      const wantsLargeText = finalPrefs.includes('ler-maior');

      const isNonLiterate = student.difficulties.some((d) =>
        d.toLowerCase().includes('não alfabetiz')
      );

      const literacyLevel: LiteracyLevel = isNonLiterate ? 'iniciante' : 'intermediario';
      const preferredModality: InteractionMode = wantsSpeakingInput
        ? 'voz_primeiro'
        : wantsHearing
          ? 'hibrido'
          : 'tradicional';

      try {
        const updatedStudent = await accessApi.syncStudentCalibration(
          student.id,
          finalPrefs,
          true
        );

        let agentResponse = null;
        try {
          agentResponse = await agentApi.calibrate({
            student_id: student.id,
            literacy_level: literacyLevel,
            preferred_modality: preferredModality,
            font_scale: wantsLargeText ? 1.25 : 1.0,
            high_contrast: wantsLargeText,
            auto_read_aloud: wantsHearing,
            include_audio: wantsHearing,
            inline_audio_base64: false,
            metadata: {
              preferred_name: student.preferred_name,
              audience_profile: resolveStudentAudience(student.age_group),
              age_group: student.age_group,
              difficulties: student.difficulties,
              calibration_preferences: finalPrefs,
              dialogue_memory: getAgentDialogueMetadata(),
            },
          });
        } catch {
          // Módulo operacional escolar segue normalmente mesmo se IA estiver indisponível
        }

        applyStudentUpdate(updatedStudent, agentResponse?.ui_adaptations ?? null);

        // Só reproduz confirmação falada se "Ouvir a ClarIA" estiver ATIVO
        if (wantsHearing) {
          const spokenWelcome = agentResponse?.speech?.should_speak
            ? agentResponse.speech.text
            : destinationRoute === '/student/welcome'
              ? `Ajustes aplicados, ${student.preferred_name}. Voltando ao início.`
              : destinationRoute === '/student/alphabet'
                ? `Ajustes aplicados, ${student.preferred_name}. Voltando para Alfabeto e Palavras.`
                : destinationRoute === '/student/reading'
                  ? `Ajustes aplicados, ${student.preferred_name}. Voltando para Leitura e Compreensão.`
                  : `Preferências aplicadas, ${student.preferred_name}. Escolha Alfabeto e Palavras ou Leitura e Compreensão para começar.`;

          if (spokenWelcome) {
            markDialogueFacts(
              destinationRoute === '/student/welcome'
                ? 'welcome'
                : destinationRoute === '/student/alphabet'
                  ? 'alphabet'
                  : destinationRoute === '/student/reading'
                    ? 'reading'
                    : 'session',
              ['explained_session_modules'],
              spokenWelcome
            );
            handoffSpeechToSessionRef.current = true;
            if (agentResponse?.speech?.should_speak) {
              void playAgentSpeech(agentResponse.speech);
            } else {
              void speakPtBr(spokenWelcome, { studentId: student.id });
            }
          }
        } else {
          await stopSpeaking();
        }

        router.replace(destinationRoute);
      } catch {
        applyStudentUpdate({ ...student, calibrated: true, preferences: finalPrefs }, null);
        router.replace(destinationRoute);
      } finally {
        setSubmitting(false);
      }
    },
    [
      applyStudentUpdate,
      cancelListening,
      getAgentDialogueMetadata,
      markDialogueFacts,
      selected,
      student,
    ]
  );

  const saveAndFinishRef = useRef(saveAndFinish);
  useEffect(() => {
    saveAndFinishRef.current = saveAndFinish;
  }, [saveAndFinish]);

  const studentPrefsRef = useRef(student?.preferences ?? []);
  useEffect(() => {
    studentPrefsRef.current = student?.preferences ?? [];
  }, [student?.preferences]);

  const canHearInCalibration =
    student?.calibrated || ouvirTouched ? selected.has('ouvir') : isVoiceCompanionActive;

  const buildVoiceRegistration = useCallback(
    () => ({
      screenKey: 'calibration',
      autoListenOverride: selected.has('falar'),
      voiceReplyOverride: canHearInCalibration,
      getUiContext: (): UIContext => ({
        current_screen: 'student_calibration',
        available_options: [
          { id: 'ouvir', label: 'ouvir', text: 'Ouvir a ClarIA em voz alta' },
          { id: 'ler-maior', label: 'ler maior', text: 'Aumentar tamanho das letras' },
          { id: 'falar', label: 'falar', text: 'Falar com a ClarIA usando microfone' },
          { id: 'theme-light', label: 'claro', text: 'Tema claro' },
          { id: 'theme-dark', label: 'escuro', text: 'Tema escuro' },
          { id: 'finish', label: 'aplicar', text: 'Aplicar ajustes e continuar' },
        ],
        available_actions: [
          'SELECT_OPTION',
          'NAVIGATE',
          'SET_PREFERENCE',
          'REPEAT_AUDIO',
          'REQUEST_HINT',
          'HIGHLIGHT_ELEMENT',
          'TOGGLE_MIC',
        ],
        extra: {
          student_name: student?.preferred_name ?? '',
          audience_profile: resolveStudentAudience(student?.age_group),
          age_group: student?.age_group ?? '',
          difficulties: student?.difficulties ?? [],
          is_calibrated: Boolean(student?.calibrated),
          active_preferences: Array.from(selected),
          selected_preferences: Array.from(selected),
          dialogue_memory: getAgentDialogueMetadata(),
        },
      }),
      onResponse: (response: AgentInteractionResponse): VoiceActionOutcome => {
        const prefCommands = extractCalibrationCommands(response.frontend_actions);
        const navAction = response.frontend_actions.find((a) => a.type === 'NAVIGATE');
        const navRoute = String(navAction?.params?.route ?? '');
        const hasFinish = response.frontend_actions.some(
          (a) => a.target_id === 'finish'
        );

        if (prefCommands.length > 0) {
          const nextWorking = new Set(selected);
          let lastTarget: string | null = null;

          for (const cmd of prefCommands) {
            if (cmd.kind === 'option') {
              if (cmd.enabled) {
                nextWorking.add(cmd.key);
              } else {
                nextWorking.delete(cmd.key);
              }
              setOptionExplicit(cmd.key, cmd.enabled);
              lastTarget = cmd.key;
            } else {
              setColorScheme(cmd.mode);
              lastTarget = 'theme';
            }
          }

          if (lastTarget) {
            setSpotlight(lastTarget);
          }

          // Se também pediu para aplicar/continuar/voltar, salva automaticamente com as novas opções
          if (
            hasFinish ||
            navRoute === '/student/session' ||
            navRoute === '/student/welcome' ||
            navRoute === 'back'
          ) {
            const dest: '/student/session' | '/student/welcome' =
              navRoute === '/student/welcome' ? '/student/welcome' : '/student/session';
            return {
              willNavigate: true,
              afterSpeechAction: () => {
                setSpotlight('finish');
                void saveAndFinishRef.current(Array.from(nextWorking), dest);
              },
            };
          }

          return {
            afterSpeechAction: () =>
              setSpotlight((curr) => (curr === lastTarget ? null : curr)),
          };
        }

        for (const action of response.frontend_actions) {
          if (
            action.target_id === 'ouvir' ||
            action.target_id === 'ler-maior' ||
            action.target_id === 'falar'
          ) {
            const target = action.target_id;
            applyToggleOption(target);
            setSpotlight(target);
            return {
              afterSpeechAction: () =>
                setSpotlight((curr) => (curr === target ? null : curr)),
            };
          }
          if (action.target_id === 'finish') {
            setSpotlight('finish');
            void saveAndFinishRef.current();
            return { skipDefaultSpeech: true, willNavigate: true };
          }
          if (action.type === 'REPEAT_AUDIO') {
            replayCalibrationGuide();
            return { skipDefaultSpeech: true };
          }
          if (action.type === 'NAVIGATE') {
            if (navRoute === 'back' || navRoute === '/student/welcome') {
              return {
                willNavigate: true,
                afterSpeechAction: () =>
                  navRoute === 'back'
                    ? router.back()
                    : router.replace('/student/welcome'),
              };
            }
            if (navRoute === '/student/session') {
              return {
                willNavigate: true,
                afterSpeechAction: () => void saveAndFinishRef.current(),
              };
            }
          }
        }
        return {};
      },
    }),
    [
      applyToggleOption,
      canHearInCalibration,
      getAgentDialogueMetadata,
      replayCalibrationGuide,
      selected,
      setColorScheme,
      setOptionExplicit,
      student,
    ]
  );

  const registrationBuilderRef = useRef(buildVoiceRegistration);
  useEffect(() => {
    registrationBuilderRef.current = buildVoiceRegistration;
    updateScreenRegistration(buildVoiceRegistration());
  }, [buildVoiceRegistration, updateScreenRegistration]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      if (!studentId) {
        return () => {
          setIsFocused(false);
        };
      }
      handoffSpeechToSessionRef.current = false;
      let active = true;
      const unregister = registerScreen(registrationBuilderRef.current());

      // 1. Verifica se há uma automação multi-telas pendente (ex.: pediu para desativar "ouvir" de outra tela)
      const pendingMacro = consumeCalibrationMacro();
      if (pendingMacro && pendingMacro.commands.length > 0) {
        void (async () => {
          const working = buildSelectedSet(studentPrefsRef.current, true);
          setSelected(new Set(working));
          await sleep(360);
          if (!active) return;

          for (const cmd of pendingMacro.commands) {
            if (!active) return;
            if (cmd.kind === 'option') {
              setSpotlight(cmd.key);
              await sleep(320);
              if (!active) return;
              if (cmd.enabled) {
                working.add(cmd.key);
              } else {
                working.delete(cmd.key);
              }
              setSelected(new Set(working));
              applyAdaptivePreview(working);
              if (cmd.key === 'ouvir' && !cmd.enabled) {
                await stopSpeaking();
              }
              await sleep(540);
            } else {
              setSpotlight('theme');
              await sleep(280);
              if (!active) return;
              setColorScheme(cmd.mode);
              await sleep(480);
            }
          }

          if (!active) return;
          if (pendingMacro.autoApply) {
            setSpotlight('finish');
            await sleep(420);
            if (!active) return;
            await saveAndFinishRef.current(
              Array.from(working),
              pendingMacro.returnRoute
            );
          } else {
            setSpotlight(null);
          }
        })();

        return () => {
          active = false;
          setIsFocused(false);
          setSpotlight(null);
          unregister();
          if (!handoffSpeechToSessionRef.current) {
            void stopSpeaking();
          }
        };
      }

      // 2. Entrada manual comum em Ajustes
      void planEntryRef.current('calibration').then((plan) => {
        if (!active) return;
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
        setSpotlight(null);
        unregister();
        if (!handoffSpeechToSessionRef.current) {
          void stopSpeaking();
        }
      };
    }, [
      applyAdaptivePreview,
      consumeCalibrationMacro,
      registerScreen,
      scheduleAutoListen,
      setColorScheme,
      studentId,
    ])
  );

  if (isRestoringSession) {
    return <ClarIALoadingScreen message="Carregando seus ajustes..." />;
  }

  if (isDisconnecting || !student) {
    return <ClarIALoadingScreen message="Encerrando sua sessão..." />;
  }

  const handleThemeChange = (mode: ColorSchemeMode) => {
    if (selected.has('ouvir')) {
      void speakPtBr(mode === 'light' ? 'Tema claro ativado.' : 'Tema escuro ativado.', {
        studentId: student.id,
        onStart: () => setSpotlight('theme'),
        onDone: () => setSpotlight((curr) => (curr === 'theme' ? null : curr)),
      });
    }
  };

  const renderIcon = (key: CalibrationOptionKey, highlighted: boolean) => {
    const color = highlighted ? colors.accentCyan : colors.textPrimary;
    switch (key) {
      case 'ouvir':
        return <Volume2 size={30} color={color} />;
      case 'ler-maior':
        return <Type size={30} color={color} />;
      case 'falar':
        return <Mic size={30} color={color} />;
    }
  };

  return (
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void cancelListening();
              void stopSpeaking();
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela anterior"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Voltar</Text>
          </Pressable>

          <BrandWordmark size="sm" />
        </View>

        <View style={styles.intro}>
          <Text
            style={[
              styles.title,
              {
                fontFamily: displayFont('bold'),
                fontSize: scaleFont(30),
                lineHeight: scaleFont(38),
              },
            ]}
          >
            Como fica mais confortável para você?
          </Text>
          <Text
            style={[
              styles.subtitle,
              { fontFamily: bodyFont('regular'), fontSize: scaleFont(16) },
            ]}
          >
            Toque em uma ou mais opções. Você pode alterar quando quiser.
          </Text>
        </View>

        <View style={styles.grid}>
          {CALIBRATION_OPTIONS.map((opt) => {
            const isSelected = selected.has(opt.key);
            const isCardSpotlight = spotlight === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applyToggleOption(opt.key, opt.voiceFeedback)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${opt.title}: ${opt.description}`}
                style={({ pressed }) => [
                  styles.optionCard,
                  isSelected && styles.optionCardSelected,
                  isCardSpotlight && styles.optionCardSpotlight,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.checkCircle, isSelected && styles.checkCircleSelected]}>
                  {isSelected ? <Check size={14} color={colors.accentInk} /> : null}
                </View>

                <View
                  style={[
                    styles.iconWrap,
                    isSelected && styles.iconWrapSelected,
                    isCardSpotlight && styles.iconWrapSpotlight,
                  ]}
                >
                  {renderIcon(opt.key, isSelected || isCardSpotlight)}
                </View>

                <Text
                  style={[
                    styles.optionTitle,
                    { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                  ]}
                >
                  {opt.title}
                </Text>
                <Text
                  style={[
                    styles.optionDesc,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                  ]}
                >
                  {opt.description}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.themeBox, spotlight === 'theme' && styles.themeBoxSpotlight]}>
          <Text
            style={[
              styles.themeLabel,
              spotlight === 'theme' && styles.themeLabelSpotlight,
              { fontFamily: bodyFont('semibold'), fontSize: scaleFont(15) },
            ]}
          >
            Aparência da tela
          </Text>
          <ThemeToggle size="student" onChange={handleThemeChange} />
        </View>

        <View style={styles.footer}>
          <Button
            label="Aplicar e continuar"
            onPress={() => void saveAndFinish()}
            loading={submitting}
            variant="primary"
            size="studentPrimary"
            style={[styles.finishBtn, spotlight === 'finish' && styles.finishBtnSpotlight]}
          />
        </View>
      </View>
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
      gap: spacing.sm,
      minHeight: touchTargets.student,
    },
    backBtn: {
      minHeight: touchTargets.student,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backText: {
      color: c.textSecondaryCard,
      fontSize: 15,
    },
    intro: {
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    title: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.5,
    },
    subtitle: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      maxWidth: 480,
      lineHeight: 24,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.md,
    },
    optionCard: {
      flexGrow: 1,
      flexBasis: 190,
      minHeight: 196,
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
      padding: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      position: 'relative',
    },
    optionCardSelected: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    optionCardSpotlight: {
      borderWidth: 2.5,
      borderColor: c.accentCyan,
      backgroundColor: c.accentCyanSoft,
      transform: [{ scale: 1.02 }],
    },
    checkCircle: {
      position: 'absolute',
      top: spacing.md,
      right: spacing.md,
      width: 24,
      height: 24,
      borderRadius: radii.pill,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleSelected: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    iconWrap: {
      width: 60,
      height: 60,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xxs,
    },
    iconWrapSelected: {
      backgroundColor: c.accentCyanSoft,
    },
    iconWrapSpotlight: {
      backgroundColor: c.accentCyanSoft,
      borderWidth: 1.5,
      borderColor: c.accentCyan,
    },
    optionTitle: {
      color: c.textPrimary,
      textAlign: 'center',
    },
    optionDesc: {
      color: c.textSecondaryCard,
      textAlign: 'center',
    },
    themeBox: {
      width: '100%',
      maxWidth: 420,
      alignSelf: 'center',
      gap: spacing.xs + 2,
      padding: spacing.sm,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    themeBoxSpotlight: {
      borderColor: c.accentCyan,
      backgroundColor: c.accentCyanSoft,
    },
    themeLabel: {
      color: c.textSecondaryCard,
      textAlign: 'center',
    },
    themeLabelSpotlight: {
      color: c.accentCyan,
    },
    footer: {
      alignItems: 'center',
      paddingTop: spacing.xs,
      paddingBottom: 96,
    },
    finishBtn: {
      width: '100%',
      maxWidth: 360,
      borderRadius: radii.lg,
    },
    finishBtnSpotlight: {
      backgroundColor: c.accentCyanHover,
      borderWidth: 2.5,
      borderColor: c.textPrimary,
      transform: [{ scale: 1.02 }],
    },
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.99 }],
    },
  });
