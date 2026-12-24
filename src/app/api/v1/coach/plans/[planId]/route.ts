import { apiSuccess } from "@/lib/api-response";
import { deleteCoachPlan, getCoachPlan, saveCoachPlan } from "@/modules/coach-account/application/coach-account";

import { jsonBody, withCoach } from "../../coach-http";

type Context = { params: Promise<{ planId: string }> };

// @auth-flexible route-guard-reason: withCoach checks the flag, the session user and a limit per person; a plan of somebody else is a 404.
export async function GET(request: Request, { params }: Context) {
  return withCoach(request, "read", async (userId) => apiSuccess(await getCoachPlan(userId, (await params).planId)));
}

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; a plan of somebody else is a 404.
export async function PUT(request: Request, { params }: Context) {
  return withCoach(request, "write", async (userId) =>
    apiSuccess(await saveCoachPlan(userId, (await params).planId, await jsonBody(request)))
  );
}

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; it deletes only that user's plan.
export async function DELETE(request: Request, { params }: Context) {
  return withCoach(request, "write", async (userId) => apiSuccess(await deleteCoachPlan(userId, (await params).planId)));
}
