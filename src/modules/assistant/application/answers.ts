import { listOwnerTrialRequests } from "@/modules/admissions/application/admission-requests";
import { INACTIVE_ATHLETE_DAYS, listInactiveAthletes } from "@/modules/habitual-use/application/inactive-athletes";
import { localDate } from "@/modules/habitual-use/domain/local-time";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getOwnerTodaySessions } from "@/modules/owner-dashboard/application/today-sessions";
import { listPendingFees } from "@/modules/owner-directory/application/pending-fees";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { questionsFor, type Answer, type QuestionId } from "../domain/questions";

/** What one screen of a phone shows without scrolling much; the rest is in its page. */
const SHOWN = 20;

const many = (count: number, one: string, several: string) => `${count} ${count === 1 ? one : several}`;
const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "UTC" });
const day = (isoDate: string) => dayFormat.format(new Date(`${isoDate.slice(0, 10)}T12:00:00Z`));
const time = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(iso));

/**
 * The answers, read by the services of each screen with the scope of whoever
 * asks. The model has no part in this: it does not see them.
 */
export async function answerQuestion(id: QuestionId, scope: OwnerScope, now: Date): Promise<Answer> {
  if (!questionsFor(scope.member.role).includes(id)) {
    throw new OperationalError("FORBIDDEN", "Esa pregunta no está entre las que puedes hacer.", 403);
  }
  const organizationId = scope.organization.id;
  const link = (path: string) =>
    `${path}?${new URLSearchParams({ organizationId, ...(scope.selectedLocationId ? { locationId: scope.selectedLocationId } : {}) })}`;

  switch (id) {
    case "not_coming": {
      const locationIds = scope.selectedLocationId ? [scope.selectedLocationId] : scope.locations.map((location) => location.id);
      const zone = scope.locations.find((location) => location.id === locationIds[0])?.timezone;
      const { rows, total } = await listInactiveAthletes({ organizationId, locationIds, now, today: localDate(now, zone), limit: SHOWN });
      return {
        id,
        title: total
          ? `${many(total, "gimnasta lleva", "gimnastas llevan")} ${INACTIVE_ATHLETE_DAYS} días o más sin venir`
          : "Todas han venido en las últimas dos semanas",
        items: rows.map((row) => ({
          text: row.displayName,
          detail: row.lastPresentOn ? `Última vez, el ${day(row.lastPresentOn)}` : "Todavía no ha venido",
        })),
        more: total - rows.length,
        href: link("/owner/athletes/sin-venir"),
      };
    }
    case "today": {
      const { sessions, truncated } = await getOwnerTodaySessions({ scope, locationId: scope.selectedLocationId });
      const real = sessions.filter(({ status }) => status !== "cancelled");
      return {
        id,
        title: real.length ? `${many(real.length, "clase", "clases")} hoy${truncated ? ", y alguna más" : ""}` : "Hoy no hay clases",
        items: real.slice(0, SHOWN).map((session) => ({
          text: `${time(session.startsAt, session.timezone)} ${session.className}`,
          detail: `${many(session.expectedAthletes, "gimnasta", "gimnastas")}${
            session.expectedAthletes && session.recordedAttendance ? ", lista pasada" : new Date(session.endsAt) < now ? ", falta la lista" : ""
          }`,
        })),
        more: Math.max(0, real.length - SHOWN),
        href: link("/owner/attendance"),
      };
    }
    case "fees": {
      const { items, total } = await listPendingFees(scope, { page: 1, pageSize: SHOWN });
      const money = (cents: number, currency: string) =>
        new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(Number(cents) / 100);
      return {
        id,
        title: total ? `${many(total, "familia tiene", "familias tienen")} alguna cuota sin pagar` : "Nadie debe ninguna cuota",
        items: items.map((family) => ({
          text: family.payerName ?? (family.athleteNames.join(", ") || "Familia sin nombre"),
          detail: `${money(family.outstandingCents, family.currency)}${Number(family.overdueCents) > 0 ? ", con el plazo pasado" : ""}`,
        })),
        more: total - items.length,
        href: link("/owner/payments"),
      };
    }
    case "requests": {
      const { items, total } = await listOwnerTrialRequests({
        scope,
        locationId: scope.selectedLocationId,
        view: "open",
        page: 1,
        pageSize: SHOWN,
      });
      return {
        id,
        title: total ? `${many(total, "persona espera", "personas esperan")} respuesta para una prueba` : "Nadie espera respuesta",
        items: items.map((request) => ({ text: request.athleteGivenName, detail: `Lo pide ${request.contactName}, el ${day(request.createdAt)}` })),
        more: total - items.length,
        href: link("/owner/requests"),
      };
    }
  }
}
