import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  HelpCircle,
  Layers,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { agentApi } from '@/features/agent/api';
import type { AgentInteractionResponse, UIContext } from '@/features/agent/types';
import {
  getReadingQuestionsForAudience,
  type ReadingOptionId,
} from '@/features/reading/data';
import { preloadSpeech, speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import {
  extractCalibrationCommands,
  useStudentVoice,
} from '@/features/speech/StudentVoiceContext';
import type { VoiceActionOutcome } from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { resolveStudentAudience } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

type ReadingSubview = 'activity' | 'summary';
type HelpTabKey = 'explain' | 'hints' | 'glossary' | 'example';

const POLL_INTERVAL_MS = 4500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function StudentReadingScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setColorScheme } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    adaptations,
    isRestoringSession,
    isDisconnecting,
    isVoiceCompanionActive,
    refreshStatus,
    planAndRecordScreenEntry,
    getAgentDialogueMetadata,
  } = useStudentSession();
  const {
    registerScreen,
    updateScreenRegistration,
    enqueueCalibrationMacro,
    scheduleAutoListen,
    cancelListening,
  } = useStudentVoice();

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;
  const audienceProfile = resolveStudentAudience(student?.age_group);
  const readingQuestions = useMemo(
    () => getReadingQuestionsForAudience(audienceProfile),
    [audienceProfile]
  );

  const shouldDefaultSimplify = useMemo(() => {
    if (adaptations?.simplified_layout) return true;
    return Boolean(
      student?.difficulties.some((d) => {
        const lowered = d.toLowerCase();
        return lowered.includes('não alfabetiz') || lowered.includes('dislex');
      })
    );
  }, [adaptations?.simplified_layout, student?.difficulties]);

  const shouldDefaultFocus = useMemo(() => {
    return Boolean(
      student?.difficulties.some((d) => {
        const lowered = d.toLowerCase();
        return lowered.includes('tdah') || lowered.includes('tea') || lowered.includes('autis');
      })
    );
  }, [student?.difficulties]);

  const [subview, setSubview] = useState<ReadingSubview>('activity');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [simplifiedMode, setSimplifiedMode] = useState(() => shouldDefaultSimplify);
  const [chunkMode, setChunkMode] = useState(() => shouldDefaultSimplify);
  const [focusMode, setFocusMode] = useState(() => shouldDefaultFocus);

  const [selectedOption, setSelectedOption] = useState<ReadingOptionId | null>(null);
  const [submittedState, setSubmittedState] = useState<'idle' | 'correct' | 'incorrect'>('idle');
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [solvedIds, setSolvedIds] = useState<number[]>([]);

  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<HelpTabKey>('explain');
  const [revealedHints, setRevealedHints] = useState(1);

  const [isSpeakingSequence, setIsSpeakingSequence] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);
  const [activeOptionHighlight, setActiveOptionHighlight] = useState<ReadingOptionId | null>(null);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(true);

  const sequenceIdRef = useRef(0);
  const planEntryRef = useRef(planAndRecordScreenEntry);
  useEffect(() => {
    planEntryRef.current = planAndRecordScreenEntry;
  }, [planAndRecordScreenEntry]);

  const question = readingQuestions[questionIndex] ?? readingQuestions[0];
  const sentences = simplifiedMode ? question.simplifiedSentences : question.sentences;

  const cancelSequence = useCallback(async () => {
    sequenceIdRef.current += 1;
    setIsSpeakingSequence(false);
    setActiveSentenceIdx(null);
    setActiveOptionHighlight(null);
    await stopSpeaking();
  }, []);

  useEffect(() => {
    if (isRestoringSession || isDisconnecting || !isFocused) return;
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      sequenceIdRef.current += 1;
      void cancelListening();
      void stopSpeaking();
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/student');
    }
  }, [
    cancelListening,
    isDisconnecting,
    isFocused,
    isRestoringSession,
    studentId,
    tabletStatus,
  ]);

  const fireTelemetry = useCallback(
    (
      eventType: 'QUESTION_ANSWERED' | 'AUDIO_REPLAY' | 'SIMPLIFY_REQUESTED' | 'HELP_REQUESTED',
      extra?: { is_correct?: boolean; attempts?: number }
    ) => {
      if (!studentId) return;
      void agentApi
        .sendTelemetry(studentId, [
          {
            event_type: eventType,
            screen: 'student_reading',
            ...extra,
          },
        ])
        .catch(() => {
          // Telemetria é silenciosa e nunca bloqueia a experiência do aluno
        });
    },
    [studentId]
  );

  const speakSingleSentence = useCallback(
    async (idx: number, text: string) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setActiveOptionHighlight(null);
      setActiveSentenceIdx(idx);
      try {
        await speakPtBr(text, {
          studentId: studentId ?? undefined,
          rate: 0.94,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setActiveSentenceIdx(null);
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  const readFullText = useCallback(
    async (explicitSentences?: readonly string[]) => {
      const targetSentences = explicitSentences ?? sentences;
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setActiveOptionHighlight(null);
      setActiveSentenceIdx(null);

      // Pré-carrega a primeira e segunda frases para início rápido e contínuo
      if (targetSentences[0]) {
        void preloadSpeech(targetSentences[0], { studentId: studentId ?? undefined, rate: 0.94 });
      }
      if (targetSentences[1]) {
        void preloadSpeech(targetSentences[1], { studentId: studentId ?? undefined, rate: 0.94 });
      }

      try {
        for (let i = 0; i < targetSentences.length; i += 1) {
          if (sequenceIdRef.current !== mySeq) return;
          if (targetSentences[i + 1]) {
            void preloadSpeech(targetSentences[i + 1], {
              studentId: studentId ?? undefined,
              rate: 0.94,
            });
          }
          setActiveSentenceIdx(i);
          await speakPtBr(targetSentences[i], {
            studentId: studentId ?? undefined,
            rate: 0.94,
          });
          if (sequenceIdRef.current !== mySeq) return;
          if (i < targetSentences.length - 1) {
            await sleep(220);
          }
        }
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setActiveSentenceIdx(null);
          setIsSpeakingSequence(false);
        }
      }
    },
    [sentences, studentId]
  );

  const readPromptAndOptions = useCallback(async () => {
    const mySeq = ++sequenceIdRef.current;
    setIsSpeakingSequence(true);
    setActiveSentenceIdx(null);
    setActiveOptionHighlight(null);

    const optLines = question.options.map((opt) => ({
      id: opt.id,
      spoken: `Alternativa ${opt.id}: ${opt.text}`,
    }));
    void preloadSpeech(question.prompt, { studentId: studentId ?? undefined, rate: 0.95 });
    if (optLines[0]) {
      void preloadSpeech(optLines[0].spoken, { studentId: studentId ?? undefined, rate: 0.95 });
    }

    try {
      setSpotlight('prompt');
      await speakPtBr(question.prompt, {
        studentId: studentId ?? undefined,
        rate: 0.95,
      });
      if (sequenceIdRef.current !== mySeq) return;
      setSpotlight(null);
      await sleep(220);

      for (let i = 0; i < optLines.length; i += 1) {
        if (sequenceIdRef.current !== mySeq) return;
        if (optLines[i + 1]) {
          void preloadSpeech(optLines[i + 1].spoken, {
            studentId: studentId ?? undefined,
            rate: 0.95,
          });
        }
        setActiveOptionHighlight(optLines[i].id);
        await speakPtBr(optLines[i].spoken, {
          studentId: studentId ?? undefined,
          rate: 0.95,
        });
        if (sequenceIdRef.current !== mySeq) return;
        await sleep(160);
      }
    } finally {
      if (sequenceIdRef.current === mySeq) {
        setActiveOptionHighlight(null);
        setSpotlight(null);
        setIsSpeakingSequence(false);
      }
    }
  }, [question.options, question.prompt, studentId]);

  const speakFeedbackNow = useCallback(
    async (stateKind: 'correct' | 'incorrect') => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      const text =
        stateKind === 'correct'
          ? `${question.feedbackCorrect.title} ${question.feedbackCorrect.explanation}`
          : `${question.feedbackIncorrect.title} ${question.feedbackIncorrect.explanation}`;
      try {
        await speakPtBr(text, {
          studentId: studentId ?? undefined,
          rate: 0.95,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setIsSpeakingSequence(false);
        }
      }
    },
    [question.feedbackCorrect, question.feedbackIncorrect, studentId]
  );

  const speakHelpContent = useCallback(
    async (tab: HelpTabKey, hintCount: number) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      let text = '';
      if (tab === 'explain') {
        text = question.help.explain;
      } else if (tab === 'hints') {
        const idx = Math.max(0, Math.min(hintCount - 1, question.help.hints.length - 1));
        text = question.help.hints[idx] ?? question.help.explain;
      } else if (tab === 'glossary') {
        text = question.help.glossary
          .map((item) => `${item.term}: ${item.def}`)
          .join(' ');
      } else {
        text = question.help.example;
      }
      try {
        await speakPtBr(text, {
          studentId: studentId ?? undefined,
          rate: 0.95,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setIsSpeakingSequence(false);
        }
      }
    },
    [question.help, studentId]
  );

  const resetQuestionState = useCallback(() => {
    setSelectedOption(null);
    setSubmittedState('idle');
    setAttemptsCount(0);
    setHelpOpen(false);
    setHelpTab('explain');
    setRevealedHints(1);
    setActiveSentenceIdx(null);
    setActiveOptionHighlight(null);
  }, []);

  const goToQuestion = useCallback(
    (nextIdx: number) => {
      void cancelListening();
      void cancelSequence();
      if (nextIdx >= readingQuestions.length) {
        setSubview('summary');
        return;
      }
      const clamped = Math.max(0, Math.min(nextIdx, readingQuestions.length - 1));
      setQuestionIndex(clamped);
      setSubview('activity');
      resetQuestionState();
    },
    [cancelListening, cancelSequence, readingQuestions.length, resetQuestionState]
  );

  const handleConfirmAnswer = useCallback(
    (explicitOption?: ReadingOptionId) => {
      const chosen = explicitOption ?? selectedOption;
      if (!chosen) return;
      void cancelListening();
      void cancelSequence();

      const nextAttempts = attemptsCount + 1;
      setSelectedOption(chosen);
      setAttemptsCount(nextAttempts);

      const isCorrect = chosen === question.correctId;
      setSubmittedState(isCorrect ? 'correct' : 'incorrect');
      if (isCorrect) {
        setSolvedIds((prev) => (prev.includes(question.id) ? prev : [...prev, question.id]));
      }

      fireTelemetry('QUESTION_ANSWERED', { is_correct: isCorrect, attempts: nextAttempts });

      if (isVoiceCompanionActive) {
        void speakFeedbackNow(isCorrect ? 'correct' : 'incorrect');
      }
    },
    [
      attemptsCount,
      cancelListening,
      cancelSequence,
      fireTelemetry,
      isVoiceCompanionActive,
      question.correctId,
      question.id,
      selectedOption,
      speakFeedbackNow,
    ]
  );

  const handleRetryQuestion = useCallback(() => {
    void cancelSequence();
    setSelectedOption(null);
    setSubmittedState('idle');
  }, [cancelSequence]);

  const openHelpSection = useCallback(
    (tab: HelpTabKey, autoSpeak = false) => {
      setHelpOpen(true);
      setHelpTab(tab);
      let nextHintCount = revealedHints;
      if (tab === 'hints' && helpOpen && helpTab === 'hints') {
        nextHintCount = Math.min(question.help.hints.length, revealedHints + 1);
        setRevealedHints(nextHintCount);
      }
      fireTelemetry('HELP_REQUESTED');
      if (autoSpeak && isVoiceCompanionActive) {
        void speakHelpContent(tab, nextHintCount);
      }
    },
    [
      fireTelemetry,
      helpOpen,
      helpTab,
      isVoiceCompanionActive,
      question.help.hints.length,
      revealedHints,
      speakHelpContent,
    ]
  );

  const handleRestartAll = useCallback(() => {
    void cancelSequence();
    setSolvedIds([]);
    setQuestionIndex(0);
    setSubview('activity');
    resetQuestionState();
  }, [cancelSequence, resetQuestionState]);

  const buildVoiceRegistration = useCallback(
    () => ({
      screenKey: 'reading',
      getUiContext: (): UIContext => ({
        current_screen: 'student_reading',
        question_id: `reading_${question.id}`,
        question_prompt: question.prompt,
        available_options: question.options.map((opt) => ({
          id: `opt_${opt.id}`,
          label: opt.id,
          text: opt.text,
        })),
        available_actions: [
          'ACTIVITY_ACTION',
          'SELECT_OPTION',
          'SUBMIT_ANSWER',
          'NEXT_QUESTION',
          'PREVIOUS_QUESTION',
          'REQUEST_HINT',
          'REPEAT_AUDIO',
          'HIGHLIGHT_ELEMENT',
          'NAVIGATE',
          'SET_PREFERENCE',
          'TOGGLE_MIC',
        ],
        extra: {
          student_name: student?.preferred_name ?? '',
          audience_profile: audienceProfile,
          age_group: student?.age_group ?? '',
          difficulties: student?.difficulties ?? [],
          subview,
          question_number: questionIndex + 1,
          total_questions: readingQuestions.length,
          question_title: question.title,
          reading_text: sentences.join(' '),
          selected_option: selectedOption,
          submitted_state: submittedState,
          simplified_mode: simplifiedMode,
          chunk_mode: chunkMode,
          focus_mode: focusMode,
          glossary_terms: question.help.glossary.map((g) => g.term),
          dialogue_memory: getAgentDialogueMetadata(),
        },
      }),
      onResponse: (response: AgentInteractionResponse): VoiceActionOutcome => {
        // 1. Prioridade absoluta: ações da própria atividade de Leitura
        const activityAction = response.frontend_actions.find(
          (a) => a.type === 'ACTIVITY_ACTION'
        );
        if (activityAction) {
          const params = activityAction.params ?? {};
          const command = String(params.command ?? '').trim().toLowerCase();

          if (command === 'read_text') {
            setSpotlight('read-text');
            return {
              afterSpeechAction: () => {
                setSpotlight(null);
                void readFullText();
              },
            };
          }

          if (command === 'read_prompt') {
            setSpotlight('prompt');
            return {
              afterSpeechAction: () => {
                void readPromptAndOptions();
              },
            };
          }

          if (command === 'toggle_simplified') {
            const nextVal =
              typeof params.enabled === 'boolean' ? params.enabled : !simplifiedMode;
            setSimplifiedMode(nextVal);
            setSpotlight('toggle-simplified');
            fireTelemetry('SIMPLIFY_REQUESTED');
            return {
              afterSpeechAction: () => setSpotlight(null),
            };
          }

          if (command === 'toggle_chunks') {
            const nextVal = typeof params.enabled === 'boolean' ? params.enabled : !chunkMode;
            setChunkMode(nextVal);
            setSpotlight('toggle-chunks');
            return {
              afterSpeechAction: () => setSpotlight(null),
            };
          }

          if (command === 'toggle_focus') {
            const nextVal = typeof params.enabled === 'boolean' ? params.enabled : !focusMode;
            setFocusMode(nextVal);
            return {};
          }

          if (command === 'open_glossary') {
            setHelpOpen(true);
            setHelpTab('glossary');
            fireTelemetry('HELP_REQUESTED');
            return {
              afterSpeechAction: () => {
                if (isVoiceCompanionActive) {
                  void speakHelpContent('glossary', revealedHints);
                }
              },
            };
          }

          if (command === 'explain_question') {
            setHelpOpen(true);
            setHelpTab('explain');
            fireTelemetry('HELP_REQUESTED');
            return {
              afterSpeechAction: () => {
                if (isVoiceCompanionActive) {
                  void speakHelpContent('explain', revealedHints);
                }
              },
            };
          }

          if (command === 'show_hint') {
            const nextHints = helpOpen && helpTab === 'hints'
              ? Math.min(question.help.hints.length, revealedHints + 1)
              : revealedHints;
            setHelpOpen(true);
            setHelpTab('hints');
            setRevealedHints(nextHints);
            fireTelemetry('HELP_REQUESTED');
            return {
              afterSpeechAction: () => {
                if (isVoiceCompanionActive) {
                  void speakHelpContent('hints', nextHints);
                }
              },
            };
          }

          if (command === 'retry_question') {
            handleRetryQuestion();
            return {};
          }
        }

        // 2. Seleção de alternativa e confirmação de resposta (podem vir juntas!)
        const selectAction = response.frontend_actions.find(
          (a) => a.type === 'SELECT_OPTION' && a.target_id?.startsWith('opt_')
        );
        const submitAction = response.frontend_actions.find(
          (a) => a.type === 'SUBMIT_ANSWER'
        );

        let chosenFromVoice: ReadingOptionId | null = null;
        if (selectAction?.target_id) {
          const rawLetter = selectAction.target_id.slice(4).toUpperCase();
          if (rawLetter === 'A' || rawLetter === 'B' || rawLetter === 'C' || rawLetter === 'D') {
            chosenFromVoice = rawLetter;
            setSelectedOption(rawLetter);
            setActiveOptionHighlight(rawLetter);
          }
        }

        if (submitAction) {
          const optionToSubmit = chosenFromVoice ?? selectedOption;
          if (optionToSubmit) {
            return {
              afterSpeechAction: () => {
                setActiveOptionHighlight(null);
                handleConfirmAnswer(optionToSubmit);
              },
            };
          }
        }

        if (chosenFromVoice) {
          return {
            afterSpeechAction: () => setActiveOptionHighlight(null),
          };
        }

        // 3. Dica, avançar/voltar questão e repetir áudio
        for (const action of response.frontend_actions) {
          if (action.type === 'REQUEST_HINT') {
            const nextHints = helpOpen && helpTab === 'hints'
              ? Math.min(question.help.hints.length, revealedHints + 1)
              : revealedHints;
            setHelpOpen(true);
            setHelpTab('hints');
            setRevealedHints(nextHints);
            fireTelemetry('HELP_REQUESTED');
            return {
              afterSpeechAction: () => {
                if (isVoiceCompanionActive) {
                  void speakHelpContent('hints', nextHints);
                }
              },
            };
          }
          if (action.type === 'NEXT_QUESTION') {
            return {
              afterSpeechAction: () => goToQuestion(questionIndex + 1),
            };
          }
          if (action.type === 'PREVIOUS_QUESTION') {
            return {
              afterSpeechAction: () => goToQuestion(questionIndex - 1),
            };
          }
          if (action.type === 'REPEAT_AUDIO') {
            return {
              skipDefaultSpeech: true,
              afterSpeechAction: () => {
                void readFullText();
              },
            };
          }
        }

        // 4. Preferências explícitas de acessibilidade (retorna para Leitura!)
        const prefCommands = extractCalibrationCommands(response.frontend_actions);
        const hasOptionCommands = prefCommands.some((cmd) => cmd.kind === 'option');
        if (hasOptionCommands) {
          enqueueCalibrationMacro({
            commands: prefCommands,
            returnRoute: '/student/reading',
            autoApply: true,
          });
          return {
            willNavigate: true,
            afterSpeechAction: () => {
              void cancelSequence();
              router.push('/student/calibration');
            },
          };
        }

        for (const cmd of prefCommands) {
          if (cmd.kind === 'theme') {
            setColorScheme(cmd.mode);
          }
        }

        // 5. Navegação entre telas
        for (const action of response.frontend_actions) {
          if (action.type === 'NAVIGATE') {
            const navRoute = String(action.params?.route ?? '');
            if (navRoute === 'back' || navRoute === '/student/session') {
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  void cancelSequence();
                  router.back();
                },
              };
            }
            if (navRoute === '/student/alphabet') {
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  void cancelSequence();
                  router.replace('/student/alphabet');
                },
              };
            }
            if (navRoute === '/student/calibration') {
              return {
                willNavigate: true,
                afterSpeechAction: () => {
                  void cancelSequence();
                  router.push('/student/calibration');
                },
              };
            }
          }
        }

        return {};
      },
    }),
    [
      audienceProfile,
      cancelSequence,
      chunkMode,
      enqueueCalibrationMacro,
      fireTelemetry,
      focusMode,
      getAgentDialogueMetadata,
      goToQuestion,
      handleConfirmAnswer,
      handleRetryQuestion,
      helpOpen,
      helpTab,
      isVoiceCompanionActive,
      question.help.glossary,
      question.help.hints.length,
      question.id,
      question.options,
      question.prompt,
      question.title,
      questionIndex,
      readFullText,
      readPromptAndOptions,
      readingQuestions.length,
      revealedHints,
      selectedOption,
      sentences,
      setColorScheme,
      simplifiedMode,
      speakHelpContent,
      student,
      submittedState,
      subview,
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
      let active = true;
      const unregister = registerScreen(registrationBuilderRef.current());

      const pollIntervalId = setInterval(() => {
        void refreshStatus();
      }, POLL_INTERVAL_MS);

      void planEntryRef.current('reading').then((plan) => {
        if (!active || !plan.shouldSpeak) {
          if (active) scheduleAutoListen(600);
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
              scheduleAutoListen(600);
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
        void cancelSequence();
      };
    }, [cancelSequence, refreshStatus, registerScreen, scheduleAutoListen, studentId])
  );

  if (isRestoringSession) {
    return <ClarIALoadingScreen message="Carregando Leitura e Compreensão..." />;
  }

  if (isDisconnecting || !student || !tabletStatus) {
    return <ClarIALoadingScreen message="Encerrando sua sessão..." />;
  }

  const progressPercent = Math.round(((questionIndex + 1) / readingQuestions.length) * 100);
  const isLastQuestion = questionIndex === readingQuestions.length - 1;

  return (
    <ScreenContainer scroll maxWidth={760}>
      <View style={styles.layout}>
        {/* Cabeçalho */}
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void cancelListening();
              void cancelSequence();
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para os módulos de estudo"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Voltar</Text>
          </Pressable>

          <BrandWordmark size="sm" />

          {isSpeakingSequence ? (
            <Pressable
              onPress={() => void cancelSequence()}
              accessibilityRole="button"
              accessibilityLabel="Parar leitura em voz alta"
              style={({ pressed }) => [styles.stopBtn, pressed && styles.pressed]}
            >
              <Square size={14} color={colors.statusAmberText} fill={colors.statusAmberText} />
              <Text style={[styles.stopText, { fontFamily: bodyFont('semibold') }]}>Parar</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setFocusMode((prev) => !prev)}
              accessibilityRole="switch"
              accessibilityState={{ checked: focusMode }}
              accessibilityLabel="Alternar modo foco"
              style={({ pressed }) => [
                styles.focusBtn,
                focusMode && styles.focusBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Eye
                size={16}
                color={focusMode ? colors.accentInk : colors.textSecondaryCard}
              />
              <Text
                style={[
                  styles.focusBtnText,
                  focusMode && styles.focusBtnTextActive,
                  { fontFamily: bodyFont('semibold') },
                ]}
              >
                Foco
              </Text>
            </Pressable>
          )}
        </View>

        {/* TELA DE RESUMO AO CONCLUIR AS 5 QUESTÕES */}
        {subview === 'summary' ? (
          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}>
              <CheckCircle2 size={42} color={colors.statusEmeraldText} />
            </View>
            <Text
              style={[
                styles.summaryTitle,
                {
                  fontFamily: displayFont('bold'),
                  fontSize: scaleFont(28),
                  lineHeight: scaleFont(36),
                },
              ]}
            >
              Parabéns, {student.preferred_name}!
            </Text>
            <Text
              style={[
                styles.summaryDesc,
                { fontFamily: bodyFont('regular'), fontSize: scaleFont(17) },
              ]}
            >
              Você completou as {readingQuestions.length} leituras do cotidiano e acertou{' '}
              {solvedIds.length} de {readingQuestions.length} questões.
            </Text>

            <View style={styles.summaryBadges}>
              {audienceProfile === 'fundamental' ? (
                <>
                  <Badge label="Bilhetes e convites" tone="emerald" />
                  <Badge label="Histórias da escola" tone="cyan" />
                  <Badge label="Natureza e cuidado" tone="cyan" />
                </>
              ) : (
                <>
                  <Badge label="Avisos comunitários" tone="emerald" />
                  <Badge label="Segurança no trabalho" tone="cyan" />
                  <Badge label="Transporte e cidadania" tone="cyan" />
                </>
              )}
            </View>

            <View style={styles.summaryActions}>
              <Button
                label="Praticar novamente"
                onPress={handleRestartAll}
                variant="primary"
                size="studentPrimary"
                leftIcon={<RotateCcw size={20} color={colors.accentInk} />}
                fullWidth
              />
              <Button
                label="Voltar aos estudos"
                onPress={() => {
                  void cancelSequence();
                  router.back();
                }}
                variant="surface"
                size="student"
                fullWidth
              />
            </View>
          </View>
        ) : (
          <>
            {/* Banner do Modo Foco */}
            {focusMode ? (
              <View style={styles.focusBanner}>
                <Text
                  style={[
                    styles.focusBannerText,
                    { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                  ]}
                >
                  Modo Foco ativo — distrações reduzidas.
                </Text>
                <Pressable onPress={() => setFocusMode(false)} accessibilityRole="button">
                  <Text
                    style={[
                      styles.focusExitText,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Sair
                  </Text>
                </Pressable>
              </View>
            ) : (
              /* Indicador de progresso minimalista (sem cronômetro) */
              <View style={styles.progressWrap}>
                <View style={styles.progressMeta}>
                  <Text
                    style={[
                      styles.progressLabel,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Questão {questionIndex + 1} de {readingQuestions.length}
                  </Text>
                  <Text
                    style={[
                      styles.progressPercent,
                      { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
                    ]}
                  >
                    {progressPercent}%
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  {readingQuestions.map((item, idx) => {
                    const isSolved = solvedIds.includes(item.id);
                    const isCurrent = idx === questionIndex;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => goToQuestion(idx)}
                        accessibilityRole="button"
                        accessibilityLabel={`Ir para a questão ${idx + 1}`}
                        style={[
                          styles.progressSegment,
                          isSolved && styles.progressSegmentDone,
                          isCurrent && styles.progressSegmentCurrent,
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            )}

            {/* Título e ferramentas rápidas de leitura */}
            <View style={styles.questionHeader}>
              <View style={styles.titleGroup}>
                <Badge label={question.pedagogical.genre} tone="neutral" />
                <Text
                  style={[
                    styles.heading,
                    {
                      fontFamily: displayFont('bold'),
                      fontSize: scaleFont(24),
                      lineHeight: scaleFont(32),
                    },
                  ]}
                >
                  {question.title}
                </Text>
                {!focusMode ? (
                  <Text
                    style={[
                      styles.instruction,
                      { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
                    ]}
                  >
                    {question.instruction}
                  </Text>
                ) : null}
              </View>

              <View style={styles.toolsRow}>
                <Pressable
                  onPress={() => setChunkMode((prev) => !prev)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: chunkMode }}
                  accessibilityLabel="Dividir texto em blocos numerados"
                  style={({ pressed }) => [
                    styles.toolChip,
                    chunkMode && styles.toolChipActive,
                    spotlight === 'toggle-chunks' && styles.toolChipSpotlight,
                    pressed && styles.pressed,
                  ]}
                >
                  <Layers
                    size={16}
                    color={chunkMode ? colors.accentInk : colors.textSecondaryCard}
                  />
                  <Text
                    style={[
                      styles.toolChipText,
                      chunkMode && styles.toolChipTextActive,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Dividir
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const next = !simplifiedMode;
                    setSimplifiedMode(next);
                    if (next) fireTelemetry('SIMPLIFY_REQUESTED');
                  }}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: simplifiedMode }}
                  accessibilityLabel="Simplificar frases do texto"
                  style={({ pressed }) => [
                    styles.toolChip,
                    simplifiedMode && styles.toolChipActive,
                    spotlight === 'toggle-simplified' && styles.toolChipSpotlight,
                    pressed && styles.pressed,
                  ]}
                >
                  <Sparkles
                    size={16}
                    color={simplifiedMode ? colors.accentInk : colors.textSecondaryCard}
                  />
                  <Text
                    style={[
                      styles.toolChipText,
                      simplifiedMode && styles.toolChipTextActive,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Simplificar
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Card do Texto com Leitura Sincronizada */}
            <View
              style={[
                styles.readingCard,
                spotlight === 'read-text' && styles.spotlightBorder,
              ]}
            >
              <View style={styles.readingCardTop}>
                <View style={styles.readingLabelRow}>
                  <BookOpen size={17} color={colors.accentCyan} />
                  <Text
                    style={[
                      styles.eyebrow,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                    ]}
                  >
                    TEXTO
                  </Text>
                  {simplifiedMode ? <Badge label="Simplificado" tone="cyan" /> : null}
                </View>

                <Pressable
                  onPress={() => {
                    fireTelemetry('AUDIO_REPLAY');
                    void readFullText();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Ouvir texto completo em voz alta"
                  style={({ pressed }) => [
                    styles.audioPill,
                    activeSentenceIdx !== null && styles.audioPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Volume2
                    size={17}
                    color={activeSentenceIdx !== null ? colors.accentInk : colors.accentCyan}
                  />
                  <Text
                    style={[
                      styles.audioPillText,
                      activeSentenceIdx !== null && styles.audioPillTextActive,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Ouvir texto
                  </Text>
                </Pressable>
              </View>

              <View style={styles.sentencesList}>
                {sentences.map((sentence, idx) => {
                  const isLit = activeSentenceIdx === idx;
                  return (
                    <Pressable
                      key={`${question.id}-${simplifiedMode ? 's' : 'o'}-${idx}`}
                      onPress={() => void speakSingleSentence(idx, sentence)}
                      accessibilityRole="button"
                      accessibilityLabel={`Frase ${idx + 1}: ${sentence}. Toque para ouvir.`}
                      style={({ pressed }) => [
                        styles.sentenceRow,
                        chunkMode && styles.sentenceChunk,
                        isLit && styles.sentenceRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      {chunkMode ? (
                        <View style={[styles.chunkBadge, isLit && styles.chunkBadgeActive]}>
                          <Text
                            style={[
                              styles.chunkNum,
                              isLit && styles.chunkNumActive,
                              { fontFamily: displayFont('bold'), fontSize: scaleFont(14) },
                            ]}
                          >
                            {idx + 1}
                          </Text>
                        </View>
                      ) : null}
                      <Text
                        style={[
                          styles.sentenceText,
                          isLit && styles.sentenceTextActive,
                          {
                            fontFamily: bodyFont('regular'),
                            fontSize: scaleFont(18),
                            lineHeight: scaleFont(28),
                          },
                        ]}
                      >
                        {sentence}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text
                style={[
                  styles.tapHint,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(13) },
                ]}
              >
                Toque em qualquer frase para ouvir somente aquele trecho.
              </Text>
            </View>

            {/* Card da Pergunta + Alternativas */}
            <View
              style={[
                styles.promptCard,
                spotlight === 'prompt' && styles.spotlightBorder,
              ]}
            >
              <View style={styles.readingCardTop}>
                <Text
                  style={[
                    styles.eyebrow,
                    { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                  ]}
                >
                  PERGUNTA
                </Text>

                <Pressable
                  onPress={() => void readPromptAndOptions()}
                  accessibilityRole="button"
                  accessibilityLabel="Ouvir pergunta e alternativas em voz alta"
                  style={({ pressed }) => [
                    styles.audioPill,
                    activeOptionHighlight !== null && styles.audioPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Volume2
                    size={17}
                    color={
                      activeOptionHighlight !== null ? colors.accentInk : colors.accentCyan
                    }
                  />
                  <Text
                    style={[
                      styles.audioPillText,
                      activeOptionHighlight !== null && styles.audioPillTextActive,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Ouvir pergunta
                  </Text>
                </Pressable>
              </View>

              <Text
                style={[
                  styles.promptText,
                  {
                    fontFamily: displayFont('bold'),
                    fontSize: scaleFont(20),
                    lineHeight: scaleFont(28),
                  },
                ]}
              >
                {question.prompt}
              </Text>

              <View style={styles.optionsList}>
                {question.options.map((opt) => {
                  const isSelected = selectedOption === opt.id;
                  const isVoiceLit = activeOptionHighlight === opt.id;
                  const isCorrectShown = submittedState === 'correct' && isSelected;
                  const isWrongShown = submittedState === 'incorrect' && isSelected;

                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        if (submittedState === 'correct') return;
                        setSelectedOption(opt.id);
                        if (submittedState === 'incorrect') {
                          setSubmittedState('idle');
                        }
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`Alternativa ${opt.id}: ${opt.text}`}
                      style={({ pressed }) => [
                        styles.optionCard,
                        isSelected && styles.optionCardSelected,
                        isVoiceLit && styles.optionCardVoiceLit,
                        isCorrectShown && styles.optionCardCorrect,
                        isWrongShown && styles.optionCardReview,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.optionLetterCircle,
                          isSelected && styles.optionLetterCircleSelected,
                          isCorrectShown && styles.optionLetterCircleCorrect,
                          isWrongShown && styles.optionLetterCircleReview,
                        ]}
                      >
                        {isCorrectShown ? (
                          <Check size={18} color={colors.accentInk} />
                        ) : (
                          <Text
                            style={[
                              styles.optionLetterText,
                              isSelected && styles.optionLetterTextSelected,
                              { fontFamily: displayFont('bold'), fontSize: scaleFont(16) },
                            ]}
                          >
                            {opt.id}
                          </Text>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.optionText,
                          {
                            fontFamily: bodyFont('medium'),
                            fontSize: scaleFont(16),
                            lineHeight: scaleFont(24),
                          },
                        ]}
                      >
                        {opt.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {submittedState !== 'correct' ? (
                <Button
                  label="Confirmar resposta"
                  onPress={() => handleConfirmAnswer()}
                  disabled={!selectedOption}
                  variant="primary"
                  size="studentPrimary"
                  fullWidth
                />
              ) : null}

              {/* Feedback Pedagógico Humanizado */}
              {submittedState !== 'idle' ? (
                <View
                  style={[
                    styles.feedbackBox,
                    submittedState === 'correct'
                      ? styles.feedbackBoxCorrect
                      : styles.feedbackBoxReview,
                  ]}
                  accessibilityRole="alert"
                >
                  <View style={styles.feedbackTop}>
                    <Text
                      style={[
                        styles.feedbackTitle,
                        submittedState === 'correct'
                          ? styles.feedbackTitleCorrect
                          : styles.feedbackTitleReview,
                        { fontFamily: displayFont('bold'), fontSize: scaleFont(17) },
                      ]}
                    >
                      {submittedState === 'correct'
                        ? question.feedbackCorrect.title
                        : question.feedbackIncorrect.title}
                    </Text>

                    <Pressable
                      onPress={() => void speakFeedbackNow(submittedState)}
                      accessibilityRole="button"
                      accessibilityLabel="Ouvir retorno da ClarIA"
                      style={({ pressed }) => [styles.feedbackSpeakBtn, pressed && styles.pressed]}
                    >
                      <Volume2 size={16} color={colors.textPrimary} />
                    </Pressable>
                  </View>

                  <Text
                    style={[
                      styles.feedbackBody,
                      {
                        fontFamily: bodyFont('regular'),
                        fontSize: scaleFont(15),
                        lineHeight: scaleFont(23),
                      },
                    ]}
                  >
                    {submittedState === 'correct'
                      ? question.feedbackCorrect.explanation
                      : question.feedbackIncorrect.explanation}
                  </Text>

                  {submittedState === 'correct' ? (
                    <>
                      <View style={styles.evidenceBox}>
                        <Text
                          style={[
                            styles.evidenceLabel,
                            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(12) },
                          ]}
                        >
                          TRECHO DO TEXTO
                        </Text>
                        <Text
                          style={[
                            styles.evidenceText,
                            { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                          ]}
                        >
                          {question.feedbackCorrect.evidence}
                        </Text>
                      </View>

                      <Button
                        label={isLastQuestion ? 'Ver resumo final' : 'Próxima questão'}
                        onPress={() => goToQuestion(questionIndex + 1)}
                        variant="primary"
                        size="student"
                        rightIcon={<ArrowRight size={19} color={colors.accentInk} />}
                        fullWidth
                      />
                    </>
                  ) : (
                    <View style={styles.retryRow}>
                      <Button
                        label="Tentar novamente"
                        onPress={handleRetryQuestion}
                        variant="amber"
                        size="student"
                        style={styles.halfBtn}
                      />
                      <Button
                        label="Ver dica"
                        onPress={() => openHelpSection('hints', true)}
                        variant="surface"
                        size="student"
                        leftIcon={<Lightbulb size={17} color={colors.accentCyan} />}
                        style={styles.halfBtn}
                      />
                    </View>
                  )}
                </View>
              ) : null}
            </View>

            {/* Painel Progressivo Ajuda ClarIA (oculto se Modo Foco fechado) */}
            {!focusMode ? (
              <View style={styles.helpContainer}>
                <Pressable
                  onPress={() => {
                    const next = !helpOpen;
                    setHelpOpen(next);
                    if (next) fireTelemetry('HELP_REQUESTED');
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: helpOpen }}
                  style={({ pressed }) => [styles.helpToggle, pressed && styles.pressed]}
                >
                  <View style={styles.helpToggleLeft}>
                    <HelpCircle size={20} color={colors.accentCyan} />
                    <Text
                      style={[
                        styles.helpToggleTitle,
                        { fontFamily: displayFont('bold'), fontSize: scaleFont(16) },
                      ]}
                    >
                      Ajuda ClarIA
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.helpToggleHint,
                      { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
                    ]}
                  >
                    {helpOpen ? 'Ocultar' : 'Dicas e glossário'}
                  </Text>
                </Pressable>

                {helpOpen ? (
                  <View style={styles.helpBody}>
                    <View style={styles.helpTabs}>
                      {(
                        [
                          { key: 'explain', label: 'Explicar' },
                          { key: 'hints', label: 'Dica' },
                          { key: 'glossary', label: 'Glossário' },
                          { key: 'example', label: 'Exemplo' },
                        ] as const
                      ).map((tab) => {
                        const active = helpTab === tab.key;
                        return (
                          <Pressable
                            key={tab.key}
                            onPress={() => openHelpSection(tab.key, false)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: active }}
                            style={[styles.helpTabChip, active && styles.helpTabChipActive]}
                          >
                            <Text
                              style={[
                                styles.helpTabText,
                                active && styles.helpTabTextActive,
                                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                              ]}
                            >
                              {tab.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.helpContentCard}>
                      {helpTab === 'explain' ? (
                        <Text
                          style={[
                            styles.helpParagraph,
                            { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
                          ]}
                        >
                          {question.help.explain}
                        </Text>
                      ) : null}

                      {helpTab === 'hints' ? (
                        <View style={styles.helpList}>
                          {question.help.hints.slice(0, revealedHints).map((hint, idx) => (
                            <Text
                              key={idx}
                              style={[
                                styles.helpParagraph,
                                { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
                              ]}
                            >
                              {hint}
                            </Text>
                          ))}
                          {revealedHints < question.help.hints.length ? (
                            <Button
                              label="Mostrar próxima dica"
                              onPress={() => setRevealedHints((n) => n + 1)}
                              variant="outlineCyan"
                              size="teacher"
                            />
                          ) : null}
                        </View>
                      ) : null}

                      {helpTab === 'glossary' ? (
                        <View style={styles.helpList}>
                          {question.help.glossary.map((item) => (
                            <View key={item.term} style={styles.glossaryItem}>
                              <Text
                                style={[
                                  styles.glossaryTerm,
                                  { fontFamily: displayFont('bold'), fontSize: scaleFont(15) },
                                ]}
                              >
                                {item.term}
                              </Text>
                              <Text
                                style={[
                                  styles.helpParagraph,
                                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                                ]}
                              >
                                {item.def}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {helpTab === 'example' ? (
                        <Text
                          style={[
                            styles.helpParagraph,
                            { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
                          ]}
                        >
                          {question.help.example}
                        </Text>
                      ) : null}

                      <Pressable
                        onPress={() => void speakHelpContent(helpTab, revealedHints)}
                        accessibilityRole="button"
                        accessibilityLabel="Ouvir esta ajuda em voz alta"
                        style={({ pressed }) => [styles.audioPill, styles.helpAudioBtn, pressed && styles.pressed]}
                      >
                        <Volume2 size={16} color={colors.accentCyan} />
                        <Text
                          style={[
                            styles.audioPillText,
                            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                          ]}
                        >
                          Ouvir ajuda
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Navegação entre questões */}
            <View style={styles.navFooter}>
              <Button
                label="Anterior"
                onPress={() => goToQuestion(questionIndex - 1)}
                disabled={questionIndex === 0}
                variant="surface"
                size="student"
                leftIcon={<ArrowLeft size={18} color={colors.textSecondaryCard} />}
                style={styles.halfBtn}
              />
              <Button
                label={isLastQuestion ? 'Concluir' : 'Próxima'}
                onPress={() => goToQuestion(questionIndex + 1)}
                variant="outlineCyan"
                size="student"
                rightIcon={<ArrowRight size={18} color={colors.accentCyan} />}
                style={styles.halfBtn}
              />
            </View>
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    layout: {
      flex: 1,
      gap: spacing.lg,
      paddingBottom: 96,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: touchTargets.student,
      gap: spacing.sm,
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
    stopBtn: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1.5,
      borderColor: c.statusAmberBorder,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stopText: {
      color: c.statusAmberText,
      fontSize: 14,
    },
    focusBtn: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    focusBtnActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    focusBtnText: {
      color: c.textSecondaryCard,
      fontSize: 14,
    },
    focusBtnTextActive: {
      color: c.accentInk,
    },
    focusBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.lg,
      backgroundColor: c.accentCyanSoft,
      borderWidth: 1,
      borderColor: c.accentCyanBorder,
    },
    focusBannerText: {
      color: c.textPrimary,
      flex: 1,
    },
    focusExitText: {
      color: c.accentCyan,
      paddingLeft: spacing.md,
    },
    progressWrap: {
      gap: spacing.xs,
    },
    progressMeta: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    progressLabel: {
      color: c.textPrimary,
    },
    progressPercent: {
      color: c.textSecondary,
    },
    progressTrack: {
      flexDirection: 'row',
      gap: 6,
    },
    progressSegment: {
      flex: 1,
      height: 8,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
    },
    progressSegmentDone: {
      backgroundColor: c.statusEmeraldText,
    },
    progressSegmentCurrent: {
      backgroundColor: c.accentCyan,
    },
    questionHeader: {
      gap: spacing.md,
    },
    titleGroup: {
      alignItems: 'flex-start',
      gap: spacing.xs,
    },
    heading: {
      color: c.textPrimary,
      letterSpacing: -0.4,
    },
    instruction: {
      color: c.textSecondaryCard,
      lineHeight: 22,
    },
    toolsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    toolChip: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    toolChipActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    toolChipSpotlight: {
      borderColor: c.accentCyan,
      borderWidth: 2.5,
      transform: [{ scale: 1.03 }],
    },
    toolChipText: {
      color: c.textSecondaryCard,
    },
    toolChipTextActive: {
      color: c.accentInk,
    },
    readingCard: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      padding: spacing.lg,
      gap: spacing.md,
    },
    promptCard: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      padding: spacing.lg,
      gap: spacing.md,
    },
    spotlightBorder: {
      borderColor: c.accentCyan,
      borderWidth: 2.5,
    },
    readingCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    readingLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    eyebrow: {
      color: c.textSecondary,
      letterSpacing: 1.2,
    },
    audioPill: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyanSoft,
      borderWidth: 1.5,
      borderColor: c.accentCyanBorder,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    audioPillActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    audioPillText: {
      color: c.accentCyan,
    },
    audioPillTextActive: {
      color: c.accentInk,
    },
    sentencesList: {
      gap: spacing.sm,
    },
    sentenceRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.sm,
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    sentenceChunk: {
      backgroundColor: c.bgSurfaceSubtle,
      borderColor: c.borderSubtle,
      padding: spacing.md,
    },
    sentenceRowActive: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    chunkBadge: {
      width: 28,
      height: 28,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    chunkBadgeActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    chunkNum: {
      color: c.textPrimary,
    },
    chunkNumActive: {
      color: c.accentInk,
    },
    sentenceText: {
      flex: 1,
      color: c.textPrimary,
    },
    sentenceTextActive: {
      color: c.textPrimary,
    },
    tapHint: {
      color: c.textSecondary,
    },
    promptText: {
      color: c.textPrimary,
    },
    optionsList: {
      gap: spacing.sm,
    },
    optionCard: {
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
    },
    optionCardSelected: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2,
    },
    optionCardVoiceLit: {
      borderColor: c.accentCyan,
      borderWidth: 2.5,
      backgroundColor: c.accentCyanSoft,
    },
    optionCardCorrect: {
      backgroundColor: c.statusEmeraldSoft,
      borderColor: c.statusEmeraldBorder,
      borderWidth: 2,
    },
    optionCardReview: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
      borderWidth: 2,
    },
    optionLetterCircle: {
      width: 36,
      height: 36,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionLetterCircleSelected: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    optionLetterCircleCorrect: {
      backgroundColor: c.statusEmeraldText,
      borderColor: c.statusEmeraldText,
    },
    optionLetterCircleReview: {
      backgroundColor: c.statusAmberText,
      borderColor: c.statusAmberText,
    },
    optionLetterText: {
      color: c.textPrimary,
    },
    optionLetterTextSelected: {
      color: c.accentInk,
    },
    optionText: {
      flex: 1,
      color: c.textPrimary,
    },
    feedbackBox: {
      borderRadius: radii.lg,
      borderWidth: 1.5,
      padding: spacing.md,
      gap: spacing.sm,
    },
    feedbackBoxCorrect: {
      backgroundColor: c.statusEmeraldSoft,
      borderColor: c.statusEmeraldBorder,
    },
    feedbackBoxReview: {
      backgroundColor: c.statusAmberSoft,
      borderColor: c.statusAmberBorder,
    },
    feedbackTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    feedbackTitle: {
      flex: 1,
    },
    feedbackTitleCorrect: {
      color: c.statusEmeraldText,
    },
    feedbackTitleReview: {
      color: c.statusAmberText,
    },
    feedbackSpeakBtn: {
      width: 38,
      height: 38,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    feedbackBody: {
      color: c.textPrimary,
    },
    evidenceBox: {
      padding: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      gap: 4,
    },
    evidenceLabel: {
      color: c.textSecondary,
      letterSpacing: 1,
    },
    evidenceText: {
      color: c.textPrimary,
      lineHeight: 21,
    },
    retryRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    helpContainer: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
      overflow: 'hidden',
    },
    helpToggle: {
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    helpToggleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    helpToggleTitle: {
      color: c.textPrimary,
    },
    helpToggleHint: {
      color: c.accentCyan,
    },
    helpBody: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
      gap: spacing.md,
    },
    helpTabs: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    helpTabChip: {
      minHeight: 38,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    helpTabChipActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    helpTabText: {
      color: c.textSecondaryCard,
    },
    helpTabTextActive: {
      color: c.accentInk,
    },
    helpContentCard: {
      backgroundColor: c.bgSurfaceSubtle,
      borderRadius: radii.lg,
      padding: spacing.md,
      gap: spacing.md,
    },
    helpList: {
      gap: spacing.sm,
    },
    glossaryItem: {
      gap: 2,
    },
    glossaryTerm: {
      color: c.accentCyan,
    },
    helpParagraph: {
      color: c.textPrimary,
      lineHeight: 23,
    },
    helpAudioBtn: {
      alignSelf: 'flex-start',
    },
    navFooter: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingRight: 72,
    },
    halfBtn: {
      flex: 1,
    },
    summaryCard: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.statusEmeraldBorder,
      padding: spacing.xl,
      alignItems: 'center',
      gap: spacing.md,
    },
    summaryIcon: {
      width: 76,
      height: 76,
      borderRadius: radii.pill,
      backgroundColor: c.statusEmeraldSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryTitle: {
      color: c.textPrimary,
      textAlign: 'center',
    },
    summaryDesc: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      lineHeight: 26,
      maxWidth: 460,
    },
    summaryBadges: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    summaryActions: {
      width: '100%',
      maxWidth: 400,
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    pressed: {
      opacity: 0.85,
    },
  });
