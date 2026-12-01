import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AgentInteractionResponse,
  FrontendAction,
  UIContext,
} from '@/features/agent/types';
import {
  useVoiceInteraction,
  type UseVoiceInteractionResult,
  type VoiceActionOutcome,
} from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import type { CalibrationOptionKey } from '@/features/student/utils';
import type { ColorSchemeMode } from '@/theme/tokens';

export type CalibrationPreferenceCommand =
  | { kind: 'option'; key: CalibrationOptionKey; enabled: boolean }
  | { kind: 'theme'; mode: ColorSchemeMode };

export interface PendingCalibrationMacro {
  commands: CalibrationPreferenceCommand[];
  returnRoute: '/student/session' | '/student/welcome' | '/student/alphabet' | '/student/reading';
  autoApply: boolean;
}

export interface StudentVoiceScreenRegistration {
  screenKey: string;
  getUiContext: () => UIContext;
  onResponse: (response: AgentInteractionResponse) => VoiceActionOutcome | void;
  /** Permite sobrescrever o modo mãos-livres enquanto o aluno alterna opções nos Ajustes. */
  autoListenOverride?: boolean;
  /** Permite sobrescrever a permissão de resposta falada (ex.: ao desmarcar "Ouvir" nos Ajustes). */
  voiceReplyOverride?: boolean;
}

interface StudentVoiceContextValue {
  voice: UseVoiceInteractionResult;
  isDockVisible: boolean;
  isEmphasized: boolean;
  registerScreen: (registration: StudentVoiceScreenRegistration) => () => void;
  updateScreenRegistration: (registration: StudentVoiceScreenRegistration) => void;
  enqueueCalibrationMacro: (macro: PendingCalibrationMacro) => void;
  consumeCalibrationMacro: () => PendingCalibrationMacro | null;
  hasPendingCalibrationMacro: () => boolean;
  scheduleAutoListen: (delayMs?: number) => void;
  cancelListening: () => Promise<void>;
}

const StudentVoiceContext = createContext<StudentVoiceContextValue | null>(null);

const FALLBACK_UI_CONTEXT: UIContext = {
  current_screen: 'student_session',
  available_options: [],
  available_actions: ['NAVIGATE', 'SET_PREFERENCE', 'REPEAT_AUDIO', 'REQUEST_HINT', 'TOGGLE_MIC'],
};

/**
 * Extrai comandos estruturados de preferências (ouvir, ler-maior, falar, tema)
 * a partir das ações devolvidas pelo Agente ClarIA.
 */
export function extractCalibrationCommands(
  actions: FrontendAction[]
): CalibrationPreferenceCommand[] {
  const commands: CalibrationPreferenceCommand[] = [];

  for (const action of actions) {
    if (action.type === 'SET_PREFERENCE') {
      if (
        action.target_id === 'ouvir' ||
        action.target_id === 'ler-maior' ||
        action.target_id === 'falar'
      ) {
        const enabled =
          typeof action.params?.enabled === 'boolean' ? action.params.enabled : true;
        commands.push({ kind: 'option', key: action.target_id, enabled });
      } else if (
        action.target_id === 'theme' &&
        (action.params?.theme === 'light' || action.params?.theme === 'dark')
      ) {
        commands.push({ kind: 'theme', mode: action.params.theme });
      } else if (action.target_id === 'theme-light') {
        commands.push({ kind: 'theme', mode: 'light' });
      } else if (action.target_id === 'theme-dark') {
        commands.push({ kind: 'theme', mode: 'dark' });
      }
    } else if (action.target_id === 'theme-light') {
      commands.push({ kind: 'theme', mode: 'light' });
    } else if (action.target_id === 'theme-dark') {
      commands.push({ kind: 'theme', mode: 'dark' });
    }
  }

  return commands;
}

