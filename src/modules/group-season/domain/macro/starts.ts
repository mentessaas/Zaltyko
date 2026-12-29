import type { App, Sport } from "./programme";

/**
 * OURS, and the screen says so: what a level written by the club begins with, one list for each of the ten points of our scale. The programme of no
 * federation: she compares it with hers and changes it. It is made with what the International Federation asks of each class of its age group programme
 * (`fig-classes.ts`) and in the order in which it says that things are learnt (its skill acquisition profiles: women's pages 124 to 127, men's
 * pages 118 to 123, rhythmic pages 80 to 82); nothing comes from the levels of anybody who does not let them be copied. On each apparatus there is always something of each
 * family that a routine has: how to get on or up, what turns or swings, on beam and floor a leap and a turn, on the men's six something to hold,
 * and how to get down. What turns over in the air is on the floor or on the trampoline one step before it is a dismount.
 */
const START: Record<Sport, Partial<Record<App, readonly (readonly string[])[]>>> = {
  gaf: {
    VT: [["batida", "vt-pino"], ["vt-caer"], ["paloma-esp"], ["vt-paloma"], ["gaf:VT:1.01"], ["gaf:VT:1.01", "vt-medio"], ["gaf:VT:1.01", "gaf:VT:1.21"], ["gaf:VT:1.22"], ["gaf:VT:1.22", "gaf:VT:3.10"], ["gaf:VT:3.10"]],
    UB: [
      ["subir", "vuelo2", "imp-salida"],
      ["subir", "escuadra", "imp-hor", "vuelta-apoyo", "vuelo3", "imp-salida"],
      ["ub-seguido4", "imp-hor", "vuelta-apoyo", "poltron"],
      ["kippe", "imp-hor", "vuelta-apoyo", "poltron"],
      ["kippe", "ub-vuelo-bs", "cambio-bi", "kippe-bs", "poltron-180"],
      ["kippe-bs", "ub-medio", "imp-45", "ub-plantas", "poltron-180"],
      ["kippe-bs", "imp-vert", "ub-medio", "quinta", "ub-plantas", "gaf:UB:6.104"],
      ["kippe-bs", "molino", "ub-medio", "quinta", "gaf:UB:2.206", "gaf:UB:6.104"],
      ["imp-vert", "ub-molino-medio", "gaf:UB:3.206", "quinta", "gaf:UB:4.205", "gaf:UB:6.104"],
      ["imp-vert", "ub-molino-medio", "gaf:UB:3.206", "gaf:UB:2.305", "gaf:UB:4.205", "gaf:UB:6.204"],
    ],
    BB: [
      ["bb-entrar", "bb-ext", "bb-lanz", "bb-giro2", "bb-salto-fin"],
      ["bb-entrar", "gaf:BB:2.110", "bb-rol", "bb-giro180", "bb-vert30", "bb-salto-fin"],
      ["bb-entrar", "bb-serie-a", "bb-rol", "bb-vert10", "bb-giro180", "bb-rondada"],
      ["bb-entrar", "bb-serie3", "gaf:BB:2.101", "gaf:BB:4.107", "bb-giro180", "bb-rondada"],
      ["gaf:BB:1.101", "gaf:BB:4.107", "gaf:BB:4.109", "gaf:BB:2.101", "gaf:BB:2.108", "gaf:BB:3.101", "bb-rondada"],
      ["gaf:BB:1.101", "gaf:BB:4.109", "gaf:BB:4.108", "gaf:BB:2.108", "gaf:BB:2.112", "gaf:BB:3.101", "bb-rondada"],
      ["gaf:BB:1.101", "gaf:BB:4.109", "gaf:BB:5.202", "gaf:BB:2.101", "gaf:BB:2.202", "gaf:BB:3.101", "gaf:BB:6.104"],
      ["gaf:BB:1.201", "gaf:BB:5.202", "gaf:BB:5.204", "gaf:BB:2.202", "gaf:BB:2.208", "gaf:BB:3.101", "gaf:BB:6.104"],
      ["gaf:BB:1.201", "gaf:BB:5.202", "gaf:BB:5.204", "gaf:BB:2.202", "gaf:BB:2.204", "gaf:BB:3.201", "gaf:BB:6.104"],
      ["gaf:BB:1.201", "gaf:BB:5.202", "gaf:BB:5.204", "gaf:BB:2.305", "gaf:BB:2.204", "gaf:BB:3.201", "gaf:BB:6.204"],
    ],
    FX: [
      ["f-vad", "fx-vatras", "fx-rueda", "gaf:FX:1.111", "fx-giro180"],
      ["fx-pino-volt", "fx-2ruedas", "fx-arco", "fx-zancada", "fx-giro180"],
      ["fx-rondada", "fx-pino-180", "fx-arco", "fx-flic2p", "gaf:FX:1.101", "fx-giro360"],
      ["fx-flic", "fx-paloma1", "fx-quinta", "gaf:FX:1.101", "fx-giro360"],
      ["fx-flic", "fx-paloma2", "gaf:FX:4.101", "gaf:FX:1.101", "gaf:FX:1.107", "fx-giro360"],
      ["fx-mortal", "gaf:FX:4.101", "gaf:FX:1.101", "gaf:FX:1.107", "fx-giro540"],
      ["fx-plancha", "fx-flic-ad", "gaf:FX:4.101", "gaf:FX:1.205", "gaf:FX:1.107", "fx-giro540"],
      ["gaf:FX:5.201", "fx-flic-ad", "gaf:FX:4.101", "gaf:FX:1.205", "gaf:FX:1.207", "fx-giro540"],
      ["gaf:FX:5.201", "gaf:FX:4.202", "gaf:FX:1.205", "gaf:FX:1.101", "gaf:FX:1.207", "gaf:FX:2.202"],
      ["gaf:FX:5.201", "gaf:FX:5.301", "gaf:FX:4.202", "gaf:FX:1.205", "gaf:FX:1.201", "gaf:FX:2.201"],
    ],
  },
  gam: {
    FX: [
      ["f-vad", "mfx-vatras", "mfx-rueda", "f-pino", "mfx-angulo"],
      ["mfx-lanzada", "mfx-rondada", "mfx-paso-pino", "mfx-balanza", "gam:FX:I.55"],
      ["mfx-flic", "mfx-mortal-ad", "mfx-paso-pino", "mfx-pino2s", "mfx-balanza"],
      ["mfx-2flic", "mfx-paloma", "mfx-mortal-ad", "mfx-subir-pino", "mfx-balanza"],
      ["mfx-mortal-at", "mfx-paloma-mortal", "mfx-pino2s", "mfx-quinta"],
      ["mfx-mortal-at", "mfx-2mortales", "mfx-molino", "mfx-subir-pino", "mfx-quinta"],
      ["mfx-mortal-pl", "gam:FX:II.14", "mfx-molino", "mfx-olimpico"],
      ["mfx-media-pirueta", "gam:FX:II.14", "mfx-molino", "mfx-olimpico"],
      ["mfx-pirueta", "mfx-plancha-mortal", "mfx-olimpico", "gam:FX:I.80"],
      ["mfx-pirueta-media", "mfx-plancha-mortal", "gam:FX:IV.2", "mfx-olimpico", "gam:FX:I.80"],
    ],
    PH: [
      ["mph-1", "mph-2", "mph-alemana"],
      ["mph-6", "mph-alemana"],
      ["mph-8", "mph-checo", "mph-alemana"],
      ["mph-10", "mph-checo", "mph-ruso2", "mph-alemana"],
      ["mph-10", "gam:PH:I.1", "gam:PH:II.1", "mph-ruso4", "mph-alemana"],
      ["gam:PH:I.1", "gam:PH:I.25", "gam:PH:II.1", "mph-ruso4", "mph-alemana"],
      ["gam:PH:I.1", "gam:PH:I.25", "gam:PH:II.1", "gam:PH:II.25", "gam:PH:IV.1"],
      ["gam:PH:I.25", "gam:PH:II.1", "gam:PH:III.1", "gam:PH:II.25", "gam:PH:II.91", "gam:PH:IV.1"],
      ["gam:PH:I.25", "gam:PH:II.7", "mph-un-arco", "gam:PH:III.1", "gam:PH:II.91", "gam:PH:IV.7"],
      ["gam:PH:I.26", "mph-un-arco", "gam:PH:III.2", "gam:PH:II.91", "gam:PH:IV.7"],
    ],
    SR: [
      ["msr-vela", "msr-vuelos2", "msr-salida-ap"],
      ["msr-vela", "msr-vuelos4", "msr-apoyo", "msr-salida-ap"],
      ["msr-vuelos4", "msr-angulo5", "msr-disl-at", "msr-salida-ap"],
      ["msr-angulo5", "msr-pollo", "msr-disl-at", "msr-disl-ad", "msr-mortal"],
      ["msr-subida", "msr-disl-at", "msr-disl-ad", "msr-angulo5", "msr-mortal"],
      ["msr-disl-alta", "msr-disl-ad", "msr-pino-h", "msr-angulo5", "msr-mortal-pl"],
      ["msr-disl-alta", "gam:SR:I.1", "msr-libre", "gam:SR:II.7", "msr-mortal-pl"],
      ["msr-disl-alta", "gam:SR:I.31", "msr-libre", "gam:SR:II.7", "msr-mortal-pl"],
      ["gam:SR:I.31", "gam:SR:I.32", "gam:SR:II.25", "gam:SR:II.7", "msr-mortal-pl"],
      ["gam:SR:I.32", "gam:SR:II.26", "gam:SR:II.13", "gam:SR:II.7", "msr-mortal-pl", "msr-doble"],
    ],
    VT: [["batida", "vt-caer"], ["mvt-mortal-ag"], ["mvt-mortal-carp"], ["mvt-paloma"], ["gam:VT:202"], ["gam:VT:203"], ["gam:VT:203", "gam:VT:302"], ["gam:VT:303"], ["gam:VT:307"], ["gam:VT:308"]],
    PB: [
      ["mpb-sentado", "mpb-balanceos", "mpb-angulo", "mpb-lateral"],
      ["mpb-impulso", "mpb-balanceos", "mpb-angulo", "mpb-lateral"],
      ["mpb-45", "mpb-impulso", "mpb-angulo", "mpb-lateral"],
      ["mpb-vertical", "gam:PB:I.61", "mpb-angulo", "mpb-salida-pino"],
      ["mpb-vertical", "mpb-kippe", "mpb-moy-br", "mpb-v", "mpb-mortal"],
      ["mpb-pino", "mpb-kippe", "mpb-moy-br", "mpb-libre-br", "mpb-mortal"],
      ["mpb-pino", "mpb-moy", "mpb-libre-br", "mpb-v", "mpb-mortal"],
      ["mpb-pino", "mpb-cambio", "mpb-moy", "mpb-salon", "mpb-mortal"],
      ["mpb-cambio", "mpb-salon", "mpb-felga", "mpb-moy", "mpb-mortal-pl"],
      ["mpb-cambio", "gam:PB:II.62", "gam:PB:III.116", "mpb-moy", "mpb-mortal-pl"],
    ],
    HB: [
      ["mhb-canaria", "mhb-vuelos", "mhb-salida-ap"],
      ["mhb-canaria", "mhb-vuelta", "mhb-bascula", "mhb-vuelos", "mhb-salida-ap"],
      ["mhb-vuelta", "mhb-manos", "mhb-poltron", "mhb-salida-ap"],
      ["mhb-kippe", "mhb-vuelta", "mhb-manos", "mhb-salida-ap"],
      ["mhb-kippe", "mhb-quinta", "mhb-libre", "mhb-cambio", "mhb-mortal"],
      ["mhb-kippe-pino", "mhb-quinta", "mhb-libre", "mhb-cambio", "mhb-mortal"],
      ["mhb-kippe-pino", "mhb-molino", "mhb-libre", "mhb-cambio", "mhb-mortal-pl"],
      ["mhb-kippe-pino", "mhb-molino", "mhb-libre45", "mhb-cambio-molino", "mhb-mortal-pl"],
      ["mhb-molino", "gam:HB:I.13", "mhb-libre-pino", "mhb-cambio-molino", "mhb-mortal-pl"],
      ["gam:HB:I.13", "gam:HB:I.37", "mhb-libre-pino", "gam:HB:III.38", "mhb-mortal-pl"],
    ],
  },
  // Two leaps, two balances and two rotations. The apparatus and the routine come with what they compete with.
  gr: {
    DB: (
      [
        ["1.2702", "1.901", "2.202", "2.101", "3.101", "3.1501"],
        ["1.2103", "1.2702", "2.902", "2.202", "3.101", "3.1501"],
        ["1.2103", "1.3002", "2.902", "2.1202", "3.101", "3.1601"],
        ["1.2103", "1.3203", "2.303", "2.1202", "3.303", "3.1601"],
        ["1.2404", "1.2704", "2.703", "2.303", "3.303", "3.203"],
        ["1.2305", "1.2105", "2.703", "2.1203", "3.1203", "3.303"],
        ["1.3504", "1.2305", "2.705", "2.1003", "3.403", "3.1203"],
        ["1.3305", "1.3504", "2.705", "2.1005", "3.1602", "3.403"],
        ["1.3305", "1.2505", "2.1005", "2.705", "3.703", "3.1602"],
        ["1.3505", "1.3305", "2.1204", "2.705", "3.1105", "3.703"],
      ] as const
    ).map((figs) => figs.map((fig) => `gr:DB:${fig}`)),
  },
};
/**
 * What takes more than one season with the hours that a group like that trains: the plan itself says that it does not arrive. The year after they do
 * not begin with it done, and in the year that brings it there is always another one beside it to compete with.
 */
export const SLOW: ReadonlySet<string> = new Set(["fx-flic", "vt-medio", "gaf:VT:1.21", "gaf:VT:3.10", "gaf:FX:5.301", "gam:VT:302", "msr-doble"]);
export const startOf = (sport: Sport, app: App, stage: number): readonly string[] => START[sport][app]?.[stage] ?? [];
