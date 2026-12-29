import { describe, expect, it } from "vitest";

import { TESTS, GROWING, mesoAim, preparations } from "@/modules/group-season/domain/macro/guide";
import { doseOf, gradeOf, physicalOf, physicalYear, specialShare, type Moment } from "@/modules/group-season/domain/macro/physical";

const SPORTS = ["gaf", "gam", "gr"] as const;
const MESOS = [
  { n: 0, name: "Introductorio", period: "general" },
  { n: 1, name: "Básico desarrollador", period: "general" },
  { n: 2, name: "Básico estabilizador", period: "general" },
  { n: 3, name: "Básico estabilizador", period: "especial" },
  { n: 4, name: "Preparatorio de control", period: "especial" },
  { n: 5, name: "Precompetitivo", period: "competitivo" },
  { n: 6, name: "Competitivo", period: "competitivo" },
  { n: 7, name: "Recuperación", period: "transitorio" },
] as const;
const at = (change: Partial<Moment> = {}): Moment => ({ sport: "gaf", stage: 3, youngest: 10, period: "general", micro: "O", meso: 1, name: "Básico desarrollador", week: 0, weeks: 4, ...change });
const inside = (value: number, [least, most]: readonly [number, number]) => value >= least && value <= most;
/** NSCA, 2009, tables 2 and 3: sets and repetitions of strength, of who starts, of who has some years and of who trains a lot. */
const STRENGTH = [[[1, 2], [10, 15]], [[2, 3], [8, 12]], [[3, 4], [6, 10]]] as const;

