import { apiSuccess } from "@/lib/api-response";
import { getCoachLibraryAnimation } from "@/modules/coach-account/application/coach-library";

import { withCoach } from "../../../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the session user and a limit per person; the element has to be visible for an open coach account before its file is read.
export async function GET(request: Request, { params }: { params: Promise<{ elementId: string }> }) {
  return withCoach(request, "library", async (userId) =>
    apiSuccess(await getCoachLibraryAnimation(userId, (await params).elementId))
  );
}
