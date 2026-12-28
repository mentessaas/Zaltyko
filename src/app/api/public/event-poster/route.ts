import { z } from "zod";

import { eventError } from "@/app/api/v1/owner/club-events-http";
import { noStore, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { operationalProblem } from "@/app/api/v1/problem";
import { apiSuccess } from "@/lib/api-response";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { readPoster } from "@/modules/club-events/application/joined";
import { notFound } from "@/modules/club-events/application/shared";

const schema = z.object({ token: z.string().max(100) }).strict();

// @auth-flexible route-guard-reason: public by design: whoever has the secret link of an event reads what a poster says, never a club that joined, a count or a gymnast. Same origin, a limit by IP, and one answer for a link that does not work, whatever the reason (ADR-0038).
export async function POST(request: Request) {
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const limit = await rateLimit({ identifier: `event-poster:${getClientIdentifier(request)}`, limit: 30, window: 60 });
  if (!limit.success) return noStore(rateLimitExceededResponse(limit));
  const body = schema.safeParse(await request.json().catch(() => null));
  try {
    const found = body.success ? await readPoster(body.data.token) : null;
    return found ? noStore(apiSuccess(found)) : noStore(operationalProblem(notFound()));
  } catch (error) {
    return eventError(error);
  }
}
