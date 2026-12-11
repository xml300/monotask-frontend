import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getErrorMessage, getStoredToken, isApiError, setStoredToken } from '../lib/api';
import type { User } from '../lib/types';
import { useApiMode } from './useApiMode';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionError: string | null;
  login: (identifier: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  demoLogin: () => Promise<void>;
  clearSessionError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { mode } = useApiMode();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSessionError(null);
    setUser(null);

    const token = getStoredToken(mode);
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .me()
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch((err) => {
        if (cancelled) return;
        if (isApiError(err) && err.status === 401) {
          setStoredToken(null, mode);
        } else {
          setSessionError(getErrorMessage(err, 'Failed to verify session'));
        }
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      setSessionError(null);
      const res = await api.login({ identifier, password });
      setStoredToken(res.token, mode);
      setUser(res.user);
    },
    [mode]
  );

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      setSessionError(null);
      const res = await api.register({ username, email, password });
      setStoredToken(res.token, mode);
      setUser(res.user);
    },
    [mode]
  );

  const demoLogin = useCallback(async () => {
    setSessionError(null);
    const res = await api.login({ identifier: 'alex@monotask.dev', password: 'password123' });
    setStoredToken(res.token, mode);
    setUser(res.user);
  }, [mode]);

  const logout = useCallback(() => {
    setStoredToken(null, mode);
    setUser(null);
    setSessionError(null);
  }, [mode]);

  const clearSessionError = useCallback(() => setSessionError(null), []);

  return (
    <AuthContext.Provider
      value={{ user, loading, sessionError, login, register, logout, demoLogin, clearSessionError }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
