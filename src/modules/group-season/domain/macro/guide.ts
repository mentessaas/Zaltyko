/**
 * What each part of the macrocycle is for, in the words of the gym. SOURCED: the periods, the mesocycles and the kinds of week, Cano and Moreira
 * (2014) and Pochini's thesis on women's artistic; in rhythmic, Laffranchi (2005); the tactical, psychological and theoretical preparation,
 * Laffranchi too; the prevention, Gymnastics BC (2020) and the FIG manuals. In our words, never theirs.
 */
import type { MicroType, Period } from "./macro";
import type { Sport } from "./programme";

const MESO_AIMS: Record<string, string> = {
  Introductorio: "Volver a entrenar y asegurar las bases",
  "Básico desarrollador": "Sube la carga y empieza lo nuevo",
  "Básico estabilizador": "La carga deja de subir: lo nuevo se afianza y se enlaza",
  "Preparatorio de control": "El puente a la competición: ejercicios completos, ensayar y corregir",
  Precompetitivo: "Como en la competición: se quitan fallos y no se añade nada",
  Competitivo: "Llegar en el mejor momento: calidad y descanso",
  Recuperación: "Descansar el cuerpo y la cabeza, sin parar del todo",
};
const MICRO_AIMS: Record<MicroType, string> = {
  O: "carga normal y seguida, la mejor para aprender",
  CH: "la semana más fuerte, y después se recupera",
  A: "se entrena en el orden de la competición, con menos volumen",
  C: "muy poco volumen y mucha calidad",
  R: "baja la carga para asimilar lo que se ha hecho",
};
export const mesoAim = (name: string, sport: Sport) => (sport === "gr" && name === "Introductorio" ? "Volver a entrenar, asegurar las bases y montar el ejercicio nuevo" : MESO_AIMS[name] ?? "");
export const microAim = (micro: MicroType) => MICRO_AIMS[micro];

type Lines = ReadonlyArray<readonly [name: string, text: string]>;
const line = (name: string, text: string | Partial<Record<Sport, string>>, sport: Sport): Lines => {
  const said = typeof text === "string" ? text : text[sport];
  return said ? [[name, said]] : [];
};
const next = "cada uno cuando el de antes tiene un 3";
/** What is prepared in each period, besides the elements: every one in one line. */
export function preparations(period: Period, sport: Sport): Lines {
  const say = (name: string, text: string | Partial<Record<Sport, string>>) => line(name, text, sport);
  return {
    general: [
      ...say("Física", "Es cuando más general se trabaja: fuerza de todo el cuerpo y flexibilidad."),
      ...say("Técnica", { gaf: `Elementos nuevos, ${next}, y pulir los que ya hacen.`, gam: `Elementos nuevos, ${next}, y pulir los que ya hacen.`, gr: "Dificultades nuevas y técnica de aparato con las dos manos, cada una cuando la de antes tiene un 3." }),
      ...say("Artística", { gaf: "Posiciones, desplazamientos y danza.", gr: "Barra y centro. Y el montaje, que empieza por la música." }),
      ...say("Táctica", "Elegir con qué se compite: lo que dominan, o dominarán a tiempo."),
      ...say("Psicológica", "Metas pequeñas y que disfruten."),
      ...say("Teórica", "Para qué sirve cada ejercicio y qué pide su nivel."),
      ...say("Prevención", "Aprender a caer. Muñecas, hombros y tobillos, todos los días."),
    ],
    especial: [
      ...say("Física", "La fuerza se parece cada vez más a los elementos, y sube la potencia."),
      ...say("Técnica", { gaf: "Enlaces y medios ejercicios. Lo que no llega, se cambia.", gam: "Enlaces y medios ejercicios. Lo que no llega, se cambia.", gr: "Mitades con la música. Lo que no sale limpio, se cambia." }),
      ...say("Artística", { gaf: "La coreografía, con su música.", gr: "La expresión, dentro del ejercicio." }),
      ...say("Táctica", "Cerrar el ejercicio y probarlo en una competición pequeña."),
      ...say("Psicológica", "Valor con lo nuevo: pasos pequeños y ayuda. Los primeros ensayos con público."),
      ...say("Teórica", "Qué se descuenta en cada elemento."),
      ...say("Prevención", { gaf: "Contar las recepciones, y una semana suave de cada cuatro.", gam: "Contar las recepciones y repartir caer, apoyar y colgarse.", gr: "Una semana suave de cada cuatro. Los dos lados del cuerpo, también el que no se compite." }),
    ],
    competitivo: [
      ...say("Física", "Menos series, con la misma dificultad. El día de antes, nada."),
      ...say("Técnica", "Ejercicios completos y limpios. Nada nuevo."),
      ...say("Artística", { gaf: "Presentación, delante de alguien que puntúe.", gr: "Expresión, delante de alguien que puntúe." }),
      ...say("Táctica", "El orden del día, el calentamiento y qué hacer si algo falla."),
      ...say("Psicológica", "La misma rutina antes de salir. Repetir lo que da confianza."),
      ...say("Teórica", "Repasar las penalizaciones que más se llevan."),
      ...say("Prevención", "Dormir, descansar y decir si algo duele."),
    ],
    transitorio: [
      ...say("Física", "Otros deportes, nadar, jugar. De cuatro a seis semanas."),
      ...say("Técnica", "Bases y juegos, sin exigir."),
      ...say("Artística", { gaf: "Bailar por gusto.", gr: "Bailar por gusto, y probar el aparato del curso que viene." }),
      ...say("Táctica", "Mirar qué ha ido bien y elegir el nivel siguiente."),
      ...say("Psicológica", "Descansar la cabeza."),
      ...say("Prevención", "Curar lo que duela, con su médico."),
    ],
  }[period];
}

