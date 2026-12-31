import type { Leotard } from "@/lib/club-ui/design";
import { DISCIPLINES } from "@/modules/club-events/domain/competition";
import {
  bornText,
  EVENT_KINDS,
  type ChangedField,
  type EventCategory,
  type EventKind,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";
import type { EventChange } from "@/modules/club-events/application/shared";

import { joinNames, money } from "../gymnasts/facts";
import { dayAndMonth, dayNumber, fullDay } from "../schedule/week";
import { webLook } from "../web/looks";

/** Each kind of event has its leotard, as each group of a club. */
export const EVENT_LOOKS: Record<EventKind, Leotard> = {
  friendly: webLook("esmeralda", "diag"),
  competition: webLook("frambuesa", "v"),
  show: webLook("violeta", "wave"),
  camp: webLook("mandarina", "sun"),
  course: webLook("cielo", "band"),
};

const year = (day: string) => day.slice(0, 4);

/** «Sábado 14 de marzo de 2027, a las 10:00», «Del 14 al 16 de marzo de 2027». */
export function whenText({
  startsOn,
  endsOn,
  startsAt,
}: Pick<EventPoster, "startsOn" | "endsOn"> & {
  startsAt?: string | null;
}): string {
  const hour = startsAt ? `, a las ${startsAt}` : "";
  if (startsOn === endsOn)
    return `${fullDay(startsOn)} de ${year(startsOn)}${hour}`;
  const from =
    startsOn.slice(0, 7) === endsOn.slice(0, 7)
      ? dayNumber(startsOn)
      : `${dayAndMonth(startsOn)}${year(startsOn) === year(endsOn) ? "" : ` de ${year(startsOn)}`}`;
  return `Del ${from} al ${dayAndMonth(endsOn)} de ${year(endsOn)}${hour}`;
}

export const dayText = (day: string) => `${dayAndMonth(day)} de ${year(day)}`;
export const priceText = ({
  priceCents,
  teamPriceCents,
  currency,
  categories,
}: Pick<EventPoster, "priceCents" | "teamPriceCents" | "currency" | "categories">) =>
  [
    priceCents ? `${money(priceCents, currency)} por ${categories.length ? "gimnasta" : "persona"}` : null,
    teamPriceCents ? `${money(teamPriceCents, currency)} por conjunto` : null,
  ]
    .filter(Boolean)
    .join(" y ") || "Gratis";
export const categoryText = (category: EventCategory) =>
  `${category.name}, ${bornText(category)}${category.programme.length ? `: ${category.programme.join(", ")}` : ""}`;
export const gymnasts = (count: number) =>
  `${count} ${count === 1 ? "gimnasta" : "gimnastas"}`;
export const clubs = (count: number) =>
  `${count} ${count === 1 ? "club" : "clubes"}`;

const DAYS: ReadonlySet<string> = new Set<ChangedField>([
  "startsOn",
  "endsOn",
  "closesOn",
]);

/** What it says now and, after it, what they had read. */
export function changeText(
  { field, before, after }: EventChange["changes"][number],
  currency: string
): { now: string; before: string | null } {
  if (field === "status") return { now: "Cancelado", before: null };
  const said = (value: string | number | null) => {
    const isPrice = field === "priceCents" || field === "teamPriceCents";
    if (value === null) return field === "priceCents" ? "gratis" : "sin poner";
    if (isPrice) return money(Number(value), currency);
    return DAYS.has(field) ? dayText(String(value)) : String(value);
  };
  return { now: said(after), before: said(before) };
}

/** What she sends to the group of WhatsApp of the clubs. The link goes on a line of its own. */
export const inviteText = (poster: EventPoster, link: string) =>
  `${EVENT_KINDS[poster.kind]}: ${poster.title}\n${whenText(poster)}\n${poster.place}\n\nSe pueden apuntar gimnastas hasta el ${dayAndMonth(poster.closesOn)} desde aquí:\n${link}`;

const CHANGED: Record<ChangedField, string> = {
  title: "el nombre",
  startsOn: "el día",
  endsOn: "el último día",
  startsAt: "la hora",
  place: "el lugar",
  closesOn: "el plazo para apuntarse",
  priceCents: "el precio",
  teamPriceCents: "el precio por conjunto",
};
export const changedWord = (field: ChangedField | "status") =>
  field === "status" ? "el evento" : CHANGED[field];

/** «Ha cambiado la hora», «Han cambiado la hora y el lugar». */
export function changedTitle(changes: readonly EventChange[]): string {
  const words = [
    ...new Set(
      changes.flatMap((one) =>
        one.changes.map(({ field }) => changedWord(field))
      )
    ),
  ];
  return `${words.length === 1 ? "Ha" : "Han"} cambiado ${joinNames(words)}`;
}

/** «Competición, rítmica». */
export const kindText = ({
  kind,
  discipline,
}: Pick<EventPoster, "kind" | "discipline">) =>
  `${EVENT_KINDS[kind]}${discipline ? `, ${DISCIPLINES[discipline].toLocaleLowerCase("es")}` : ""}`;

/** «Club Marea (España)»: whoever sends names knows where they go. */
export const organiserText = ({ organiser, organiserCountry }: Pick<EventPoster, "organiser" | "organiserCountry">): string =>
  organiserCountry ? `${organiser} (${organiserCountry})` : organiser;
