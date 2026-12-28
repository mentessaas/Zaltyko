import type { NextResponse } from "next/server";
import type { z } from "zod";

import { dbConflictError, invalidInput, noStore, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { operationalProblem, problemResponse } from "@/app/api/v1/problem";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logger } from "@/lib/logger";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { notFound, resolveEventActor, type EventActor } from "@/modules/club-events/application/shared";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path that is not an id is an event that does not exist. */
export function eventId(value: string): string {
  if (!UUID.test(value)) throw notFound();
  return value;
}

/**
 * What did not work, without repeating what was sent: the text of a database error carries the secret of the link and the names. The log only
 * keeps which kind of error it was.
 */
export function eventError(error: unknown): NextResponse {
  const known = error instanceof OperationalError ? error : dbConflictError(error);
  if (known) return noStore(operationalProblem(known));
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause ?? (error as { code?: unknown } | null);
  logger.error("club_events.request_failed", undefined, { kind: error instanceof Error ? error.name : typeof error, code: String(cause?.code ?? "") });
  return noStore(problemResponse({ status: 500, title: "Algo ha fallado", detail: "No se ha podido completar. Vuelve a intentarlo.", type: "internal-error" }));
}

/** What somebody keeps for herself: no club in it, so a session, the same origin and a limit of her own. */
export async function withEventFollower(request: Request, work: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return signIn();
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  try {
    const allowed = await rateLimit({ identifier: `event-saves:${user.id}`, limit: 30, window: 60 });
    if (!allowed.success) return noStore(rateLimitExceededResponse(allowed));
    return await work(user.id);
  } catch (error) {
    return eventError(error);
  }
}

const signIn = () =>
  noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));

/**
 * Every command of an event: session, same origin, valid data, her place in the club (direction or office, with every
 * site, in an open club) and the limit of requests, in that order. The service locks and looks at everything again.
 */
export async function withEventWriter<Schema extends z.ZodType<{ organizationId: string }>>(
  request: Request,
  schema: Schema,
  work: (actor: EventActor, command: z.output<Schema>) => Promise<NextResponse>,
  limit: { limit: number; window: number; /** One count for the whole club, whatever the event and wherever from. */ of?: string } = { limit: 60, window: 60 }
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) return signIn();
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    // The first one that is written for her; those of the library are in English.
    const said = body.error.issues.map(({ message }) => message).find((message) => !/^(Invalid|Too |Unrecognized|Expected)/.test(message));
    return invalidInput(
      said ?? "Revisa lo que has escrito.",
      "invalid-club-event",
      body.error.issues.map(({ path, message }) => ({ path: path.join("."), message }))
    );
  }
  try {
    const actor = await resolveEventActor({ userId: user.id, organizationId: body.data.organizationId, write: true });
    const { of, ...many } = limit;
    const allowed = await rateLimit({ identifier: of ? `${of}:${actor.organizationId}` : getVerifiedTenantRateLimitIdentifier(request, actor.organizationId), ...many });
    if (!allowed.success) return noStore(rateLimitExceededResponse(allowed));
    return await work(actor, body.data as z.output<Schema>);
  } catch (error) {
    return eventError(error);
  }
}
