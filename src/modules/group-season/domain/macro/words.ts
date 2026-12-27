import { dayText } from "../words-of-days";
import type { MacroSeason } from "./answers";
import type { Content, Macro, MicroType, Period, Phase } from "./macro";
import type { Work } from "./micro";
import type { App } from "./programme";

/** The words of the plan: the ones that a coach with a federation title uses. */
export const APP_WORDS: Record<App, string> = { VT: "Salto", UB: "Paralelas", BB: "Barra", FX: "Suelo" };
export const PERIOD_WORDS: Record<Period, string> = {
  general: "Preparatorio general",
  especial: "Preparatorio especial",
  competitivo: "Competitivo",
  transitorio: "Transición",
};
export const MICRO_WORDS: Record<MicroType, string> = { O: "Ordinario", CH: "Choque", A: "Aproximación", C: "Competitivo", R: "Recuperación" };
export const CONTENT_WORDS: Record<Content, string> = {
  elementos: "Elementos",
  enlaces: "Enlaces",
  medio: "½ ejercicios",
  completo: "Ejercicios completos",
  activo: "Descanso activo",
};
export const PHASE_WORDS: Record<Phase, string> = {
  aprendizaje: "Aprendizaje",
  perfeccionamiento: "Perfeccionamiento",
  consolidacion: "Consolidación",
  enlace: "Enlace del requisito",
  medio: "Parte del ½ ejercicio",
  completo: "Parte del ejercicio",
};

export const decimal = (value: number) => value.toFixed(2).replace(".", ",");
/** «10», «12,5». */
export const hoursText = (hours: number) => String(Math.round(hours * 100) / 100).replace(".", ",");
export const doseOf = (app: App, { sets, reps }: Work) => (app === "VT" ? `${sets} saltos` : `${sets} × ${reps}`);
export const routineText = ({ half, full }: { half: number; full: number }) =>
  [half ? `${half} × ½ ejercicio` : "", full ? `${full} × ejercicio completo` : ""].filter(Boolean).join(" y ");

/** «flic-flac atrás; Stalder»: only the first letter goes down, because some of them have a name in the middle. */
export const namesText = (names: readonly string[]) => names.map((name) => name.charAt(0).toLowerCase() + name.slice(1)).join("; ");
export const artText = (period: Period | undefined) =>
  `Preparación artística: danza, ${period === "general" ? "posiciones y desplazamientos" : "coreografía con música y presentación"}`;

/** What the level scores: getting on and off the beam is not a requirement of its own. */
export const judged = (plan: Macro) => plan.reqs.filter(({ code }) => code !== "Entrada" && code !== "Salida");

/** The answer to why she opened it. */
export function macroHeadline({ plan }: MacroSeason, today: string): string {
  const { level, meets } = plan.input;
  const day = meets.find(({ kind }) => kind === "principal")!.date;
  if (today > day) return `${level.name}: compitieron el ${dayText(day)}`;
  const reqs = judged(plan);
  if (reqs.some(({ open }) => open)) return `${level.name}: los requisitos los compones tú`;
  const ready = reqs.filter(({ late }) => !late).length;
  return ready === reqs.length ? `${level.name}, con sus ${ready} requisitos a tiempo` : `${level.name}: ${ready} de ${reqs.length} requisitos a tiempo`;
}

/** What she should know before trusting it. */
export function macroNotes({ plan }: MacroSeason): string[] {
  const { level, youngest } = plan.input;
  const late = plan.tracks.filter((track) => track.late).map(({ said }) => said);
  const reqs = judged(plan);
  const lost = reqs.filter((one) => one.late).length;
  return [
    ...(lost * 2 > reqs.length ? [`Más de la mitad de ${level.name} no llega. Es mejor competir en un nivel más bajo, o dejar este para la temporada que viene.`] : []),
    ...(late.length ? [`No llegan a 3 sobre 4: ${namesText(late)}. Sin ellos se pierde su requisito y, si se omiten, 1,00 de la nota final.`] : []),
    ...(plan.hours > youngest
      ? [`Son ${hoursText(plan.hours)} horas a la semana y la más pequeña tiene ${youngest} años. Los médicos de USA Gymnastics aconsejan no pasar de tantas horas como años.`]
      : []),
  ];
}
