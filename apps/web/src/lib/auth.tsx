import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from './api';
import type { User } from './types';

interface AuthState {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  /** Accepts a fresh session (e.g. after changing password). */
  acceptSession: (s: { user: User; accessToken: string }) => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  const acceptSession = useCallback((s: { user: User; accessToken: string }) => {
    setAccessToken(s.accessToken);
    setUser(s.user);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      qc.clear();
    });
    // Restore the session from the refresh cookie on first load.
    refreshSession()
      .then((s) => s && acceptSession(s))
      .finally(() => setReady(true));
  }, [qc, acceptSession]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      setUser,
      acceptSession,
      login: async (email, password) => acceptSession(await api('/auth/login', { method: 'POST', body: { email, password } })),
      register: async (name, email, password) => acceptSession(await api('/auth/register', { method: 'POST', body: { name, email, password } })),
      logout: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        setAccessToken(null);
        setUser(null);
        qc.clear();
      },
    }),
    [user, ready, qc, acceptSession],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
