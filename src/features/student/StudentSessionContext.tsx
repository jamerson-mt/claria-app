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
import { storage } from '@/services/storage';
import { useClarIATheme } from '@/theme/ThemeContext';

const DEVICE_ID_KEY = 'claria_tablet_device_id_v1';
const CLASSROOM_ID_KEY = 'claria_tablet_classroom_id_v1';

function createDeviceId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `tablet-${Date.now().toString(36)}-${random}`;
}

interface StudentSessionContextValue {
  deviceId: string | null;
  classrooms: PublicClassroomSummary[];
  selectedClassroomId: string | null;
  tabletStatus: TabletStatusResponse | null;
  adaptations: UIAdaptations | null;
  isLoading: boolean;
  error: string | null;
  initializeTablet: (preferredClassroomId?: string) => Promise<void>;
  selectClassroom: (classroomId: string) => Promise<void>;
  refreshStatus: () => Promise<TabletStatusResponse | null>;
  applyStudentUpdate: (student: StudentResponse, adaptations?: UIAdaptations | null) => void;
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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const initializeTablet = useCallback(
    async (preferredClassroomId?: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const resolvedDeviceId = await ensureDeviceId();
        const available = await accessApi.listPublicClassrooms();
        setClassrooms(available);

        if (available.length === 0) {
          setError('Nenhuma turma ativa foi cadastrada ainda pela gestão escolar.');
          return;
        }

        const savedClassId = await storage.getItem(CLASSROOM_ID_KEY);
        const candidateId = preferredClassroomId ?? savedClassId ?? available[0].id;
        const validClassroom = available.find((c) => c.id === candidateId) ?? available[0];

        await storage.setItem(CLASSROOM_ID_KEY, validClassroom.id);
        setSelectedClassroomId(validClassroom.id);

        const status = await accessApi.registerTablet(resolvedDeviceId, validClassroom.id);
        setTabletStatus(status);
        syncAdaptiveTheme(status.student, null);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Não foi possível conectar o tablet ao servidor ClarIA.';
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [ensureDeviceId, syncAdaptiveTheme]
  );

  const selectClassroom = useCallback(
    async (classroomId: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const resolvedDeviceId = await ensureDeviceId();
        await storage.setItem(CLASSROOM_ID_KEY, classroomId);
        setSelectedClassroomId(classroomId);
        const status = await accessApi.registerTablet(resolvedDeviceId, classroomId);
        setTabletStatus(status);
        setAdaptations(null);
        syncAdaptiveTheme(status.student, null);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Não foi possível trocar a sala deste tablet.';
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [ensureDeviceId, syncAdaptiveTheme]
  );

  const currentPairingId = tabletStatus?.pairing_id ?? null;

  const refreshStatus = useCallback(async (): Promise<TabletStatusResponse | null> => {
    if (!currentPairingId) return null;
    try {
      const fresh = await accessApi.getTabletStatus(currentPairingId);
      setTabletStatus(fresh);
      setError(null);
      if (fresh.status === 'waiting') {
        setAdaptations(null);
        resetAdaptive();
      } else if (fresh.student) {
        syncAdaptiveTheme(fresh.student, adaptations);
      }
      return fresh;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Conexão temporariamente instável com a sala.';
      setError(message);
      return null;
    }
  }, [adaptations, currentPairingId, resetAdaptive, syncAdaptiveTheme]);

  const applyStudentUpdate = useCallback(
    (student: StudentResponse, nextAdaptations?: UIAdaptations | null) => {
      setTabletStatus((prev) => (prev ? { ...prev, student } : prev));
      if (nextAdaptations !== undefined) {
        setAdaptations(nextAdaptations);
      }
      syncAdaptiveTheme(student, nextAdaptations ?? adaptations);
    },
    [adaptations, syncAdaptiveTheme]
  );

  const clearTabletSession = useCallback(() => {
    setTabletStatus(null);
    setAdaptations(null);
    setError(null);
    resetAdaptive();
  }, [resetAdaptive]);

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
      isLoading,
      error,
      initializeTablet,
      selectClassroom,
      refreshStatus,
      applyStudentUpdate,
      clearTabletSession,
    }),
    [
      adaptations,
      applyStudentUpdate,
      classrooms,
      clearTabletSession,
      deviceId,
      error,
      initializeTablet,
      isLoading,
      refreshStatus,
      selectClassroom,
      selectedClassroomId,
      tabletStatus,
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
