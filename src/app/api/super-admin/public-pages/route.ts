import { z } from "zod";

import { apiError, apiSuccess } from "@/lib/api-response";
import { withSuperAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { reviewEvent } from "@/modules/club-events/application/open";
import { hideClubPage } from "@/modules/club-page/application/club-page";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const bodySchema = z.object({ what: z.enum(["event", "club"]), id: z.guid(), action: z.enum(["hide", "show", "fine"]) }).strict();

/** Zaltyko takes away an event or the page of a club, gives it back, or says that it has looked at it (ADR-0042). */
export const PUT = withSuperAdmin(async (request, context) => {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError("VALIDATION_ERROR", "Recarga la página y vuelve a intentarlo.", 400);
  const { what, id, action } = body.data;
  try {
    if (what === "event") await reviewEvent(id, action);
    else await hideClubPage(id, action === "hide");
    logger.info("public_page.reviewed", { what, id, action, actorUserId: context.userId });
    return apiSuccess({ done: true });
  } catch (error) {
    if (error instanceof OperationalError) return apiError(error.code, error.message, error.status);
    logger.error("Public page review failed", error);
    return apiError("REVIEW_FAILED", "No se pudo guardar. Vuelve a intentarlo.", 500);
  }
});
