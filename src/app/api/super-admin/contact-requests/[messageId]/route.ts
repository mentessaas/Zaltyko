import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { withSuperAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { noteMessage } from "@/modules/admin-desk/application/desk";

const paramsSchema = z.object({ messageId: z.guid() });
const bodySchema = z.object({ answered: z.boolean() }).strict();

/** Her mail sends the answer: here it is only noted, so that the message stops waiting. */
export const PATCH = withSuperAdmin(async (request, context) => {
  const params = paramsSchema.safeParse(context.params);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!params.success || !body.success) return apiError("VALIDATION_ERROR", "Recarga la página y vuelve a intentarlo.", 400);
  try {
    if (!(await noteMessage({ ...params.data, ...body.data, actorUserId: context.userId }))) return apiError("NOT_FOUND", "Ese mensaje ya no está.", 404);
    return apiSuccess({ answered: body.data.answered });
  } catch (error) {
    logger.error("Message note failed", error);
    return apiError("MESSAGE_NOTE_FAILED", "No se pudo guardar. Vuelve a intentarlo.", 500);
  }
});
