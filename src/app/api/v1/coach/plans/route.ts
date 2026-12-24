import { apiCreated, apiSuccess } from "@/lib/api-response";
import { listCoachPlans, saveCoachPlan } from "@/modules/coach-account/application/coach-account";

import { jsonBody, withCoach } from "../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the session user and a limit per person; listCoachPlans returns only that user's plans.
export async function GET(request: Request) {
  return withCoach(request, "read", async (userId) => apiSuccess(await listCoachPlans(userId)));
}

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; saveCoachPlan writes only that user's plans.
export async function POST(request: Request) {
  return withCoach(request, "write", async (userId) => {
    const saved = await saveCoachPlan(userId, null, await jsonBody(request));
    return saved.replayed ? apiSuccess(saved) : apiCreated(saved);
  });
}
