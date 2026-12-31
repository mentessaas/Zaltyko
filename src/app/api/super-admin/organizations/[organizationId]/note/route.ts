import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { withSuperAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { noteClub } from "@/modules/admin-desk/application/desk";
import { CLUB_NOTES } from "@/modules/admin-desk/domain/desk";

const paramsSchema = z.object({ organizationId: z.guid() });
const bodySchema = z.object({ state: z.enum(CLUB_NOTES) }).strict();

/** Written to, put off, or a trial of her own: so that the panel does not ask for the same club every day. */
export const POST = withSuperAdmin(async (request, context) => {
  const params = paramsSchema.safeParse(context.params);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!params.success || !body.success) return apiError("VALIDATION_ERROR", "Recarga la página y vuelve a intentarlo.", 400);
  try {
    if (!(await noteClub({ ...params.data, ...body.data, actorUserId: context.userId }))) return apiError("NOT_FOUND", "No encontramos ese club.", 404);
    return apiSuccess({ state: body.data.state });
  } catch (error) {
    logger.error("Club note failed", error);
    return apiError("CLUB_NOTE_FAILED", "No se pudo guardar. Vuelve a intentarlo.", 500);
  }
});
