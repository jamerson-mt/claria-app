import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { accessApi } from '@/features/access/api';
import type {
  PublicClassroomSummary,
  StudentResponse,
  TabletStatusResponse,
} from '@/features/access/types';
import type { UIAdaptations } from '@/features/agent/types';
import {
  createEmptyDialogueMemory,
  loadDialogueMemory,
  planScreenGuidance,
  recordScreenVisit,
  saveDialogueMemory,
  serializeDialogueMemoryForAgent,
  type ScreenGuidancePlan,
  type StudentDialogueMemory,
  type StudentScreenKey,
} from '@/features/speech/dialogueMemory';
import { stopSpeaking } from '@/features/speech/speechService';
import { storage } from '@/services/storage';
import { useClarIATheme } from '@/theme/ThemeContext';

const DEVICE_ID_KEY = 'claria_tablet_device_id_v1';
const CLASSROOM_ID_KEY = 'claria_tablet_classroom_id_v1';

function createDeviceId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `tablet-${Date.now().toString(36)}-${random}`;
}

function computeVoiceCompanionActive(
  student: StudentResponse | null,
  adaptations: UIAdaptations | null
): boolean {
  if (!student) return false;
  // Após calibrado pelo aluno, respeita estritamente se "Ouvir a ClarIA" está ativo
  if (student.calibrated) {
    return student.preferences.includes('ouvir');
  }
  // No primeiro acesso (ainda não calibrado), a voz de acompanhamento já vem ativa por padrão
  if (adaptations) {
    return adaptations.auto_read_aloud;
  }
  return true;
}

interface StudentSessionContextValue {
  deviceId: string | null;
  classrooms: PublicClassroomSummary[];
  selectedClassroomId: string | null;
  tabletStatus: TabletStatusResponse | null;
  adaptations: UIAdaptations | null;
  isVoiceCompanionActive: boolean;
  isVoiceInputPreferred: boolean;
  isRestoringSession: boolean;
  isDisconnecting: boolean;
  isLoading: boolean;
  error: string | null;
  initializeTablet: (preferredClassroomId?: string) => Promise<void>;
  selectClassroom: (classroomId: string) => Promise<void>;
  refreshStatus: () => Promise<TabletStatusResponse | null>;
  applyStudentUpdate: (student: StudentResponse, adaptations?: UIAdaptations | null) => void;
  planAndRecordScreenEntry: (screen: StudentScreenKey) => Promise<ScreenGuidancePlan>;
  markDialogueFacts: (screen: StudentScreenKey, facts: string[], spokenText?: string) => void;
  getAgentDialogueMetadata: () => Record<string, unknown>;
  unlinkSelf: () => Promise<void>;
  releaseWaitingTablet: () => Promise<void>;
  clearTabletSession: () => void;
}

const StudentSessionContext = createContext<StudentSessionContextValue | null>(null);

