import { apiError, apiSuccess } from "@/lib/api-response";
import { requireCronAuth } from "@/lib/cron-auth";
import { runCronWithLease } from "@/lib/cron-lease";
import { logger } from "@/lib/logger";
import { runCampMails } from "@/modules/camps/application/rounds";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Every fifteen minutes: the emails of the camps that did not go out (docs/producto/campus.md). Off or without its tables it does nothing. Only counts are returned. */
export async function POST(request: Request) {
  const authError = requireCronAuth(request);
  if (authError) return authError;
  try {
    const execution = await runCronWithLease("cron:camps", () => runCampMails());
    return apiSuccess(execution.acquired ? execution.value : { skipped: true, reason: "ALREADY_RUNNING" });
  } catch (error) {
    logger.error("Error in the round of the camps:", undefined, { name: error instanceof Error ? error.name : "unknown" });
    return apiError("INTERNAL_ERROR", "Error interno del servidor", 500);
  }
}

export const GET = POST;
