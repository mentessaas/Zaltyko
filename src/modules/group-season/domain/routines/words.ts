import { specOf, type App, type Level } from "../macro/programme";
import { decimal } from "../macro/words";
import { listed } from "../words";
import { EL, risky, type Cls, type El, type Free } from "./elements";
import { broken } from "./follow";
import { isFree, type Step } from "./rules";
import { LINES_MOST, shortExercise, type Score } from "./score";
import type { Change } from "./today";

export const CLASS_WORDS: Record<Cls, string> = {
  entrada: "Entradas",
  salto: "Danza: saltos",
  giro: "Danza: giros",
  acro: "Acrobacia",
  salida: "Salidas",
  barra: "En la banda",
  cambio: "Cambios de banda",
  impulso: "Impulsos",
  "enlace atrás": "Acrobacia: rondada y flic-flac",
  "enlace adelante": "Acrobacia: paloma y flic-flac adelante",
  "mortal atrás": "Mortales atrás",
  "mortal adelante": "Mortales adelante",
  rueda: "Rueda",
};
export const MARK_WORDS = ["0, no lo hace", "1, con mucha ayuda", "2, le falta", "3, lista", "4, segura"] as const;

/** With its sign, as it is said of a score. */
export const signed = (points: number) => `${points < 0 ? "−" : points > 0 ? "+" : ""}${decimal(Math.abs(points))}`;
/** A name in the middle of a sentence. */
export const lowered = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const elementText = ({ name, value, fig }: Pick<El, "name" | "value" | "fig">) => `${name}${value ? `, ${value}` : ", sin valor"}${fig ? ` (${fig})` : ""}`;

/** What is said of a level before its routine. */
export function aboutLevel(level: Level, app: App): string[] {
  const { gear, vd } = specOf(level, app);
  const timed = app === "BB" || app === "FX";
  // In the free levels the eight elements are said once for all, and not as one more thing of the equipment.
  const things = gear.filter((one) => !/^8 elementos/.test(one));
  return [
    ...things,
    ...(vd ? [`Valor máximo ${vd}`] : []),
    ...(timed && level.time ? [`Máximo ${level.time}; lo que pase de ${isFree(level.id) ? "1:25" : "1:10"} no cuenta`] : []),
    ...(isFree(level.id) && app !== "VT" ? ["Cuentan 8 elementos"] : []),
  ];
}

export interface Check {
  /** bien, or something to look at, or something that takes points. */
  how: "bien" | "ojo" | "mal";
  text: string;
}
const ok = (text: string): Check => ({ how: "bien", text });
const eye = (text: string): Check => ({ how: "ojo", text });
const bad = (text: string): Check => ({ how: "mal", text });
/** COP 12.5 and 13.5: what is not seen in the list of the elements. */
const NOT_SEEN: Record<Free, readonly Check[]> = {
  UB: [eye("Un impulso o un vuelo de más, sin elemento, son −0,50 de ejecución.")],
  BB: [eye("Que haya movimiento lateral y algo con el cuerpo pegado a la barra: −0,10 cada uno si faltan.")],
  FX: [eye("Que haya un movimiento pegado al suelo y variedad en las esquinas: −0,10 cada uno si faltan.")],
};

/** Before competing with it. `line`: the number that each line has on the screen. */
export function checksOf(level: string, app: Free, steps: readonly Step[], one: Score, line: (n: number) => number): Check[] {
  const els = steps.map(({ id }) => EL[app][id]!);
  const checks: Check[] = [];
  const stop = broken(app, steps);
  if (stop) checks.push(bad(`Línea ${line(stop.n)}: ${lowered(stop.text)}.`));

  const spare = one.performed - 6;
  const elements = `${one.performed} ${one.performed === 1 ? "elemento" : "elementos"} con valor`;
  if (spare > 0) checks.push(ok(`${elements}. El mínimo son 6: con ${spare} menos aún no es ejercicio corto.`));
  else if (!spare) checks.push(eye(`${elements}, el mínimo justo. Si se salta uno, ejercicio corto: −4,00.`));
  else checks.push(bad(`${elements}: ejercicio corto, ${signed(-shortExercise(one.performed))}.`));

  if (app !== "UB") {
    const enough = one.acro >= 3 && one.dance >= 3;
    checks.push({ how: enough ? "bien" : "mal", text: `Cuentan ${one.acro} de acrobacia y ${one.dance} de danza. Hacen falta 3 y 3, y 2 a elegir.` });
  }
  if (app !== "FX") {
    const off = els.findIndex(({ cls }) => cls === "salida");
    if (off < 0) checks.push(bad("Sin salida: −0,50 y cuentan 7 elementos."));
    else if (off < steps.length - 1 && app === "BB") checks.push(bad(`La salida está en la línea ${line(off)}: tiene que ser la última.`));
  }
  if (app === "UB") {
    const jump = steps.findIndex(({ id }) => id.startsWith("c-"));
    // RFEG 10 and 11 let her jump from one bar to the other; from Base 8 the Code takes 0.50 for it (COP 11.5).
    if (jump >= 0 && !["B6", "B7"].includes(level)) checks.push(eye(`Línea ${line(jump)}: saltar de la inferior a la superior son −0,50 de ejecución en este nivel.`));
  }
  // With what they do today there may be none left.
  const [first] = els;
  if (app === "BB" && first) {
    if (first.cls !== "entrada") checks.push(bad("La primera línea tiene que ser la entrada."));
    else if (!first.value) checks.push(eye("Entrada sin valor: −0,10."));
  }
  if (app === "FX") {
    if (!one.acroLines) checks.push(bad("Ninguna línea acrobática con mortal: no suma nada de acrobacia."));
    if (one.strict !== null) {
      checks.push(eye(`Solo una línea acrobática con mortal. Si aplican la norma FIG no hay salida: nota D ${decimal(one.strict)}, y −0,50 de la nota final. Con una segunda línea con mortal se evita.`));
    }
    if (one.acroLines > LINES_MOST) checks.push(bad(`Más de ${LINES_MOST} líneas acrobáticas: lo que pasa de la cuarta no suma.`));
    const late = one.dismount === null ? [] : els.flatMap(({ kind, value }, n) => (kind === "acro" && value && n > one.dismount! ? [String(line(n))] : []));
    if (late.length) checks.push(bad(`${late.length === 1 ? `La línea ${late[0]} va` : `Las líneas ${listed(late)} van`} después de la última con mortal: no ${late.length === 1 ? "suma" : "suman"}.`));
    if (first?.kind === "acro") checks.push(eye("Empieza con acrobacia: −0,10 si no hay coreografía antes."));
    if (els.at(-1)?.kind === "acro") checks.push(eye("Termina con acrobacia: deja coreografía para el final, o −0,10."));
  }
  return [...checks, ...NOT_SEEN[app]];
}
/** The same for a compulsory one: what its page says, and what is not seen in the list. */
export const checksOfGiven = (level: Level, app: Free): Check[] => [
  ...(specOf(level, app).notes ?? []).filter((note) => !/^Lo que pase/.test(note)).map((note) => eye(`${note}.`)),
  ...(app === "UB" ? [eye("Puede usar el trampolín para subir en cualquier momento.")] : [eye("Ningún requisito cerca del final: pasado el tiempo no cuenta."), ...NOT_SEEN[app]]),
];

