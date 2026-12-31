import { LEOTARD_COLORS, LEOTARD_CUTS, resolveLeotards } from "@/lib/club-ui/design";
import type { ClubFacts, WeekMark } from "@/modules/business-week/domain/facts";

/**
 * Invented clubs, simulated day by day from their first one until the summer of 2027, to try the advice of «Tu semana» on every Monday of
 * a course. No club, family or gymnast is real.
 */
type Day = string;
interface Group { id: string; name: string; color: string; cut: string; days: number[]; time: string; minutes: number; capacity: number; price: number; coach: string; ages: [number, number];
  competes?: boolean;
}
interface Girl { id: string; name: string; birth: Day; guardian: string; group: string; from: Day; to?: Day; passes: Day[]; seen: Array<{ day: Day; here: boolean; excused?: boolean }> }
interface Request { id: string; guardian: string; girl: string; birth: Day; at: Day; answered?: Day; joined?: Day; closed?: Day }
interface Wait { id: string; guardian: string; girl: string; birth: Day; group: string; since: Day; joined?: Day; closed?: Day }
interface Fee { girl: string; month: string; amount: number; due: Day; paid?: Day; auto: boolean }
interface Session { group: string; day: Day; recorded?: Day }
export interface InventedClub {
  id: string; name: string; tag: string; director: string; start: Day; competes: boolean; link?: Day;
  groups: Group[]; girls: Girl[]; requests: Request[]; waits: Wait[]; fees: Fee[]; sessions: Session[];
}

const DAY = 86_400_000;
export const plus = (day: Day, n: number): Day => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const between = (a: Day, b: Day): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const isoWeekday = (day: Day): number => new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
const monthOf = (day: Day): string => day.slice(0, 7);
const ageAt = (birth: Day, day: Day): number => Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0);

/** Days without class in both seasons. Of the holidays, only those of all Spain. */
const OFF: ReadonlyArray<[Day, Day, string]> = [
  ["2026-10-12", "2026-10-12", "Fiesta del 12 de octubre"], ["2026-12-07", "2026-12-08", "Puente de diciembre"],
  ["2025-12-22", "2026-01-07", "Navidad"], ["2026-03-30", "2026-04-06", "Semana Santa"], ["2026-07-01", "2026-09-06", "Verano"],
  ["2026-12-23", "2027-01-07", "Navidad"], ["2027-03-22", "2027-03-29", "Semana Santa"], ["2027-07-01", "2027-09-05", "Verano"],
];
export const isOff = (day: Day): boolean => OFF.some(([from, to]) => day >= from && day <= to);

function random(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n: number) => Math.floor(next() * n), wait: (mean: number) => Math.round(-Math.log(1 - next()) * mean) };
}
const GIRLS = "Vega Noa Alma Lucía Martina Valeria Daniela Carla Sara Paula Julia Emma Olivia Chloe Lola Jimena Candela Adriana Triana Abril Ona Laia Iria Nerea Aitana Elsa Gala India Mara Zoe Irene Marina Claudia Alba Inés Leire Naia Cora Greta Vera Blanca Rocío Celia Ainara Lía Manuela Carmen Bruna Mía Luna Ariadna Helena Nora Berta Clara Ángela Teresa Elena Olaia Sofía".split(" ");
const LAST = "Ruiz Soler Vidal Ortega Campos Molina Prieto Serra Blanco Navarro Gil Romero Castro Rubio Sanz Iglesias Medina Garrido Cano Marín Lozano Bravo Roca Peña Santos Vera Reyes Pardo Moya Rey".split(" ");
const ADULTS = "Marta Rosa Laura Ana Cristina Sergio Beatriz Raquel Patricia Javier Sonia Mónica Silvia Elena David Nuria Pilar Eva Carlos Lorena Yolanda Miguel Susana Andrea Verónica Pablo Teresa Isabel Antonio Mercedes".split(" ");

