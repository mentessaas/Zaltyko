import { z } from "zod";

import { apiSuccess } from "@/lib/api-response";
import { getGroupFee, setGroupFee } from "@/modules/groups/application/group-fee-service";

import { handleGroupClassRead, handleGroupClassWrite } from "../group-class-request";

type Context = { params: Promise<{ groupId: string }> };

const bodySchema = z.object({ organizationId: z.guid(), pricePlanId: z.guid().nullable() }).strict();

// @auth-flexible route-guard-reason: handleGroupClassRead requires a session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks the role and the group's site inside its transaction.
export async function GET(request: Request, context: Context) {
  return handleGroupClassRead(request, context, async (scope) => apiSuccess(await getGroupFee(scope)));
}

// @auth-flexible route-guard-reason: handleGroupClassWrite requires a session and the same origin, derives the actor from the session and applies the rate limit; the service allows only owner/admin and rechecks site, plan and academy in the same transaction as the write.
export async function PUT(request: Request, context: Context) {
  return handleGroupClassWrite(request, context, bodySchema, async (scope, body) =>
    apiSuccess(await setGroupFee({ ...scope, pricePlanId: body.pricePlanId }))
  );
}
