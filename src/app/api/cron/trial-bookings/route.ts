import { apiError, apiSuccess } from "@/lib/api-response";
import { requireCronAuth } from "@/lib/cron-auth";
import { runCronWithLease } from "@/lib/cron-lease";
import { logger } from "@/lib/logger";
import { runTrialBookings } from "@/modules/trial-booking/application/rounds";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Every fifteen minutes: the places that pass to the next family, the reminders and what is left to send of the trials that families book
 * (docs/producto/reservar-prueba.md). With its switch off or without its table it does nothing. Only counts are returned or logged.
 */
export async function POST(request: Request) {
  const authError = requireCronAuth(request);
  if (authError) return authError;
  try {
    const execution = await runCronWithLease("cron:trial-bookings", () => runTrialBookings());
    return apiSuccess(execution.acquired ? execution.value : { skipped: true, reason: "ALREADY_RUNNING" });
  } catch (error) {
    logger.error("Error in the round of trial bookings:", undefined, { name: error instanceof Error ? error.name : "unknown" });
    return apiError("INTERNAL_ERROR", "Error interno del servidor", 500);
  }
}

export const GET = POST;
