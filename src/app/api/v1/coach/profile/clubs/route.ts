import { apiSuccess } from "@/lib/api-response";
import { askClub } from "@/modules/coach-account/application/coach-profile";

import { jsonBody, withCoach } from "../../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; askClub only accepts a club where that user coaches or did.
export async function POST(request: Request) {
  return withCoach(request, "write", async (userId) => apiSuccess(await askClub(userId, await jsonBody(request))));
}
