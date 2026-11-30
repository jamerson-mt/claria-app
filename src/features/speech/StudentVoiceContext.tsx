import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AgentInteractionResponse, UIContext } from '@/features/agent/types';
import {
  useVoiceInteraction,
  type UseVoiceInteractionResult,
  type VoiceActionOutcome,
} from '@/features/speech/useVoiceInteraction';
import { useStudentSession } from '@/features/student/StudentSessionContext';

export interface StudentVoiceScreenRegistration {
  screenKey: string;
  getUiContext: () => UIContext;
  onResponse: (response: AgentInteractionResponse) => VoiceActionOutcome | void;
  /** Permite sobrescrever o modo mãos-livres enquanto o aluno alterna opções nos Ajustes. */
  autoListenOverride?: boolean;
}

interface StudentVoiceContextValue {
  voice: UseVoiceInteractionResult;
  isDockVisible: boolean;
  isEmphasized: boolean;
  registerScreen: (registration: StudentVoiceScreenRegistration) => () => void;
  updateScreenRegistration: (registration: StudentVoiceScreenRegistration) => void;
  scheduleAutoListen: (delayMs?: number) => void;
  cancelListening: () => Promise<void>;
}

const StudentVoiceContext = createContext<StudentVoiceContextValue | null>(null);

const FALLBACK_UI_CONTEXT: UIContext = {
  current_screen: 'student_session',
  available_options: [],
  available_actions: ['NAVIGATE', 'REPEAT_AUDIO', 'REQUEST_HINT', 'TOGGLE_MIC'],
};

export function StudentVoiceProvider({ children }: { children: React.ReactNode }) {
  const { tabletStatus, isVoiceInputPreferred } = useStudentSession();
  const studentId =
    tabletStatus?.status === 'paired' ? (tabletStatus.student?.id ?? null) : null;

  const registrationRef = useRef<StudentVoiceScreenRegistration | null>(null);
  const [activeScreenKey, setActiveScreenKey] = useState<string | null>(null);
  const [autoListenOverride, setAutoListenOverride] = useState<boolean | undefined>(
    undefined
  );

  const effectiveAutoListen =
    autoListenOverride !== undefined ? autoListenOverride : isVoiceInputPreferred;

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
  });

  const cancelListeningRef = useRef(voice.cancelListening);
  useEffect(() => {
    cancelListeningRef.current = voice.cancelListening;
  }, [voice.cancelListening]);

  const registerScreen = useCallback((registration: StudentVoiceScreenRegistration) => {
    registrationRef.current = registration;
    setActiveScreenKey(registration.screenKey);
    setAutoListenOverride(registration.autoListenOverride);

    return () => {
      if (registrationRef.current?.screenKey === registration.screenKey) {
        registrationRef.current = null;
        setActiveScreenKey(null);
        setAutoListenOverride(undefined);
        void cancelListeningRef.current();
      }
    };
  }, []);

  const updateScreenRegistration = useCallback(
    (registration: StudentVoiceScreenRegistration) => {
      if (registrationRef.current?.screenKey === registration.screenKey) {
        registrationRef.current = registration;
        setAutoListenOverride(registration.autoListenOverride);
      }
    },
    []
  );

  const isDockVisible = Boolean(studentId && activeScreenKey);

  const value = useMemo<StudentVoiceContextValue>(
    () => ({
      voice,
      isDockVisible,
      isEmphasized: effectiveAutoListen,
      registerScreen,
      updateScreenRegistration,
      scheduleAutoListen: voice.scheduleAutoListen,
      cancelListening: voice.cancelListening,
    }),
    [
      effectiveAutoListen,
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
