import { apiSuccess } from "@/lib/api-response";
import { searchCoachLibrary } from "@/modules/coach-account/application/coach-library";

import { withCoach } from "../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the session user and a limit per person; searchCoachLibrary asks for an open coach account and returns only reviewed elements, never a note of a club.
export async function GET(request: Request) {
  return withCoach(request, "library", async (userId) =>
    apiSuccess(await searchCoachLibrary(userId, Object.fromEntries(new URL(request.url).searchParams)))
  );
}
