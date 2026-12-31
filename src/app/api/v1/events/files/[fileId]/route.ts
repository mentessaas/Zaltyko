import { NextResponse } from "next/server";

import { eventError } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { operationalProblem } from "@/app/api/v1/problem";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { fileLink } from "@/modules/club-events/application/open";
import { notFound } from "@/modules/club-events/application/shared";

type Context = { params: Promise<{ fileId: string }> };

// @auth-flexible route-guard-reason: public by design for the documents of an event that its organiser shows to everybody; for any other the service asks who she is, and answers the same 404 for what is not there and for what is not hers (ADR-0042). It gives a link of one minute to a private bucket.
export async function GET(request: Request, { params }: Context) {
  try {
    const limit = await rateLimit({ identifier: `event-files:${getClientIdentifier(request)}`, limit: 60, window: 60 });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    const user = await getCurrentUser(request);
    const link = await fileLink(user?.id ?? null, (await params).fileId);
    if (!link) return noStore(operationalProblem(notFound()));
    const answer = NextResponse.redirect(link, 302);
    answer.headers.set("referrer-policy", "no-referrer");
    return noStore(answer);
  } catch (error) {
    return eventError(error);
  }
}
