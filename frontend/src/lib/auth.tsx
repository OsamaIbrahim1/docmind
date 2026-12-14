'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createApi, type Api } from './api';

const KEY = 'docmind.token';

interface AuthState {
  /** False until localStorage has been read, so the first render matches the server render. */
  ready: boolean;
  token: string | null;
  api: Api;
  signIn(token: string): void;
  signOut(): void;
}

const Ctx = createContext<AuthState | null>(null);

function readToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // private mode or blocked storage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(readToken());
    setReady(true);
  }, []);

  const signIn = useCallback((t: string) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* the session then lasts until the tab is closed */
    }
    setToken(t);
  }, []);

  const signOut = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setToken(null);
  }, []);

  const api = useMemo(() => createApi(token, signOut), [token, signOut]);
  const value = useMemo(() => ({ ready, token, api, signIn, signOut }), [ready, token, api, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
