import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { accessApi } from '@/features/access/api';
import type { UserRole, UserSummary } from '@/features/access/types';
import { storage } from '@/services/storage';

const AUTH_STORAGE_KEY = 'claria_staff_auth_v1';

interface StoredAuth {
  token: string;
  user: UserSummary;
  expiresAt?: string;
}

interface AuthContextValue {
  token: string | null;
  user: UserSummary | null;
  expiresAt: string | null;
  sessionNotice: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string, expectedRole?: UserRole) => Promise<UserSummary>;
  signOut: () => Promise<void>;
  handleUnauthorized: (notice?: string) => Promise<void>;
  clearSessionNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearLocalAuth = useCallback(async (notice?: string) => {
    await storage.removeItem(AUTH_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setExpiresAt(null);
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const raw = await storage.getItem(AUTH_STORAGE_KEY);
        if (!raw) {
          if (active) setIsLoading(false);
          return;
        }
        const parsed = JSON.parse(raw) as StoredAuth;
        if (!parsed.token) {
          await storage.removeItem(AUTH_STORAGE_KEY);
          if (active) setIsLoading(false);
          return;
        }
        if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
          await storage.removeItem(AUTH_STORAGE_KEY);
          if (active) setIsLoading(false);
          return;
        }

        const freshUser = await accessApi.getMe(parsed.token);
        if (active) {
          setToken(parsed.token);
          setUser(freshUser);
          setExpiresAt(parsed.expiresAt ?? null);
        }
      } catch {
        await storage.removeItem(AUTH_STORAGE_KEY);
        if (active) {
          setToken(null);
          setUser(null);
          setExpiresAt(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Encerra automaticamente a sessão local assim que o tempo do token expirar
  useEffect(() => {
    if (!token || !expiresAt) return undefined;
    const msRemaining = new Date(expiresAt).getTime() - Date.now();
    const delay = Math.max(0, Math.min(msRemaining, 2_147_483_000));
    const message =
      msRemaining <= 0
        ? 'Sua sessão expirou. Faça login novamente.'
        : 'Sua sessão expirou por tempo de uso. Faça login novamente.';
    const timer = setTimeout(() => {
      void clearLocalAuth(message);
    }, delay);
    return () => clearTimeout(timer);
  }, [clearLocalAuth, expiresAt, token]);

  const signIn = useCallback(
    async (email: string, password: string, expectedRole?: UserRole): Promise<UserSummary> => {
      const response = await accessApi.login({
        email: email.trim(),
        password,
        expected_role: expectedRole,
      });

      const record: StoredAuth = {
        token: response.access_token,
        user: response.user,
        expiresAt: response.expires_at,
      };
      await storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
      setToken(response.access_token);
      setUser(response.user);
      setExpiresAt(response.expires_at);
      setSessionNotice(null);
      return response.user;
    },
    []
  );

  const signOut = useCallback(async () => {
    const activeToken = token;
    await clearLocalAuth();
    setSessionNotice(null);
    if (activeToken) {
      try {
        await accessApi.logout(activeToken);
      } catch {
        // Segue desconectado localmente mesmo offline
      }
    }
  }, [clearLocalAuth, token]);

  const handleUnauthorized = useCallback(
    async (notice = 'Sua sessão expirou. Faça login novamente.') => {
      await clearLocalAuth(notice);
    },
    [clearLocalAuth]
  );

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      expiresAt,
      sessionNotice,
      isLoading,
      signIn,
      signOut,
      handleUnauthorized,
      clearSessionNotice,
    }),
    [
      token,
      user,
      expiresAt,
      sessionNotice,
      isLoading,
      signIn,
      signOut,
      handleUnauthorized,
      clearSessionNotice,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
