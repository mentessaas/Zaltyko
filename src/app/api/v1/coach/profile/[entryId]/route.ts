import { apiSuccess } from "@/lib/api-response";
import { deleteCoachEntry, saveCoachEntry } from "@/modules/coach-account/application/coach-profile";

import { jsonBody, withCoach } from "../../coach-http";

type Context = { params: Promise<{ entryId: string }> };

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; what is in somebody else's profile is a 404.
export async function PUT(request: Request, { params }: Context) {
  return withCoach(request, "write", async (userId) =>
    apiSuccess(await saveCoachEntry(userId, (await params).entryId, await jsonBody(request)))
  );
}

// @auth-flexible route-guard-reason: withCoach checks the flag, the origin, the session user and a limit per person; it deletes only in that user's profile.
export async function DELETE(request: Request, { params }: Context) {
  return withCoach(request, "write", async (userId) => apiSuccess(await deleteCoachEntry(userId, (await params).entryId)));
}
