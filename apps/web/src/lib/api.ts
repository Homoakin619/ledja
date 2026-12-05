/**
 * Fetch wrapper. The short-lived access token lives only in memory; the refresh
 * token is an httpOnly cookie scoped to /api/auth. On a 401 we refresh once
 * (single-flight across concurrent requests) and replay the request.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: { path: string; message: string }[],
    public data?: any,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let refreshing: Promise<{ user: import('./types').User; accessToken: string } | null> | null = null;
let onSessionExpired: () => void = () => {};

export const setAccessToken = (t: string | null) => void (accessToken = t);
export const setSessionExpiredHandler = (fn: () => void) => void (onSessionExpired = fn);

type Session = { user: import('./types').User; accessToken: string };

/**
 * Single-flight: refresh tokens rotate on every use, so two concurrent refreshes
 * would present the same token twice. Every caller shares one in-flight request.
 */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as Session;
      accessToken = data.accessToken;
      return data;
    })
    .catch(() => null)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

const tryRefresh = () => refreshSession().then((s) => s !== null);

interface Options {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  raw?: boolean;
  headers?: Record<string, string>;
}

export async function api<T>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { ...opts.headers };
  const isFormData = opts.body instanceof FormData;

  if (opts.body !== undefined && !isFormData && !headers['content-type']) {
      headers['content-type'] = 'application/json';
  }
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;

  const res = await fetch(`/api${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? (isFormData ? (opts.body as FormData) : JSON.stringify(opts.body)) : undefined,
    credentials: 'include',
    signal: opts.signal,
  });

  if (res.status === 401 && !path.startsWith('/auth/') && !retried) {
    if (await tryRefresh()) return api<T>(path, opts, true);
    accessToken = null;
    onSessionExpired();
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error ?? data.status ?? 'ERROR', data.message ?? `Request failed (${res.status})`, data.issues, data);
  }
  if (opts.raw) return res as unknown as T;
  return res.status === 204 ? (undefined as T) : res.json();
}

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Authenticated file download (CSV export). */
export async function download(path: string, fallbackName: string) {
  const res = await api<Response>(path, { raw: true });
  const blob = await res.blob();
  const name = res.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * POSTs and reads a Server-Sent Events response, calling `onEvent` per event.
 * Shares the access token and silent-refresh behaviour of `api()`.
 */
export async function streamEvents<E>(path: string, body: unknown, onEvent: (event: E) => void, signal?: AbortSignal, retried = false): Promise<void> {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream', ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  });
  if (res.status === 401 && !retried) {
    if (await tryRefresh()) return streamEvents(path, body, onEvent, signal, true);
    accessToken = null;
    onSessionExpired();
  }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error ?? 'ERROR', data.message ?? `Request failed (${res.status})`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let boundary: number;
    while ((boundary = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = chunk
        .split('\n')
        .filter((l) => l.startsWith('data: '))
        .map((l) => l.slice(6))
        .join('\n');
      if (data) onEvent(JSON.parse(data) as E);
    }
  }
}