interface Plan {
  id: string; name: string; tag: string; director: string; start: Day; seed: number; competes: boolean; link?: Day; groups: Group[];
  /** Share of the places taken the first day, and in how many days from then they came. */
  full: number;
  /** Requests a week in an ordinary month. */
  asks: number;
  /** Days that the direction takes to answer. */
  slow: number;
  /** How much more than usual they leave, and the group where something happens after a day. */
  leave: number; trouble?: { group: string; from: Day; times: number };
  /** Families that pay late, and those that have automatic payment. */
  late: number; auto: number;
  /** Lists that nobody takes. */
  missed: number;
  /** How many more ask for a place where there is none. */
  queue: number;
}
const ASK: Record<number, number> = { 1: 1.5, 2: 0.9, 3: 0.8, 4: 0.8, 5: 0.9, 6: 0.7, 7: 0.3, 8: 0.7, 9: 3.4, 10: 1.7, 11: 0.8, 12: 0.4 };
const GO: Record<number, number> = { 1: 1.5, 2: 1, 3: 0.9, 4: 0.9, 5: 1, 6: 1.7, 9: 0.3, 10: 1.2, 11: 1, 12: 1.3 };

function build(plan: Plan): InventedClub {
  const r = random(plan.seed);
  const used = new Set<string>();
  const person = (birthYear: number) => {
    let name = "";
    do name = `${GIRLS[r.int(GIRLS.length)]} ${LAST[r.int(LAST.length)]}`; while (used.has(name));
    used.add(name);
    return { girl: name, guardian: birthYear < 2010 ? name.split(" ")[0]! : ADULTS[r.int(ADULTS.length)]!, birth: `${birthYear}-${String(1 + r.int(12)).padStart(2, "0")}-${String(1 + r.int(28)).padStart(2, "0")}` };
  };
  const club: InventedClub = { id: plan.id, name: plan.name, tag: plan.tag, director: plan.director, start: plan.start, competes: plan.competes, link: plan.link, groups: plan.groups, girls: [], requests: [], waits: [], fees: [], sessions: [] };
  const end = "2027-07-31";
  type Life = { girl: Girl; rate: number; auto: boolean; late: boolean; leaves?: Day; away?: [Day, Day]; learns: number };
  const lives: Life[] = [];
  /** Whoever has a place already, also if she has not started yet. */
  const inside = (group: string, day: Day) => lives.filter(({ girl }) => girl.group === group && (!girl.to || girl.to > day)).length;
  const groupFor = (age: number, competes = false) => club.groups.filter((one) => Boolean(one.competes) === competes && age >= one.ages[0] && age <= one.ages[1]);
  const join = (who: { girl: string; guardian: string; birth: Day }, group: string, from: Day) => {
    const girl: Girl = { id: `g${lives.length + 1}`, name: who.girl, birth: who.birth, guardian: who.guardian, group, from, passes: [], seen: [] };
    club.girls.push(girl);
    lives.push({ girl, rate: 0.84 + r.next() * 0.15, auto: r.next() < plan.auto, late: r.next() < plan.late, learns: r.next() < 0.14 ? 260 : 45 + r.int(35) });
  };
  const year = Number(plan.start.slice(0, 4));
  for (const group of club.groups) {
    for (let n = 0; n < Math.round(group.capacity * (group.competes ? Math.min(plan.full, plan.id === "cima" ? 0.93 : 0.78) : plan.full)); n += 1) join(person(year - group.ages[0] - r.int(group.ages[1] - group.ages[0] + 1)), group.id, plus(plan.start, r.next() < 0.75 ? 0 : r.int(12)));
  }
  let rid = 0;
  for (let day = plan.start; day <= end; day = plus(day, 1)) {
    const month = Number(day.slice(5, 7));
    // The first of September a new year begins: the girls that stay go on with the same group, unless they are too old for it.
    if (day.endsWith("-09-01")) {
      for (const { girl } of lives) {
        const group = club.groups.find(({ id }) => id === girl.group)!;
        const age = ageAt(girl.birth, day);
        // Some of the school go up to compete, until three places are left.
        const up = !group.competes && !girl.to && r.next() < 0.3 ? groupFor(age, true).find((one) => inside(one.id, day) < one.capacity - 2) : undefined;
        if (up) { girl.group = up.id; continue; }
        if (girl.to || age <= group.ages[1]) continue;
        const next = groupFor(age, Boolean(group.competes)).find((one) => inside(one.id, day) < one.capacity);
        if (next) girl.group = next.id;
      }
    }
    const open = plan.link && day >= plan.link ? 1 : 0.25;
    if (r.next() < (plan.asks / 7) * (ASK[month] ?? 0) * open) {
      const who = person(Number(day.slice(0, 4)) - (r.next() < 0.7 ? 4 + r.int(6) : 9 + r.int(6)));
      const request: Request = { id: `r${(rid += 1)}`, guardian: who.guardian, girl: who.girl, birth: who.birth, at: day };
      request.answered = plus(day, r.wait(plan.slow));
      if (r.next() < 0.1) request.closed = plus(request.answered, 2 + r.int(6));
      club.requests.push(request);
      const age = ageAt(who.birth, day);
      if (!request.closed) {
        const place = groupFor(age).find((one) => inside(one.id, request.answered!) < one.capacity);
        let starts = plus(request.answered, 3 + r.int(9));
        while (isOff(starts)) starts = plus(starts, 1);
        // Whoever waits longer for an answer comes less.
        if (place && r.next() < 0.68 - Math.min(0.4, between(day, request.answered) * 0.05)) {
          if (month !== 7) { request.joined = starts; join(who, place.id, starts); }
        } else if (!place && groupFor(age)[0]) {
          request.closed = request.answered;
          club.waits.push({ id: `w${rid}`, guardian: who.guardian, girl: who.girl, birth: who.birth, group: groupFor(age)[0]!.id, since: request.answered, closed: plus(request.answered, 25 + r.wait(90)) });
        }
      }
    }
    for (const group of club.groups) {
      const free = group.capacity - inside(group.id, day);
      const first = club.waits.find((one) => one.group === group.id && !one.joined && one.closed! > day && one.since <= day);
      if (free > 0 && first && r.next() < 0.06) { first.joined = plus(day, 3); first.closed = undefined; join({ girl: first.girl, guardian: first.guardian, birth: first.birth }, group.id, first.joined); }
      if (free <= 0 && !group.competes && r.next() < 0.004 * plan.queue * (ASK[month] ?? 0)) {
        const who = person(Number(day.slice(0, 4)) - group.ages[0] - r.int(group.ages[1] - group.ages[0] + 1));
        club.waits.push({ id: `q${lives.length}-${club.waits.length}`, guardian: who.guardian, girl: who.girl, birth: who.birth, group: group.id, since: day, closed: plus(day, 25 + r.wait(110)) });
      }
    }
    if (isOff(day)) continue;
    for (const life of lives) {
      const { girl } = life;
      if (girl.from > day || (girl.to && girl.to <= day) || life.leaves) continue;
      const trouble = plan.trouble && girl.group === plan.trouble.group && day >= plan.trouble.from ? plan.trouble.times : 1;
      if (r.next() < 0.00105 * plan.leave * trouble * (GO[month] ?? 0) * (between(girl.from, day) < 60 ? 1.8 : 1)) {
        // Most of them stop coming before they say so.
        const warns = r.next() < 0.75;
        life.leaves = plus(day, warns ? 16 + r.int(16) : 3);
        if (warns) life.away = [day, life.leaves];
      } else if (!life.away && r.next() < 0.0016) life.away = [day, plus(day, 13 + r.int(14))];
    }
    for (const group of club.groups) {
      if (!group.days.includes(isoWeekday(day))) continue;
      const missed = r.next() < plan.missed;
      club.sessions.push({ group: group.id, day, ...(missed ? (r.next() < 0.5 ? { recorded: plus(day, 5 + r.int(5)) } : {}) : { recorded: day }) });
      for (const life of lives) {
        const { girl } = life;
        if (girl.group !== group.id || girl.from > day || (girl.to && girl.to <= day)) continue;
        const away = life.away && day >= life.away[0] && day <= life.away[1];
        const here = !away && r.next() < life.rate;
        girl.seen.push({ day, here, ...(!here && r.next() < (away ? 0.12 : 0.6) ? { excused: true } : {}) });
        if (here && r.next() < group.days.length ** -1 * (7 / life.learns)) girl.passes.push(day);
      }
    }
    for (const life of lives) {
      if (life.leaves && day >= life.leaves && !life.girl.to) life.girl.to = life.leaves;
      if (life.away && day > life.away[1]) life.away = undefined;
    }
  }
  for (let month = plan.start.slice(0, 7); month <= "2027-06"; month = monthOf(plus(`${month}-28`, 6))) {
    if (/-0[78]$/.test(month)) continue;
    for (const { girl, auto, late } of lives) {
      const due = month.endsWith("-09") ? `${month}-15` : `${month}-05`;
      if (monthOf(girl.from) > month || (girl.to && monthOf(girl.to) < month) || (girl.to && girl.to <= due)) continue;
      const begins = girl.from > due ? girl.from : due;
      const paid = auto ? (r.next() < 0.97 ? begins : plus(begins, 8 + r.int(10))) : plus(begins, late ? 10 + r.wait(26) : r.wait(4));
      club.fees.push({ girl: girl.id, month, amount: club.groups.find(({ id }) => id === girl.group)!.price, due: begins, paid, auto });
    }
  }
  return club;
}

