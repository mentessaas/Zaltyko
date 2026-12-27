import { exerciseLabel } from "@/modules/class-builder/domain/build-class";

import { MATS } from "./levels";
import { ASKED, card, minutesOf, plus, weekday, withSteps, type Place, type Season, type SeasonRequest, type SeasonWeek, type StageKind, type Who } from "./season";

/** The season in the words of the gym: for the screen of the group and for the plan of each class. */
export const WHO_WORDS: Record<Who, string> = { peques: "Peques", iniciacion: "Iniciación", base1: "Base 1", base2: "Base 2", base3: "Base 3" };
export const PLACE_WORDS: Record<Place, string> = { salto: "Salto", paralelas: "Paralelas", barra: "Barra", suelo: "Suelo" };
export const STAGE_WORDS: Record<StageKind, string> = {
  jugar: "Jugar",
  aprender: "Aprender",
  partes: "Unir",
  entero: "Entero",
  competir: "El día",
  descanso: "Descanso",
  seguir: "Lo siguiente",
};
export const LOAD_WORDS = ["Sin clase", "Suave", "Normal", "Fuerte"] as const;
export const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const listed = (all: readonly string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(all);
export const nameOf = (id: string) => exerciseLabel(card(id));

export const dayNumber = (date: string) => Number(date.slice(8));
export const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1]!;
export const dayText = (date: string) => `${dayNumber(date)} de ${monthOf(date)}`;
export const weekdayOf = (date: string) => WEEKDAYS[weekday(date) - 1]!;
export const fullDay = (date: string) => `${weekdayOf(date)} ${dayText(date)}`;
export const spanText = (from: string, to: string) =>
  monthOf(from) === monthOf(to) ? `Del ${dayNumber(from)} al ${dayText(to)}` : `Del ${dayText(from)} al ${dayText(to)}`;
const months = ({ from, to }: { from: string; to: string }, joined: "en" | "") =>
  monthOf(from) === monthOf(to) ? `${joined ? "en " : ""}${monthOf(to)}` : `de ${monthOf(from)} a ${monthOf(to)}`;

export const competes = (who: Who) => Boolean(ASKED[who]);

/** When something is worked on, new or going on. Repeating it does not count. */
export function monthsOf(season: Season, id: string): string | null {
  const of = season.blocks.filter(({ goals }) => goals.some((goal) => goal.id === id && goal.kind !== "repaso"));
  return of.length ? months({ from: of[0]!.from, to: plus(of.at(-1)!.to, -6) }, "") : null;
}

