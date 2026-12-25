import { apiSuccess } from "@/lib/api-response";
import { getCoachLibraryElement } from "@/modules/coach-account/application/coach-library";

import { withCoach } from "../../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the session user and a limit per person; getCoachLibraryElement asks for an open coach account and returns only a reviewed element, never a note of a club.
export async function GET(request: Request, { params }: { params: Promise<{ elementId: string }> }) {
  return withCoach(request, "library", async (userId) =>
    apiSuccess(await getCoachLibraryElement(userId, (await params).elementId))
  );
}
