import { db } from "@/db";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { escapeHtml } from "@/lib/email/escape-html";
import { getAppUrl } from "@/lib/env";

import { getAtRiskAlertRecipient, isAtRiskAlertsEnabled } from "../domain/flags";
import { localDate } from "../domain/local-time";
import { AT_RISK_SUPER_ADMIN_PATH } from "./at-risk-alert";
import { countAccountsWithoutClub, journeyStep, loadAcademyJourneys, type AcademyJourney } from "./academy-journeys";
import { USAGE_TIMEZONE } from "./usage-events";

export const SIGNUP_ALERT_TEMPLATE = "usage-signup-alert";

/**
 * Once a day, who signed up since yesterday, for whoever runs Zaltyko. Clubs by
 * name; accounts without a club only as a number. Nobody new, no email. Same
 * switch and recipient as the at-risk alert, which runs in the same cron.
 */
export async function runSignupAlert(
  options: {
    now?: Date;
    appUrl?: string;
    load?: (since: Date) => Promise<{ clubs: AcademyJourney[]; accountsWithoutClub: number }>;
  } = {}
): Promise<{ clubs: number; accountsWithoutClub: number; sent: boolean }> {
  const recipient = isAtRiskAlertsEnabled() ? getAtRiskAlertRecipient() : null;
  if (!recipient) return { clubs: 0, accountsWithoutClub: 0, sent: false };

  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - 86_400_000);
  const load =
    options.load ??
    (async (from: Date) => {
      const [clubs, accountsWithoutClub] = await Promise.all([loadAcademyJourneys(db, from), countAccountsWithoutClub(db, from)]);
      return { clubs, accountsWithoutClub };
    });
  const { clubs, accountsWithoutClub } = await load(since);
  const summary = { clubs: clubs.length, accountsWithoutClub, sent: false };
  if (clubs.length === 0 && accountsWithoutClub === 0) return summary;

  const lines = [
    ...clubs.map((club) => `${club.name} (${club.countryCode}): ${journeyStep(club).toLowerCase()}, ${club.athletes} gimnastas`),
    ...(accountsWithoutClub > 0
      ? [`${accountsWithoutClub} ${accountsWithoutClub === 1 ? "cuenta se registró y no creó" : "cuentas se registraron y no crearon"} su club`]
      : []),
  ];
  const viewUrl = `${(options.appUrl ?? getAppUrl()).replace(/\/+$/, "")}${AT_RISK_SUPER_ADMIN_PATH}`;
  const title =
    clubs.length === 0 ? "Altas de ayer: nadie llegó a crear su club" : `Altas de ayer: ${clubs.length === 1 ? "1 club nuevo" : `${clubs.length} clubs nuevos`}`;
  summary.sent = await sendEmailWithLogging({
    purpose: "transactional",
    to: recipient,
    subject: title,
    text: `${lines.map((line) => `• ${line}`).join("\n")}\n\nVer el recorrido de cada club: ${viewUrl}`,
    html: `<ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul><p><a href="${escapeHtml(viewUrl)}">Ver el recorrido de cada club</a></p>`,
    template: SIGNUP_ALERT_TEMPLATE,
    metadata: { kind: "signups", clubs: clubs.length, accountsWithoutClub },
    dedupeKey: `signups:${localDate(now, USAGE_TIMEZONE)}`,
  });
  return summary;
}
