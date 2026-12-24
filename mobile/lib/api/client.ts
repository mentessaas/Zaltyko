import type { AuthError, Session } from '@supabase/supabase-js';

import { API_BASE, supabase } from '@/lib/auth/supabase';

/** `offline`: it never arrived. `signed-out`: she has to come in again. */
export type ApiProblem = 'offline' | 'signed-out' | 'refused' | 'busy';

export class ApiError extends Error {
  constructor(
    readonly problem: ApiProblem,
    message: string,
    readonly status = 0
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
/** Nobody answered, or the server could not: what the phone keeps is still worth showing. */
export const isNoAnswer = (error: unknown) =>
  error instanceof ApiError && (error.problem === 'offline' || error.problem === 'busy');

const TIMEOUT_MS = { GET: 20_000, POST: 12_000 };
/** Renewing an old session with no signal is tried again and again for half a minute: too long to look at. */
const SESSION_MS = 6_000;
const SAY = {
  offline: 'No hay conexión. Vuelve a intentarlo cuando la tengas.',
  'signed-out': 'Tu sesión ha caducado. Vuelve a entrar.',
  busy: 'Ahora mismo no podemos leerlo. Vuelve a intentarlo en un momento.',
} as const;
const problem = (kind: keyof typeof SAY, status = 0) => new ApiError(kind, SAY[kind], status);

/** Null when it takes longer; what was asked goes on by itself. */
export async function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function send(method: 'GET' | 'POST', path: string, body: unknown, token: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS[method]);
  try {
    return await fetch(`${API_BASE.replace(/\/$/, '')}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
  } catch {
    throw problem('offline');
  } finally {
    clearTimeout(timer);
  }
}

async function token(renew = false): Promise<string> {
  const asking: Promise<{ data: { session: Session | null }; error: AuthError | null }> = renew
    ? supabase.auth.refreshSession()
    : supabase.auth.getSession();
  const answer = await within(asking, SESSION_MS);
  if (!answer) throw problem('offline');
  const { data, error } = answer;
  if (data.session) return data.session.access_token;
  // Without signal an old session cannot be renewed: that is not being signed out.
  throw problem(error && error.name === 'AuthRetryableFetchError' ? 'offline' : 'signed-out');
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let response = await send(method, path, body, await token());
  if (response.status === 401) response = await send(method, path, body, await token(true));
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) {
    // A hotel's or a school's welcome page answers 200 too: it is not Zaltyko.
    if (!answer || typeof answer !== 'object' || !('data' in answer)) throw problem('offline');
    return answer.data as T;
  }
  if (response.status === 401) throw problem('signed-out', 401);
  if (response.status >= 500 || response.status === 429 || response.status === 408) {
    throw problem('busy', response.status);
  }
  // The server explains itself in the words of the club ("Esa clase ya no está disponible").
  const said = answer as { detail?: unknown; error?: { message?: unknown } } | null;
  const detail = said?.detail ?? said?.error?.message;
  throw new ApiError('refused', typeof detail === 'string' ? detail : SAY.busy, response.status);
}

const withQuery = (path: string, query: Record<string, string | null | undefined>) => {
  const pairs = Object.entries(query).filter((pair): pair is [string, string] => Boolean(pair[1]));
  return pairs.length ? `${path}?${new URLSearchParams(pairs).toString()}` : path;
};

export const apiGet = <T>(path: string, query: Record<string, string | null | undefined> = {}) =>
  request<T>('GET', `/api/v1/${withQuery(path, query)}`);
export const apiPost = <T>(path: string, body: unknown) => request<T>('POST', `/api/v1/${path}`, body);

/** What is still done on the web opens there. */
export const webUrl = (path: string) => `${API_BASE.replace(/\/$/, '')}${path}`;