/** The physical tests of the FIG (Age Group programme, 2021), from 1 to 10 points each. Names in our words. */
export const TESTS: Record<Sport, { flexibility: readonly string[]; strength: readonly string[]; pages: string; href: string }> = {
  gaf: {
    flexibility: ["Spagat a los dos lados", "Spagat frontal", "Pierna arriba delante, a los dos lados", "Pierna arriba al lado, a los dos lados", "Puente, 5 s", "Flexión de tronco de pie", "Flexión de tronco sentada, piernas abiertas", "Hombros atrás"],
    strength: ["Salto de longitud sin carrera", "Carrera de 20 m", "Meter y sacar las piernas entre los brazos, en barra, 60 s", "Elevaciones de piernas en suspensión", "Abdominales, 60 s", "Trepa de cuerda, 5 m", "Fondos, 20 s", "Pino mantenido en barra baja", "Subida a pino con fuerza desde ángulo", "Impulsos a la vertical en paralelas"],
    pages: "páginas 87 a 91",
    href: "https://www.gymnastics.sport/site/pages/education/agegroup-wag-manual-e.pdf#page=87",
  },
  gam: {
    flexibility: ["Spagat a los dos lados", "Spagat frontal", "Pierna arriba delante, a los dos lados", "Pierna arriba al lado, a los dos lados", "Puente, 5 s", "Flexión de tronco de pie", "Flexión de tronco sentado, piernas abiertas", "Hombros atrás"],
    strength: ["Salto de longitud sin carrera", "Trepa de cuerda, 5 m", "Carrera de 20 m", "Molinos seguidos", "Pino mantenido en anillas", "Elevaciones de piernas en suspensión", "V o manna en paralelas", "Plancha en paralelas", "Subida a pino con fuerza en paralelas", "Subida a fuerza y pino en anillas", "Fondos y flexiones en pino en paralelas"],
    pages: "páginas 85 a 89",
    href: "https://www.gymnastics.sport/site/pages/education/agegroup-mag-manual-e.pdf#page=85",
  },
  gr: {
    flexibility: ["Spagat a los dos lados", "Spagat frontal", "Pierna arriba delante, a los dos lados", "Pierna arriba al lado, a los dos lados", "Puente, 5 s", "Paloma lenta adelante, a los dos lados", "Paloma lenta atrás, a los dos lados", "Flexión de tronco de pie", "Hombros atrás, tumbada boca abajo"],
    strength: ["Equilibrio en relevé", "Salto de longitud sin carrera", "Carrera de 20 m", "Abdominales, 60 s", "Subir a pino y mantenerlo", "Espalda: tronco arriba, 5 s", "Comba, 30 s"],
    pages: "páginas 40 a 44",
    href: "https://www.gymnastics.sport/site/pages/education/agegroup-rg-manual-e.pdf#page=40",
  },
};
/** The years in which the FIG asks for more care: they grow fast. */
export const GROWING: Record<Sport, { from: number; to: number; text: string }> = {
  gaf: { from: 11, to: 15, text: "La FIG pide más descanso, menos golpes fuertes, suelo blando para caer y ningún giro a medias" },
  gam: { from: 11, to: 15, text: "La FIG pide más descanso, menos golpes fuertes, suelo blando para caer y ningún giro a medias" },
  gr: { from: 11, to: 14, text: "La FIG pide más descanso, menos saltos y relevés, trabajar los dos lados y no caer con la espalda arqueada" },
};
