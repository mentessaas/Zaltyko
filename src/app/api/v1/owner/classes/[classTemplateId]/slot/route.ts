import { z } from "zod";

import {
  coachAssignmentError,
  invalidInput,
  readResponse,
  resolveManagementActor,
  sameOriginProblem,
  unauthenticated,
} from "@/app/api/v1/owner/coach-assignment-http";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { changeClassSlot, classSlotChangeSchema } from "@/modules/scheduling/application/class-slot-service";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const paramsSchema = z.object({ classTemplateId: z.guid() }).strict();
const keySchema = z.string().trim().min(8).max(150);

/** Moves or takes away one weekly slot of a class, from now on. */
// @auth-flexible route-guard-reason: same-origin cookie mutation behind the redesign flag; resolveOwnerScope (management surface) admits only owner/admin/manager; changeClassSlot rechecks role, the site of the class and the plan's read-only mode inside the transaction, and replays by idempotency key.
export async function PUT(request: Request, context: { params: Promise<{ classTemplateId: string }> }) {
  const user = await getCurrentUser(request);
  if (!user) return unauthenticated();
  const origin = sameOriginProblem(request);
  if (origin) return origin;

  const params = paramsSchema.safeParse(await context.params);
  const body = classSlotChangeSchema.safeParse(await request.json().catch(() => null));
  const key = keySchema.safeParse(request.headers.get("idempotency-key") ?? "");
  if (!params.success || !body.success || !key.success) {
    return invalidInput("Revisa el día y las horas: la clase tiene que terminar después de empezar.", "invalid-class-slot");
  }
  try {
    const resolved = await resolveManagementActor(request, { userId: user.id, organizationId: body.data.organizationId });
    if ("response" in resolved) return resolved.response;
    if (!isNewUiEnabled()) {
      throw new OperationalError("FEATURE_NOT_AVAILABLE", "Cambiar el horario todavía no está disponible.", 503);
    }
    return readResponse(
      await changeClassSlot({
        ...body.data,
        classTemplateId: params.data.classTemplateId,
        idempotencyKey: key.data,
        actor: resolved.actor,
      })
    );
  } catch (error) {
    return coachAssignmentError(error);
  }
}
