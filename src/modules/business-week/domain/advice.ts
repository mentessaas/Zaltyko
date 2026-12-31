import { monthOfCourse, monthsLeft, monthWord, type Course } from "@/modules/club-rules/domain/course";
import { CLUB_SPORTS, sportWords, type ClubSport } from "@/modules/club-rules/domain/rules";
import { daysBetween, mondayOf, plus, weekday } from "@/modules/group-season/domain/dates";
import { fullDay } from "@/modules/group-season/domain/words-of-days";

import type { AdviceId } from "./advice-ids";
import type { ClubFacts, Day, WeekGroup, WeekGymnast } from "./facts";
import { ago, count, hours, listed, many, money, monthName, names } from "./words";

/**
 * What whoever runs a club could do this week, worked out by rules from what the club has written down. No AI and no cost.
 * SOURCED: a document that was opened (docs/producto/tu-semana-del-negocio.md). OURS: a proposal of Zaltyko, and the screen says so.
 * Nobody knows whether a gymnast is a girl or a boy: no text may take it for granted.
 */
export type Area = "marketing" | "ventas" | "servicio" | "administracion";
export type { AdviceId };
/** Where it is done in Zaltyko. */
export type Place = "requests" | "fees" | "notices" | "list" | "schedule";

export interface AdvicePerson {
  id: string;
  name: string;
  group: string | null;
  line: string;
  /** What to write to them. */
  text?: string;
  phone?: string | null;
  email?: string | null;
}
export interface Source {
  kind: "estudio" | "ley" | "dato" | "nuestro";
  text: string;
  url?: string;
}
export interface Advice {
  id: AdviceId;
  area: Area;
  /** 1: it is lost in days. 2: this month. 3: when there is time. */
  urgency: 1 | 2 | 3;
  title: string;
  why: string;
  group: string | null;
  minutes: number;
  steps: string[];
  people: AdvicePerson[];
  /** The same for everybody: a post or a notice. What goes to one person is in `people`. */
  message?: { to: string; text: string };
  /** What cannot wait until she opens the details. */
  mind?: string;
  /** In cents, with how it is worked out. `once` is what is owed; otherwise, each month. */
  money?: { cents: number; how: string; once?: boolean };
  /** `main`: it is done there and nowhere else. */
  open?: { place: Place; label: string; main?: boolean };
  sources: Source[];
  /** Gymnasts, requests, families or the group that it is about: what she marks. */
  about: string[];
  /** Cents a month. Only to put them in order: it is never shown. */
  stake: number;
  /** It has been so for more than a month. */
  grave?: boolean;
}

export const AREA_OF: Record<AdviceId, Area> = {
  contestar: "ventas", decidir: "ventas", enlace: "marketing", horario: "marketing", amiga: "marketing", ausentes: "servicio", fuga: "servicio", nuevas: "servicio",
  secundaria: "servicio", cobrar: "administracion", listas: "administracion", renovar: "administracion",
};
/** OURS. How often each thing works: it only decides what goes first. */
const ODDS: Record<AdviceId, number> = {
  contestar: 0.6, decidir: 0.3, enlace: 0.4, horario: 0.4, amiga: 0.2, ausentes: 0.5, fuga: 0.4, nuevas: 0.2, secundaria: 0.3, cobrar: 0.9, listas: 0.2, renovar: 0.4,
};
/** Days that something marked as done stays away. Zero: until the next Monday, if it is still so. */
const RESTS: Record<AdviceId, number> = {
  contestar: 60, decidir: 21, enlace: 28, horario: 0, amiga: 28, ausentes: 21, fuga: 28, nuevas: 60, secundaria: 60, cobrar: 0, listas: 0, renovar: 28,
};
export const LONGEST_REST = Math.max(...Object.values(RESTS));
export const isAdviceId = (id: string): id is AdviceId => Object.hasOwn(RESTS, id);