const g = (id: string, name: string, color: string, cut: string, days: number[], time: string, minutes: number, capacity: number, price: number, coach: string, ages: [number, number], competes = false): Group => ({ id, name, color, cut, days, time, minutes, capacity, price, coach, ages, ...(competes ? { competes } : {}) });
export const INVENTED_CLUBS: readonly InventedClub[] = [
  build({
    id: "nube", name: "Club Nube", tag: "Acaba de abrir", director: "Irene", start: "2026-09-07", seed: 11, competes: false, link: "2026-10-01", full: 0.33, asks: 0.95, slow: 1.4, leave: 1, late: 0.14, auto: 0.35, missed: 0.06, queue: 1,
    groups: [g("a", "Peques", "mandarina", "sun", [1, 3], "17:00", 60, 12, 32, "Irene", [4, 6]), g("b", "Iniciación", "cielo", "wave", [2, 4], "17:30", 75, 14, 38, "Irene", [7, 11])],
  }),
  build({
    id: "levante", name: "Club Levante", tag: "En marcha", director: "Clara", start: "2025-09-08", seed: 29, competes: true, link: "2025-09-08", full: 0.68, asks: 1.45, slow: 3.2, leave: 1.15, late: 0.13, auto: 0.45, missed: 0.05, queue: 1,
    groups: [
      g("a", "Peques", "mandarina", "sun", [1, 3], "17:00", 60, 14, 34, "Laura", [4, 6]), g("b", "Iniciación A", "cielo", "wave", [1, 3], "18:00", 75, 14, 40, "Laura", [7, 9]),
      g("c", "Iniciación B", "turquesa", "band", [2, 4], "17:30", 75, 14, 40, "Nora", [7, 11]), g("d", "Benjamín", "violeta", "v", [1, 2, 4, 5], "17:30", 120, 12, 58, "Nora", [8, 10], true),
      g("e", "Alevín", "granate", "gems", [1, 2, 4, 5], "18:00", 150, 12, 66, "Sergio", [10, 13], true), g("f", "Mayores", "noche", "diag", [2, 5], "19:30", 90, 14, 42, "Sergio", [12, 17]),
    ],
  }),
  build({
    id: "cima", name: "Club Cima", tag: "Está lleno", director: "Mireia", start: "2025-09-08", seed: 41, competes: true, link: "2025-09-08", full: 0.97, asks: 2.4, slow: 2, leave: 0.8, late: 0.07, auto: 0.8, missed: 0.03, queue: 2,
    groups: [
      g("a", "Peques lunes", "mandarina", "sun", [1, 3], "17:00", 60, 14, 38, "Laia", [4, 6]), g("b", "Peques martes", "cielo", "wave", [2, 4], "17:00", 60, 14, 38, "Laia", [4, 6]),
      g("c", "Iniciación A", "turquesa", "band", [1, 3], "18:00", 75, 16, 44, "Ona", [7, 9]), g("d", "Iniciación B", "frambuesa", "side", [2, 4], "18:00", 75, 16, 44, "Ona", [7, 11]),
      g("e", "Benjamín", "violeta", "v", [1, 2, 4, 5], "17:30", 120, 14, 62, "Marc", [8, 10], true), g("f", "Alevín", "granate", "gems", [1, 2, 4, 5], "18:00", 150, 14, 72, "Marc", [10, 13], true),
      g("h", "Infantil", "esmeralda", "half", [1, 2, 3, 4, 5], "18:00", 180, 12, 84, "Mireia", [12, 17], true), g("i", "Mayores", "noche", "diag", [2, 4], "19:15", 90, 16, 48, "Ona", [12, 16]),
    ],
  }),
  build({
    id: "marea", name: "Club Marea", tag: "Se le van", director: "Rosa", start: "2025-09-08", seed: 53, competes: false, link: "2025-09-08", full: 0.82, asks: 1.5, slow: 8, leave: 1.45, trouble: { group: "c", from: "2026-11-15", times: 7 }, late: 0.26, auto: 0.15, missed: 0.14, queue: 1,
    groups: [
      g("a", "Peques", "mandarina", "sun", [1, 3], "17:00", 60, 14, 33, "Eva", [4, 6]), g("b", "Iniciación", "cielo", "wave", [2, 4], "17:00", 75, 16, 39, "Eva", [6, 8]),
      g("c", "Perfeccionamiento", "violeta", "v", [1, 3, 5], "17:30", 90, 16, 48, "Toni", [8, 11]), g("d", "Mayores", "granate", "gems", [2, 4], "18:30", 90, 16, 44, "Toni", [11, 16]),
      g("e", "Adultas", "noche", "diag", [2, 4], "20:30", 75, 14, 40, "Eva", [19, 42]),
    ],
  }),
];

