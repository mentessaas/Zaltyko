import { apiSuccess } from "@/lib/api-response";
import { listUserNotices } from "@/modules/user-notices/application/user-notices";

import { withNoticesUser } from "../notices-http";

// @auth-flexible route-guard-reason: withNoticesUser checks the flag and the session user (getCurrentUser) with a per-account limit; the query returns only that user's notices, and those of a club only while the membership is active.
export async function GET(request: Request) {
  return withNoticesUser(request, { limit: { limit: 120, window: 60 } }, async (userId) =>
    apiSuccess(await listUserNotices(userId))
  );
}