export function StudentVoiceProvider({ children }: { children: React.ReactNode }) {
  const { tabletStatus, isVoiceCompanionActive, isVoiceInputPreferred } =
    useStudentSession();
  const studentId =
    tabletStatus?.status === 'paired' ? (tabletStatus.student?.id ?? null) : null;

  const registrationRef = useRef<StudentVoiceScreenRegistration | null>(null);
  const pendingMacroRef = useRef<PendingCalibrationMacro | null>(null);
  const [activeScreenKey, setActiveScreenKey] = useState<string | null>(null);
  const [autoListenOverride, setAutoListenOverride] = useState<boolean | undefined>(
    undefined
  );
  const [voiceReplyOverride, setVoiceReplyOverride] = useState<boolean | undefined>(
    undefined
  );

  const effectiveAutoListen =
    autoListenOverride !== undefined ? autoListenOverride : isVoiceInputPreferred;
  const effectiveVoiceReply =
    voiceReplyOverride !== undefined ? voiceReplyOverride : isVoiceCompanionActive;

  const getUiContext = useCallback((): UIContext => {
    return registrationRef.current?.getUiContext() ?? FALLBACK_UI_CONTEXT;
  }, []);

  const onResponse = useCallback(
    (response: AgentInteractionResponse): VoiceActionOutcome | void => {
      return registrationRef.current?.onResponse(response);
    },
    []
  );

  const voice = useVoiceInteraction({
    studentId,
    getUiContext,
    onResponse,
    autoListenEnabled: effectiveAutoListen,
    allowVoiceReply: effectiveVoiceReply,
  });

  const cancelListeningRef = useRef(voice.cancelListening);
  useEffect(() => {
    cancelListeningRef.current = voice.cancelListening;
  }, [voice.cancelListening]);

  const registerScreen = useCallback((registration: StudentVoiceScreenRegistration) => {
    registrationRef.current = registration;
    setActiveScreenKey(registration.screenKey);
    setAutoListenOverride(registration.autoListenOverride);
    setVoiceReplyOverride(registration.voiceReplyOverride);

    return () => {
      if (registrationRef.current?.screenKey === registration.screenKey) {
        registrationRef.current = null;
        setActiveScreenKey(null);
        setAutoListenOverride(undefined);
        setVoiceReplyOverride(undefined);
        void cancelListeningRef.current();
      }
    };
  }, []);

  const updateScreenRegistration = useCallback(
    (registration: StudentVoiceScreenRegistration) => {
      if (registrationRef.current?.screenKey === registration.screenKey) {
        registrationRef.current = registration;
        setAutoListenOverride(registration.autoListenOverride);
        setVoiceReplyOverride(registration.voiceReplyOverride);
      }
    },
    []
  );

  const enqueueCalibrationMacro = useCallback((macro: PendingCalibrationMacro) => {
    pendingMacroRef.current = macro;
  }, []);

  const consumeCalibrationMacro = useCallback((): PendingCalibrationMacro | null => {
    const current = pendingMacroRef.current;
    pendingMacroRef.current = null;
    return current;
  }, []);

  const hasPendingCalibrationMacro = useCallback((): boolean => {
    return pendingMacroRef.current !== null;
  }, []);

  const isDockVisible = Boolean(studentId && activeScreenKey);

  const value = useMemo<StudentVoiceContextValue>(
    () => ({
      voice,
      isDockVisible,
      isEmphasized: effectiveAutoListen,
      registerScreen,
      updateScreenRegistration,
      enqueueCalibrationMacro,
      consumeCalibrationMacro,
      hasPendingCalibrationMacro,
      scheduleAutoListen: voice.scheduleAutoListen,
      cancelListening: voice.cancelListening,
    }),
    [
      consumeCalibrationMacro,
      effectiveAutoListen,
      enqueueCalibrationMacro,
      hasPendingCalibrationMacro,
      isDockVisible,
      registerScreen,
      updateScreenRegistration,
      voice,
    ]
  );

  return (
    <StudentVoiceContext.Provider value={value}>
      {children}
    </StudentVoiceContext.Provider>
  );
}

export function useStudentVoice(): StudentVoiceContextValue {
  const ctx = useContext(StudentVoiceContext);
  if (!ctx) {
    throw new Error('useStudentVoice deve ser utilizado dentro de StudentVoiceProvider.');
  }
  return ctx;
}