/** What Zaltyko would know of an invented club on the morning of a day. One of each nine gymnasts has a brother or a sister in the club. */
export function factsOf(club: InventedClub, day: Day, marks: readonly WeekMark[] = []): ClubFacts {
  const looks = resolveLeotards(club.groups.map(({ id, color, cut }) => ({ id, color: LEOTARD_COLORS.find((one) => one.id === color)!.base, cut: LEOTARD_CUTS.find((one) => one.id === cut)!.id })));
  const called = (name: string) => name.split(" ")[0]!;
  const familyOf = (id: string) => { const n = Number(id.slice(1)); return `f${n % 9 === 0 && n > 1 ? n - 1 : n}`; };
  const known = club.girls.filter((girl) => girl.from <= day);
  const isIn = (girl: Girl) => !girl.to || girl.to > day;
  const next = (group: Group) => { for (let one = plus(day, 1); one < plus(day, 22); one = plus(one, 1)) if (!isOff(one) && group.days.includes(isoWeekday(one))) return { day: one, time: group.time }; return null; };
  const debts = new Map<string, Fee[]>();
  for (const fee of club.fees) if (fee.due < day && (!fee.paid || fee.paid >= day)) debts.set(familyOf(fee.girl), [...(debts.get(familyOf(fee.girl)) ?? []), fee]);
  const girl = (id: string) => club.girls.find((one) => one.id === id)!;
  const lists = club.sessions.filter((one) => one.day < day && between(one.day, day) <= 7 && (!one.recorded || one.recorded >= day));
  return {
    today: day, club: club.name, director: club.director, country: "ES", course: { start: 9, end: 6, ask: 5 }, off: [], currency: "EUR", marks,
    open: Array.from({ length: 7 }, (_, n) => plus(day, n)).some((one) => !isOff(one) && isoWeekday(one) <= 5),
    groups: club.groups.map((group) => ({
      id: group.id, name: group.name, look: looks.get(group.id)!, capacity: group.capacity, fee: group.price * 100, next: next(group), coaches: [group.coach], competes: Boolean(group.competes), sport: null,
      slots: group.days.map((one) => ({ day: one, time: group.time })), taken: club.girls.filter((one) => one.group === group.id && isIn(one) && one.from <= plus(day, 14)).length,
    })),
    gymnasts: known.map((one) => ({
      id: one.id, name: called(one.name), paused: false, born: one.birth, family: familyOf(one.id), guardian: girl(`g${familyOf(one.id).slice(1)}`).guardian, phone: null, group: one.group, from: one.from, to: one.to && one.to <= day ? one.to : null,
      seen: one.seen.filter((seen) => seen.day < day && between(seen.day, day) <= 70).map((seen) => ({ day: seen.day, here: seen.here, excused: Boolean(seen.excused) })),
    })),
    requests: club.requests.filter((one) => one.at < day && !(one.closed && one.closed <= day) && !(one.joined && one.joined <= plus(day, 14))).map((one) => ({
      id: one.id, asks: one.guardian, phone: null, email: "familia@example.com", gymnast: called(one.girl), year: Number(one.birth.slice(0, 4)), on: one.at, answered: one.answered && one.answered < day ? one.answered : null,
    })),
    link: club.link && club.link <= day ? "https://zaltyko.example/solicitar-prueba/abc" : null,
    debts: [...debts].map(([family, fees]) => ({
      family, payer: girl(`g${family.slice(1)}`).guardian, phone: null, gymnasts: [...new Set(fees.map((fee) => called(girl(fee.girl).name)))], cents: fees.reduce((sum, { amount }) => sum + amount * 100, 0),
      since: fees.map(({ due }) => due).sort()[0]!, months: fees.map(({ month }) => month).sort(), group: girl(fees[0]!.girl).group,
    })),
    lists: { count: lists.length, id: lists.length ? "s1" : null, name: lists.length ? club.groups.find(({ id }) => id === lists.at(-1)!.group)!.name : null },
  };
}
