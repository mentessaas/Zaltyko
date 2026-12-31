import { eventError } from "@/app/api/v1/owner/club-events-http";
import { invalidInput, noStore, sameOriginProblem } from "@/app/api/v1/owner/session-plan-http";
import { apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { writeToClub } from "@/modules/club-page/application/club-page";
import { clubMessageSchema } from "@/modules/club-page/domain/club-page";

// @auth-flexible route-guard-reason: public by design where the direction of a club chose that everybody may write to it; for the others the service asks who she is. Same origin, three an hour by IP and twenty a day by club, and one answer for a club that is not there and for one that does not want to be written to (ADR-0042).
export async function POST(request: Request) {
  const origin = sameOriginProblem(request);
  if (origin) return origin;
  const body = clubMessageSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const said = body.error.issues.map(({ message }) => message).find((message) => !/^(Invalid|Too |Unrecognized|Expected)/.test(message));
    return invalidInput(said ?? "Revisa lo que has escrito.", "invalid-club-message", body.error.issues.map(({ path, message }) => ({ path: path.join("."), message })));
  }
  const { slug, company, ...message } = body.data;
  try {
    const limit = await rateLimit({ identifier: `club-message:${getClientIdentifier(request)}`, limit: 3, window: 60 * 60 });
    if (!limit.success) return noStore(rateLimitExceededResponse(limit));
    // A robot is told that it went well.
    if (!company) await writeToClub(slug, (await getCurrentUser(request))?.id ?? null, message);
    return noStore(apiSuccess({ sent: true }));
  } catch (error) {
    return eventError(error);
  }
}
