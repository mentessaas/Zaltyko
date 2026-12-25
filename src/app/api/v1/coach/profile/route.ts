import { apiCreated, apiSuccess } from "@/lib/api-response";
import { saveCoachEntry } from "@/modules/coach-account/application/coach-profile";

import { jsonBody, withCoach } from "../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; saveCoachEntry writes only in that user's profile.
export async function POST(request: Request) {
  return withCoach(request, "write", async (userId) => {
    const saved = await saveCoachEntry(userId, null, await jsonBody(request));
    return saved.replayed ? apiSuccess(saved) : apiCreated(saved);
  });
}
