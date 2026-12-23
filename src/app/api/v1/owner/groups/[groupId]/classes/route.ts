import { z } from "zod";

import { apiSuccess } from "@/lib/api-response";
import {
  getGroupClasses,
  setGroupClasses,
} from "@/modules/groups/application/group-class-enrollment-service";
import { MAX_CLASSES_PER_GROUP } from "@/modules/groups/domain/group-class-enrollment";

import { handleGroupClassRead, handleGroupClassWrite } from "../group-class-request";

type Context = { params: Promise<{ groupId: string }> };

const bodySchema = z
  .object({
    organizationId: z.guid(),
    classTemplateIds: z.array(z.guid()).max(MAX_CLASSES_PER_GROUP),
  })
  .strict();

// @auth-flexible route-guard-reason: handleGroupClassRead requires a session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks the role and the group's site inside its transaction.
export async function GET(request: Request, context: Context) {
  return handleGroupClassRead(request, context, async (scope) =>
    apiSuccess({ items: await getGroupClasses(scope) })
  );
}

// @auth-flexible route-guard-reason: handleGroupClassWrite requires a session and the same origin, derives the actor from the session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks role, site and plan in the same transaction as the write.
export async function PUT(request: Request, context: Context) {
  return handleGroupClassWrite(request, context, bodySchema, async (scope, body) =>
    apiSuccess({ items: await setGroupClasses({ ...scope, classTemplateIds: body.classTemplateIds }) })
  );
}