/** The answer to why she opened it. */
export function headline(request: SeasonRequest, season: Season): string {
  if (request.who === "peques") return "Un movimiento cada semana, y a jugar";
  if (!competes(request.who)) {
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
  if (!request.main || !season.weeks.some(({ main }) => main)) return "¿Qué día compiten?";
  const day = dayText(request.main);
  if (season.weeks.some(({ main, over }) => main && over)) return `Ya han competido, el ${day}`;
  if (season.warnings.includes("nivel")) return `${WHO_WORDS[request.who]} no llega para el ${day}`;
  const late = season.later.length + season.ownLater.length;
  if (late) return late === 1 ? `Todo menos una cosa antes del ${day}` : `No llegan ${late} cosas para el ${day}`;
  return `Hay tiempo de trabajarlo todo antes del ${day}`;
}

/** What she should know before trusting it. */
export function seasonNotes(request: SeasonRequest, season: Season): string[] {
  const notes: string[] = [];
  const need = competes(request.who);
  if (season.warnings.includes("nivel")) {
    notes.push(`Más de la mitad de ${WHO_WORDS[request.who]} no llega. Es mejor competir en un nivel más bajo, o empezar por él y dejar este para la temporada que viene.`);
  } else if (need && season.later.length + season.ownLater.length) {
    notes.push("Lo que no llega no se fuerza: se compite sin ello, que resta un punto por elemento, o se deja para la temporada que viene.");
  } else if (season.later.length) notes.push("A lo que no llega le faltan pasos antes. El curso que viene se sigue desde donde lo dejéis.");
  if (season.waits.length) {
    const days = request.days.length === 1 ? "un día" : `${request.days.length} días`;
    notes.push(`Son muchas cosas para ${days} a la semana: ${listed(season.waits.slice(0, 3).map((id) => lower(nameOf(id))))} ${season.waits.length > 1 ? "esperan" : "espera"} más de dos meses su turno. Si puedes, dales un rato al calentar.`);
  }
  if (season.warnings.includes("horas")) {
    notes.push(`Son ${String(season.hours).replace(".", ",")} horas a la semana y la más pequeña tiene ${request.youngest} años. Los médicos de USA Gymnastics aconsejan no pasar de tantas horas como años.`);
  }
  if (season.warnings.includes("pocas")) {
    notes.push(`${season.before === 1 ? "Queda una semana" : `Quedan ${season.before} semanas`} con clase: no da tiempo a aprender nada nuevo. Se compite con lo que ya sale.`);
  }
  if (season.warnings.includes("ensayo")) notes.push("El ensayo cae antes de tener el ejercicio entero. Mejor buscar uno más tarde, o llevar solo partes.");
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
    return competes(request.who)
      ? { title: `Compiten el ${fullDay(request.main!)}`, text: "Menos veces, sin quitar lo difícil, y nada nuevo. El último día, los cuatro aparatos una vez y a casa." }
      : { title: `Clase abierta el ${fullDay(request.main!)}`, text: "Cada una enseña lo que ya le sale. Esto es solo una idea: elige tú." };
  }
  if (week.trial) {
    return {
      title: `Ensayo el ${fullDay(week.trial)}`,
      text: week.stage === "entero" ? "Una competición pequeña para probar. Lo que falle aquí se arregla en las semanas que quedan." : "El ejercicio aún no está entero: que enseñen partes.",
    };
  }
  if (week.decide) return { title: "Decidir quién compite", text: "Desde hoy, ejercicios enteros. Si a alguna no le sale algo ella sola, compite sin ello, que resta un punto, o espera a la siguiente." };
  if (week.first) return { title: "Mirar qué sale", text: "Nada nuevo todavía. Repasa lo que hacían y marca en «Cambiar los datos» lo que sale: el año se reparte otra vez solo." };
  if (week.back) return { title: "Volver poco a poco", text: "Nada nuevo: lo que ya les salía, y menos veces." };
  if (week.height) return { title: "A la altura de competir", text: `Quien ya lo hace sola en bajo, sube: barra a 1 metro y colchonetas de salto a ${MATS[request.who]} cm, contigo al lado. Las demás, un poco más abajo.` };
  if (week.stage === "entero") {
    return week.rehearsal
      ? { title: "Un día como el de verdad", text: "La última clase, con saludo, turno y gente mirando, en los cuatro aparatos." }
      : { title: "El ejercicio entero", text: "Los cuatro aparatos, enteros, al menos una vez esta semana. Lo demás, para limpiar lo que falla." };
  }
  if (week.stage === "partes") {
    return week.load === 1
      ? { title: "Unir, semana suave", text: "Lo mismo, en menos rato. El resto de la clase, jugar." }
      : { title: "Unir elementos", text: "Dos elementos seguidos, sin parar. Cuando sale, medio ejercicio: de 2 a 4 veces en la semana." };
  }
  if (week.stage === "descanso") return { title: "Descansar y jugar", text: "Nada previsto. Buen momento para hablar con ellas de cómo ha ido el año." };
  if (week.rehearsal) return { title: "Ensayar la clase abierta", text: "Un pase entero de lo que van a enseñar, con alguien mirando. Marca abajo lo que sale ya." };
  if (week.short) return { title: "Semana corta", text: "Pocos días: repasar y ya está." };
  if (week.load === 1) return { title: "Semana suave", text: `Lo mismo en ${minutesOf(request.minutes, 1)} minutos, y el resto para jugar. Mira qué sale ya y márcalo abajo.` };
  return week.load === 3
    ? { title: "Semana fuerte", text: "Las mismas cosas, más veces. Lo nuevo, al principio de la clase, cuando están frescas." }
    : { title: "Empezar con lo nuevo", text: "Pocas veces y bien. Que entiendan cada cosa antes de repetirla." };
}