describe("the physical preparation", () => {
  it("never leaves the doses of the table, whatever the week", () => {
    for (const sport of SPORTS) {
      for (const [grade, who] of [{ stage: 0, youngest: 7 }, { stage: 3, youngest: 10 }, { stage: 7, youngest: 14 }].entries()) {
        expect(gradeOf(who)).toBe(grade);
        for (const { n, name, period } of MESOS) {
          for (const micro of ["O", "CH", "A", "C", "R"] as const) {
            for (const week of [0, 1, 2, 3]) {
              // In rhythmic, nobody goes down to six repetitions with three minutes of rest.
              const line = sport === "gr" ? Math.min(1, grade) : grade;
              const { general, special, fast } = doseOf(at({ ...who, sport, meso: n, name, period, micro, week }));
              const tag = `${grade} ${name} ${micro} ${week}: ${general} ${special} ${fast}`;
              for (const [sets, reps] of [general, special]) {
                // An easy week takes one set off, and coming back everybody starts as who starts.
                expect(inside(sets, name === "Introductorio" ? [1, 2] : [Math.max(1, STRENGTH[line]![0][0] - 1), STRENGTH[line]![0][1]]), tag).toBe(true);
                expect(name === "Introductorio" ? inside(reps, [12, 15]) : inside(reps, STRENGTH[line]![1]), tag).toBe(true);
              }
              expect(inside(fast[0], [1, 3]) && inside(fast[1], [3, 6]), tag).toBe(true);
            }
          }
        }
      }
    }
  });

  it("goes from general to special, and the general never goes away", () => {
    for (const stage of [0, 1, 2, 3, 4, 6, 8]) {
      const shares = MESOS.map(({ name, period }) => specialShare({ stage, name, period }));
      expect(shares.slice(0, 7).every((one, i, all) => !i || one >= all[i - 1]!)).toBe(true);
      expect(shares.every((one) => inside(one, [15, 85]))).toBe(true);
      expect(shares[7]).toBeLessThan(shares[1]!);
    }
    // The less they have been training, the more general it is.
    expect(specialShare({ stage: 0, name: "Básico desarrollador", period: "general" })).toBeLessThan(specialShare({ stage: 6, name: "Básico desarrollador", period: "general" }));
  });

  it("changes the exercises with the mesocycle and not in the middle of it, and an easy week has the same ones with a set less", () => {
    const session = (change: Partial<Parameters<typeof physicalOf>[0]> = {}) =>
      physicalOf({ ...at(), i: 0, sessions: 3, split: false, minutes: 40, working: ["kippe", "fx-flic", "bb-giro180"], jumps: true, close: false, ...change });
    const names = (made: ReturnType<typeof session>) => made.strength.filter(({ side }) => side === "general" || side === "especial").map(({ name }) => name);
    const first = session();
    for (const week of [1, 2]) expect(names(session({ week }))).toEqual(names(first));
    expect(names(session({ week: 3, micro: "R" })).slice(0, 2)).toEqual(names(first).slice(0, 2));
    expect(names(session({ meso: 2 }))).not.toEqual(names(first));
    const sets = (made: ReturnType<typeof session>) => Number(made.strength.find(({ side }) => side === "general")!.dose.split(" ")[0]);
    expect(sets(session({ week: 3, micro: "R" }))).toBe(sets(session({ week: 3 })) - 1);
    // Another class of the week does not repeat the same.
    expect(names(session({ i: 1 }))).not.toEqual(names(first));
  });

  it("has arms, legs and trunk in every class of strength, and nothing that a child of eight cannot do", () => {
    const areas = { arms: /Flexiones|Remo|Dominadas|Fondos|Pino|Trepa|Tirón|Lanzamientos|Impulsos|Molinos|Apoyo|Repulsión|fuerza|Plancha agrupada/, legs: /Sentadilla|Subidas al banco|Zancadas|Relevés|Saltos|Carreras/, trunk: /Plancha (frontal|lateral)|Puente|Hueco|Elevaciones|Abdominales|Ángulo|Rodillas/ };
    for (const sport of SPORTS) {
      for (const who of [{ stage: 0, youngest: 8 }, { stage: 4, youngest: 11 }, { stage: 7, youngest: 15 }]) {
        for (const { n, name, period } of MESOS.slice(0, 7)) {
          for (const split of [false, true]) {
            for (let i = 0; i < 4; i += 1) {
              for (const minutes of [15, 25, 40]) {
                const { strength } = physicalOf({ ...at({ ...who, sport, meso: n, name, period }), i, sessions: 4, split, minutes, working: ["gj-1", "ga-aro-1", "kippe", "mph-2"], jumps: true, close: false });
                const names = strength.filter(({ side }) => side === "general" || side === "especial").map((one) => one.name);
                const tag = `${sport} ${who.stage} ${name} ${split} ${i} ${minutes}: ${names}`;
                if (names.length > 2) for (const part of Object.values(areas)) expect(names.some((one) => part.test(one)), tag).toBe(true);
                expect(new Set(names).size, tag).toBe(names.length);
                if (!who.stage) expect(names.join()).not.toMatch(/^Dominadas,|Dominadas con algo|Elevaciones de piernas|Fondos en paralelas,? *$|Abdominales en V|con peso/);
                // In rhythmic, nobody hangs without help.
                if (sport === "gr") expect(names.some((one) => one === "Dominadas" || /^Dominadas.*peso/.test(one)), tag).toBe(false);
              }
            }
          }
        }
      }
    }
  });

  it("trains what the elements of that moment ask for", () => {
    const special = (sport: Moment["sport"], working: string[]) =>
      physicalOf({ ...at({ sport, stage: 4, youngest: 12, name: "Preparatorio de control", period: "especial" }), i: 0, sessions: 2, split: false, minutes: 40, working, jumps: true, close: false })
        .strength.filter(({ side }) => side === "especial")
        .map(({ why }) => why);
    expect(special("gaf", ["kippe", "vuelo3"])).toEqual(expect.arrayContaining(["los vuelos y el kippe", "el kippe y las subidas"]));
    expect(special("gam", ["mph-ruso2", "msr-apoyo"])).toEqual(expect.arrayContaining(["los molinos", "el apoyo en anillas"]));
    expect(special("gr", ["gj-1", "gb-1"])).toEqual(expect.arrayContaining(["los saltos", "los equilibrios y las rotaciones"]));
  });

  it("near the day leaves two short sessions, looks after the joints in the others, and stretches after the class", () => {
    for (const sport of SPORTS) {
      const day = (i: number) => physicalOf({ ...at({ sport, period: "competitivo", name: "Competitivo", micro: "C" }), i, sessions: 4, split: true, minutes: 30, working: [], jumps: false, close: false });
      expect(day(1).strength.some(({ side }) => side === "especial")).toBe(true);
      expect(new Set(day(2).strength.map(({ side }) => side))).toEqual(new Set(["prevencion"]));
      expect(day(0).stretch.length).toBeGreaterThanOrEqual(3);
      // A bridge is not held for so long.
      expect(day(0).stretch.slice(0, -1).every(({ name, dose }) => (/^Puente/.test(name) ? /^2 × 1[05] s$/ : /× 30 s$/).test(dose))).toBe(true);
      // Nothing in the three days before, and ten minutes at most.
      const close = physicalOf({ ...at({ sport, period: "competitivo", name: "Competitivo", micro: "C" }), i: 0, sessions: 4, split: true, minutes: 40, working: [], jumps: false, close: true });
      expect(close.strength.every(({ side }) => side === "prevencion")).toBe(true);
      expect(close.length + close.stretching).toBeLessThanOrEqual(25);
    }
  });

  it("says the whole year in five lines", () => {
    const year = physicalYear({ sport: "gam", stage: 4, youngest: 12 }, MESOS.map((one, i) => ({ ...one, weeks: [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3] })));
    expect(year.map(({ part, from, to, special, general, specific, fast }) => [part, from, to, special, general, specific, fast])).toEqual([
      ["vuelta", 0, 3, 30, "2 × 12 a 15", "2 × 12 a 15", "2 × 3"],
      ["general", 4, 11, 50, "3 × 8 a 12", "3 × 8 a 12", "3 × 3"],
      ["especial", 12, 19, 70, "2 × 12", "3 × 8 a 10", "3 × 5"],
      ["competitivo", 20, 27, 80, "2 × 8", "3 × 8", "3 × 5"],
      ["transitorio", 28, 31, 20, "2 × 12", "2 × 12", "2 × 3"],
    ]);
    expect(new Set(year.map(({ aim }) => aim)).size).toBe(5);
  });
});

describe("what each part of the macrocycle is for", () => {
  it("says the preparations of each period, without dance in men's", () => {
    for (const sport of SPORTS) {
      for (const period of ["general", "especial", "competitivo", "transitorio"] as const) {
        const said = preparations(period, sport);
        expect(said.map(([name]) => name)).toEqual(expect.arrayContaining(["Física", "Técnica", "Táctica", "Psicológica", "Prevención"]));
        expect(said.some(([name]) => name === "Artística")).toBe(sport !== "gam");
        expect(said.every(([, text]) => text.length < 110 && /\.$/.test(text))).toBe(true);
      }
      expect(MESOS.every(({ name }) => mesoAim(name, sport))).toBe(true);
    }
  });

  it("has the tests of the FIG, as a second reader counted them", () => {
    expect(SPORTS.map((sport) => [TESTS[sport].flexibility.length, TESTS[sport].strength.length])).toEqual([[8, 10], [8, 11], [9, 7]]);
    expect(SPORTS.map((sport) => [GROWING[sport].from, GROWING[sport].to])).toEqual([[11, 15], [11, 15], [11, 14]]);
  });
});
