import { EL, type Free } from "./elements";
import type { Step } from "./rules";

/** The first line that cannot begin where the one before ends, and why. */
export interface Broken {
  n: number;
  text: string;
}

const BACK_OFF = /^6\.(104|204|205|304|305)$/;
const FRONT_OFF = /^6\.(108|208)$/;
/** Hanging, in support, after a cast, in handstand. */
type Position = "start" | "hang" | "support" | "cast" | "handstand" | "end";

/** OURS. On bars every element begins where the one before ends: which bar, which position, and with regular or reverse grip. */
function onBars(steps: readonly Step[]): Broken | null {
  let bar: "" | "low" | "high" = "";
  let position = "start" as Position;
  /** any: after a cast she can change it. */
  let grip: "regular" | "reverse" | "any" = "regular";
  for (const [n, { id }] of steps.entries()) {
    const { cls, tags } = EL.UB[id]!;
    const no = (text: string): Broken => ({ n, text });
    const [giant, front] = [tags.has("gig-at"), tags.has("palmar")];
    const [up, down, off] = [tags.has("sube"), tags.has("baja"), cls === "salida"];

    if (position === "end") return no("Va después de la salida");
    // The kips, and the pullover for who does not have them.
    if (id === "1.101" || id === "1.104" || id === "x-subir") {
      if (position === "start") bar = id === "1.104" ? "high" : "low";
      else if (position !== "hang") return no(id === "x-subir" ? "Ya está en apoyo" : "Ya está en apoyo: el kippe sale de los vuelos");
      else if (id === "1.101" && bar === "high") return no("Ya está en la superior");
      else if (id === "1.104" && bar === "low") return no("Sigue en la inferior: falta el cambio de banda");
      position = "support";
      grip = "regular";
      continue;
    }
    if (position === "start") return no("Falta cómo sube a la banda");
    if (position === "hang" && !down) return no("Está en suspensión: antes falta el kippe");
    if ((giant || front || off || down || id === "p-molino") && bar !== "high") return no("Sigue en la inferior: falta el cambio de banda");
    if (up && bar !== "low") return no("Ya está en la superior");
    if (cls === "impulso") {
      if (position === "handstand") return no("Ya está en la vertical");
      position = tags.has("vert") ? "handstand" : "cast";
      grip = "any";
      continue;
    }
    if (id === "2.104") {
      if (position !== "support") return no("Sale del apoyo, sin impulso");
      continue;
    }
    if (position === "support" && !/^6\.10[12]$/.test(id)) return no("Falta el impulso antes");
    if ((giant || front || id === "2.206") && position !== "handstand") return no("Tiene que salir de la vertical");
    const needsReverse = front || FRONT_OFF.test(id);
    const needsRegular = giant || BACK_OFF.test(id) || (!front && !off && id !== "5.105");
    if (needsRegular && grip === "reverse") return no("Viene en presa palmar: falta el medio giro");
    if (needsReverse && grip === "regular") return no("Viene en presa dorsal: falta el medio giro");

    if (off) position = "end";
    else if (up) [bar, position] = ["high", "hang"];
    else if (down) [bar, position, grip] = ["low", id === "3.307" ? "handstand" : id === "5.202" ? "hang" : "cast", "any"];
    else if (giant) grip = id === "3.201t" ? "reverse" : "regular";
    else if (front) grip = id === "3.206t" ? "regular" : "reverse";
    else if (tags.has("vuelta-at")) position = "support";
    else [position, grip] = [tags.has("circv") ? "handstand" : "cast", "any"];
  }
  return position === "end" ? null : { n: steps.length - 1, text: "Falta la salida" };
}

/** OURS. On floor, which way she is going inside an acrobatic line. */
function onFloor(steps: readonly Step[]): Broken | null {
  let way: "" | "back" | "front" = "";
  for (const [n, { id }] of steps.entries()) {
    const { cls, kind, tags } = EL.FX[id]!;
    if (!n || !steps[n - 1]!.link) way = "";
    if (cls === "mortal atrás" && way !== "back") return { n, text: "Un mortal atrás sale de rondada, flic-flac o tempo" };
    if (tags.has("flic") && way === "front") return { n, text: "Viene hacia adelante: un flic-flac atrás no enlaza" };
    const forwards = cls === "enlace adelante" || cls === "mortal adelante" || tags.has("rondada");
    if (forwards && way === "back") return { n, text: "Viene hacia atrás: no enlaza con un elemento adelante" };
    // Half a turn more, and she lands facing the other way.
    const turned = id === "5.201" || id === "5.301";
    if (cls === "enlace atrás" || (cls === "mortal atrás" && !turned) || id === "4.201") way = "back";
    else way = kind === "acro" && cls !== "rueda" ? "front" : "";
  }
  return null;
}

/** OURS. On beam, only what is never seen: what comes out of a round-off, a flic-flac, a cartwheel or a roll. */
function onBeam(steps: readonly Step[]): Broken | null {
  let way: "" | "back" | "roll" | "wheel" = "";
  for (const [n, { id }] of steps.entries()) {
    const { cls, kind, tags } = EL.BB[id]!;
    const linked = n > 0 && Boolean(steps[n - 1]!.link);
    if (!linked) way = "";
    if (kind === "acro") {
      if (way === "back" && tags.has("ad")) return { n, text: "Viene hacia atrás: no enlaza con un elemento adelante" };
      if (way === "roll" && tags.has("vuelo")) return { n, text: "Después de un rol tiene que levantarse: no enlaza con un vuelo" };
      if (way === "wheel" && cls === "salida" && id !== "6.104") return { n, text: "De la rueda, solo el mortal atrás sin pirueta" };
      if (linked && way !== "back" && tags.has("mortal") && tags.has("at")) return { n, text: "Un mortal atrás enlazado sale de rondada o flic-flac" };
    }
    if (id === "5.208" || (kind === "acro" && tags.has("at") && tags.has("vuelo"))) way = "back";
    else way = tags.has("rol") ? "roll" : id === "4.107" ? "wheel" : "";
  }
  return null;
}

export const broken = (app: Free, steps: readonly Step[]): Broken | null => (app === "UB" ? onBars : app === "FX" ? onFloor : onBeam)(steps);
