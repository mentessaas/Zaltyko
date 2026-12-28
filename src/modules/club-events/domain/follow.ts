import type { EventPoster } from "./club-event";

/**
 * What somebody does with an event without going to it (ADR-0041): ask, put it in her calendar, follow it. Pure, and without the server: whoever
 * has the link does the first two without an account.
 */

/** Of one person. */
export const SAVES_MAX = 60;

/** From the surest to the loosest: a Spanish one with its country, any with its country, one of the country of the event, and whatever looks like one. */
function telephone(text: string, currency: string): string {
  const more = (figures: string) => `(?:[ .-]?\\d){${figures}}`;
  const patterns = [
    `(?:\\+|00)34${more("9")}`,
    `(?:\\+|00)[1-9]${more("8,13")}`,
    ...(currency === "EUR" ? [`[6-9]${more("8")}`] : []),
    ...(currency === "MXN" ? [`[1-9]${more("9")}`] : []),
    `\\d${more("8,13")}`,
  ];
  for (const pattern of patterns) {
    // Not in the middle of a longer one. Without looking behind, which older iPhones do not know.
    const found = new RegExp(`(?:^|\\D)(${pattern})(?!\\d)`).exec(text);
    if (found) return found[1]!;
  }
  return "";
}

/** Nine figures in euros that begin with 6 or 7 are a Spanish mobile, ten in pesos a Mexican one. Another number is only called. */
function mobile(figures: string, plus: boolean, currency: string): string | null {
  if (plus) return figures;
  if (currency === "EUR" && /^[67]\d{8}$/.test(figures)) return `34${figures}`;
  if (currency === "MXN" && /^[1-9]\d{9}$/.test(figures)) return `52${figures}`;
  return null;
}

export interface Ask {
  /** Without the plus, as WhatsApp wants it. */
  whatsapp: string | null;
  phone: string | null;
  mail: string | null;
}

/** The organiser writes its contact by hand, in one line: «Marta, 612 345 678 o marta@club.es». */
export function askThrough({ contact, currency }: Pick<EventPoster, "contact" | "currency">): Ask {
  const text = contact ?? "";
  const mail = /[^\s,;:<>()«»"/]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(text)?.[0] ?? null;
  const number = telephone(mail ? text.replace(mail, " ") : text, currency);
  const plus = /^(\+|00)/.test(number);
  const figures = number.replace(/\D/g, "").replace(/^00/, "");
  if (!figures) return { whatsapp: null, phone: null, mail };
  return { whatsapp: mobile(figures, plus, currency), phone: `${plus ? "+" : ""}${figures}`, mail };
}

const next = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const compact = (day: string) => day.replaceAll("-", "");
const escaped = (text: string) => text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r?\n/g, "\\n");

/** Lines of 75 bytes at most, without cutting a letter: what RFC 5545 asks for. */
function folded(line: string): string {
  const bytes = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  for (const letter of line) {
    if (bytes.encode(part + letter).length > 73) {
      parts.push(part);
      part = "";
    }
    part += letter;
  }
  return [...parts, part].join("\r\n ");
}

/**
 * Two whole days for the calendar of her phone: the event and the last one to enter. The hour goes in the name, because nobody has said at
 * what time it ends.
 */
export function calendarFile(poster: EventPoster, now: Date): string {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const key = `${compact(poster.startsOn)}-${encodeURIComponent(poster.title).replace(/[^A-Za-z0-9]/g, "").slice(0, 60)}`;
  const day = (id: string, from: string, to: string, name: string, more: string[]) => [
    "BEGIN:VEVENT",
    `UID:${id}-${key}@zaltyko.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(from)}`,
    `DTEND;VALUE=DATE:${compact(next(to))}`,
    `SUMMARY:${escaped(name)}`,
    ...more,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Zaltyko//Eventos entre clubes//ES",
      "CALSCALE:GREGORIAN",
      ...day("evento", poster.startsOn, poster.endsOn, `${poster.title}${poster.startsAt ? `, a las ${poster.startsAt}` : ""}`, [
        `LOCATION:${escaped(poster.place)}`,
        `DESCRIPTION:${escaped(`Lo organiza ${poster.organiser}.${poster.contact ? ` Contacto: ${poster.contact}.` : ""}`)}`,
      ]),
      ...(poster.closesOn < poster.startsOn ? day("plazo", poster.closesOn, poster.closesOn, `Último día para apuntarse: ${poster.title}`, []) : []),
      "END:VCALENDAR",
    ]
      .map(folded)
      .join("\r\n") + "\r\n"
  );
}
