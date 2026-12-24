import { apiSuccess } from "@/lib/api-response";
import { markUserNoticesRead } from "@/modules/user-notices/application/user-notices";

import { withNoticesUser } from "../../notices-http";

// @auth-flexible route-guard-reason: withNoticesUser checks the flag, same origin and the session user (getCurrentUser) with a per-account limit; the update is bound to that user, so another account's notices never change.
export async function POST(request: Request) {
  return withNoticesUser(request, { mutation: true, limit: { limit: 60, window: 60 } }, async (userId) =>
    apiSuccess(await markUserNoticesRead(userId, await request.json().catch(() => null)))
  );
}
