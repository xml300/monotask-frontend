import {
  ApiError,
  buildQueryString,
  getStoredToken,
  type ApiTransport,
  type HttpMethod,
  type RequestOptions,
} from './transport';

function isHtmlBody(text: string): boolean {
  const trimmed = text.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<pre>');
}

function buildHttpErrorMessage(
  status: number,
  statusText: string,
  method: HttpMethod,
  path: string,
  text: string
): string {
  if (text && !isHtmlBody(text)) {
    try {
      const parsed = JSON.parse(text) as {
        error?: string;
        message?: string;
        blockers?: Array<{ id?: string; title?: string }>;
      };
      const base =
        (typeof parsed?.error === 'string' && parsed.error.trim()) ||
        (typeof parsed?.message === 'string' && parsed.message.trim()) ||
        '';
      if (base) {
        const blockerTitles = Array.isArray(parsed?.blockers)
          ? parsed.blockers
              .map((b) => b?.title?.trim())
              .filter((t): t is string => Boolean(t))
          : [];
        return blockerTitles.length > 0
          ? `${base} Blocked by: ${blockerTitles.join(', ')}`
          : base;
      }
    } catch {
      const compact = text.trim();
      if (compact && compact.length <= 240) return compact;
    }
  }

  if (status === 404 || status === 405) {
    return `Endpoint not implemented (${status}): ${method} ${path}`;
  }
  if (status === 401) {
    return 'Authentication required (401). Please sign in.';
  }
  if (status === 403) {
    return `Access denied (403) for ${method} ${path}`;
  }
  if (status >= 500) {
    return `Backend server error (${status}) on ${method} ${path}`;
  }

  return `Request failed (${status}${statusText ? ` ${statusText}` : ''}): ${method} ${path}`;
}

export function createHttpTransport(baseUrl: string): ApiTransport {
  async function request<T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    options: RequestOptions = {}
  ): Promise<T> {
    const token = getStoredToken('http');
    const headers = new Headers(options.headers);
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const endpoint = `${method} ${path}`;

    if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const query = buildQueryString(options.params);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}${query}`, {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : isFormData
              ? (body as FormData)
              : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(
        `Cannot reach backend (${endpoint}). Ensure the API server is running.`,
        0,
        { code: 'NETWORK_ERROR', endpoint }
      );
    }

    if (res.status === 204) return undefined as T;

    const text = await res.text();
    if (!res.ok) {
      const message = buildHttpErrorMessage(res.status, res.statusText, method, path, text);
      throw new ApiError(message, res.status, { endpoint });
    }

    if (options.responseType === 'text') return text as T;
    if (!text) return undefined as T;

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError(
        `Invalid JSON response from backend on ${endpoint}`,
        res.status,
        { code: 'INVALID_RESPONSE', endpoint }
      );
    }
  }

  return {
    get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, undefined, options),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>('POST', path, body, options),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>('PATCH', path, body, options),
    delete: <T>(path: string, options?: RequestOptions) =>
      request<T>('DELETE', path, undefined, options),
  };
}
