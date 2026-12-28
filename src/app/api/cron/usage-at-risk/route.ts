import { apiError, apiSuccess } from "@/lib/api-response";
import { requireCronAuth } from "@/lib/cron-auth";
import { runCronWithLease } from "@/lib/cron-lease";
import { logger } from "@/lib/logger";
import { runAtRiskAlert } from "@/modules/habitual-use/application/at-risk-alert";
import { runSignupAlert } from "@/modules/habitual-use/application/signup-alert";
import { runClubClosures } from "@/modules/data-rights/application/club-closure";
import { finishPendingWithdrawals } from "@/modules/saas-billing/application/contract-withdrawal-service";

export const dynamic = "force-dynamic";
// Recorre por páginas hasta agotar lo pendiente: se fija el máximo de la plataforma para no cortarlo.
export const maxDuration = 300;

/**
 * Aviso a Elvis de academias que entran en riesgo (7 días o más sin actividad del
 * equipo). Apagado por defecto: hace falta ZALTYKO_HABITUAL_USE_ENABLED,
 * ZALTYKO_USAGE_METRICS_ENABLED, ZALTYKO_AT_RISK_ALERTS_ENABLED y un destinatario
 * en ZALTYKO_AT_RISK_ALERT_EMAIL. En el mismo disparo van las altas del último
 * día, y se termina lo que Stripe o el correo dejaran a medias cuando un club desistió
 * del contrato, y se borran los clubes que pidieron cerrar hace 30 días (los dos sin
 * interruptor): un fallo en una parte no impide las otras. Lo lanza pg_cron en Supabase una vez al día
 * (07:00 UTC; docs/deployment/scheduler, ADR-0016).
 */
export async function POST(request: Request) {
  const authError = requireCronAuth(request);
  if (authError) return authError;

  try {
    const execution = await runCronWithLease("cron:usage-at-risk", async () => {
      const [signups, atRisk, withdrawals, closures] = await Promise.allSettled([
        runSignupAlert(),
        runAtRiskAlert(),
        finishPendingWithdrawals(),
        runClubClosures(),
      ]);
      if (signups.status === "rejected") throw signups.reason;
      if (atRisk.status === "rejected") throw atRisk.reason;
      if (withdrawals.status === "rejected") throw withdrawals.reason;
      if (closures.status === "rejected") throw closures.reason;
      return { ...atRisk.value, signups: signups.value, withdrawals: withdrawals.value, closures: closures.value };
    });
    if (!execution.acquired) {
      return apiSuccess({ skipped: true, reason: "ALREADY_RUNNING" });
    }
    return apiSuccess(execution.value);
  } catch (error) {
    logger.error("Error avisando de academias en riesgo:", error);
    return apiError("INTERNAL_ERROR", "Error interno del servidor", 500);
  }
}

// Vercel Cron invoca los paths configurados mediante GET. Mantener POST permite
// disparos operativos explícitos con el mismo contrato de autenticación.
export const GET = POST;
