import { after } from "next/server";

import { apiSuccess } from "@/lib/api-response";
import { getClientIdentifier, rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { actOnBooking } from "@/modules/trial-booking/application/bookings";
import { bookingActionSchema } from "@/modules/trial-booking/domain/booking";
import { announceTrialBooking } from "@/modules/user-notices/application/club-notices";

import { noStore, problem, publicError, readPublicJson } from "../http";

const LIMIT = { limit: 30, window: 60 * 60 };

// @auth-flexible route-guard-reason: public action on one booking, by its 128-bit random key, which only its email and its page carry. Same-origin JSON under 8 KB, limited by IP; a wrong key gets 404 like one that never existed. It changes that booking and nothing else, from the states where the family may.
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const read = await readPublicJson(request);
  if ("refused" in read) return read.refused;
  const limit = await rateLimit({ identifier: `trial-booking-actions:${getClientIdentifier(request)}`, ...LIMIT });
  if (!limit.success) return noStore(rateLimitExceededResponse(limit));
  const action = bookingActionSchema.safeParse(read.body);
  if (!action.success) return problem(400, "No se entiende", "Recarga la página y vuelve a intentarlo.", "invalid-booking-action");
  try {
    const { requestId, state, proved } = await actOnBooking((await params).key, action.data);
    after(async () => {
      if (proved || action.data.action === "accept" || state === "asked") await announceTrialBooking(requestId, state);
    });
    return noStore(apiSuccess({ state }));
  } catch (error) {
    return publicError(error);
  }
}
