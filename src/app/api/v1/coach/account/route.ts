import { apiSuccess } from "@/lib/api-response";
import { deleteCoachAccount, saveCoachAccount } from "@/modules/coach-account/application/coach-account";

import { jsonBody, withCoach } from "../coach-http";

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; saveCoachAccount writes only that user's row.
export async function PUT(request: Request) {
  return withCoach(request, "write", async (userId) => apiSuccess(await saveCoachAccount(userId, await jsonBody(request))));
}

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; deleteCoachAccount deletes only that user's space.
export async function DELETE(request: Request) {
  return withCoach(request, "write", async (userId) => apiSuccess(await deleteCoachAccount(userId)));
}
