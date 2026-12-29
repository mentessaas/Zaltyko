import { apiSuccess } from "@/lib/api-response";
import { leaveOneGroup, previewGroupLeave } from "@/modules/groups/application/group-move-service";
import { groupLeaveSchema } from "@/modules/groups/domain/group-move";

import { handleGroupClassRead, handleGroupClassWrite, invalid } from "../group-class-request";

type Context = { params: Promise<{ groupId: string }> };

// @auth-flexible route-guard-reason: handleGroupClassRead requires a session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks the role and the site of the group inside its transaction. The change it tries is always rolled back.
export async function GET(request: Request, context: Context) {
  return handleGroupClassRead(request, context, async (scope) => {
    const query = groupLeaveSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return invalid("Indica la gimnasta.");
    return apiSuccess(await previewGroupLeave({ ...scope, athleteId: query.data.athleteId }));
  });
}

// @auth-flexible route-guard-reason: handleGroupClassWrite requires a session and the same origin, derives the actor from the session and applies the rate limit; the service rechecks role, plan and site in the same transaction as the write.
export async function POST(request: Request, context: Context) {
  return handleGroupClassWrite(request, context, groupLeaveSchema, async (scope, { athleteId }) => apiSuccess(await leaveOneGroup({ ...scope, athleteId })));
}
