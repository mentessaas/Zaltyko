/** Days as "2026-12-28", without hours or time zones. */
const DAY = 86_400_000;
export const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
export const plus = (date: string, days: number) => iso(at(date) + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY);
/** 1 Monday … 7 Sunday. */
export const weekday = (date: string) => ((new Date(at(date)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (date: string) => plus(date, 1 - weekday(date));
