/** Date of the legal texts published today: terms, privacy policy and data contract change together. */
export const LEGAL_TEXTS_DATE = "2027-01-02";

/** «28 de diciembre de 2026». */
export function legalTextsDateLabel(date: string = LEGAL_TEXTS_DATE): string {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`)
  );
}
