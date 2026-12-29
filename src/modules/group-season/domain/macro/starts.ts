import type { App, Sport } from "./programme";

/**
 * OURS, and the screen says so: what a level written by the club begins with. It is general knowledge of the gym, for each two points of our scale, and
 * the programme of no federation: she compares it with hers and changes it. On each apparatus there is always something of each family that a
 * routine has: how to get on or up, what turns or swings, on beam and floor a leap and a turn, on the men's six something to hold, and how to get down.
 */
const START: Record<"gaf" | "gam", Partial<Record<App, readonly (readonly string[])[]>>> = {
  gaf: {
    VT: [["batida", "vt-caer"], ["vt-paloma"], ["gaf:VT:1.01"], ["gaf:VT:1.10"], ["gaf:VT:1.02"]],
    UB: [
      ["subir", "vuelta-apoyo", "imp-salida"],
      ["kippe", "imp-hor", "vuelta-apoyo", "poltron"],
      ["kippe-bs", "imp-45", "cambio-bi", "poltron-180"],
      ["imp-vert", "quinta", "gaf:UB:2.206", "gaf:UB:6.104"],
      ["imp-vert", "molino", "gaf:UB:4.205", "gaf:UB:2.206", "gaf:UB:6.104"],
    ],
    BB: [
      ["bb-entrar", "bb-ext", "bb-lanz", "bb-giro2", "bb-salto-fin"],
      ["bb-vert10", "gaf:BB:4.107", "gaf:BB:2.101", "bb-giro180", "bb-rondada"],
      ["gaf:BB:4.107", "gaf:BB:4.109", "gaf:BB:2.101", "gaf:BB:2.108", "gaf:BB:3.101", "gaf:BB:6.104"],
      ["gaf:BB:4.109", "gaf:BB:5.202", "gaf:BB:2.101", "gaf:BB:2.202", "gaf:BB:3.101", "gaf:BB:6.104"],
      ["gaf:BB:5.202", "gaf:BB:5.204", "gaf:BB:2.202", "gaf:BB:2.204", "gaf:BB:3.201", "gaf:BB:6.204"],
    ],
    FX: [
      ["f-vad", "fx-vatras", "fx-rueda", "gaf:FX:1.111", "fx-giro180"],
      ["fx-rondada", "fx-flic2p", "fx-arco", "gaf:FX:1.101", "fx-giro360"],
      ["fx-mortal", "fx-paloma1", "gaf:FX:1.101", "gaf:FX:1.107", "fx-giro360"],
      ["fx-mortal", "fx-flic-ad", "gaf:FX:1.205", "gaf:FX:1.107", "fx-giro540"],
      ["gaf:FX:5.201", "gaf:FX:4.202", "gaf:FX:1.205", "gaf:FX:1.207", "gaf:FX:2.202"],
    ],
  },
  gam: {
    FX: [
      ["f-vad", "mfx-vatras", "mfx-rueda", "f-pino", "mfx-angulo"],
      ["mfx-lanzada", "mfx-paso-pino", "mfx-flic", "mfx-mortal-ad", "mfx-balanza"],
      ["mfx-mortal-ad", "mfx-mortal-at", "mfx-pino2s", "mfx-molino", "mfx-balanza"],
      ["mfx-mortal-pl", "gam:FX:II.14", "mfx-pino2s", "mfx-molino"],
      ["mfx-pirueta", "gam:FX:II.14", "mfx-olimpico", "mfx-molino"],
    ],
    PH: [
      ["mph-1", "mph-2", "mph-alemana"],
      ["mph-6", "gam:PH:I.1", "mph-alemana"],
      ["mph-10", "gam:PH:I.1", "gam:PH:II.1", "mph-ruso2", "mph-alemana"],
      ["gam:PH:I.25", "gam:PH:II.1", "gam:PH:III.1", "mph-ruso4", "gam:PH:IV.1"],
      ["gam:PH:I.25", "gam:PH:II.1", "gam:PH:III.1", "gam:PH:III.37", "gam:PH:II.91", "gam:PH:IV.7"],
    ],
    SR: [
      ["msr-vela", "msr-vuelos2", "msr-apoyo", "msr-salida-ap"],
      ["msr-vuelos4", "msr-angulo5", "msr-disl-at", "msr-salida-ap"],
      ["msr-disl-at", "msr-disl-ad", "msr-subida", "msr-angulo5", "msr-mortal"],
      ["msr-disl-alta", "msr-subida", "msr-angulo5", "gam:SR:I.1", "msr-mortal-pl"],
      ["msr-disl-alta", "msr-libre", "gam:SR:I.31", "gam:SR:II.7", "msr-mortal-pl"],
    ],
    VT: [["batida", "vt-caer"], ["mvt-mortal-ag"], ["mvt-paloma"], ["gam:VT:202"], ["gam:VT:203"]],
    PB: [
      ["mpb-sentado", "mpb-balanceos", "mpb-angulo", "mpb-lateral"],
      ["mpb-45", "mpb-vertical", "mpb-angulo", "mpb-lateral"],
      ["mpb-pino", "mpb-kippe", "mpb-moy-br", "mpb-angulo", "mpb-mortal"],
      ["mpb-pino", "mpb-moy", "mpb-libre-br", "mpb-v", "mpb-mortal"],
      ["mpb-pino", "mpb-salon", "mpb-felga", "mpb-moy", "mpb-mortal-pl"],
    ],
    HB: [
      ["mhb-canaria", "mhb-vuelos", "mhb-vuelta", "mhb-salida-ap"],
      ["mhb-vuelta", "mhb-manos", "mhb-poltron", "mhb-salida-ap"],
      ["mhb-kippe", "mhb-quinta", "mhb-cambio", "mhb-molino", "mhb-mortal"],
      ["mhb-kippe", "mhb-molino", "mhb-libre", "mhb-cambio-molino", "mhb-mortal"],
      ["mhb-molino", "mhb-kippe-pino", "mhb-libre45", "mhb-cambio-molino", "mhb-mortal-pl"],
    ],
  },
};
/** Two points of the scale have the same list. */
export const bandOf = (stage: number) => Math.floor(stage / 2);
export const startOf = (sport: Exclude<Sport, "gr">, app: App, stage: number): readonly string[] => START[sport][app]?.[bandOf(stage)] ?? [];
