// The ONLY place that talks to the backend. Every page uses api.get / api.post / ...
// - adds the access token to each request
// - when the token expired (401) it asks for a new one once, then repeats the request
// - turns every error into an ApiError with a readable message
import { API_URL } from './config';

export interface SessionUser { id: number; name: string; email: string; role: 'admin' | 'staff' | 'user'; }
export interface Session { accessToken: string; user: SessionUser; }
export type Query = Record<string, string | number | undefined>;

export class ApiError extends Error {
  status: number;
  details: { field: string; message: string }[];

  constructor(status: number, message: string, details: { field: string; message: string }[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// A short message for the screen, for example: "password: Password needs a number"
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const first = error.details[0];
    return first && first.field ? first.field + ': ' + first.message : first ? first.message : error.message;
  }
  return 'Something went wrong. Please try again.';
}

let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
let handlers = { refreshed: (_user: SessionUser) => {}, lost: () => {} };

export function setAccessToken(token: string | null) {
  accessToken = token;
}

// auth.ts registers what to do when the session is renewed or lost
export function setSessionHandlers(refreshed: (user: SessionUser) => void, lost: () => void) {
  handlers = { refreshed, lost };
}

function buildUrl(path: string, query?: Query) {
  const url = new URL(API_URL + '/api/v1' + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

interface Options { method?: string; body?: unknown; form?: FormData; query?: Query; }

async function send(path: string, options: Options): Promise<Response> {
  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = 'Bearer ' + accessToken;
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form; // the browser sets the multipart header itself
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: 'include', // sends the httpOnly refresh cookie
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection and try again.');
  }
}

async function toError(res: Response) {
  let message = 'Something went wrong. Please try again.';
  let details: { field: string; message: string }[] = [];
  try {
    const data = await res.json();
    message = data?.error?.message ?? message;
    details = data?.error?.details ?? [];
  } catch {
    // the body was not JSON, keep the default message
  }
  return new ApiError(res.status, message, details);
}

// Asks the backend for a new access token using the refresh cookie.
// Only one request is sent even if several pages ask at the same time.
export function refreshSession(): Promise<Session | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(buildUrl('/auth/refresh'), { method: 'POST', credentials: 'include' });
        if (!res.ok) return null;
        const session = (await res.json()) as Session;
        accessToken = session.accessToken;
        handlers.refreshed(session.user);
        return session;
      } catch {
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export async function request<T>(path: string, options: Options = {}): Promise<T> {
  let res = await send(path, options);
  if (res.status === 401 && accessToken && !path.startsWith('/auth/')) {
    if (await refreshSession()) {
      res = await send(path, options);
    } else {
      accessToken = null;
      handlers.lost();
    }
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', form }),
};
