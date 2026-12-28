import type { NextResponse } from "next/server";
import type { z } from "zod";

import { invalidInput, noStore, planError, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { problemResponse } from "@/app/api/v1/problem";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getVerifiedTenantRateLimitIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { notFound, resolveEventActor, type EventActor } from "@/modules/club-events/application/shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path that is not an id is an event that does not exist. */
export function eventId(value: string): string {
  if (!UUID.test(value)) throw notFound();
  return value;
}

/**
 * Every command of an event: session, same origin, valid data, her place in the club (direction or office, with every
 * site, in an open club) and the limit of requests, in that order. The service locks and looks at everything again.
 */
export async function withEventWriter<Schema extends z.ZodType<{ organizationId: string }>>(
  request: Request,
  schema: Schema,
  work: (actor: EventActor, command: z.output<Schema>) => Promise<NextResponse>,
  limit: { limit: number; window: number } = { limit: 60, window: 60 }
): Promise<NextResponse> {
  const user = await getCurrentUser(request);
  if (!user) {
    return noStore(problemResponse({ status: 401, title: "Autenticación requerida", detail: "Inicia sesión para seguir.", type: "authentication-required" }));
  }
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
    const allowed = await rateLimit({ identifier: getVerifiedTenantRateLimitIdentifier(request, actor.organizationId), ...limit });
    if (!allowed.success) return noStore(rateLimitExceededResponse(allowed));
    return await work(actor, body.data as z.output<Schema>);
  } catch (error) {
    return planError(error);
  }
}
