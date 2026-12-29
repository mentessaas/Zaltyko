import type { Category, Kind } from "./programme-rhythmic";

/**
 * What the Mexican federation (FMG) asks for in rhythmic, as facts and in our words (ADR-0029): its national competitive programme 2025–2028, page 1
 * for one gymnast and page 2 for the groups. Read on 29 December 2026, and by a second reader, in the copy of the association of Mexico City,
 * because the federation has none of its own in sight. The ages are those of its national calls of 2025. The apparatus, those of the games of CONADE
 * for 2027 (annex, page 1), and where they say nothing, those of the national calls of 2025; of Pre Junior and Clase I-B no Mexican document says
 * them, and those of the senior group are the ones of the FIG for 2026 to 2028. How long a routine lasts is only there for the ones that follow the FIG Code.
 * OURS: `stage`, the elements proposed and with which apparatus each class begins. Not here, because they are other things: groups of three, Infantil
 * A with free hands, Infantil C, whose counts are not in the document, Clase VI and N1 to N5.
 */
export const MEXICO_DOCUMENT = {
  text: "Programa competitivo nacional de rítmica 2025–2028, de la Federación Mexicana",
  href: "https://www.uniondegimnastascdmx.com/_files/ugd/f73712_66670334fc3943dab3b85f063cdba380.pdf",
} as const;
const CALL = "lo que diga tu convocatoria";
const FIG_ALONE = "de 1:15 a 1:30";
const FIG_GROUP = "de 2:15 a 2:30";

const INDIVIDUAL: readonly Category[] = [
  { name: "Clase V", born: "desde 8 años: en 2025, manos libres y pelota, cuerda, aro o mazas, según el grupo de edad", page: 1, time: CALL, seconds: 90, db: 4, cap: "0,40", da: 6, r: 2, risk: "Uno de los dos riesgos lleva un elemento preacrobático, y con una rotación vale 0,20", free: { db: 5, r: 3 }, apparatus: "pelota", usual: ["libres", "pelota"], stage: 0, jumps: ["1.2702", "1.901"], balances: ["2.202", "2.101"], turns: ["3.101", "3.1501"] },
  { name: "Clase IV", born: "8 y 9 años en el grupo A, de 10 a 12 en el B y desde 13 en el C: en 2025, manos libres, cuerda y aro o pelota", page: 1, time: CALL, seconds: 90, db: 5, cap: "0,50", da: 8, r: 2, free: { db: 6, r: 3 }, apparatus: "cuerda", usual: ["libres", "cuerda"], stage: 1, jumps: ["1.2103", "1.2702"], balances: ["2.902", "2.202"], turns: ["3.101", "3.1501"] },
  { name: "Clase III", born: "10 años en Pre III, 11 y 12 en el grupo A, 13 y 14 en el B y desde 15 en el C. En los juegos de CONADE de 2027, de 11 y 12 años: cuerda, aro, mazas y cinta", page: 1, time: CALL, seconds: 90, db: 6, cap: "0,60", da: 10, r: 3, free: { db: 6, r: 3 }, apparatus: "aro", usual: ["cuerda", "aro"], stage: 3, jumps: ["1.2103", "1.3203"], balances: ["2.303", "2.902"], turns: ["3.203", "3.101"] },
  { name: "Pre Junior", born: "13 años. Su programa no dice con qué aparatos", page: 1, time: FIG_ALONE, seconds: 90, db: 6, da: 12, r: 3, apparatus: "aro", usual: ["aro", "pelota"], stage: 4, jumps: ["1.2404", "1.3203"], balances: ["2.703", "2.303"], turns: ["3.303", "3.203"] },
  { name: "Clase II", born: "desde 15 años en el grupo B: en 2025, aro, pelota, mazas y cinta", page: 1, time: FIG_ALONE, seconds: 90, db: 6, da: 12, r: 3, apparatus: "aro", usual: ["aro", "pelota"], stage: 5, jumps: ["1.2305", "1.3504"], balances: ["2.703", "2.1003"], turns: ["3.1203", "3.303"] },
  { name: "Clase I-A", born: "14 y 15 años. En los juegos de CONADE de 2027, de 13 a 15 años: aro, pelota, mazas y cinta", page: 1, time: FIG_ALONE, seconds: 90, db: 6, da: 12, r: 3, apparatus: "aro", usual: ["aro", "pelota"], stage: 6, jumps: ["1.2305", "1.3504"], balances: ["2.705", "2.1003"], turns: ["3.1203", "3.1602"] },
  { name: "Clase I-B", born: "desde 16 años. Su programa no dice con qué aparatos", page: 1, time: CALL, seconds: 90, db: 8, da: 15, r: 4, apparatus: "aro", usual: ["aro", "pelota"], stage: 7, jumps: ["1.2305", "1.3504", "1.2404"], balances: ["2.705", "2.1003", "2.703"], turns: ["3.1203", "3.1602"] },
];
const GROUP: readonly Category[] = [
  { ...INDIVIDUAL[1]!, name: "Conjunto Infantil A", born: "de 9 y 10 años, de las clases III y IV: en 2025, pelotas", page: 2, time: CALL, seconds: 120, db: 5, cap: "0,50", da: 0, r: 1, free: undefined, de: 2, dc: [5, 8], throws: 1, metres: 4, apparatus: "pelota", usual: undefined, stage: 2 },
  { ...INDIVIDUAL[2]!, name: "Conjunto Infantil B", born: "de 11 y 12 años. En los juegos de CONADE de 2027, cuerdas y aros", page: 2, time: FIG_GROUP, seconds: 150, db: 6, cap: "0,60", da: 0, r: 1, free: undefined, de: 3, dc: [6, 8], throws: 2, metres: 5, apparatus: "cuerda", usual: undefined, stage: 3 },
  { ...INDIVIDUAL[5]!, name: "Conjunto Juvenil", born: "de 13 a 15 años. En los juegos de CONADE de 2027: pelotas y cintas", page: 2, time: FIG_GROUP, seconds: 150, db: 6, da: 0, r: 1, de: 3, dc: [6, 10], throws: 2, metres: 6, apparatus: "pelota", usual: undefined, stage: 5 },
  { ...INDIVIDUAL[6]!, name: "Conjunto Mayor", born: "desde 16 años: por el Código, cinco pelotas, o tres aros y dos pares de mazas", page: 2, time: FIG_GROUP, seconds: 150, db: 9, da: 0, r: 1, de: 4, dc: [9, 14], throws: 3, metres: 8, apparatus: "pelota", usual: undefined, stage: 7 },
];
export const MEXICO: Record<Kind, readonly Category[]> = { individual: INDIVIDUAL, conjunto: GROUP };

export const FOR_ALL_MEXICO: Record<Kind, readonly string[]> = {
  individual: [
    "Un salto, un equilibrio y una rotación, como mínimo",
    "Una dificultad de aparato, como mínimo, y hasta tres con un elemento preacrobático",
    "Hasta tres dificultades de aparato seguidas en el suelo",
    "A manos libres, cada riesgo vale hasta 0,70 y lleva hasta cuatro rotaciones: con cinco o más, no cuenta",
    "Faltas artísticas, hasta 10 puntos; faltas técnicas, hasta 10 puntos",
  ],
  conjunto: [
    "Un salto, un equilibrio y un giro, como mínimo",
    "Las dificultades cuentan en el orden en que se hacen",
    "Un riesgo, como mucho",
    "Faltas artísticas, hasta 10 puntos; faltas técnicas, hasta 10 puntos",
  ],
};
