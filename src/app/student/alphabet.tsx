import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { agentApi } from '@/features/agent/api';
import type {
  AgentInteractionResponse,
  AlphabetSpellingLetter,
  UIContext,
} from '@/features/agent/types';
import { AlphabetIllustration } from '@/features/alphabet/AlphabetIllustration';
import {
  ALPHABET_WORDS,
  FULL_ALPHABET,
  VOWELS,
  buildSpellingItems,
  formatDisplayWord,
  getPhoneticLetter,
} from '@/features/alphabet/data';
import { validateAlphabetLocally } from '@/features/alphabet/moderation';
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

type AlphabetSubview = 'letters' | 'words' | 'spelling';

const POLL_INTERVAL_MS = 4500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function StudentAlphabetScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setColorScheme } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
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

  const [subview, setSubview] = useState<AlphabetSubview>('letters');
  const [selectedLetter, setSelectedLetter] = useState<string>('A');
  const [activeWord, setActiveWord] = useState<string>('');
  const [spellingItems, setSpellingItems] = useState<AlphabetSpellingLetter[]>([]);
  const [spellingOrigin, setSpellingOrigin] = useState<'words' | 'custom'>('words');

  const [customInput, setCustomInput] = useState('');
  const [validatingInput, setValidatingInput] = useState(false);
  const [moderationWarning, setModerationWarning] = useState<string | null>(null);

  const [isSpeakingSequence, setIsSpeakingSequence] = useState(false);
  const [speakingWordIdx, setSpeakingWordIdx] = useState<number | null>(null);
  const [activeTileIdx, setActiveTileIdx] = useState<number | null>(null);
  const [spokenUntilIdx, setSpokenUntilIdx] = useState<number>(-1);
  const [wholeWordLit, setWholeWordLit] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [highlightedLetter, setHighlightedLetter] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(true);

  const sequenceIdRef = useRef(0);
  const planEntryRef = useRef(planAndRecordScreenEntry);
  useEffect(() => {
    planEntryRef.current = planAndRecordScreenEntry;
  }, [planAndRecordScreenEntry]);

  const cancelSequence = useCallback(async () => {
    sequenceIdRef.current += 1;
    setIsSpeakingSequence(false);
    setSpeakingWordIdx(null);
    setActiveTileIdx(null);
    setHighlightedLetter(null);
    setWholeWordLit(false);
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

  const speakLetterPhonetic = useCallback(
    async (letter: string) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setSpeakingWordIdx(null);
      try {
        await speakPtBr(`Letra ${getPhoneticLetter(letter)}.`, {
          studentId: studentId ?? undefined,
          rate: 0.98,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  /**
   * Percorre visualmente e em áudio as cinco vogais (A, E, I, O, U),
   * iluminando cada botão enquanto pronuncia de forma curta e firme em PT-BR.
   */
  const runVowelsTour = useCallback(async () => {
    const mySeq = ++sequenceIdRef.current;
    setIsSpeakingSequence(true);
    setSpotlight('vowels');
    setHighlightedLetter(null);

    for (const vowel of VOWELS) {
      void preloadSpeech(`Letra ${getPhoneticLetter(vowel)}.`, {
        studentId: studentId ?? undefined,
        rate: 0.98,
      });
    }

    try {
      await sleep(160);
      for (const vowel of VOWELS) {
        if (sequenceIdRef.current !== mySeq) return;
        setHighlightedLetter(vowel);
        await speakPtBr(`Letra ${getPhoneticLetter(vowel)}.`, {
          studentId: studentId ?? undefined,
          rate: 0.98,
        });
        if (sequenceIdRef.current !== mySeq) return;
        await sleep(220);
      }

      if (sequenceIdRef.current !== mySeq) return;
      setHighlightedLetter(null);
      await speakPtBr(
        'Agora toque em qualquer vogal ou me diga qual letra ou palavra você quer conhecer.',
        {
          studentId: studentId ?? undefined,
          rate: 0.96,
        }
      );
    } finally {
      if (sequenceIdRef.current === mySeq) {
        setHighlightedLetter(null);
        setSpotlight(null);
        setIsSpeakingSequence(false);
        scheduleAutoListen(500);
      }
    }
  }, [scheduleAutoListen, studentId]);

  const speakWordsList = useCallback(
    async (words: readonly string[], letterToAnnounce?: string) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setSpeakingWordIdx(null);

      // Pré-carrega palavras em paralelo para transição fluida
      for (const word of words) {
        void preloadSpeech(word, { studentId: studentId ?? undefined, rate: 0.94 });
      }

      try {
        if (letterToAnnounce) {
          await speakPtBr(`Letra ${getPhoneticLetter(letterToAnnounce)}.`, {
            studentId: studentId ?? undefined,
            rate: 0.98,
          });
          if (sequenceIdRef.current !== mySeq) return;
          await sleep(180);
        }

        for (let i = 0; i < words.length; i += 1) {
          if (sequenceIdRef.current !== mySeq) return;
          setSpeakingWordIdx(i);
          await speakPtBr(words[i], {
            studentId: studentId ?? undefined,
            rate: 0.94,
          });
          if (sequenceIdRef.current !== mySeq) return;
          if (i < words.length - 1) {
            await sleep(240);
          }
        }
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setSpeakingWordIdx(null);
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  const runSpellingSequence = useCallback(
    async (word: string, items: AlphabetSpellingLetter[]) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setActiveTileIdx(null);
      setSpokenUntilIdx(-1);
      setWholeWordLit(false);

      // Pré-carrega fonemas únicos + palavra inteira em paralelo
      const uniquePhonetics = new Set(
        items
          .filter((item) => item.is_letter)
          .map((item) => `${item.phonetic || getPhoneticLetter(item.char)}.`)
      );
      for (const ph of uniquePhonetics) {
        void preloadSpeech(ph, { studentId: studentId ?? undefined, rate: 1.0 });
      }
      void preloadSpeech(word, { studentId: studentId ?? undefined, rate: 0.94 });

      try {
        await sleep(140);
        if (sequenceIdRef.current !== mySeq) return;

        const letterCount = items.filter((item) => item.is_letter).length;

        for (let i = 0; i < items.length; i += 1) {
          if (sequenceIdRef.current !== mySeq) return;
          const item = items[i];
          if (!item.is_letter) {
            await sleep(160);
            continue;
          }
          setActiveTileIdx(i);
          setSpokenUntilIdx(i - 1);
          await speakPtBr(`${item.phonetic || getPhoneticLetter(item.char)}.`, {
            studentId: studentId ?? undefined,
            rate: 1.0,
          });
          if (sequenceIdRef.current !== mySeq) return;
          setSpokenUntilIdx(i);
          await sleep(130);
        }

        if (sequenceIdRef.current !== mySeq) return;

        // Se for uma palavra (2+ letras), ilumina tudo e pronuncia a palavra completa
        if (letterCount > 1) {
          setActiveTileIdx(null);
          setWholeWordLit(true);
          await sleep(180);
          if (sequenceIdRef.current !== mySeq) return;
          await speakPtBr(word, {
            studentId: studentId ?? undefined,
            rate: 0.94,
          });
        } else {
          setActiveTileIdx(null);
          setWholeWordLit(true);
        }
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setActiveTileIdx(null);
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  const speakWholeWordOnly = useCallback(
    async (word: string) => {
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setActiveTileIdx(null);
      setWholeWordLit(true);
      try {
        await speakPtBr(word, {
          studentId: studentId ?? undefined,
          rate: 0.94,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  const speakSingleTile = useCallback(
    async (idx: number, item: AlphabetSpellingLetter) => {
      if (!item.is_letter) return;
      const mySeq = ++sequenceIdRef.current;
      setIsSpeakingSequence(true);
      setWholeWordLit(false);
      setActiveTileIdx(idx);
      try {
        await speakPtBr(`${item.phonetic || getPhoneticLetter(item.char)}.`, {
          studentId: studentId ?? undefined,
          rate: 1.0,
        });
      } finally {
        if (sequenceIdRef.current === mySeq) {
          setActiveTileIdx(null);
          setIsSpeakingSequence(false);
        }
      }
    },
    [studentId]
  );

  const openLetterWords = useCallback(
    (letter: string, autoSpeak = true) => {
      const upper = letter.toUpperCase();
      const words = ALPHABET_WORDS[upper];
      if (!words) return;
      void cancelListening();
      void cancelSequence();
      setModerationWarning(null);
      setSelectedLetter(upper);
      setSubview('words');
      if (autoSpeak) {
        void speakWordsList(words, upper);
      }
    },
    [cancelListening, cancelSequence, speakWordsList]
  );

  const openWordSpelling = useCallback(
    (
      word: string,
      origin: 'words' | 'custom',
      explicitSpelling?: AlphabetSpellingLetter[]
    ) => {
      const display = formatDisplayWord(word);
      if (!display) return;
      const items =
        explicitSpelling && explicitSpelling.length > 0
          ? explicitSpelling
          : buildSpellingItems(display);

      void cancelListening();
      void cancelSequence();
      setModerationWarning(null);
      setActiveWord(display);
      setSpellingItems(items);
      setSpellingOrigin(origin);
      setSpokenUntilIdx(-1);
      setWholeWordLit(false);
      setSubview('spelling');
      void runSpellingSequence(display, items);
    },
    [cancelListening, cancelSequence, runSpellingSequence]
  );

  const handleSubmitCustomText = useCallback(
    async (rawOverride?: string) => {
      const raw = (rawOverride ?? customInput).trim();
      if (!raw) {
        setModerationWarning('Digite uma letra ou palavra para ouvir e soletrar.');
        return;
      }

      Keyboard.dismiss();
      void cancelListening();
      await cancelSequence();
      setModerationWarning(null);
      setValidatingInput(true);

      try {
        // 1. Pré-checagem local instantânea (bloqueia palavras ilícitas mesmo offline)
        const localCheck = validateAlphabetLocally(raw);
        if (!localCheck.allowed) {
          setModerationWarning(
            localCheck.message ??
              'Essa palavra não pode ser usada nesta atividade. Tente outra palavra do dia a dia.'
          );
          if (isVoiceCompanionActive) {
            void speakPtBr('Vamos escolher outra palavra do dia a dia para praticar.', {
              studentId: studentId ?? undefined,
            });
          }
          return;
        }

        // 2. Validação autoritativa no backend (filtro lexical + moderação semântica Gemini)
        let verified = localCheck;
        try {
          verified = await agentApi.validateAlphabetWord(raw, studentId ?? undefined);
        } catch {
          // Mantém o resultado local caso haja oscilação momentânea de rede
        }

        if (!verified.allowed) {
          setModerationWarning(
            verified.message ??
              'Essa palavra não pode ser usada nesta atividade. Tente outra palavra do dia a dia.'
          );
          if (isVoiceCompanionActive) {
            void speakPtBr('Vamos escolher outra palavra do dia a dia para praticar.', {
              studentId: studentId ?? undefined,
            });
          }
          return;
        }

        setCustomInput('');
        if (verified.kind === 'letter') {
          const upper = verified.display_text.toUpperCase();
          if (ALPHABET_WORDS[upper]) {
            openLetterWords(upper, true);
          } else {
            openWordSpelling(verified.display_text, 'custom', verified.spelling);
          }
          return;
        }

        openWordSpelling(verified.display_text, 'custom', verified.spelling);
      } finally {
        setValidatingInput(false);
      }
    },
    [
      cancelListening,
      cancelSequence,
      customInput,
      isVoiceCompanionActive,
      openLetterWords,
      openWordSpelling,
      studentId,
    ]
  );

  const handleBack = useCallback(() => {
    void cancelListening();
    void cancelSequence();
    if (subview === 'spelling') {
      if (spellingOrigin === 'words') {
        setSubview('words');
      } else {
        setSubview('letters');
      }
      return;
    }
    if (subview === 'words') {
      setSubview('letters');
      return;
    }
    router.back();
  }, [cancelListening, cancelSequence, spellingOrigin, subview]);

  const buildVoiceRegistration = useCallback(
    () => ({
      screenKey: 'alphabet',
      getUiContext: (): UIContext => {
        const visibleWords = subview === 'words' ? [...(ALPHABET_WORDS[selectedLetter] ?? [])] : [];
        const dynamicOptions =
          subview === 'words'
            ? [
                { id: 'read-all-words', label: 'ouvir todas', text: 'Ouvir todas as palavras' },
                ...visibleWords.map((w) => ({
                  id: `word-${w}`,
                  label: w.toLowerCase(),
                  text: `Soletrar a palavra ${w}`,
                })),
                { id: 'alphabet', label: 'letras', text: 'Voltar para todas as letras' },
              ]
            : subview === 'spelling'
              ? [
                  { id: 'spell-again', label: 'soletrar', text: 'Soletrar novamente' },
                  { id: 'speak-whole-word', label: 'palavra', text: 'Ouvir só a palavra inteira' },
                  { id: 'choose-another', label: 'outra', text: 'Escolher outra letra ou palavra' },
                ]
              : [
                  { id: 'vowels', label: 'vogais', text: 'As cinco vogais: A, E, I, O, U' },
                  { id: 'alphabet', label: 'alfabeto', text: 'Todas as letras de A a Z' },
                  {
                    id: 'custom-input',
                    label: 'palavra',
                    text: 'Digitar ou soletrar qualquer letra ou palavra',
                  },
                  ...VOWELS.map((v) => ({
                    id: `letter-${v}`,
                    label: v,
                    text: `Abrir vogal ${v}`,
                  })),
                ];

        return {
          current_screen: 'student_alphabet',
          available_options: dynamicOptions,
          available_actions: [
            'ACTIVITY_ACTION',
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
            subview,
            selected_letter: selectedLetter,
            visible_words: visibleWords,
            active_word: activeWord,
            vowels: [...VOWELS],
            dialogue_memory: getAgentDialogueMetadata(),
          },
        };
      },
      onResponse: (response: AgentInteractionResponse): VoiceActionOutcome => {
        // 1. Prioridade absoluta: Action Dispatcher da atividade (ACTIVITY_ACTION)
        const activityAction = response.frontend_actions.find(
          (a) => a.type === 'ACTIVITY_ACTION'
        );
        if (activityAction) {
          const params = activityAction.params ?? {};
          const command = String(params.command ?? '').trim().toLowerCase();

          if (command === 'teach_vowels' || command === 'highlight_vowels') {
            setSubview('letters');
            setSpotlight('vowels');
            return {
              afterSpeechAction: () => {
                if (command === 'teach_vowels') {
                  void runVowelsTour();
                } else {
                  setSpotlight(null);
                }
              },
            };
          }

          if (command === 'open_letter') {
            const rawLetter = String(params.letter ?? params.text ?? '').trim();
            const upper = rawLetter.charAt(0).toUpperCase();
            if (upper) {
              setSubview('letters');
              setHighlightedLetter(upper);
              return {
                afterSpeechAction: () => {
                  setHighlightedLetter(null);
                  if (ALPHABET_WORDS[upper]) {
                    openLetterWords(upper, true);
                  } else {
                    void handleSubmitCustomText(rawLetter);
                  }
                },
              };
            }
          }

          if (command === 'spell_word') {
            const targetWord = String(params.word ?? params.text ?? '').trim();
            if (targetWord) {
              if (subview === 'letters') {
                // Mostra visualmente a ClarIA colocando a palavra no campo antes de abrir a soletração
                setCustomInput(formatDisplayWord(targetWord));
                setSpotlight('custom-input');
              }
              return {
                afterSpeechAction: () => {
                  setSpotlight(null);
                  void handleSubmitCustomText(targetWord);
                },
              };
            }
          }

          if (command === 'speak_word') {
            const targetWord = String(params.word ?? activeWord ?? '').trim();
            if (targetWord) {
              return {
                afterSpeechAction: () => {
                  void speakWholeWordOnly(formatDisplayWord(targetWord));
                },
              };
            }
          }

          if (command === 'read_letter_words') {
            const letterToRead =
              String(params.letter ?? selectedLetter ?? 'A')
                .trim()
                .charAt(0)
                .toUpperCase() || 'A';
            const words = ALPHABET_WORDS[letterToRead];
            if (words) {
              setSelectedLetter(letterToRead);
              setSubview('words');
              return {
                afterSpeechAction: () => {
                  void speakWordsList(words, letterToRead);
                },
              };
            }
          }

          if (command === 'show_letters' || command === 'highlight_alphabet') {
            setSubview('letters');
            setSpotlight(command === 'highlight_alphabet' ? 'alphabet' : 'vowels');
            return {
              afterSpeechAction: () => {
                setSpotlight(null);
              },
            };
          }
        }

        // 2. Seleção direta de opções visíveis (SELECT_OPTION / HIGHLIGHT_ELEMENT)
        const selectAction = response.frontend_actions.find(
          (a) => a.type === 'SELECT_OPTION' || a.type === 'HIGHLIGHT_ELEMENT'
        );
        if (selectAction?.target_id) {
          const targetId = selectAction.target_id;
          if (targetId === 'vowels') {
            setSubview('letters');
            setSpotlight('vowels');
            return {
              afterSpeechAction: () => void runVowelsTour(),
            };
          }
          if (targetId.startsWith('letter-')) {
            const chosen = targetId.slice('letter-'.length).toUpperCase();
            if (ALPHABET_WORDS[chosen]) {
              setHighlightedLetter(chosen);
              return {
                afterSpeechAction: () => {
                  setHighlightedLetter(null);
                  openLetterWords(chosen, true);
                },
              };
            }
          }
          if (targetId.startsWith('word-')) {
            const chosenWord = targetId.slice('word-'.length);
            if (chosenWord) {
              return {
                afterSpeechAction: () => openWordSpelling(chosenWord, 'words'),
              };
            }
          }
          if (targetId === 'read-all-words') {
            const words = ALPHABET_WORDS[selectedLetter];
            if (words) {
              return {
                afterSpeechAction: () => void speakWordsList(words, selectedLetter),
              };
            }
          }
          if (targetId === 'spell-again' && activeWord) {
            return {
              afterSpeechAction: () => void runSpellingSequence(activeWord, spellingItems),
            };
          }
          if (targetId === 'speak-whole-word' && activeWord) {
            return {
              afterSpeechAction: () => void speakWholeWordOnly(activeWord),
            };
          }
          if (targetId === 'choose-another' || targetId === 'alphabet') {
            setSubview('letters');
            return {};
          }
        }

        // 3. Preferências explícitas de acessibilidade (volta automaticamente para o Alfabeto!)
        const prefCommands = extractCalibrationCommands(response.frontend_actions);
        const hasOptionCommands = prefCommands.some((cmd) => cmd.kind === 'option');
        if (hasOptionCommands) {
          enqueueCalibrationMacro({
            commands: prefCommands,
            returnRoute: '/student/alphabet',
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

        // 4. Repetição e navegação global
        for (const action of response.frontend_actions) {
          if (action.type === 'REPEAT_AUDIO') {
            if (subview === 'spelling' && activeWord) {
              return {
                skipDefaultSpeech: true,
                afterSpeechAction: () => {
                  void runSpellingSequence(activeWord, spellingItems);
                },
              };
            }
            if (subview === 'words') {
              const words = ALPHABET_WORDS[selectedLetter];
              if (words) {
                return {
                  skipDefaultSpeech: true,
                  afterSpeechAction: () => {
                    void speakWordsList(words, selectedLetter);
                  },
                };
              }
            }
            if (subview === 'letters') {
              return {
                skipDefaultSpeech: true,
                afterSpeechAction: () => {
                  void runVowelsTour();
                },
              };
            }
          }
          if (action.type === 'NAVIGATE') {
            const navRoute = String(action.params?.route ?? '');
            if (navRoute === 'back' || navRoute === '/student/session') {
              return {
                willNavigate: true,
                afterSpeechAction: () => handleBack(),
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
      activeWord,
      cancelSequence,
      enqueueCalibrationMacro,
      getAgentDialogueMetadata,
      handleBack,
      handleSubmitCustomText,
      openLetterWords,
      openWordSpelling,
      runSpellingSequence,
      runVowelsTour,
      selectedLetter,
      setColorScheme,
      speakWholeWordOnly,
      speakWordsList,
      spellingItems,
      student,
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

      void planEntryRef.current('alphabet').then((plan) => {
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
    return <ClarIALoadingScreen message="Carregando atividade de alfabeto..." />;
  }

  if (isDisconnecting || !student || !tabletStatus) {
    return <ClarIALoadingScreen message="Encerrando sua sessão..." />;
  }

  const currentWords = ALPHABET_WORDS[selectedLetter] ?? [];
  const isLongWord = spellingItems.length >= 9;

  return (
    <ScreenContainer scroll maxWidth={760}>
      <View style={styles.layout}>
        {/* Cabeçalho limpo */}
        <View style={styles.header}>
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel={
              subview === 'spelling'
                ? 'Voltar para as palavras'
                : subview === 'words'
                  ? 'Voltar para as letras'
                  : 'Voltar para os módulos'
            }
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
            <View style={styles.headerSpacer} />
          )}
        </View>

        {/* SUB-VISÃO 1: EXPLORAR LETRAS + INSERIR LETRA OU PALAVRA */}
        {subview === 'letters' ? (
          <>
            <View style={styles.intro}>
              <Text
                style={[
                  styles.heading,
                  {
                    fontFamily: displayFont('bold'),
                    fontSize: scaleFont(30),
                    lineHeight: scaleFont(38),
                  },
                ]}
              >
                Alfabeto e Palavras
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(16) },
                ]}
              >
                Toque em uma letra para ouvir e ver imagens, ou digite uma palavra para soletrar.
              </Text>
            </View>

            {/* Campo seguro para inserir qualquer letra ou palavra */}
            <View
              style={[
                styles.customCard,
                spotlight === 'custom-input' && styles.spotlightCard,
              ]}
            >
              <View style={styles.customHeader}>
                <Sparkles size={18} color={colors.accentCyan} />
                <Text
                  style={[
                    styles.sectionTitle,
                    { fontFamily: displayFont('bold'), fontSize: scaleFont(17) },
                  ]}
                >
                  Digite uma letra ou palavra
                </Text>
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  value={customInput}
                  onChangeText={(text) => {
                    setCustomInput(text);
                    if (moderationWarning) setModerationWarning(null);
                  }}
                  placeholder="Ex.: A, Casa, Escola, Família..."
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={24}
                  returnKeyType="search"
                  onSubmitEditing={() => void handleSubmitCustomText()}
                  accessibilityLabel="Digite uma letra ou palavra para ouvir e soletrar"
                  style={[
                    styles.customInput,
                    {
                      fontFamily: bodyFont('medium'),
                      fontSize: scaleFont(17),
                    },
                  ]}
                />
                <Button
                  label="Ouvir"
                  onPress={() => void handleSubmitCustomText()}
                  loading={validatingInput}
                  variant="primary"
                  size="student"
                  leftIcon={<Search size={18} color={colors.accentInk} />}
                  style={styles.submitBtn}
                />
              </View>

              {moderationWarning ? (
                <View style={styles.warningBox} accessibilityRole="alert">
                  <ShieldAlert size={18} color={colors.statusAmberText} />
                  <Text
                    style={[
                      styles.warningText,
                      { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                    ]}
                  >
                    {moderationWarning}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* As 5 Vogais em destaque (com ilustrações vetoriais originais) */}
            <View
              style={[
                styles.sectionBlock,
                spotlight === 'vowels' && styles.spotlightCard,
              ]}
            >
              <Text
                style={[
                  styles.sectionEyebrow,
                  { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                ]}
              >
                AS CINCO VOGAIS
              </Text>
              <View style={styles.vowelsRow}>
                {VOWELS.map((vowel) => {
                  const isVowelLit = highlightedLetter === vowel;
                  return (
                    <Pressable
                      key={vowel}
                      onPress={() => openLetterWords(vowel, true)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isVowelLit }}
                      accessibilityLabel={`Abrir vogal ${vowel} e ouvir suas palavras`}
                      style={({ pressed }) => [
                        styles.vowelCard,
                        isVowelLit && styles.vowelCardHighlighted,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.vowelGlyph,
                          isVowelLit && styles.vowelGlyphHighlighted,
                          {
                            fontFamily: displayFont('extrabold'),
                            fontSize: scaleFont(34),
                          },
                        ]}
                      >
                        {vowel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Alfabeto completo A–Z */}
            <View
              style={[
                styles.sectionBlock,
                spotlight === 'alphabet' && styles.spotlightCard,
              ]}
            >
              <Text
                style={[
                  styles.sectionEyebrow,
                  { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                ]}
              >
                TODAS AS LETRAS (A–Z)
              </Text>
              <View style={styles.alphabetGrid}>
                {FULL_ALPHABET.map((letter) => {
                  const isLetterLit = highlightedLetter === letter;
                  return (
                    <Pressable
                      key={letter}
                      onPress={() => openLetterWords(letter, true)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isLetterLit }}
                      accessibilityLabel={`Letra ${letter}. Toque para ouvir e ver palavras.`}
                      style={({ pressed }) => [
                        styles.letterKey,
                        isLetterLit && styles.letterKeyHighlighted,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.letterKeyText,
                          isLetterLit && styles.letterKeyTextHighlighted,
                          {
                            fontFamily: displayFont('bold'),
                            fontSize: scaleFont(22),
                          },
                        ]}
                      >
                        {letter}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : null}

        {/* SUB-VISÃO 2: PALAVRAS E IMAGENS DA LETRA ESCOLHIDA */}
        {subview === 'words' ? (
          <>
            <View style={styles.letterHero}>
              <Pressable
                onPress={() => void speakLetterPhonetic(selectedLetter)}
                accessibilityRole="button"
                accessibilityLabel={`Letra ${selectedLetter}. Toque para ouvir o som da letra.`}
                style={({ pressed }) => [styles.activeLetterBadge, pressed && styles.pressed]}
              >
                <Text
                  style={[
                    styles.activeLetterText,
                    {
                      fontFamily: displayFont('extrabold'),
                      fontSize: scaleFont(58),
                    },
                  ]}
                >
                  {selectedLetter}
                </Text>
                <View style={styles.activeLetterSound}>
                  <Volume2 size={16} color={colors.accentCyan} />
                  <Text
                    style={[
                      styles.activeLetterPhonetic,
                      { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
                    ]}
                  >
                    {getPhoneticLetter(selectedLetter)}
                  </Text>
                </View>
              </Pressable>

              <Text
                style={[
                  styles.subtitle,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(16) },
                ]}
              >
                Toque em uma imagem para ouvir e soletrar a palavra.
              </Text>

              <Button
                label="Ouvir todas as palavras"
                onPress={() => void speakWordsList(currentWords, selectedLetter)}
                variant="outlineCyan"
                size="student"
                leftIcon={<Volume2 size={18} color={colors.accentCyan} />}
              />
            </View>

            <View style={styles.wordsGrid}>
              {currentWords.map((word, index) => {
                const isCardSpeaking = speakingWordIdx === index;
                return (
                  <Pressable
                    key={word}
                    onPress={() => openWordSpelling(word, 'words')}
                    accessibilityRole="button"
                    accessibilityLabel={`Soletrar a palavra ${word}`}
                    style={({ pressed }) => [
                      styles.wordCard,
                      isCardSpeaking && styles.wordCardSpeaking,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.wordSoundBadge,
                        isCardSpeaking && styles.wordSoundBadgeActive,
                      ]}
                    >
                      <Volume2
                        size={16}
                        color={isCardSpeaking ? colors.accentInk : colors.textSecondaryCard}
                      />
                    </View>
                    <AlphabetIllustration word={word} size={82} />
                    <Text
                      style={[
                        styles.wordLabel,
                        {
                          fontFamily: displayFont('bold'),
                          fontSize: scaleFont(21),
                        },
                      ]}
                    >
                      {word}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {/* SUB-VISÃO 3: SOLETRAÇÃO GUIADA + PALAVRA INTEIRA */}
        {subview === 'spelling' ? (
          <View style={styles.spellingStage}>
            <Pressable
              onPress={() => void runSpellingSequence(activeWord, spellingItems)}
              accessibilityRole="button"
              accessibilityLabel={`Repetir soletração de ${activeWord}`}
              style={({ pressed }) => [
                styles.spellingVisualCard,
                wholeWordLit && styles.spellingVisualCardComplete,
                pressed && styles.pressed,
              ]}
            >
              <AlphabetIllustration word={activeWord} size={104} />
              <Text
                style={[
                  styles.spellingWordHeading,
                  {
                    fontFamily: displayFont('extrabold'),
                    fontSize: scaleFont(28),
                  },
                ]}
              >
                {activeWord}
              </Text>
              <Text
                style={[
                  styles.spellingHint,
                  { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                ]}
              >
                Toque em qualquer letra abaixo para ouvir o som dela
              </Text>
            </Pressable>

            <View style={styles.tilesWrap} accessibilityLabel={`Soletração de ${activeWord}`}>
              {spellingItems.map((item, idx) => {
                if (!item.is_letter) {
                  return (
                    <View key={`${item.char}-${idx}`} style={styles.spaceTile}>
                      <Text
                        style={[
                          styles.spaceGlyph,
                          { fontFamily: displayFont('bold'), fontSize: scaleFont(24) },
                        ]}
                      >
                        {item.char === '-' ? '–' : ' '}
                      </Text>
                    </View>
                  );
                }

                const isActive = activeTileIdx === idx;
                const isSpoken = !wholeWordLit && spokenUntilIdx >= idx && !isActive;

                return (
                  <Pressable
                    key={`${item.char}-${idx}`}
                    onPress={() => void speakSingleTile(idx, item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Letra ${item.display}. Toque para ouvir.`}
                    style={({ pressed }) => [
                      styles.letterTile,
                      isLongWord && styles.letterTileCompact,
                      isSpoken && styles.letterTileSpoken,
                      isActive && styles.letterTileActive,
                      wholeWordLit && styles.letterTileComplete,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.letterTileGlyph,
                        isActive && styles.letterTileGlyphActive,
                        wholeWordLit && styles.letterTileGlyphComplete,
                        {
                          fontFamily: displayFont('extrabold'),
                          fontSize: scaleFont(isLongWord ? 26 : 34),
                        },
                      ]}
                    >
                      {item.display}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.spellingActions}>
              <Button
                label="Soletrar de novo"
                onPress={() => void runSpellingSequence(activeWord, spellingItems)}
                variant="primary"
                size="studentPrimary"
                leftIcon={<RotateCcw size={20} color={colors.accentInk} />}
                fullWidth
              />
              {spellingItems.filter((item) => item.is_letter).length > 1 ? (
                <Button
                  label="Ouvir só a palavra"
                  onPress={() => void speakWholeWordOnly(activeWord)}
                  variant="outlineCyan"
                  size="student"
                  leftIcon={<Volume2 size={20} color={colors.accentCyan} />}
                  fullWidth
                />
              ) : null}
              <Button
                label="Escolher outra letra ou palavra"
                onPress={() => {
                  void cancelSequence();
                  setSubview('letters');
                }}
                variant="surface"
                size="student"
                fullWidth
              />
            </View>
          </View>
        ) : null}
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
    headerSpacer: {
      width: 72,
    },
    intro: {
      alignItems: 'center',
      gap: spacing.xs,
    },
    heading: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.6,
    },
    subtitle: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      maxWidth: 520,
      lineHeight: 24,
    },
    customCard: {
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      padding: spacing.lg,
      gap: spacing.md,
    },
    spotlightCard: {
      borderColor: c.accentCyan,
      borderWidth: 2,
      backgroundColor: c.accentCyanSoft,
    },
    customHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    sectionTitle: {
      color: c.textPrimary,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    customInput: {
      flex: 1,
      minHeight: touchTargets.student,
      backgroundColor: c.bgCanvas,
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      paddingHorizontal: spacing.md,
      color: c.textPrimary,
    },
    submitBtn: {
      minWidth: 112,
      borderRadius: radii.lg,
    },
    warningBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1.5,
      borderColor: c.statusAmberBorder,
    },
    warningText: {
      flex: 1,
      color: c.statusAmberText,
      lineHeight: 20,
    },
    sectionBlock: {
      gap: spacing.sm,
      borderRadius: radii.xl,
      padding: spacing.xs,
    },
    sectionEyebrow: {
      color: c.textSecondary,
      letterSpacing: 1.2,
    },
    vowelsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    vowelCard: {
      flexGrow: 1,
      flexBasis: 60,
      minHeight: 78,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 2,
      borderColor: c.accentCyanBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vowelCardHighlighted: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
      borderWidth: 2.5,
      transform: [{ scale: 1.08 }],
    },
    vowelGlyph: {
      color: c.accentCyan,
    },
    vowelGlyphHighlighted: {
      color: c.accentInk,
    },
    alphabetGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    letterKey: {
      width: 56,
      height: 56,
      borderRadius: radii.md,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterKeyHighlighted: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
      borderWidth: 2,
      transform: [{ scale: 1.08 }],
    },
    letterKeyText: {
      color: c.textPrimary,
    },
    letterKeyTextHighlighted: {
      color: c.accentInk,
    },
    letterHero: {
      alignItems: 'center',
      gap: spacing.md,
    },
    activeLetterBadge: {
      minWidth: 148,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.xl,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 2,
      borderColor: c.accentCyan,
      alignItems: 'center',
      gap: spacing.xs,
    },
    activeLetterText: {
      color: c.textPrimary,
      lineHeight: 64,
    },
    activeLetterSound: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    activeLetterPhonetic: {
      color: c.accentCyan,
    },
    wordsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    wordCard: {
      flexGrow: 1,
      flexBasis: 150,
      minHeight: 176,
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      padding: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      position: 'relative',
    },
    wordCardSpeaking: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2.5,
      transform: [{ scale: 1.02 }],
    },
    wordSoundBadge: {
      position: 'absolute',
      top: spacing.sm,
      right: spacing.sm,
      width: 32,
      height: 32,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wordSoundBadgeActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    wordLabel: {
      color: c.textPrimary,
      textAlign: 'center',
    },
    spellingStage: {
      alignItems: 'center',
      gap: spacing.xl,
    },
    spellingVisualCard: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.xl,
      alignItems: 'center',
      gap: spacing.sm,
    },
    spellingVisualCardComplete: {
      borderColor: c.statusEmeraldBorder,
      backgroundColor: c.statusEmeraldSoft,
    },
    spellingWordHeading: {
      color: c.textPrimary,
      textAlign: 'center',
    },
    spellingHint: {
      color: c.textSecondaryCard,
      textAlign: 'center',
    },
    tilesWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
      width: '100%',
    },
    spaceTile: {
      width: 24,
      height: 68,
      alignItems: 'center',
      justifyContent: 'center',
    },
    spaceGlyph: {
      color: c.textSecondary,
    },
    letterTile: {
      minWidth: 62,
      height: 74,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurface,
      borderWidth: 2,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterTileCompact: {
      minWidth: 46,
      height: 60,
      paddingHorizontal: spacing.xs,
    },
    letterTileSpoken: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyanBorder,
    },
    letterTileActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
      transform: [{ scale: 1.08 }],
    },
    letterTileComplete: {
      backgroundColor: c.statusEmeraldSoft,
      borderColor: c.statusEmeraldBorder,
    },
    letterTileGlyph: {
      color: c.textPrimary,
    },
    letterTileGlyphActive: {
      color: c.accentInk,
    },
    letterTileGlyphComplete: {
      color: c.statusEmeraldText,
    },
    spellingActions: {
      width: '100%',
      maxWidth: 420,
      gap: spacing.sm,
    },
    pressed: {
      opacity: 0.84,
    },
  });
