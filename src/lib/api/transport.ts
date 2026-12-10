export type ApiMode = 'mock' | 'http';

export const API_MODE_STORAGE_KEY = 'monotask_api_mode';
export const TOKEN_STORAGE_KEY = 'monotask_token';

type ApiModeListener = (mode: ApiMode) => void;
const modeListeners = new Set<ApiModeListener>();

function getDefaultApiMode(): ApiMode {
  return (import.meta.env.VITE_API_MODE as ApiMode | undefined) === 'http' ? 'http' : 'mock';
}

export function getApiMode(): ApiMode {
  try {
    const stored = localStorage.getItem(API_MODE_STORAGE_KEY);
    if (stored === 'mock' || stored === 'http') return stored;
  } catch {
    // ignore storage errors
  }
  return getDefaultApiMode();
}

export function setApiMode(mode: ApiMode): void {
  try {
    localStorage.setItem(API_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  modeListeners.forEach((listener) => listener(mode));
}

export function subscribeApiMode(listener: ApiModeListener): () => void {
  modeListeners.add(listener);
  return () => {
    modeListeners.delete(listener);
  };
}

function getTokenStorageKey(mode: ApiMode = getApiMode()): string {
  return `${TOKEN_STORAGE_KEY}_${mode}`;
}

export function getStoredToken(mode: ApiMode = getApiMode()): string | null {
  try {
    const scoped = localStorage.getItem(getTokenStorageKey(mode));
    if (scoped) return scoped;
    // Backwards compatibility for previously stored mock token
    if (mode === 'mock') {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, mode: ApiMode = getApiMode()): void {
  try {
    const key = getTokenStorageKey(mode);
    if (token) {
      localStorage.setItem(key, token);
    } else {
      localStorage.removeItem(key);
      if (mode === 'mock') {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'BAD_REQUEST'
  | 'CONFLICT'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN';

export function statusToErrorCode(status: number): ApiErrorCode {
  if (status === 0) return 'NETWORK_ERROR';
  if (status === 400 || status === 422) return 'BAD_REQUEST';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404 || status === 405) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status >= 500) return 'SERVER_ERROR';
  return 'UNKNOWN';
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly endpoint?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: ApiErrorCode; endpoint?: string }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options?.code ?? statusToErrorCode(status);
    this.endpoint = options?.endpoint;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

export function getErrorMessage(err: unknown, fallback = 'An unexpected error occurred'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  responseType?: 'json' | 'text';
}

export interface ApiTransport {
  get<T>(path: string, options?: RequestOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  delete<T>(path: string, options?: RequestOptions): Promise<T>;
}

export function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}