const HBR: Source = { kind: "estudio", text: "Quien contesta en la primera hora tiene casi siete veces más opciones de llegar a hablar de verdad con la persona que quien tarda una hora más (1,25 millones de contactos de 42 empresas de EE. UU., no clubs).", url: "https://hbr.org/2011/03/the-short-life-of-online-sales-leads" };
const ICLASS: Source = { kind: "dato", text: "En los clubs de gimnasia que usan iClassPro se apunta cerca del 60 % de quienes prueban sin haber estado antes (2024 y 2025). Es el dato de un vendedor de software.", url: "https://iclasspro.com/iclasspro-blog/2025-youth-activity-industry-trends" };
const MAY: Source = { kind: "dato", text: "En los clubs de gimnasia que usan iClassPro, mayo y agosto son los dos meses del año con más bajas. Es el dato de un vendedor de software.", url: "https://iclasspro.com/iclasspro-blog/2025-youth-activity-industry-trends" };
const VISITS: Source = { kind: "estudio", text: "En un gimnasio de Portugal, cuantos más días llevaba alguien sin venir, más probable era su baja (5.209 personas). Que llamar lo evite no lo hemos visto demostrado.", url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8508547/" };
const HABIT: Source = { kind: "estudio", text: "En 1.726 personas que empezaban en un gimnasio, venir a menudo y siempre el mismo día y a la misma hora al principio iba con seguir viniendo al final del año. Eran personas adultas.", url: "https://eprints.whiterose.ac.uk/164212/" };
const REMIND: Source = { kind: "estudio", text: "En un ensayo holandés, con un SMS el día antes pagó en plazo el 54,9 % y sin él, el 45,6 % (compras aplazadas en una tienda de moda, no clubs).", url: "https://www.afm.nl/~/profmedia/files/rapporten/2024/bnpl-riverty-experiment-en.pdf" };
const AUSPORT: Source = { kind: "estudio", text: "En uno de los perfiles de familias que describe el organismo público del deporte de Australia, al 31 % le influye lo que cuentan otras familias y al 30 %, que su hijo o su hija lo pruebe.", url: "https://www.ausport.gov.au/clearinghouse/research/market-seg/partents/sporty-actives" };
const LSSI: Source = { kind: "ley", text: "A una familia que ya es del club puedes escribirle sobre actividades parecidas a la suya, si al darte sus datos y en cada mensaje puede decir que no, fácil y gratis (LSSI, artículo 21).", url: "https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758" };
const NORTH = (text: string, page: number): Source => ({ kind: "estudio", text, url: `https://eprints.leedsbeckett.ac.uk/id/eprint/77/1/North#page=${page}` });
const ours = (text: string): Source => ({ kind: "nuestro", text });

/** What an unknown fee counts for, only to put things in order. */
const SOME_FEE = 4000;
/** At twelve they change school. */
const SECONDARY_AT_TWELVE = new Set(["ES", "MX"]);

const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
const isIn = (one: WeekGymnast, day: Day) => one.from <= day && (one.to === null || one.to > day);
/** The classes missed since the last one she came to. */
export const missed = (one: WeekGymnast) => one.seen.slice(one.seen.map(({ here }) => here).lastIndexOf(true) + 1);

/** Months of fees that are at stake: until the course ends. OURS, half a year where nobody has said when it does. */
const monthsAtStake = ({ today, course }: Pick<ClubFacts, "today" | "course">) => (course ? monthsLeft(today, course) : 6);
/** The first day of the course that begins this month, or null in any other. */
const beginsNow = (day: Day, course: Course | null): Day | null => (course && Number(day.slice(5, 7)) === course.start ? `${day.slice(0, 7)}-01` : null);

/**
 * She has stopped coming, by what the lists say: three classes in a row that take a week or more, so that the days before the holidays
 * are not one long absence. When a course begins, two classes are enough.
 */
function hasStopped(one: WeekGymnast, today: Day, start: Day | null): boolean {
  const gone = missed(one);
  if (!gone.length || one.paused) return false;
  if (start && one.from < start && gone[0]!.day >= start) return gone.length >= 2;
  return gone.length >= 3 && daysBetween(gone[0]!.day, gone[gone.length - 1]!.day) >= 7 && daysBetween(gone[0]!.day, today) >= 12;
}

/** A group that is losing its gymnasts: three or more in two months, and almost one of each five. */
export function leakAt(facts: ClubFacts, day: Day): { group: WeekGroup; gone: WeekGymnast[]; now: number } | null {
  const all = facts.groups.flatMap((group) => {
    const hers = facts.gymnasts.filter((one) => one.group === group.id);
    const gone = hers.filter(({ to }) => to !== null && to <= day && daysBetween(to, day) < 60);
    const now = hers.filter((one) => isIn(one, day)).length;
    // With nobody left it is a group that was closed.
    return gone.length >= 3 && now >= 3 && gone.length / (gone.length + now) >= 0.18 ? [{ group, gone, now }] : [];
  });
  return all.sort((a, b) => b.gone.length / (b.gone.length + b.now) - a.gone.length / (a.gone.length + a.now))[0] ?? null;
}

/** The years of birth of who is in a group, without the two ends when there are enough: nobody has to write its ages. */
function yearsOf(facts: ClubFacts, group: WeekGroup): [number, number] | null {
  const years = facts.gymnasts.filter((one) => one.group === group.id && one.born && isIn(one, facts.today)).map(({ born }) => Number(born!.slice(0, 4))).sort((a, b) => a - b);
  if (years.length < 3) return null;
  const cut = years.length >= 8 ? 1 : 0;
  return [years[cut]!, years[years.length - 1 - cut]!];
}

/** The sports there are among some groups, always in the same order. */
const sportsOf = (groups: ReadonlyArray<Pick<WeekGroup, "sport">>) => CLUB_SPORTS.filter((sport) => groups.some((group) => group.sport === sport));

/** OURS. What each sport has to settle before a family is told its group, only for who competes in it. A coach has not read it yet. */
const BEFORE_NEXT_COURSE: Readonly<Record<ClubSport, string>> = {
  gaf: "En artística femenina, decide antes con la entrenadora quién cambia de nivel.",
  gam: "En artística masculina, mira con la entrenadora el nivel de cada uno y si tiene edad máxima.",
  gr: "En rítmica, pregunta primero a quienes van en conjunto: si falta una persona, hay que saberlo pronto.",
};
const beforeNextCourse = ({ groups }: ClubFacts) => sportsOf(groups.filter(({ competes }) => competes)).map((sport) => BEFORE_NEXT_COURSE[sport]);

export function adviceFor(facts: ClubFacts): Advice[] {
  const { today, currency, groups, link, course } = facts;
  const all: Array<Omit<Advice, "area">> = [];
  const month = Number(today.slice(5, 7));
  const date = Number(today.slice(8));
  const sportName = sportWords(facts.country);
  /** The first day of the course, in the month in which it begins. */
  const begins = beginsNow(today, course);
  const asks = course !== null && month === course.ask;
  const wants = (advice: AdviceId) => !facts.off.includes(advice);
  const cash = (cents: number) => money(cents, currency);
  const groupOf = (id: string | null) => groups.find((one) => one.id === id);
  const fee = (id: string | null) => groupOf(id)?.fee ?? SOME_FEE;
  const free = (group: WeekGroup) => (group.capacity === null ? null : Math.max(0, group.capacity - group.taken - (group.kept ?? 0)));
  const current = facts.gymnasts.filter((one) => isIn(one, today));
  const start = facts.gymnasts.map(({ from }) => from).sort()[0] ?? today;
  const hello = (name: string | null) => `Hola${name ? `, ${name}` : ""}. ${facts.director ? `Soy ${facts.director}, de ${facts.club}.` : `Te escribo de ${facts.club}.`}`;
  /** Whoever is of age answers for herself. */
  const grown = (one: WeekGymnast) => one.born !== null && one.born <= `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  const home = (one: WeekGymnast) => one.family ?? one.id;
  const answers = (one: WeekGymnast) => (grown(one) ? one.name : one.guardian ?? `Familia de ${one.name}`);
  const greets = (one: WeekGymnast) => (grown(one) ? one.name : one.guardian);
  /** Never the telephone of a parent for whoever is of age: she is the one the message speaks to. */
  const phoneOf = (one: WeekGymnast) => (grown(one) && one.guardian !== one.name ? null : one.phone);
  /** Brothers and sisters are one call and one message. */
  const byFamily = (some: readonly WeekGymnast[]) => [...new Set(some.map(home))].map((id) => some.filter((one) => home(one) === id));
  const namesOf = (some: readonly WeekGymnast[]) => listed(some.map(({ name }) => name));
  /** Who trains them, by name. She does not ask herself. */
  const coaches = (ids: ReadonlyArray<string | null>) => [...new Set(ids.flatMap((id) => groupOf(id)?.coaches ?? []))].filter((name) => name !== facts.director).slice(0, 3);

  // What she marked stays away for a while; what she put off, until the next Monday.
  const monday = mondayOf(today);
  const resting = new Map<string, Set<string>>();
  for (const { advice, state, about, on } of facts.marks) {
    if (!isAdviceId(advice) || !(on >= monday || (state === "done" && daysBetween(on, today) < RESTS[advice]))) continue;
    resting.set(advice, new Set([...(resting.get(advice) ?? []), ...about]));
  }
  const rests = (advice: AdviceId, id: string) => resting.get(advice)?.has(id) ?? false;
  /** The whole club, for what is not about anybody. */
  const CLUB = "club";

  const leak = leakAt(facts, today);

  // One message for each family and week: whoever does not come gets the call and nothing else; then who owes; then who has just begun.
  const away = facts.open && wants("ausentes") ? current.filter((one) => hasStopped(one, today, begins)) : [];
  const called = new Set(away.map(home));
  const debts = !wants("cobrar") ? [] : facts.debts.filter(({ family, since }) => !called.has(family) && daysBetween(since, today) >= 7);
  const told = new Set([...called, ...debts.map(({ family }) => family)]);

  // Sales ---------------------------------------------------------------------------------------------------------------------------
  const room = new Map(groups.map((group) => [group.id, group.competes ? 0 : free(group)]));
  const seat = (year: number | null): { group: WeekGroup | null; room: boolean | null; between?: ClubSport[] } => {
    const fits = year === null ? [] : groups.filter((group) => { const years = yearsOf(facts, group); return !group.competes && years && year >= years[0] && year <= years[1]; });
    const open = fits.filter(({ id }) => (room.get(id) ?? 0) > 0);
    // With places in two sports nobody chooses for her: the three are not the same.
    const between = sportsOf(open);
    if (between.length > 1) return { group: null, room: null, between };
    // A place is offered once. Nobody new is sent to the group that is emptying, if there is another one.
    const group = open.find(({ id }) => id !== leak?.group.id) ?? open[0];
    if (group) {
      room.set(group.id, room.get(group.id)! - 1);
      return { group, room: true };
    }
    return { group: fits[0] ?? null, room: fits.length && fits.every(({ id }) => room.get(id) !== null) ? false : null };
  };
  const requests = facts.requests ?? [];
  const waiting = requests.filter(({ id, answered }) => answered === null && !rests("contestar", id)).sort((a, b) => (a.on < b.on ? -1 : 1)).map((one) => ({ one, ...seat(one.year) }));
  const who = ({ gymnast, year }: { gymnast: string; year: number | null }) => `${gymnast}${year ? `, de ${year}` : ""}`;
  if (waiting.length) {
    const could = waiting.filter((ask) => ask.room);
    const { one: top } = waiting[0]!;
    const late = daysBetween(top.on, today);
    const verb = late >= 7 ? "Llama" : "Contesta";
    const fees = could.map(({ group }) => group!.fee);
    const staff = coaches(could.map(({ group }) => group!.id));
    all.push({
      id: "contestar", urgency: 1, group: waiting[0]!.group?.id ?? null, about: waiting.map(({ one }) => one.id), stake: sum(could.map(({ group }) => fee(group!.id))) || 1,
      title: waiting.length === 1 ? `${verb} hoy a ${top.asks}` : `${verb} hoy a ${top.asks} y a ${many(waiting.length - 1, "familia", "familias")} más`,
      why: waiting.length === 1 ? `Pidió una prueba para ${top.gymnast} ${ago(top.on, today)} y sigue sin respuesta.` : `Han pedido una prueba y siguen sin respuesta. La primera la pidió ${ago(top.on, today)}.`,
      ...(could.length && fees.every((one) => one !== null) ? { money: { cents: sum(fees as number[]), how: could.length === 1 ? `la cuota de ${could[0]!.group!.name}, si se apunta` : `las ${count(could.length)} cuotas de quienes tienen sitio, si se apuntan` } } : {}),
      minutes: 3 * waiting.length + 2,
      steps: [
        ...(late >= 7 ? [`Han pasado ${late} días: mejor llamar. Si no lo coge, manda el mensaje.`] : []),
        ...(could.length ? ["Propón un día y una hora. «Ven cuando quieras» se queda en nada.", ...(staff.length ? [`Avisa a ${listed(staff)} de quién viene.`] : [])] : ["Contesta aunque no haya sitio: quien no recibe respuesta busca otro club."]),
        "Marca la solicitud como contestada en Solicitudes.",
      ],
      people: waiting.map(({ one, group, room: has, between }) => {
        const name = one.gymnast;
        const body = has && group
          ? `Para ${name} tenemos sitio en ${group.name}${group.slots.length ? `, ${hours(group)}` : ""}. ${group.next ? `¿Te viene bien que pruebe el ${fullDay(group.next.day)}, a las ${group.next.time}?` : "¿Qué día te viene bien que pruebe?"} Solo hace falta ropa cómoda y, si tiene el pelo largo, recogido.`
          : has === false
            ? `Ahora no queda sitio en los grupos de la edad de ${name}. Si quieres, te apunto y te escribo cuando haya una plaza.`
            : between
              ? `Tenemos sitio en ${listed(between.map((sport) => sportName[sport]))}. ¿Qué le apetece probar a ${name}? Según lo que me digas, te propongo un día.`
              : `¿Qué tardes te vienen bien? Te digo en qué grupo puede probar ${name} y qué día.`;
        return {
          id: one.id, name: one.asks, group: group?.id ?? null, phone: one.phone, email: one.email,
          line: `${who(one)}. Escribió ${ago(one.on, today)}${has && group ? `. Hay sitio en ${group.name}` : has === false ? ". No hay sitio en los grupos de su edad" : ""}`,
          text: `${hello(one.asks)} Gracias por escribirnos${daysBetween(one.on, today) >= 2 ? " y perdona la espera" : ""}. ${body}`,
        };
      }),
      open: { place: "requests", label: "Abrir Solicitudes" },
      sources: [HBR, ours("Proponer un día en vez de preguntar cuándo puede. Y llamar si ha pasado una semana.")],
    });
  }
  // Answered some days ago, and nobody knows what they decided. What she marked as answered here counts from that day.
  const said = new Map(facts.marks.filter(({ advice, state }) => advice === "contestar" && state === "done").flatMap(({ about, on }) => about.map((id) => [id, on] as const)));
  const quiet = requests
    .flatMap((one) => { const answered = one.answered ?? said.get(one.id); return answered && daysBetween(answered, today) >= 5 && daysBetween(answered, today) <= 30 && !rests("decidir", one.id) ? [{ one, answered }] : []; })
    .sort((a, b) => (a.answered < b.answered ? -1 : 1))
    .map((row) => ({ ...row, ...seat(row.one.year) }))
    // With no place there was nothing to decide.
    .filter((row) => row.room !== false);
  if (quiet.length) {
    const { one: top, answered } = quiet[0]!;
    const waits = quiet.map((row) => daysBetween(row.answered, today));
    all.push({
      id: "decidir", urgency: 2, group: quiet[0]!.group?.id ?? null, about: quiet.map(({ one }) => one.id), stake: sum(quiet.map(({ group }) => fee(group?.id ?? null))),
      title: quiet.length === 1 ? `Llama a ${top.asks}, que no ha dicho si se apunta` : `Llama a ${many(quiet.length, "familia", "familias")} que no han dicho si se apuntan`,
      why: quiet.length === 1 ? `Le contestaste ${ago(answered, today)} y su solicitud sigue abierta.` : `Les contestaste hace entre ${Math.min(...waits)} y ${Math.max(...waits)} días y sus solicitudes siguen abiertas.`,
      minutes: 5 * quiet.length,
      steps: ["Mejor llamar que escribir: en dos minutos sabes qué falta.", "Si es el horario, ofrece otro grupo. Si es que no, cierra la solicitud."],
      people: quiet.map((row) => ({
        id: row.one.id, name: row.one.asks, group: row.group?.id ?? null, phone: row.one.phone, email: row.one.email,
        line: `${who(row.one)}. Le contestaste ${ago(row.answered, today)}`,
        text: `${hello(row.one.asks)} Nos quedó pendiente lo de ${row.one.gymnast}. ¿Sigue con ganas de probar? Te digo qué días hay sitio. Y si ya no te viene bien, me lo dices y listo.`,
      })),
      open: { place: "requests", label: "Abrir Solicitudes" },
      sources: [ICLASS, ours("Llamar cuando pasan cinco días sin saber nada.")],
    });
  }

  // Marketing -----------------------------------------------------------------------------------------------------------------------
  if (facts.requests && !link && current.length && !rests("enlace", CLUB)) {
    all.push({
      id: "enlace", urgency: 2, group: null, about: [CLUB], stake: 3 * SOME_FEE,
      title: "Activa tu enlace para pedir una prueba",
      why: "Quien te encuentra en Instagram o en Google podrá pedirla sin llamar.",
      minutes: 10,
      steps: ["Actívalo en Solicitudes: es un botón.", "Ponlo en la biografía de Instagram y en la ficha de Google.", "Mándaselo a las familias que ya vienen, para que lo pasen."],
      people: [],
      open: { place: "requests", label: "Activarlo", main: true },
      sources: [ours("Antes de pagar anuncios, que quien ya te busca pueda pedir una prueba.")],
    });
  }
  // Nobody fills a group that is losing its gymnasts: first, what is wrong with it.
  const empty = groups.flatMap((group) => { const n = room.get(group.id) ?? 0; return n > 0 && group.id !== leak?.group.id && group.slots.length ? [{ group, n }] : []; });
  if (begins && empty.length && !rests("horario", CLUB)) {
    const mixed = sportsOf(groups).length > 1;
    const ages = (group: WeekGroup) => { const years = yearsOf(facts, group); const now = Number(today.slice(0, 4)); return years ? `, de ${now - years[1]} a ${now - years[0]} años` : ""; };
    all.push({
      id: "horario", urgency: 1, group: empty[0]!.group.id, about: [CLUB], stake: Math.min(3, sum(empty.map(({ n }) => n))) * fee(empty[0]!.group.id),
      title: "Publica hoy los grupos con sitio",
      why: `Al empezar el curso es cuando más familias preguntan, y te queda sitio en ${listed(empty.slice(0, 4).map(({ group }) => group.name))}${empty.length > 4 ? " y más" : ""}.`,
      minutes: 15,
      steps: ["Pon solo los grupos con sitio. El número, solo cuando quedan pocas plazas.", "El lunes que viene, cámbialo con lo que quede."],
      people: [],
      message: {
        to: "Tu Instagram",
        text: `Aún quedan plazas en ${facts.club}:\n${empty.map(({ group, n }) => `· ${group.name}${mixed && group.sport ? `, ${sportName[group.sport]}` : ""}${ages(group)}: ${hours(group)}.${n <= 3 ? ` ${n === 1 ? "Queda una plaza" : `Quedan ${count(n)} plazas`}.` : ""}`).join("\n")}\nVen a probar una clase. ${link ? `Pídela aquí: ${link}` : "Escríbenos y te decimos qué día."}`,
      },
      open: { place: "schedule", label: "Ver el horario" },
      sources: [ours("Enseñar solo lo que tiene sitio, con edad, día y hora.")],
    });
  }
  // Once a term: the same people do not get it every week.
  // In Spain, in November, in January and in March.
  const at = course && monthOfCourse(today, course);
  const term = facts.open && (((at === 2 || at === 4) && date >= 9 && date <= 22) || (at === 6 && date <= 14));
  const quietest = empty.filter(({ group, n }) => n >= 3 && current.filter((one) => one.group === group.id).length >= 3).sort((a, b) => b.n * fee(b.group.id) - a.n * fee(a.group.id))[0];
  if (term && link && quietest && !rests("amiga", CLUB)) {
    const { group, n } = quietest;
    let when = plus(today, 4);
    while (!group.slots.some(({ day }) => day === weekday(when))) when = plus(when, 1);
    all.push({
      id: "amiga", urgency: 2, group: group.id, about: [CLUB], stake: Math.min(n, 3) * fee(group.id),
      title: `Haz una clase abierta en ${group.name}`,
      why: `Vienen ${count(group.taken)} y caben ${count(group.capacity!)}. Que quien ya viene traiga a alguien.`,
      ...(group.fee === null ? {} : { money: { cents: group.fee, how: "por cada plaza que llenes" } }),
      minutes: 10,
      steps: [`Pon el día. Propuesta: ${fullDay(when)}.`, `Cuando se apunten ${count(n)}, ciérralo.`, "Quien quiera venir se apunta en el enlace. Así te da su permiso para escribirle."],
      people: [],
      message: {
        to: `Las familias de ${group.name}`,
        text: `Hola. El ${fullDay(when)} hacemos clase abierta en ${group.name}. Si conoces a alguien con ganas de probar, puede venir ese día. Hay ${count(n)} huecos y se piden aquí: ${link}. Si prefieres no recibir estos avisos, dímelo. ${facts.director ? `${facts.director}, ` : ""}${facts.club}`,
      },
      open: { place: "notices", label: "Abrir Avisos" },
      sources: [AUSPORT, ...(facts.country === "ES" ? [LSSI] : [])],
    });
  }

  // Service: gymnasts are counted here, never money. ----------------------------------------------------------------------------------
  const back = (one: WeekGymnast) => begins !== null && one.from < begins && missed(one).length === one.seen.filter(({ day }) => day >= begins).length;
  const toCall = away.filter((one) => !rests("ausentes", one.id)).sort((a, b) => missed(a).length - missed(b).length);
  if (toCall.length) {
    const families = byFamily(toCall);
    const top = toCall[0]!;
    const warned = (one: WeekGymnast) => missed(one).filter(({ excused }) => excused).length;
    const staff = coaches(toCall.map(({ group }) => group));
    all.push({
      id: "ausentes", urgency: 1, group: top.group, about: toCall.map(({ id }) => id), stake: sum(toCall.map(({ group }) => fee(group))),
      title: toCall.length === 1 && grown(top) ? `Llama a ${top.name}` : families.length === 1 ? `Llama a la familia de ${names(toCall.map(({ name }) => name))}` : `Llama a las familias de ${names(toCall.map(({ name }) => name))}`,
      why: toCall.every(back) ? `${toCall.length === 1 ? "No ha vuelto" : "No han vuelto"} desde el verano.` : toCall.length === 1 ? `Ha faltado a las últimas ${count(missed(top).length)} clases.` : "Han faltado a tres clases seguidas o más.",
      minutes: 5 * families.length,
      steps: ["Pregunta qué tal está, no por la cuota.", "Si es el horario o el grupo, ofrece un cambio en la misma llamada.", ...(staff.length ? [`Cuéntaselo a ${listed(staff)}, para que la vuelta sea fácil.`] : [])],
      people: families.map((hers) => {
        const one = hers[0]!;
        const big = hers.length === 1 && grown(one);
        const name = namesOf(hers);
        const more = hers.length > 1;
        const text = hers.every(back)
          ? big ? "Ya hemos empezado el curso y no te hemos visto. ¿Sigues este año? Si te va mejor otro día, lo miramos." : `Ya hemos empezado el curso y no hemos visto a ${name}. ¿${more ? "Siguen" : "Sigue"} este año? Si le${more ? "s" : ""} va mejor otro día, lo miramos.`
          : `${hers.some((each) => warned(each)) ? "Gracias por avisarnos de las faltas. " : ""}${big ? "No has" : `${name} no ${more ? "han" : "ha"}`} venido a las últimas ${count(Math.min(...hers.map((each) => missed(each).length)))} clases y quería saber cómo ${big ? "estás" : more ? "están" : "está"}. ¿Todo bien? Si te viene mejor, te llamo esta tarde.`;
        const times = warned(one);
        return {
          id: one.id, name: answers(one), group: one.group, phone: phoneOf(one),
          line: `${big ? "" : `${name}, `}${groupOf(one.group)?.name ?? "sin grupo"}. ${back(one) ? "No ha vuelto desde el verano" : `Ha faltado a las últimas ${count(missed(one).length)} clases${times ? `, y avisó ${times === 1 ? "una vez" : `${count(times)} veces`}` : ""}`}`,
          text: `${hello(greets(one))} ${text}`,
        };
      }),
      sources: [VISITS, ours("Avisar con tres clases seguidas sin venir, si pasa una semana o más. En septiembre, con las dos primeras.")],
    });
  }
  if (leak && facts.open && !rests("fuga", leak.group.id)) {
    const { group, gone, now } = leak;
    const others = facts.gymnasts.filter((one) => one.group !== group.id);
    const out = others.filter(({ to }) => to !== null && to <= today && daysBetween(to, today) < 60).length;
    const were = out + others.filter((one) => isIn(one, today)).length;
    const goesOn = gone.length >= 4 && [21, 28, 35].some((days) => leakAt(facts, plus(today, -days))?.group.id === group.id);
    const staff = coaches([group.id]);
    const owes = new Set(facts.debts.map(({ family }) => family));
    all.push({
      id: "fuga", urgency: 1, group: group.id, about: [group.id], stake: gone.length * fee(group.id) * (goesOn ? 10 : 1), ...(goesOn ? { grave: true } : {}),
      title: goesOn ? `${group.name} sigue perdiendo gimnastas: decide qué haces` : `Mira qué pasa en ${group.name}`,
      why: `En dos meses se han ido ${count(gone.length)} de ${count(gone.length + now)}.${were ? ` En el resto del club, ${out ? `${count(out)} de ${count(were)}` : "nadie"}.` : ""}`,
      minutes: goesOn ? 60 : 40,
      steps: goesOn
        ? [staff.length ? `Habla hoy con ${listed(staff)}: qué ve, qué ha probado y qué necesita.` : "Pide a alguien de confianza que vea una clase y te diga qué cambiaría.", "Acordad un cambio para esta semana: menos fila, otro orden, un reto para cada gimnasta.", `Habla con las ${count(now)} familias que quedan antes de que lo decidan ellas.`]
        : ["Ve a una clase entera. Mira cuánto rato esperan en fila y si repiten siempre lo mismo.", ...(staff.length ? [`Después habla con ${listed(staff)}: qué ve y qué le hace falta. Es para ayudar, no un examen.`] : []), "Llama a dos de las familias que se fueron y pregunta por qué. Solo escuchar."],
      people: gone.map((one) => ({ id: one.id, name: one.name, group: group.id, line: `Se fue el ${fullDay(one.to!)}${owes.has(one.family ?? "") ? ". Tiene una cuota pendiente: a esta familia, mejor no" : ""}` })),
      sources: [NORTH("Algunas familias que se fueron hablaban de clases siempre iguales y de poco rato en cada aparato (estudio británico).", 61), NORTH("Cuando se va alguien, sus amistades pueden irse detrás.", 19)],
    });
  }
  const began = current.filter((one) => { const days = daysBetween(one.from, today); return days >= 24 && days <= 37 && one.from > plus(start, 14) && !told.has(home(one)) && !rests("nuevas", one.id); });
  // A list that was pasted is not eight families that have just arrived.
  if (facts.open && began.length && began.length <= 6) {
    const staff = coaches(began.map(({ group }) => group));
    for (const one of began) told.add(home(one));
    all.push({
      id: "nuevas", urgency: 2, group: began[0]!.group, about: began.map(({ id }) => id), stake: sum(began.map(({ group }) => fee(group))),
      title: `Pregunta cómo ${began.length === 1 ? "le" : "les"} va a ${names(began.map(({ name }) => name))}`,
      why: `${began.length === 1 ? "Lleva" : "Llevan"} un mes en el club. Es un buen momento para arreglar lo que no encaje.`,
      minutes: 4 * began.length,
      steps: [staff.length ? `Pide a ${listed(staff)} una cosa que ya le salga, y cuéntala en el mensaje.` : "Piensa en una cosa que ya le salga, y cuéntala en el mensaje.", "Pregunta si está a gusto en el grupo."],
      people: byFamily(began).map((hers) => {
        const one = hers[0]!;
        const more = hers.length > 1;
        const big = !more && grown(one);
        return {
          id: one.id, name: answers(one), group: one.group, phone: phoneOf(one),
          line: `${big ? "" : `${namesOf(hers)}. `}${one.seen.length ? `Ha venido a ${one.seen.filter(({ here }) => here).length} de ${one.seen.length} clases` : "Aún no tiene listas"}`,
          text: `${hello(greets(one))} ${big ? "Ya llevas un mes viniendo. ¿Qué tal? ¿Estás a gusto en el grupo?" : `${namesOf(hers)} ya ${more ? "llevan" : "lleva"} un mes viniendo. ¿Qué tal? ¿${more ? "Van" : "Va"} a clase con ganas?`} Lo que quieras contarme, aquí estoy.`,
        };
      }),
      sources: [HABIT, ours("Preguntar al mes.")],
    });
  }
  const leaving = asks && SECONDARY_AT_TWELVE.has(facts.country) ? current.filter((one) => one.born && Number(today.slice(0, 4)) - Number(one.born.slice(0, 4)) === 12 && !told.has(home(one)) && !rests("secundaria", one.id)) : [];
  if (leaving.length >= 2) {
    all.push({
      id: "secundaria", urgency: 2, group: leaving[0]!.group, about: leaving.map(({ id }) => id), stake: sum(leaving.map(({ group }) => fee(group))),
      title: `Habla con ${many(leaving.length, "gimnasta", "gimnastas")} que pasan a secundaria`,
      why: "Después del verano cambian de horario, de amistades y de deberes. Es una de las edades en que más se deja.",
      minutes: 20,
      steps: ["Pregunta qué le apetece el curso que viene: competir, venir menos días o ayudar con peques.", "Di qué días tendría antes de que se le llenen las tardes."],
      people: byFamily(leaving).map((hers) => {
        const [one, more] = [hers[0]!, hers.length > 1];
        return {
          id: one.id, name: answers(one), group: one.group, phone: phoneOf(one), line: `${namesOf(hers)}, ${groupOf(one.group)?.name ?? "sin grupo"}`,
          text: `${hello(greets(one))} ${namesOf(hers)} ${more ? "pasan" : "pasa"} a secundaria después del verano y nos gustaría que ${more ? "siguieran" : "siguiera"}. ¿Hablamos cinco minutos esta semana de qué días le${more ? "s" : ""} irían bien?`,
        };
      }),
      sources: [NORTH("El paso a secundaria puede llevar a dejarlo, y lo que dicen las amistades del colegio pesa más los dos primeros cursos (Reino Unido, 11 y 12 años).", 19)],
    });
  }

  // Administration --------------------------------------------------------------------------------------------------------------------
  const owing = debts.filter(({ family }) => !rests("cobrar", family)).sort((a, b) => (a.since < b.since ? -1 : 1));
  if (owing.length) {
    const total = sum(owing.map(({ cents }) => cents));
    const top = owing[0]!;
    const old = daysBetween(top.since, today);
    // Whoever has stopped coming gets the call, not the bill.
    const spared = facts.debts.filter(({ family }) => called.has(family)).flatMap(({ gymnasts }) => gymnasts);
    all.push({
      id: "cobrar", urgency: old >= 30 && !away.length ? 1 : 2, group: top.group, about: owing.map(({ family }) => family), stake: total,
      title: `Pide ${cash(total)} que faltan por cobrar`,
      why: `Hay ${many(owing.length, "familia", "familias")} con más de una semana de retraso.${top.months.length && (owing.length > 1 || old >= 30) ? ` La cuota más antigua es de ${monthName(top.months[0]!)}.` : ""}`,
      minutes: 2 * owing.length + 2,
      steps: [
        ...(spared.length ? [`Falta también la cuota de ${names(spared)}, pero ${spared.length === 1 ? "ha" : "han"} dejado de venir: primero, la llamada.`] : []),
        "Manda hoy el recordatorio a cada familia, todas con el mismo tono.",
        old >= 30 && top.payer ? `A ${top.payer}, mejor por teléfono: es quien más tiempo lleva.` : "El viernes mira quién falta y llama.",
      ],
      people: owing.map((one) => {
        const months = [...new Set(one.months)].map(monthName);
        const things = one.things ?? [];
        const single = months.length + things.length === 1;
        const what = `${listed([...(months.length ? [`${months.length === 1 ? "la cuota" : "las cuotas"} de ${listed(months)}`] : []), ...things])}${one.gymnasts.length ? ` de ${listed(one.gymnasts)}` : ""}`;
        return {
          id: one.family, name: one.payer ?? `Familia de ${one.gymnasts.length ? listed(one.gymnasts) : "una gimnasta"}`, group: one.group, phone: one.phone,
          line: `${one.gymnasts.length ? `${listed(one.gymnasts)}. ` : ""}${cash(one.cents)}, de ${listed([...months, ...things])}`,
          text: `${hello(one.payer)} Nos ${single ? "sale pendiente" : "salen pendientes"} ${what}: ${cash(one.cents)}${single ? "" : " en total"}. Si ya está hecho, dímelo y lo corrijo. Y si necesitas otra fecha, me dices.`,
        };
      }),
      open: { place: "fees", label: "Ir a Cobros" },
      sources: [REMIND, ours("Escribir a la semana y llamar al mes.")],
    });
  }
  if (facts.lists.count && !rests("listas", CLUB)) {
    const { count: n, name } = facts.lists;
    all.push({
      id: "listas", urgency: 2, group: null, about: [CLUB], stake: 1,
      title: n === 1 ? `Completa la lista de ${name ?? "una clase"}` : `Completa ${count(n)} listas de los últimos días`,
      why: "Sin la lista no se ve quién está dejando de venir.",
      minutes: 3 * n,
      steps: ["Pídesela hoy a quien dio la clase, que aún se acuerda.", ...(n > 1 && name ? [`Empieza por la de ${name}, que es la última.`] : [])],
      people: [],
      open: { place: "list", label: n === 1 ? "Pasarla ahora" : "Pasar la última", main: true },
      sources: [ours("Una sola clase sin lista ya cuenta.")],
    });
  }
  // The week to ask everybody about the next course.
  if (course && asks && date >= 8 && date <= 14 && current.length >= 3 && !rests("renovar", CLUB)) {
    all.push({
      id: "renovar", urgency: 1, group: null, about: [CLUB], stake: 1,
      title: "Pregunta quién sigue el curso que viene",
      why: `Hoy son ${count(current.length)} gimnastas. Si en ${monthWord(course.ask + 1)} sabes quién sigue, haces los grupos con tiempo y en vacaciones llenas los huecos.`,
      minutes: 20,
      ...(away.length ? { mind: `A ${names(away.map(({ name }) => name))}, que ${away.length === 1 ? "ha" : "han"} dejado de venir, mejor una llamada.` } : {}),
      steps: ["Manda la pregunta con una fecha para contestar.", ...beforeNextCourse(facts), "Cuando pase la fecha, llama solo a quien no haya dicho nada."],
      people: [],
      message: {
        to: "Las familias del club",
        text: `Hola. Estamos preparando el curso que viene. ¿Contamos contigo en ${monthWord(course.start)}? Contesta «Sí» o «No» antes del ${fullDay(plus(today, 11))} y te guardamos la plaza en el club. El grupo y el horario te los decimos en ${monthWord(course.ask + 1)}. Gracias. ${facts.director ? `${facts.director}, ` : ""}${facts.club}`,
      },
      open: { place: "notices", label: "Abrir Avisos" },
      sources: [...(course.ask === 5 ? [MAY] : []), ours(`Preguntar en ${monthWord(course.ask)}, con una fecha y sin prometer un grupo.`)],
    });
  }
  return all.filter(({ id }) => wants(id)).map((one) => ({ ...one, area: AREA_OF[one.id] }));
}

const AREAS: readonly Area[] = ["marketing", "ventas", "servicio", "administracion"];
/** What it is worth until the end of the course, by how often it works. */
const worth = (one: Advice, months: number) => one.stake * (one.id === "cobrar" ? 1 : months) * ODDS[one.id];
const canOffer = (one: Advice) => one.id === "contestar" && one.stake > 1;
/** What goes first: a group that goes on emptying; whoever has written and can be offered a place; what is lost sooner; what is worth more. */
export const byWeight = (facts: Pick<ClubFacts, "today" | "course">, months = monthsAtStake(facts)) => (a: Advice, b: Advice) =>
  Number(Boolean(b.grave)) - Number(Boolean(a.grave)) ||
  Number(canOffer(b)) - Number(canOffer(a)) ||
  a.urgency - b.urgency ||
  worth(b, months) - worth(a, months) ||
  AREAS.indexOf(a.area) - AREAS.indexOf(b.area);

export { AREAS, isIn };
