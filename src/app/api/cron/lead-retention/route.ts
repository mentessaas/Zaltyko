import { apiError, apiSuccess } from "@/lib/api-response";
import { requireCronAuth } from "@/lib/cron-auth";
import { runCronWithLease } from "@/lib/cron-lease";
import { logger } from "@/lib/logger";
import { eraseExpiredContactLeads } from "@/lib/growth/lead-retention";
import { eraseCampNames } from "@/modules/camps/application/rounds";
import { eraseEventNames } from "@/modules/club-events/application/purge";
import { eraseExpiredClubWaitlist } from "@/modules/saas-billing/application/first-clubs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Deletes unconverted contact leads after six months without linked activity, the
 * clubs of the waiting list after six months, and
 * the names of the gymnasts of events between clubs, and of whoever went to a camp, that ended thirty days ago.
 * Each batch is transactional and bounded; only aggregate counts are returned
 * or logged. Scheduled since 2026-12-28:
 * docs/deployment/scheduler/candidates/lead-retention.sql.
 */
export async function POST(request: Request) {
  const authError = requireCronAuth(request);
  if (authError) return authError;

  try {
    const execution = await runCronWithLease("cron:lead-retention", async () => {
      // One that fails does not leave the others undone; the run says it failed all the same.
      const [eventNames, campNames, leads, waitlist] = await Promise.allSettled([
        eraseEventNames(),
        eraseCampNames(),
        eraseExpiredContactLeads(),
        eraseExpiredClubWaitlist(),
      ]);
      if (eventNames.status === "rejected") throw eventNames.reason;
      if (campNames.status === "rejected") throw campNames.reason;
      if (leads.status === "rejected") throw leads.reason;
      if (waitlist.status === "rejected") throw waitlist.reason;
      return { ...leads.value, eventNames: eventNames.value, campNames: campNames.value, waitlistClubs: waitlist.value };
    });
    if (!execution.acquired) {
      return apiSuccess({ skipped: true, reason: "ALREADY_RUNNING" });
    }
    logger.info("Contact lead retention completed", execution.value);
    return apiSuccess(execution.value);
  } catch (error) {
    // Error details may contain submitted contact data; log only the error type.
    logger.error("Error in the daily retention run:", undefined, {
      name: error instanceof Error ? error.name : "unknown",
    });
    return apiError("INTERNAL_ERROR", "Error interno del servidor", 500);
  }
}

export const GET = POST;
