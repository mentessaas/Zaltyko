/** Calls to our own API from the club screens: the data, or a sentence to show. */
export class ClubRequestError extends Error {
  constructor(
    message: string,
    /** The server said no, and why. Otherwise it may have done it and the answer was lost. */
    readonly answered = false,
    /** Her session is over: trying again changes nothing. */
    readonly signedOut = false,
    /** What kind of no it is («family-match») and what the screen needs to ask. */
    readonly problem?: { kind: string; errors: unknown }
  ) {
    super(message);
  }
}

const NO_SIGNAL = "No hay conexión. Vuelve a intentarlo cuando la recuperes.";
const FAILED = "No se ha podido completar. Vuelve a intentarlo.";

/** Asking to sign in again, to wait or to repeat says nothing about an earlier attempt. */
const isRefusal = (status: number) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);

export async function clubRequest<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ClubRequestError(NO_SIGNAL);
  }
  const payload: unknown = await response.json().catch(() => null);
  const body = (payload && typeof payload === "object" ? payload : {}) as { data?: T; detail?: unknown; message?: unknown; type?: unknown; errors?: unknown };
  // Problem details, or the older shape of the family routes.
  const reason = body.detail ?? body.message;
  if (response.ok && body.data !== undefined) return body.data;
  if (response.status === 401) throw new ClubRequestError("Tu sesión ha caducado. Vuelve a entrar.", false, true);
  const kind = typeof body.type === "string" ? body.type.split("/").pop()! : "";
  throw new ClubRequestError(response.status < 500 && typeof reason === "string" ? reason : FAILED, isRefusal(response.status), false, { kind, errors: body.errors });
}

export const errorText = (cause: unknown) => (cause instanceof ClubRequestError ? cause.message : FAILED);

/** One key per thing asked for: repeating the same request never does it twice. */
export const commandKey = (name: string) => `${name}:${crypto.randomUUID()}`;

export const GYMNASTS_CHANGED = "zaltyko:gymnasts-changed";
