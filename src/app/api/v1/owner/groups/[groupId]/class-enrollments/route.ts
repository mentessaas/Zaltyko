import { z } from "zod";

import { apiCreated, apiSuccess } from "@/lib/api-response";
import {
  confirmGroupClassEnrollments,
  previewGroupClassEnrollments,
} from "@/modules/groups/application/group-class-enrollment-service";
import { MAX_GROUP_CLASS_CONFIRMATION } from "@/modules/groups/domain/group-class-enrollment";

import { handleGroupClassRead, handleGroupClassWrite } from "../group-class-request";

type Context = { params: Promise<{ groupId: string }> };

const bodySchema = z
  .object({
    organizationId: z.guid(),
    enrollments: z
      .array(z.object({ athleteId: z.guid(), classTemplateId: z.guid() }).strict())
      .min(1)
      .max(MAX_GROUP_CLASS_CONFIRMATION),
  })
  .strict();

// @auth-flexible route-guard-reason: handleGroupClassRead requires a session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks the role and the group's site. It only reads: the proposal enrolls nobody.
export async function GET(request: Request, context: Context) {
  return handleGroupClassRead(request, context, async (scope, money) => {
    const { fees, ...proposal } = await previewGroupClassEnrollments(scope);
    return apiSuccess(money ? { ...proposal, fees } : proposal);
  });
}

// @auth-flexible route-guard-reason: handleGroupClassWrite requires a session and the same origin, derives the actor from the session, resolves the active owner/admin/manager scope and applies the rate limit; the service rechecks role, site, plan and capacity and enrolls only the confirmed pairs, all or none.
export async function POST(request: Request, context: Context) {
  return handleGroupClassWrite(request, context, bodySchema, async (scope, body, money) => {
    const { fees, ...confirmed } = await confirmGroupClassEnrollments({ ...scope, enrollments: body.enrollments });
    const result = money ? { ...confirmed, fees } : confirmed;
    return confirmed.replayed ? apiSuccess(result) : apiCreated(result);
  });
}
