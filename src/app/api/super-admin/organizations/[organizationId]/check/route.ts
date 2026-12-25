import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { withSuperAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { setClubChecked } from "@/modules/coach-account/application/coach-profile";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const paramsSchema = z.object({ organizationId: z.guid() });
const bodySchema = z.object({ checked: z.boolean(), name: z.string().min(1).max(500) }).strict();

/** Zaltyko has looked at who is behind a club (ADR-0036). Only then may it say yes to the job of a coach. */
export const PUT = withSuperAdmin(async (request, context) => {
  const params = paramsSchema.safeParse(context.params);
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!params.success || !body.success) return apiError("VALIDATION_ERROR", "Recarga la página y vuelve a intentarlo.", 400);
  try {
    await setClubChecked({ ...params.data, ...body.data, actorUserId: context.userId });
    return apiSuccess({ checked: body.data.checked });
  } catch (error) {
    if (error instanceof OperationalError) return apiError(error.code, error.message, error.status);
    logger.error("Club check failed", error);
    return apiError("CLUB_CHECK_FAILED", "No se pudo guardar. Vuelve a intentarlo.", 500);
  }
});
