/* Copy of src/modules/family-portal/domain/local-date.ts: edit it there and run `npm run sync:club`. */
/** YYYY-MM-DD for `instant` in `timeZone` (falls back to UTC). */
export function localIsoDate(instant: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(instant);
  } catch {
    return instant.toISOString().slice(0, 10);
  }
}
