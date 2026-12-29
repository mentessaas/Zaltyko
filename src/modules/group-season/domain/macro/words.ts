import { daysBetween } from "../dates";
import { dayText } from "../words-of-days";
import type { MacroSeason } from "./answers";
import { FIG_YOUNGEST } from "./fig-classes";
import type { Content, Macro, MicroType, Period, Phase } from "./macro";
import type { Session, Work } from "./micro";
import type { Side } from "./physical";
import { appsOf, sportOf, type App, type Sport } from "./programme";

/** The words of the plan: the ones that a coach with a federation title uses. */
export const APP_WORDS: Record<App, string> = { VT: "Salto", UB: "Paralelas", BB: "Barra", FX: "Suelo", PH: "Caballo con arcos", SR: "Anillas", PB: "Paralelas", HB: "Barra fija", DB: "Dificultades corporales", AP: "Aparato", CJ: "Conjunto", EJ: "Ejercicio" };
/** As the federation of that country writes them, the same words as in the events between clubs (`competition.ts`). What is not here, as in Spain. */
const APP_WORDS_OF: Readonly<Record<string, Partial<Record<App, string>>>> = {
  MX: { VT: "Salto de caballo", UB: "Barras asimétricas", BB: "Viga de equilibrio", FX: "Manos libres", PH: "Caballo con arzones", SR: "Anillos", PB: "Barras paralelas" },
};
export const appWord = (app: App, country?: string | null): string => APP_WORDS_OF[country?.toUpperCase() ?? ""]?.[app] ?? APP_WORDS[app];
export const PERIOD_WORDS: Record<Period, string> = {
  general: "Preparatorio general",
  especial: "Preparatorio especial",
  competitivo: "Competitivo",
  transitorio: "Transición",
};
export const MICRO_WORDS: Record<MicroType, string> = { O: "Ordinario", CH: "Choque", A: "Aproximación", C: "Competitivo", R: "Recuperación" };
const CONTENT_WORDS: Record<Content, string> = {
  elementos: "Elementos",
  enlaces: "Enlaces",
  medio: "½ ejercicios",
  completo: "Ejercicios completos",
  activo: "Descanso activo",
};
/** In rhythmic the routine is made first, and then come its parts. */
export const contentText = (content: Content, rhythmic = false) =>
  (rhythmic && ({ elementos: "Montaje y elementos", enlaces: "Partes del ejercicio" } as Partial<Record<Content, string>>)[content]) || CONTENT_WORDS[content];
export const SIDE_WORDS: Record<Side, string> = { danza: "Barra y centro", tests: "Tests de la FIG", general: "General", especial: "Especial", resistencia: "Resistencia", prevencion: "Prevención", flexibilidad: "Flexibilidad" };
export const PHASE_WORDS: Record<Phase, string> = {
  aprendizaje: "Aprendizaje",
  perfeccionamiento: "Perfeccionamiento",
  consolidacion: "Consolidación",
  enlace: "Enlace del requisito",
  medio: "Parte del ½ ejercicio",
  completo: "Parte del ejercicio",
};

/** In rhythmic what is linked are the parts of the routine. */
export const phaseText = (phase: Phase, sport: Sport) => (sport === "gr" && phase === "enlace" ? "En las partes del ejercicio" : PHASE_WORDS[phase]);

export const decimal = (value: number) => value.toFixed(2).replace(".", ",");
/** «10», «12,5». */
export const hoursText = (hours: number) => String(Math.round(hours * 100) / 100).replace(".", ",");
export const doseOf = (app: App, { sets, reps }: Work) => (app === "VT" ? `${sets} saltos` : `${sets} × ${reps}`);
export const routineText = ({ half, full, parts, clean, faults }: { half: number; full: number; parts?: number; clean?: number; faults?: number }) =>
  [parts ? `${parts} partes` : "", half ? `${half} × ½ ejercicio` : "", full ? `${full} × ejercicio completo` : ""].filter(Boolean).join(" y ") +
  (clean ? `, ${clean === 1 ? "1 que valga" : `${clean} que valgan`}: hasta ${faults} fallos` : "");

/** «flic-flac atrás; Stalder»: only the first letter goes down, because some of them have a name in the middle. */
export const namesText = (names: readonly string[]) => names.map((name) => name.charAt(0).toLowerCase() + name.slice(1)).join("; ");
export function artText(period: Period | undefined, sport: Sport = "gaf"): string {
  if (sport !== "gr") return `Preparación artística: danza, ${period === "general" ? "posiciones y desplazamientos" : "coreografía con música y presentación"}`;
  return { general: "Barra y centro", especial: "Barra corta y centro, con expresión", competitivo: "Barra corta y expresión", transitorio: "Danza libre" }[period ?? "general"];
}
const COUNTED = ["", "un", "dos", "tres", "cuatro", "cinco", "seis"];
/** The last class before competing, and the one that is as the day. */
export const eveText = "Última antes de competir, sin cansar";
export const rehearsalText = ({ sport, blocks }: Pick<Session, "sport" | "blocks">) =>
  sport === "gr" ? "Ensayo: como el día, con alguien que puntúe" : `Ensayo: los ${COUNTED[blocks.length]} aparatos seguidos, con alguien que puntúe`;
export const SPORT_WORDS: Record<Sport, string> = { gaf: "artística femenina", gam: "artística masculina", gr: "rítmica" };
/** Names that do not fit in the line of one session. */
export const someNames = (names: readonly string[], most = 4) => (names.length > most ? `${namesText(names.slice(0, most - 1))}, y ${names.length - most + 1} más` : namesText(names));

/** What the level scores: getting on and off the beam is not a requirement of its own. */
export const judged = (plan: Macro) => plan.reqs.filter(({ code }) => code !== "Entrada" && code !== "Salida" && code !== "Base");

