import type { Sport } from "@/modules/group-season/domain/macro/programme";

import list from "./links.json";

/**
 * Where each federation publishes its own documents: title, what it is for and the address. Never a copy of them (ADR-0029). Every one was opened
 * on `checkedOn`; `scripts/official-docs/check.mjs` looks at them every week and says what has changed (docs/producto/documentos-oficiales.md).
 */
export const DOC_KINDS = ["home", "programme", "rules", "code", "calendar", "licence", "games"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export interface OfficialDoc {
  /** ISO code of the country, or INT for the FIG. */
  country: string;
  publisher: string;
  kind: DocKind;
  sports: readonly Sport[];
  title: string;
  about: string;
  edition: string | null;
  /** Its year is over and it still counts: the last one there is, of a kind that does not end with the year. Said by whoever looked, never by default. */
  stillValid?: true;
  language: "es" | "en" | "pt" | "fr";
  type: "page" | "pdf";
  url: string;
  checkedOn: string;
}
export const OFFICIAL_DOCS = list as unknown as readonly OfficialDoc[];

export const KIND_WORDS: Record<DocKind, string> = {
  home: "Portada",
  programme: "Programa técnico",
  rules: "Reglas",
  code: "Código de puntuación",
  calendar: "Calendario",
  licence: "Licencias y afiliación",
  games: "Juegos nacionales y escolares",
};
export const LANGUAGE_WORDS: Record<OfficialDoc["language"], string> = { es: "español", en: "inglés", pt: "portugués", fr: "francés" };

const names = new Intl.DisplayNames("es", { type: "region" });
export const countryName = (code: string) => (code === "INT" ? "Internacional, FIG" : (names.of(code) ?? code));
/** The ones there are, by their name; the FIG is of everybody and goes on its own. */
export const DOC_COUNTRIES: readonly string[] = [...new Set(OFFICIAL_DOCS.map(({ country }) => country))]
  .filter((code) => code !== "INT")
  .sort((one, other) => countryName(one).localeCompare(countryName(other), "es"));

/** Of a year that is over: there may be another one. The same rule as `scripts/official-docs/check.mjs`. */
export function isPast({ edition }: Pick<OfficialDoc, "edition">, today: string): boolean {
  const years = edition?.match(/20\d\d/g)?.map(Number) ?? [];
  return years.length > 0 && Math.max(...years) < Number(today.slice(0, 4));
}
/** A club never sees it: it stays in the list only for whoever looks for the new one. */
export const isOutdated = (one: Pick<OfficialDoc, "edition" | "stillValid">, today: string) => isPast(one, today) && !one.stillValid;

const listed = (country: string, sport: Sport | null) =>
  OFFICIAL_DOCS.filter((one) => one.country === country && (one.sports.length === 3 ? !sport : Boolean(sport) && one.sports.includes(sport!))).sort(
    (one, other) => DOC_KINDS.indexOf(one.kind) - DOC_KINDS.indexOf(other.kind),
  );
/** Of one country: the ones of a sport, or, with no sport, the ones of the three. In the order somebody looks for them, and none that is outdated. */
export const docsFor = (country: string, sport: Sport | null, today: string): OfficialDoc[] => listed(country, sport).filter((one) => !isOutdated(one, today));
/** What had an edition and has none in force today, so that a gap is said and not hidden. */
export function kindsWaiting(country: string, sport: Sport | null, today: string): DocKind[] {
  const shown = new Set(docsFor(country, sport, today).map(({ kind }) => kind));
  return [...new Set(listed(country, sport).map(({ kind }) => kind))].filter((kind) => !shown.has(kind));
}
/** The day they were last looked at: the oldest one, so as not to promise more. */
export const lastLooked = (country: string) => OFFICIAL_DOCS.filter((one) => one.country === country).reduce((first, { checkedOn }) => (checkedOn < first ? checkedOn : first), "9999");
