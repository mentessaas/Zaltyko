import { ZodError } from "zod";

import { OperationalError } from "@/modules/shared/domain/operational-error";
import { isRetryableDbConflict, retryableDbConflictError } from "@/modules/shared/infrastructure/retryable-db-conflict";

function sqlState(error: unknown): string | null {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/u.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/**
 * Drizzle puts the statement parameters in its error message, and here they are names, birth dates and contacts. Anything that is not
 * an answer of ours leaves as a bare error with the SQLSTATE only, so neither the server log nor Sentry receive them.
 * `what` starts the message («La importación de gimnastas»); `busy` is what to say when somebody else was writing the same: everything
 * was rolled back, so the same command with the same key can be sent again.
 */
export async function withoutPersonalData<T>(
  what: string,
  work: () => Promise<T>,
  busy = "Otra persona estaba guardando a la vez. Vuelve a intentarlo."
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof OperationalError || error instanceof ZodError) throw error;
    if (isRetryableDbConflict(error)) throw retryableDbConflictError(busy);
    const code = sqlState(error);
    throw new Error(`${what} falló${code ? ` (SQLSTATE ${code})` : ""}.`);
  }
}
