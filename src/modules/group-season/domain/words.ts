import { exerciseLabel } from "@/modules/class-builder/domain/build-class";

import type { SEASON_LEVELS, SeasonAnswers } from "./answers";
import { plus } from "./dates";
import { levelOf, MACRO_LEVELS, type MacroLevel } from "./macro/answers";
import { fullDay, monthOf } from "./words-of-days";
import { card, minutesOf, withSteps, type Place, type Season, type SeasonRequest, type SeasonWeek, type StageKind } from "./season";

export { dayNumber, dayText, fullDay, listed, monthOf, spanText, WEEKDAYS, weekdayOf } from "./words-of-days";

/** The season in the words of the gym: for the screen of the group and for the plan of each class. */
export const WHO_WORDS: Record<(typeof SEASON_LEVELS)[number], string> = {
  peques: "Peques",
  iniciacion: "Iniciación",
  ...(Object.fromEntries(MACRO_LEVELS.map((who) => [who, levelOf(who).name])) as Record<MacroLevel, string>),
};
/** The level as it is called: the one that the club writes, by its own name. */
export const whoText = (answers: SeasonAnswers) => ("own" in answers && answers.own?.name) || WHO_WORDS[answers.who];
export const PLACE_WORDS: Record<Place, string> = { salto: "Salto", paralelas: "Paralelas", barra: "Barra", suelo: "Suelo" };
export const STAGE_WORDS: Record<StageKind, string> = {
  jugar: "Jugar",
  aprender: "Aprender",
  mostrar: "El día",
};
export const LOAD_WORDS = ["Sin clase", "Suave", "Normal", "Fuerte"] as const;
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const nameOf = (id: string) => exerciseLabel(card(id));

const months = ({ from, to }: { from: string; to: string }, joined: "en" | "") =>
  monthOf(from) === monthOf(to) ? `${joined ? "en " : ""}${monthOf(to)}` : `de ${monthOf(from)} a ${monthOf(to)}`;

/** When something is worked on, new or going on. Repeating it does not count. */
export function monthsOf(season: Season, id: string): string | null {
  const of = season.blocks.filter(({ goals }) => goals.some((goal) => goal.id === id && goal.kind !== "repaso"));
  return of.length ? months({ from: of[0]!.from, to: plus(of.at(-1)!.to, -6) }, "") : null;
}

/** The answer to why she opened it. */
export function headline(request: SeasonRequest, season: Season): string {
  if (request.who === "peques") return "Un movimiento cada semana, y a jugar";
  const [wish] = request.wish;
  if (!wish) {
    const fresh = new Set(season.blocks.flatMap(({ goals }) => goals.filter(({ kind }) => kind === "nuevo").map(({ id }) => id)));
    return fresh.size === 1 ? `Una cosa nueva hasta ${monthOf(request.to)}` : `${fresh.size} cosas nuevas hasta ${monthOf(request.to)}`;
  }
  const of = season.blocks.filter(({ goals }) => goals.some(({ id, kind }) => id === wish && kind !== "repaso"));
  if (withSteps(request.known).has(wish)) return `${nameOf(wish)} ya sale: a por más`;
  if (season.later.some(({ id }) => id === wish) || !of.length) return `${nameOf(wish)} no llega este curso`;
  return `${nameOf(wish)}: ${months({ from: of[0]!.from, to: plus(of.at(-1)!.to, -6) }, "en")}`;
}

/** What she should know before trusting it. */
export function seasonNotes(request: SeasonRequest, season: Season): string[] {
  const notes: string[] = [];
  if (season.later.length) notes.push("A lo que no llega le faltan pasos antes. El curso que viene se sigue desde donde lo dejéis.");
  if (season.warnings.includes("horas")) {
    notes.push(`Son ${String(season.hours).replace(".", ",")} horas a la semana y la más pequeña tiene ${request.youngest} años. Los médicos de USA Gymnastics aconsejan no pasar de tantas horas como años.`);
  }
  return notes;
}

/** One week: what it is and what to do in it. */
export function weekWords(week: SeasonWeek, request: SeasonRequest, season: Season): { title: string; text: string } {
  const next = season.weeks.find(({ n, classes }) => n > week.n && classes.length);
  if (week.off) return { title: week.off, text: next ? `Sin clase. Vuelven el ${fullDay(next.classes[0]!.date)}.` : "Sin clase." };
  if (week.over) return { title: "Esta semana ya pasó", text: "El año se rehízo después, con lo que ya salía entonces." };
  if (week.play === "ensenar") return { title: "Que lo vean las familias", text: "Enseñan lo que eligieron la semana pasada. Sin notas y sin puestos." };
  if (week.play === "repetir") {
    return { title: "Hoy eligen ellas", text: "Pregúntales qué les ha gustado más. Solo una cosa te necesita al lado; lo demás lo hacen solas. Será lo que enseñen la semana que viene." };
  }
  if (week.play === "volver") return { title: "Volver jugando", text: "Nada nuevo después de las vacaciones: lo último que hacían." };
  if (week.play) {
    const [id, old] = week.classes[0]!.goals;
    return { title: nameOf(id!), text: `${old ? `Y vuelve ${lower(nameOf(old))}, de la semana pasada. ` : ""}Mételo en un cuento: la selva, el circo, los piratas.` };
  }
  if (week.main) {
    return { title: `Clase abierta el ${fullDay(request.main!)}`, text: "Cada una enseña lo que ya le sale. Esto es solo una idea: elige tú." };
  }
  if (week.first) return { title: "Mirar qué sale", text: "Nada nuevo todavía. Repasa lo que hacían y marca en «Cambiar los datos» lo que sale: el año se reparte otra vez solo." };
  if (week.back) return { title: "Volver poco a poco", text: "Nada nuevo: lo que ya les salía, y menos veces." };
  if (week.rehearsal) return { title: "Ensayar la clase abierta", text: "Un pase entero de lo que van a enseñar, con alguien mirando. Marca abajo lo que sale ya." };
  if (week.short) return { title: "Semana corta", text: "Pocos días: repasar y ya está." };
  if (week.load === 1) return { title: "Semana suave", text: `Lo mismo en ${minutesOf(request.minutes, 1)} minutos, y el resto para jugar. Mira qué sale ya y márcalo abajo.` };
  return week.load === 3
    ? { title: "Semana fuerte", text: "Las mismas cosas, más veces. Lo nuevo, al principio de la clase, cuando están frescas." }
    : { title: "Empezar con lo nuevo", text: "Pocas veces y bien. Que entiendan cada cosa antes de repetirla." };
}
