import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, onUnauthorized, setAuthToken } from './api';
import type { User } from './types';

const KEY = 'campusbite.session';

interface Session { token: string; user: User }
interface AuthValue {
  ready: boolean;
  token: string | null;
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const s = JSON.parse(raw) as Session;
          setAuthToken(s.token);
          setSession(s);
        }
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const s = await api.post<Session>('/auth/login', { username, password, role: 'student' });
    setAuthToken(s.token);
    setSession(s);
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  }, []);

  const logout = useCallback(async () => {
    setAuthToken(null);
    setSession(null);
    await AsyncStorage.removeItem(KEY);
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      logout().catch(() => undefined);
    });
    return () => onUnauthorized(null);
  }, [logout]);

  const value = useMemo(
    () => ({ ready, token: session?.token ?? null, user: session?.user ?? null, login, logout }),
    [ready, session, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