export function StudentSessionProvider({ children }: { children: React.ReactNode }) {
  const { setAdaptive, resetAdaptive } = useClarIATheme();

  const [deviceId, setDeviceId] = useState<string | null>(null);
  const deviceIdRef = useRef<string | null>(null);
  const [classrooms, setClassrooms] = useState<PublicClassroomSummary[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(null);
  const [tabletStatus, setTabletStatus] = useState<TabletStatusResponse | null>(null);
  const [adaptations, setAdaptations] = useState<UIAdaptations | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Contador monotônico que invalida respostas antigas de polling após desconexão/troca de sala
  const sessionGenRef = useRef(0);

  // Memória de diálogo persistida por estudante/dia (cache do que já foi falado)
  const dialogueMemoryRef = useRef<StudentDialogueMemory | null>(null);
  const dialogueLoadPromiseRef = useRef<Promise<StudentDialogueMemory> | null>(null);

  const ensureDialogueMemory = useCallback(async (studentId: string) => {
    if (dialogueMemoryRef.current?.studentId === studentId) {
      return dialogueMemoryRef.current;
    }
    if (!dialogueLoadPromiseRef.current) {
      dialogueLoadPromiseRef.current = loadDialogueMemory(studentId).then((loaded) => {
        dialogueMemoryRef.current = loaded;
        dialogueLoadPromiseRef.current = null;
        return loaded;
      });
    }
    return dialogueLoadPromiseRef.current;
  }, []);

  const syncDialogueStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) {
        dialogueMemoryRef.current = null;
        dialogueLoadPromiseRef.current = null;
        return;
      }
      if (dialogueMemoryRef.current?.studentId !== studentId) {
        dialogueMemoryRef.current = null;
        dialogueLoadPromiseRef.current = null;
        void ensureDialogueMemory(studentId);
      }
    },
    [ensureDialogueMemory]
  );

  const syncAdaptiveTheme = useCallback(
    (student: StudentResponse | null, agentAdaptations?: UIAdaptations | null) => {
      if (!student) {
        resetAdaptive();
        return;
      }

      const hasLargePref =
        student.preferences.includes('ler-maior') ||
        student.difficulties.some((d) => d.toLowerCase().includes('baixa visão'));

      const fontScale = agentAdaptations?.font_scale
        ? Math.max(1, agentAdaptations.font_scale)
        : hasLargePref
          ? 1.22
          : student.calibrated
            ? 1.1
            : 1;

      const highContrast = agentAdaptations?.high_contrast ?? (hasLargePref || student.calibrated);
      const useHyperlegible = hasLargePref || student.calibrated;

      setAdaptive({ fontScale, highContrast, useHyperlegible });
    },
    [resetAdaptive, setAdaptive]
  );

  const ensureDeviceId = useCallback(async (): Promise<string> => {
    if (deviceIdRef.current) return deviceIdRef.current;
    const saved = await storage.getItem(DEVICE_ID_KEY);
    if (saved) {
      deviceIdRef.current = saved;
      setDeviceId(saved);
      return saved;
    }
    const generated = createDeviceId();
    await storage.setItem(DEVICE_ID_KEY, generated);
    deviceIdRef.current = generated;
    setDeviceId(generated);
    return generated;
  }, []);

  // Verifica na abertura do app se este dispositivo já está pareado com algum aluno
  useEffect(() => {
    let active = true;

    async function restorePairedStudent() {
      try {
        const savedDeviceId = await storage.getItem(DEVICE_ID_KEY);
        if (!savedDeviceId) return;

        deviceIdRef.current = savedDeviceId;
        if (active) setDeviceId(savedDeviceId);

        const savedClassId = await storage.getItem(CLASSROOM_ID_KEY);
        if (savedClassId && active) {
          setSelectedClassroomId(savedClassId);
        }

        const status = await accessApi.getTabletStatusByDevice(
          savedDeviceId,
          savedClassId ?? undefined
        );

        if (active && status.status === 'paired' && status.student) {
          setSelectedClassroomId(status.classroom_id);
          syncDialogueStudent(status.student.id);
          setTabletStatus(status);
          syncAdaptiveTheme(status.student, null);
        }
      } catch {
        // Sem pareamento ativo ou offline: segue normalmente para a tela de entrada
      } finally {
        if (active) setIsRestoringSession(false);
      }
    }

    void restorePairedStudent();
    return () => {
      active = false;
    };
  }, [syncAdaptiveTheme, syncDialogueStudent]);

  const initializeTablet = useCallback(
    async (preferredClassroomId?: string) => {
      const gen = ++sessionGenRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const resolvedDeviceId = await ensureDeviceId();
        const available = await accessApi.listPublicClassrooms();
        if (gen !== sessionGenRef.current) return;
        setClassrooms(available);

        if (available.length === 0) {
          setError('Nenhuma turma ativa foi cadastrada ainda pela gestão escolar.');
          return;
        }

        const savedClassId = await storage.getItem(CLASSROOM_ID_KEY);
        const candidateId = preferredClassroomId ?? savedClassId ?? available[0].id;
        const validClassroom = available.find((c) => c.id === candidateId) ?? available[0];

        await storage.setItem(CLASSROOM_ID_KEY, validClassroom.id);
        if (gen !== sessionGenRef.current) return;
        setSelectedClassroomId(validClassroom.id);

        const status = await accessApi.registerTablet(resolvedDeviceId, validClassroom.id);
        if (gen !== sessionGenRef.current) return;
        syncDialogueStudent(status.student?.id ?? null);
        setTabletStatus(status);
        syncAdaptiveTheme(status.student, null);
      } catch (err) {
        if (gen !== sessionGenRef.current) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Não foi possível conectar o tablet ao servidor ClarIA.';
        setError(message);
      } finally {
        if (gen === sessionGenRef.current) {
          setIsLoading(false);
        }
      }
    },
    [ensureDeviceId, syncAdaptiveTheme, syncDialogueStudent]
  );

  const selectClassroom = useCallback(
    async (classroomId: string) => {
      const gen = ++sessionGenRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const resolvedDeviceId = await ensureDeviceId();
        await storage.setItem(CLASSROOM_ID_KEY, classroomId);
        if (gen !== sessionGenRef.current) return;
        setSelectedClassroomId(classroomId);
        const status = await accessApi.registerTablet(resolvedDeviceId, classroomId);
        if (gen !== sessionGenRef.current) return;
        syncDialogueStudent(status.student?.id ?? null);
        setTabletStatus(status);
        setAdaptations(null);
        syncAdaptiveTheme(status.student, null);
      } catch (err) {
        if (gen !== sessionGenRef.current) return;
        const message =
          err instanceof Error ? err.message : 'Não foi possível trocar a sala deste tablet.';
        setError(message);
      } finally {
        if (gen === sessionGenRef.current) {
          setIsLoading(false);
        }
      }
    },
    [ensureDeviceId, syncAdaptiveTheme, syncDialogueStudent]
  );

  const currentPairingId = tabletStatus?.pairing_id ?? null;

  const refreshStatus = useCallback(async (): Promise<TabletStatusResponse | null> => {
    if (!currentPairingId || isDisconnecting) return null;
    const gen = sessionGenRef.current;
    try {
      const fresh = await accessApi.getTabletStatus(currentPairingId);
      if (gen !== sessionGenRef.current) {
        return null;
      }
      syncDialogueStudent(fresh.student?.id ?? null);
      setTabletStatus(fresh);
      setError(null);
      if (fresh.status !== 'paired') {
        setAdaptations(null);
        resetAdaptive();
      } else if (fresh.student) {
        syncAdaptiveTheme(fresh.student, adaptations);
      }
      return fresh;
    } catch (err) {
      if (gen !== sessionGenRef.current) {
        return null;
      }
      const message =
        err instanceof Error ? err.message : 'Conexão temporariamente instável com a sala.';
      setError(message);
      return null;
    }
  }, [
    adaptations,
    currentPairingId,
    isDisconnecting,
    resetAdaptive,
    syncAdaptiveTheme,
    syncDialogueStudent,
  ]);

  const applyStudentUpdate = useCallback(
    (student: StudentResponse, nextAdaptations?: UIAdaptations | null) => {
      syncDialogueStudent(student.id);
      setTabletStatus((prev) => (prev ? { ...prev, student } : prev));
      if (nextAdaptations !== undefined) {
        setAdaptations(nextAdaptations);
      }
      syncAdaptiveTheme(student, nextAdaptations ?? adaptations);
    },
    [adaptations, syncAdaptiveTheme, syncDialogueStudent]
  );

  const isVoiceCompanionActive = useMemo(
    () => computeVoiceCompanionActive(tabletStatus?.student ?? null, adaptations),
    [adaptations, tabletStatus?.student]
  );

  const isVoiceInputPreferred = useMemo(() => {
    const student = tabletStatus?.student ?? null;
    if (!student) return false;
    return (
      student.preferences.includes('falar') ||
      adaptations?.interaction_mode === 'voz_primeiro' ||
      Boolean(adaptations?.auto_listen_after_speech)
    );
  }, [adaptations, tabletStatus?.student]);

  const currentStudent = tabletStatus?.student ?? null;

  const planAndRecordScreenEntry = useCallback(
    async (screen: StudentScreenKey): Promise<ScreenGuidancePlan> => {
      if (!currentStudent) {
        return { shouldSpeak: false, intent: 'silent', text: '', cues: [], newFacts: [] };
      }
      const memory = await ensureDialogueMemory(currentStudent.id);
      const plan = planScreenGuidance({
        memory,
        screen,
        studentName: currentStudent.preferred_name,
        isCalibrated: currentStudent.calibrated,
        isVoiceCompanionActive,
      });

      const updated = recordScreenVisit(
        memory,
        screen,
        plan.shouldSpeak
          ? { intent: plan.intent, text: plan.text, newFacts: plan.newFacts }
          : undefined
      );
      dialogueMemoryRef.current = updated;
      void saveDialogueMemory(updated);
      return plan;
    },
    [currentStudent, ensureDialogueMemory, isVoiceCompanionActive]
  );

  const markDialogueFacts = useCallback(
    (screen: StudentScreenKey, facts: string[], spokenText?: string) => {
      if (!currentStudent) return;
      const base =
        dialogueMemoryRef.current?.studentId === currentStudent.id
          ? dialogueMemoryRef.current
          : createEmptyDialogueMemory(currentStudent.id);

      const updated = recordScreenVisit(base, screen, {
        intent: facts[0] ?? 'handoff',
        text: spokenText ?? '',
        newFacts: facts,
      });
      dialogueMemoryRef.current = updated;
      void saveDialogueMemory(updated);
    },
    [currentStudent]
  );

  const getAgentDialogueMetadata = useCallback(() => {
    return serializeDialogueMemoryForAgent(dialogueMemoryRef.current);
  }, []);

  const clearTabletSession = useCallback(() => {
    sessionGenRef.current += 1;
    syncDialogueStudent(null);
    setTabletStatus(null);
    setAdaptations(null);
    setError(null);
    setIsLoading(false);
    resetAdaptive();
  }, [resetAdaptive, syncDialogueStudent]);

  const unlinkSelf = useCallback(async () => {
    sessionGenRef.current += 1;
    setIsDisconnecting(true);
    const pairingToRelease = currentPairingId;
    try {
      await stopSpeaking();
      if (pairingToRelease) {
        try {
          await accessApi.releaseTablet(pairingToRelease);
        } catch {
          // Segue limpando localmente mesmo se houver oscilação momentânea de rede
        }
      }
      clearTabletSession();
    } finally {
      setIsDisconnecting(false);
    }
  }, [clearTabletSession, currentPairingId]);

  const releaseWaitingTablet = useCallback(async () => {
    sessionGenRef.current += 1;
    const pairingToRelease =
      tabletStatus?.status === 'waiting' ? tabletStatus.pairing_id : null;
    await stopSpeaking();
    clearTabletSession();
    if (pairingToRelease) {
      try {
        await accessApi.releaseTablet(pairingToRelease);
      } catch {
        // O backend também expira números ociosos automaticamente
      }
    }
  }, [clearTabletSession, tabletStatus]);

  useEffect(() => {
    if (tabletStatus?.student) {
      syncAdaptiveTheme(tabletStatus.student, adaptations);
    }
  }, [adaptations, syncAdaptiveTheme, tabletStatus?.student]);

  const value = useMemo<StudentSessionContextValue>(
    () => ({
      deviceId,
      classrooms,
      selectedClassroomId,
      tabletStatus,
      adaptations,
      isVoiceCompanionActive,
      isVoiceInputPreferred,
      isRestoringSession,
      isDisconnecting,
      isLoading,
      error,
      initializeTablet,
      selectClassroom,
      refreshStatus,
      applyStudentUpdate,
      planAndRecordScreenEntry,
      markDialogueFacts,
      getAgentDialogueMetadata,
      unlinkSelf,
      releaseWaitingTablet,
      clearTabletSession,
    }),
    [
      adaptations,
      applyStudentUpdate,
      classrooms,
      clearTabletSession,
      deviceId,
      error,
      getAgentDialogueMetadata,
      initializeTablet,
      isDisconnecting,
      isLoading,
      isRestoringSession,
      isVoiceCompanionActive,
      isVoiceInputPreferred,
      markDialogueFacts,
      planAndRecordScreenEntry,
      refreshStatus,
      releaseWaitingTablet,
      selectClassroom,
      selectedClassroomId,
      tabletStatus,
      unlinkSelf,
    ]
  );

  return (
    <StudentSessionContext.Provider value={value}>{children}</StudentSessionContext.Provider>
  );
}

export function useStudentSession(): StudentSessionContextValue {
  const ctx = useContext(StudentSessionContext);
  if (!ctx) {
    throw new Error('useStudentSession deve ser utilizado dentro de StudentSessionProvider.');
  }
  return ctx;
}
