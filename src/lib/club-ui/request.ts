/** Calls to our own API from the club screens: the data, or a sentence to show. */
export class ClubRequestError extends Error {}

const NO_SIGNAL = "No hay conexión. Vuelve a intentarlo cuando la recuperes.";
const FAILED = "No se ha podido completar. Vuelve a intentarlo.";

export async function clubRequest<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ClubRequestError(NO_SIGNAL);
  }
  const payload: unknown = await response.json().catch(() => null);
  const body = (payload && typeof payload === "object" ? payload : {}) as { data?: T; detail?: unknown };
  if (response.ok && body.data !== undefined) return body.data;
  if (response.status === 401) throw new ClubRequestError("Tu sesión ha caducado. Vuelve a entrar.");
  throw new ClubRequestError(response.status < 500 && typeof body.detail === "string" ? body.detail : FAILED);
}

export const errorText = (cause: unknown) => (cause instanceof ClubRequestError ? cause.message : FAILED);

/** One key per thing asked for: repeating the same request never does it twice. */
export const commandKey = (name: string) => `${name}:${crypto.randomUUID()}`;

export const GYMNASTS_CHANGED = "zaltyko:gymnasts-changed";