/** What is asked for and will not be there yet on the day of a competition before the main one. */
export function notYetAt(plan: Macro, n: number, country?: string | null): string | null {
  const sport = sportOf(plan.input.level);
  const ready = new Map(plan.tracks.map(({ id, state }) => [id, state[n] === "listo"]));
  const lines = appsOf(plan.input.level).flatMap((app) => {
    const codes = [...new Set(judged(plan).filter((one) => one.app === app && !one.open && one.skills.some((id) => ready.get(id) === false)).map(({ code }) => code))];
    return codes.length ? [`${appWord(app, country)}, ${codes.join(" y ")}`] : [];
  });
  if (!lines.length) return null;
  const what = {
    gaf: "Llévalo adaptado, con lo que ya les sale.",
    gam: "Presenta la sección con lo que ya les sale: así se pierde su punto, y no los 2,00 de un ejercicio corto.",
    gr: "Ese día, cámbialo por algo que ya dominen.",
  }[sport];
  return `Para ese día aún no están: ${lines.join("; ")}. ${what}`;
}

/** The answer to why she opened it. */
export function macroHeadline({ plan }: MacroSeason, today: string): string {
  const { level, meets } = plan.input;
  const day = meets.find(({ kind }) => kind === "principal")!.date;
  if (today > day) return `${level.name}: compitieron el ${dayText(day)}`;
  const reqs = judged(plan);
  if (reqs.some(({ open }) => open)) return `${level.name}: los requisitos los compones tú`;
  const ready = reqs.filter(({ late }) => !late).length;
  // Written by the club: they are its own, and not the requirements of any federation.
  if (level.own) return ready === reqs.length ? `${level.name}, con todo lo de vuestra lista a tiempo` : `${level.name}: a tiempo, ${ready} de los ${reqs.length} de vuestra lista`;
  return ready === reqs.length ? `${level.name}, con sus ${ready} requisitos a tiempo` : `${level.name}: ${ready} de ${reqs.length} requisitos a tiempo`;
}

/** How many weeks there are after the main competition. SOURCED: from four to six (Laffranchi, 2005). */
const REST_MOST = 6;
/** Names in the warning: the rest are in red in their place, and fifteen in a row are read by nobody. */
const LATE_MOST = 5;

/** What she should know before trusting it. */
export function macroNotes({ plan }: MacroSeason): string[] {
  const { level, levels, youngest } = plan.input;
  const sport = sportOf(level);
  const late = plan.tracks.filter((track) => track.late).map(({ said }) => said);
  const reqs = judged(plan);
  const lost = reqs.filter((one) => one.late).length;
  const what = level.own ? "Cámbialo por algo que ya dominen." : {
    gaf: "Sin ellos se pierde su requisito y, si se omiten, 1,00 de la nota final.",
    gam: "Sin ellos se pierde el punto de su sección; si la sección no se presenta, son 2,00 menos.",
    gr: "Cámbialo por algo que ya dominen: nada entra en el ejercicio sin un 3.",
  }[sport];
  /** Seven days or more without class that end less than two weeks before a competition: they get to it without having been able to prepare it. */
  const rushed = plan.input.meets.flatMap(({ name, date }) => {
    const last = (plan.input.off ?? []).filter(({ from, to }) => to < date && daysBetween(from, to) >= 6 && daysBetween(to, date) <= 14).at(-1);
    return last ? [`${name}, el ${dayText(date)}, cae a ${daysBetween(last.to, date)} días de volver de ${last.name}. Pon alguna clase en esos días, o llevad ese día un ejercicio más corto.`] : [];
  });
  const resting = plan.weeks.filter(({ period, dates }) => period === "transitorio" && dates.length).length;
  // Who competes in men's and is already older than its level admits.
  const old = level.most && youngest > level.most ? levels.find(({ most }) => (most ?? 0) >= youngest) : undefined;
  return [
    ...(lost * 2 > reqs.length && sport !== "gr" ? [`Más de la mitad de ${level.name} no llega. Es mejor competir en un nivel más bajo, o dejar este para la temporada que viene.`] : []),
    ...(late.length ? [`No llegan a 3 sobre 4: ${someNames(late, LATE_MOST)}. ${what}${plan.input.controls.length ? "" : " Si alguno ya les sale, márcalo más abajo: el plan se rehace con él."}`] : []),
    ...(level.most && youngest > level.most
      ? [`En ${level.name} se compite hasta los ${level.most} años que se cumplen ese año, y el más pequeño tiene ${youngest}.${old ? ` Por edad les toca ${old.name}.` : ""}`]
      : []),
    ...(level.own && youngest < FIG_YOUNGEST[sport]
      ? [`La Federación Internacional recomienda no competir antes de los ${FIG_YOUNGEST[sport]} años, y ${sport === "gam" ? "el más pequeño" : "la más pequeña"} tiene ${youngest}.`]
      : []),
    ...(plan.hours > youngest
      ? [`Son ${hoursText(plan.hours)} horas a la semana y ${sport === "gam" ? "el más pequeño" : "la más pequeña"} tiene ${youngest} años. Los médicos de USA Gymnastics aconsejan no pasar de tantas horas como años.`]
      : []),
    ...rushed,
    ...(resting > REST_MOST ? [`Quedan ${resting} semanas después de competir, y lo normal es descansar de cuatro a seis. Acorta la temporada, o prepara la siguiente cuando acabe esta.`] : []),
  ];
}

/** Apparatus of the level, in a sentence: «los seis aparatos». */
export const allApps = (plan: Macro) => (sportOf(plan.input.level) === "gr" ? "del ejercicio" : `de los ${COUNTED[appsOf(plan.input.level).length]} aparatos`);
