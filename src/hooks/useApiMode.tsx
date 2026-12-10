import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  API_BASE_URL,
  getApiMode,
  setApiMode,
  subscribeApiMode,
  type ApiMode,
} from '../lib/api';
import { useToast } from './useToast';

interface ApiModeContextValue {
  mode: ApiMode;
  isMock: boolean;
  baseUrl: string;
  setMode: (next: ApiMode) => void;
  toggleMode: () => void;
}

const ApiModeContext = createContext<ApiModeContextValue | null>(null);

export function ApiModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ApiMode>(() => getApiMode());
  const { toast } = useToast();

  useEffect(() => {
    return subscribeApiMode((next) => {
      setModeState(next);
    });
  }, []);

  const setMode = useCallback(
    (next: ApiMode) => {
      if (next === getApiMode()) return;
      setApiMode(next);
      toast(next === 'mock' ? 'Mock mode enabled' : 'Live backend mode enabled', {
        description:
          next === 'mock'
            ? 'Using local browser mock data.'
            : `Routing API requests to ${API_BASE_URL}`,
        variant: next === 'mock' ? 'default' : 'warning',
      });
    },
    [toast]
  );

  const toggleMode = useCallback(() => {
    setMode(getApiMode() === 'mock' ? 'http' : 'mock');
  }, [setMode]);

  return (
    <ApiModeContext.Provider
      value={{
        mode,
        isMock: mode === 'mock',
        baseUrl: API_BASE_URL,
        setMode,
        toggleMode,
      }}
    >
      {children}
    </ApiModeContext.Provider>
  );
}

export function useApiMode() {
  const ctx = useContext(ApiModeContext);
  if (!ctx) throw new Error('useApiMode must be used within ApiModeProvider');
  return ctx;
}
