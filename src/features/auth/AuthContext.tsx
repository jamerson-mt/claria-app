import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { accessApi } from '@/features/access/api';
import type { UserRole, UserSummary } from '@/features/access/types';
import { storage } from '@/services/storage';

const AUTH_STORAGE_KEY = 'claria_staff_auth_v1';

interface StoredAuth {
  token: string;
  user: UserSummary;
}

interface AuthContextValue {
  token: string | null;
  user: UserSummary | null;
  isLoading: boolean;
  signIn: (email: string, password: string, expectedRole?: UserRole) => Promise<UserSummary>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
          if (active) setIsLoading(false);
          return;
        }

        const freshUser = await accessApi.getMe(parsed.token);
        if (active) {
          setToken(parsed.token);
          setUser(freshUser);
        }
      } catch {
        await storage.removeItem(AUTH_STORAGE_KEY);
        if (active) {
          setToken(null);
          setUser(null);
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
      };
      await storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
      setToken(response.access_token);
      setUser(response.user);
      return response.user;
    },
    []
  );

  const signOut = useCallback(async () => {
    if (token) {
      try {
        await accessApi.logout(token);
      } catch {
        // Segue limpando localmente mesmo offline
      }
    }
    await storage.removeItem(AUTH_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isLoading,
      signIn,
      signOut,
    }),
    [token, user, isLoading, signIn, signOut]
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