const SERIES = "¿La serie de danza y el salto libre van los tres seguidos? Aquí, sí.";
const PASSAGE = "¿El salto libre va dentro del pasaje de danza? Aquí, sí: los tres seguidos.";
const TRIED = "¿Un elemento que intenta y no le reconocen cuenta para los 6 del ejercicio corto? Aquí, sí.";
const JUMPS = "¿Valen el salto agrupado y el salto en extensión como salto libre? El programa los admite en Base 3 y 4 y luego no los nombra. Aquí, no.";
/** What neither the RFEG nor the FIG says, and how it is counted here: they are for the federation, not for us to settle. */
const QUESTIONS: Record<string, Partial<Record<Free, readonly string[]>>> = {
  B6: {
    UB: ["¿El impulso a 45° y pisar la inferior, que solo valen A en el programa, cuentan para los 6 del ejercicio corto? Aquí, sí.", TRIED],
    BB: ["¿La rondada de la salida gana la bonificación del acrobático con vuelo? Aquí, sí.", SERIES, JUMPS, "¿Valen los roles y las verticales como acrobáticos de R3? Aquí, no, como en el Código."],
    FX: [
      "El nivel pide una sola línea con mortal, y el Código no reconoce salida con menos de dos. ¿Se aplica? Aquí damos la nota D sin aplicarlo.",
      "¿La paloma a dos piernas y el flic-flac adelante cuentan como dos? Tienen el mismo número, 3.105. Aquí, sí, porque una sale de un pie y el otro de los dos.",
      PASSAGE,
    ],
  },
  B7: {
    UB: [
      "¿La vuelta de molino es el molino que no llega a la vertical? Así la leemos, porque la página 19 la pone en la superior y seguida del poltrón.",
      "¿Pisar la inferior y saltar a la superior vale A? En Base 6 lo dice; en Base 7, no. Aquí cumple el requisito y no suma valor.",
      TRIED,
    ],
    BB: [SERIES, JUMPS, "¿Qué tijeras valen para R4? Aquí solo están los roles de la lista del Código, 12.3."],
    FX: [PASSAGE],
  },
  B8: {
    UB: ["¿La vuelta de plantas y salto vale como cambio de banda del Código? Aquí, no: en Base 7 el programa los separa.", TRIED],
    BB: [SERIES, JUMPS, "¿La serie de R2 puede llevar un rol o una vertical? Aquí, no, como en el Código."],
    FX: [PASSAGE],
  },
  B9: {
    UB: ["¿El molino con medio giro gana la bonificación de 180° por la vertical? Aquí, sí.", TRIED],
    BB: [SERIES],
    FX: [PASSAGE, "¿La línea atrás y la línea adelante pueden ser la misma? Aquí, no: son dos."],
  },
  B10: {
    UB: ["El requisito FIG de vuelo en la misma banda no sale en la lista, porque el nivel lo prohíbe. ¿Es así?", TRIED],
    FX: ["El requisito FIG del doble mortal no sale en la lista, porque el nivel lo prohíbe. ¿Es así?"],
  },
};
export const questionsOf = (level: string, app: Free): readonly string[] => QUESTIONS[level]?.[app] ?? [];

/** What to do with a line that is not ready. The name of what it was goes before. */
export function changeText(app: Free, { n, id, how, asked }: Change, was: string): string {
  const el = id ? EL[app][id]! : null;
  const other = el ? `${lowered(el.name)}${el.value ? `, ${el.value}` : ""}` : "";
  if (how === "cambia") return `deja su sitio a ${other}`;
  if (how === "vale") return `el requisito también se cumple con ${other}`;
  if (how === "intenta") return `que lo intente. Si no sale, no suma${asked ? "; si lo omite, −1,00 más" : ""}`;
  if (how === "enlace") return `línea ${n + 1}, sale también para que lo demás enlace`;
  return risky(EL[app][was]!) ? "fuera mientras no lo haga sola" : "se queda fuera";
}
