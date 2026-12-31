import { after } from "next/server";

import { noStore, problem, publicError, readPublicJson } from "@/app/api/public/trial-bookings/http";
import { apiSuccess } from "@/lib/api-response";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { deliverCampMails } from "@/modules/camps/application/rounds";
import { actOnPlace } from "@/modules/camps/application/signups";
import { signupActionSchema } from "@/modules/camps/domain/camp";

const LIMIT = { limit: 30, window: 60 * 60 };

// @auth-flexible route-guard-reason: public action on one place in a camp, by its 128-bit random key, which only its emails and its page carry. Same-origin JSON under 8 KB, limited by IP; a wrong key gets 404 like one that never existed. It confirms or gives up that place and no other.
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const read = await readPublicJson(request);
  if ("refused" in read) return read.refused;
  const limit = await rateLimit({ identifier: `camp-place-actions:${getClientIdentifier(request)}`, ...LIMIT });
  if (!limit.success) return noStore(rateLimitExceededResponse(limit));
  const parsed = signupActionSchema.safeParse(read.body);
  if (!parsed.success) return problem(400, "No se entiende", "Recarga la página y vuelve a intentarlo.", "invalid-camp-action");
  try {
    const { state, tell } = await actOnPlace((await params).key, parsed.data.action);
    if (tell.length) after(() => deliverCampMails(tell));
    return noStore(apiSuccess({ state }));
  } catch (error) {
    return publicError(error);
  }
}
