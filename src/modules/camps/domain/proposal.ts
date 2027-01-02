import type { ClubSport } from "@/modules/club-rules/domain/rules";
import { isDay, plus, weekday } from "@/modules/group-season/domain/dates";

/** One line of the day: from when, and what. */
export interface DayLine {
  at: string;
  what: string;
}
/** What Zaltyko proposes for a camp of one sport in one country. The club changes any of it; what we do not know is null, and it says it. */
export interface CampProposal {
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  priceCents: number | null;
  places: number;
  /** Why that many fit. */
  why: string;
  minimum: number;
  ages: [number, number];
  bring: string;
  opensAt: string;
  closesAt: string;
  day: DayLine[];
  week: string[];
}

/** Easter Sunday (the calendar of Gauss, as written by Meeus). */
export function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}
/** Days that a club has to fill it: with less, that week is not proposed, and with many more it is not the next one. */
const AHEAD = 21;
const SOON = 130;

/** `holy`: Holy Week in Spain is from Monday to Wednesday, because Thursday and Friday are holidays and there are processions.
 * The plan of the day, the places and what to bring are ours, for a coach of each sport to read. */
const SPORTS: Readonly<Record<ClubSport, Omit<CampProposal, "name" | "startsOn" | "endsOn" | "priceCents" | "minimum" | "opensAt" | "closesAt"> & { euros: number; holy: { euros: number; week: string[] } }>> = {
  gaf: {
    places: 24, why: "Caben 24 porque rotan: mientras un grupo está en salto, otro está en suelo.", ages: [6, 13], euros: 80,
    bring: "Ropa ajustada, el pelo recogido si es largo, agua y algo de comer. Se entrena sin zapatos.",
    day: [
      { at: "09:00", what: "Calentar y jugar" }, { at: "09:45", what: "Primer aparato del día" }, { at: "11:00", what: "{snack}" }, { at: "11:30", what: "Segundo aparato del día" },
      { at: "12:45", what: "El elemento de la semana: cada una elige el suyo" }, { at: "13:30", what: "Estirar y recoger" },
    ],
    week: ["Salto y suelo", "Paralelas y {beam}", "Suelo y salto", "Paralelas y {beam}", "Circuito con los cuatro aparatos y demostración para las familias"],
    holy: { euros: 50, week: ["Salto y suelo", "Paralelas y {beam}", "Circuito con los cuatro aparatos y demostración para las familias"] },
  },
  gam: {
    places: 16, why: "Caben 16: hay seis aparatos, pero menos chicos de cada edad, así que van juntos.", ages: [6, 14], euros: 80,
    bring: "Pantalón corto, camiseta ajustada, agua y algo de comer. Se entrena sin zapatos.",
    day: [
      { at: "09:00", what: "Calentar y jugar" }, { at: "09:45", what: "Primer aparato del día" }, { at: "11:00", what: "{snack}" }, { at: "11:30", what: "Segundo aparato del día" },
      { at: "12:45", what: "Fuerza por parejas, en forma de juego" }, { at: "13:30", what: "Estirar y recoger" },
    ],
    week: ["Suelo y salto", "Anillas y paralelas", "Caballo con arcos y barra fija", "Los dos que más cuesten: los elige quien entrena", "Circuito con los seis aparatos y demostración para las familias"],
    holy: { euros: 50, week: ["Suelo y salto", "Anillas y paralelas", "Caballo con arcos, barra fija y demostración para las familias"] },
  },
  gr: {
    places: 20, why: "Caben 20: el tapiz es uno, y dos montajes enteros a la vez no entran.", ages: [5, 14], euros: 75,
    bring: "Ropa cómoda y ajustada, calcetines, el pelo recogido, agua y algo de comer. El aparato lo pone el club.",
    day: [
      { at: "09:00", what: "Ballet en el suelo y en la barra" }, { at: "10:00", what: "El aparato del día" }, { at: "11:00", what: "{snack}" }, { at: "11:30", what: "El montaje de la semana, por grupos" },
      { at: "12:45", what: "Juegos con música" }, { at: "13:30", what: "Estirar y recoger" },
    ],
    week: ["Pelota. Se elige la música del montaje", "Aro. Primera mitad del montaje", "Cinta. Segunda mitad del montaje", "Cuerda. Montaje entero con música", "Ensayo y exhibición para las familias"],
    holy: { euros: 45, week: ["Pelota. Se elige la música del montaje", "Aro. Montaje entero con música", "Ensayo y exhibición para las familias"] },
  },
};
const WORDS: Readonly<Record<string, { snack: string; beam: string }>> = { ES: { snack: "Almuerzo", beam: "barra" }, MX: { snack: "Lunch", beam: "viga" }, CL: { snack: "Colación", beam: "viga" } };

/** `today` in the clock of the club. Only Spain has a week and a price of ours: the rest are asked. */
export function proposeCamp(sport: ClubSport, country: string, currency: string, today: string): CampProposal {
  const { euros: whole, holy: short, ...of } = SPORTS[sport];
  const words = WORDS[country] ?? { snack: "Descanso y algo de comer", beam: "viga" };
  const said = (text: string) => text.replace("{snack}", words.snack).replace("{beam}", words.beam);
  const year = Number(today.slice(0, 4));
  const holy = [year, year + 1].map((one) => plus(easter(one), -6)).find((monday) => plus(today, AHEAD) <= monday)!;
  const inTime = country === "ES" && holy <= plus(today, SOON);
  const { euros, week } = inTime ? short : { euros: whole, week: of.week };
  return {
    ...of, minimum: 10, opensAt: "09:00", closesAt: "14:00",
    name: inTime ? "Campus de Semana Santa" : country === "MX" ? "Curso de verano" : "Campus",
    startsOn: inTime ? holy : null,
    endsOn: inTime ? plus(holy, 2) : null,
    priceCents: country === "ES" && currency === "EUR" ? euros * 100 : null,
    day: of.day.map(({ at, what }) => ({ at, what: said(what) })),
    week: week.map(said),
  };
}

/** Ten days before, or as soon as it can be. */
export function decideFor(startsOn: string, today: string): string {
  if (!isDay(startsOn)) return "";
  const ten = plus(startsOn, -10);
  const tomorrow = plus(today, 1);
  return ten > today ? ten : tomorrow < startsOn ? tomorrow : startsOn;
}

/** The days of a camp: from Monday to Friday, or the ones there are if it is only a weekend. */
export function campDays(from: string, to: string): string[] {
  if (!isDay(from) || !isDay(to) || to < from) return [];
  const all: string[] = [];
  for (let day = from; day <= to && all.length < 14; day = plus(day, 1)) all.push(day);
  const work = all.filter((day) => weekday(day) < 6);
  return work.length ? work : all;
}
/** The whole day begins earlier or later. */
export function shiftDay(day: readonly DayLine[], from: string, to: string): DayLine[] {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const by = minutes(to) - minutes(from);
  return day.map(({ at, what }) => {
    const now = Math.min(1439, Math.max(0, minutes(at) + by));
    return { at: `${String(Math.floor(now / 60)).padStart(2, "0")}:${String(now % 60).padStart(2, "0")}`, what };
  });
}
export const madeIf = (minimum: number): string => `Se hace si se ${minimum === 1 ? "apunta" : "apuntan"} ${minimum}.`;
/** From how many the club does not lose money. Null when it has not said what it costs, or when nobody pays. */
export const breaksEven = (costCents: number | null, priceCents: number): number | null => (costCents === null || !priceCents ? null : Math.max(1, Math.ceil(costCents / priceCents)));
