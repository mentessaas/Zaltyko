import { describe, expect, it } from "vitest";

import { buildClass, goalsFor, maxGoals, OTHER_MINUTES } from "@/modules/class-builder/domain/build-class";
import { EXERCISES } from "@/modules/class-builder/domain/exercises";
import { answersFrom, answersToday, easter, firstAnswers, readAnswers, seasonAnswersSchema, usualHolidays, type SeasonAnswers } from "@/modules/group-season/domain/answers";
import { ASKED, NO_CARD, ROUTINE, USUAL_KNOWN } from "@/modules/group-season/domain/levels";
import { buildSeason, card, classOf, LEVEL, minutesOf, mondayOf, placeOf, plus, stepsOf, weekday, withSteps, type SeasonRequest, type Who } from "@/modules/group-season/domain/season";
import { headline, seasonNotes, weekWords } from "@/modules/group-season/domain/words";

const OFF = [
  { from: "2026-10-12", to: "2026-10-12", name: "Fiesta del 12 de octubre" },
  { from: "2026-12-23", to: "2027-01-07", name: "Navidad" },
  { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" },
];
const BASE3 = ["stl-pino-caer", "stl-batida", "stl-carrera", "par-vuelos", "par-subida", "par-impulso", "par-escuadra", "bar-salto", "bar-passe", "bar-paseos", "bar-medio-giro", "rue-antesalto", "rue-lateral", "rod-atras", "pin-voltereta"];
const base: SeasonAnswers = {
  who: "base3", from: "2026-09-14", to: "2027-06-25", main: "2027-05-22", trials: ["2027-04-24"], off: OFF, days: [1, 3, 5], minutes: 120, girls: 10, youngest: 9,
  known: BASE3, wish: [], out: {}, more: {}, since: null, started: [],
};
const beginners: SeasonAnswers = {
  ...base, who: "iniciacion", to: "2027-06-18", main: "2027-06-17", trials: [], days: [2, 4], minutes: 60, girls: 12, youngest: 7,
  known: ["sal-saltos", "sal-cajon", "rod-balancin", "rod-cuna", "pin-conejo", "par-colgada", "bar-jirafa"], wish: ["rue-lateral", "bar-salto"],
};
const little: SeasonAnswers = { ...base, who: "peques", to: "2027-06-18", main: null, trials: [], days: [1], minutes: 50, girls: 12, youngest: 5, known: [] };

/** Always the same ones, and really different: mulberry32. */
function dice(seed: number) {
  return (sides: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  };
}
const needsHer = (id: string, level: 1 | 2 | 3) => Object.keys(card(id).hands).length > 0 || Boolean(card(id).near?.includes(level));
const goalIds = (level: 1 | 2 | 3) => goalsFor(level).flatMap(({ exercises }) => exercises.map(({ id }) => id));

describe("the year of any group, counted from outside", () => {
  const roll = dice(11);
  const pick = <T,>(all: readonly T[]): T => all[roll(all.length)]!;
  const requests: SeasonRequest[] = Array.from({ length: 250 }, () => {
    const who = pick(["peques", "iniciacion", "base1", "base2", "base3"] as const);
    const all = goalIds(LEVEL[who]);
    return {
      ...base,
      who,
      from: pick(["2026-09-07", "2026-09-14", "2026-10-05", "2027-01-11", "2027-02-01"]),
      to: pick(["2027-06-18", "2027-06-25", "2027-07-16"]),
      main: who === "peques" ? null : pick(["2027-05-22", "2027-06-12", "2027-04-17", null]),
      trials: roll(2) ? ["2027-04-24"] : [],
      days: pick([[1], [2, 4], [1, 3, 5], [1, 2, 4, 5], [6], [1, 2, 3, 4, 5]]),
      minutes: pick([45, 50, 60, 75, 90, 120, 150, 180]),
      girls: pick([4, 8, 10, 12, 15, 18]),
      known: pick([[], BASE3, all.filter(() => roll(3) === 0)]),
      wish: LEVEL[who] === 2 ? [pick(all), pick(all)] : [],
      more: roll(3) ? {} : { [pick(all)]: 1 },
    };
  });
  const years = requests.map((request) => ({ request, season: buildSeason(request) }));
  /** Everything that breaks a rule, said with the group it happens in. */
  const wrong = (rule: (year: (typeof years)[number]) => Array<string | false | undefined>) =>
    years.flatMap((year) =>
      rule(year).filter(Boolean).map((what) => `${year.request.who} ${year.request.days.join("")}x${year.request.minutes}: ${what}`)).slice(0, 5);

  it("is about really different groups", () => {
    expect(new Set(requests.map(({ days, minutes }) => `${days.length}x${minutes}`)).size).toBeGreaterThan(30);
  });

  it("only has classes on their days, inside the season and never on a holiday", () => {
    expect(wrong(({ request, season }) => season.weeks.flatMap(({ classes }) => classes.map(({ date }) =>
      (!request.days.includes(weekday(date)) || date < request.from || date > request.to || request.off.some((one) => date >= one.from && date <= one.to)) && date)))).toEqual([]);
  });

  it("puts in each class what fits in it, of their level and without repeating", () => {
    expect(wrong(({ request, season }) => {
      const all = new Set(goalIds(season.level));
      return season.weeks.flatMap(({ classes, load, monday }) => classes.map(({ goals }) => {
        const minutes = minutesOf(request.minutes, load);
        if (new Set(goals).size !== goals.length || goals.length > maxGoals(minutes, season.level) || goals.some((id) => !all.has(id))) return `${monday} ${goals}`;
        return goals.length > 0 && buildClass({ level: season.level, minutes, girls: request.girls, goals }).later.length > 0 && `${monday} does not fit ${goals}`;
      }));
    })).toEqual([]);
  });

  it("never starts something before its steps, nor the handstand and the cartwheel before the forward roll", () => {
    expect(wrong(({ request, season }) => {
      const known = withSteps(request.known);
      const all = new Set(goalIds(season.level));
      const first = new Map<string, number>();
      season.weeks.forEach(({ n, classes }) => classes.forEach(({ goals }) => goals.forEach((id) => first.has(id) || first.set(id, n))));
      return [...first].flatMap(([id, n]) => known.has(id) ? [] : stepsOf(id).filter((step) => all.has(step) && !known.has(step) && !(first.get(step)! < n)).map((step) => `${id} without ${step}`));
    })).toEqual([]);
    expect(stepsOf("pin-pared")).toContain("rod-adelante");
    expect(stepsOf("rue-lateral")).toContain("rod-adelante");
  });

  it("has an easy week at least every five, never three strong ones, and looks at what comes out in an easy one", () => {
    expect(wrong(({ request, season }) => {
      if (request.who === "peques") return [];
      let row = 0;
      let strong = 0;
      return season.weeks.map(({ load, monday, back, review, main, classes }) => {
        row = load > 1 ? row + 1 : 0;
        strong = load === 3 ? strong + 1 : 0;
        return (row > 4 || strong > 2 || ((back || review || (main && classes.length > 0)) && load > 1)) && monday;
      });
    })).toEqual([]);
  });

  it("starts nothing new after a long holiday, in the first week or once the routines are whole", () => {
    expect(wrong(({ request, season }) => {
      const known = withSteps(request.known);
      const seen = new Set<string>();
      return season.weeks.flatMap(({ classes, first, back, stage, monday }) => classes.flatMap(({ goals }) => goals.map((id) => {
        const fresh = !known.has(id) && !seen.has(id);
        seen.add(id);
        return fresh && known.size > 1 && (first || back || stage === "entero") && `${monday} ${id}`;
      })));
    })).toEqual([]);
  });

  it("has at most three hard new things at once, and one of them upside down", () => {
    expect(wrong(({ season }) => season.blocks.filter(({ stage }) => stage === "aprender").map(({ goals, from }) => {
      const fresh = goals.filter(({ id, kind }) => (kind === "nuevo" || kind === "siguiente") && needsHer(id, season.level));
      return (fresh.length > 3 || fresh.filter(({ id }) => ["pino", "rueda"].includes(card(id).way)).length > 1) && from;
    }))).toEqual([]);
  });

  it("joins only what already comes out, and has the four apparatus every week of whole routines", () => {
    expect(wrong(({ request, season }) => season.weeks.flatMap(({ classes, stage, main, over, short, monday }) => {
      const joined = classes.flatMap(({ routine }) => routine ?? []);
      const late = new Set(season.later.map(({ id }) => id));
      const early = joined.flatMap(({ join }) => join).flatMap((text) => ROUTINE[request.who]!.find((one) => one.text === text)!.ids).filter((id) => late.has(id));
      const whole = ASKED[request.who] && !over && !short && classes.length > 0 && (stage === "entero" || (main && stage === "competir"));
      return [early.length > 0 && `${monday} joins ${early}`, whole && new Set(joined.map(({ place }) => place)).size < 4 && `${monday} apparatus`];
    }))).toEqual([]);
  });

  it("gives a date to each thing without a card, or says that it does not arrive", () => {
    expect(wrong(({ request, season }) => {
      if (!request.main) return [];
      return (NO_CARD[request.who] ?? []).map((one) => !season.ownLater.includes(one) && !season.blocks.some(({ own }) => own.includes(one)) && one.id);
    })).toEqual([]);
  });

  it("lets the little ones choose among things they do alone, with one at most that needs her", () => {
    expect(wrong(({ season }) => season.weeks.map(({ choose, monday }) => choose && (choose.length < 2 || choose.filter((id) => needsHer(id, 1)).length > 1) && monday))).toEqual([]);
  });

  it("does not forget what the level asks for: nearly always it comes back within five weeks, and if not it is said", () => {
    const gaps: number[] = [];
    const hidden = wrong(({ request, season }) => {
      if (!ASKED[request.who] || !request.main || request.days.length < 2 || request.minutes < 90) return [];
      const day = season.weeks.find(({ main }) => main)!.n;
      const known = withSteps(request.known);
      return ASKED[request.who]!.filter((id) => known.has(id)).flatMap((id) => {
        let last = 0;
        return season.weeks.slice(0, day + 1).map(({ n, classes, stage, monday }) => {
          if (!classes.length) return void (last += 1);
          const done = classes.some(({ goals, routine }) =>
            goals.some((goal) => goal === id || stepsOf(goal).includes(id)) ||
            routine?.some(({ place, join }) => (join.length ? ROUTINE[request.who]!.some(({ text, ids }) => join.includes(text) && ids.includes(id)) : place === placeOf(id))));
          if (done) last = n;
          gaps.push(n - last);
          return n - last > 12 && stage === "aprender" && !season.waits.length && `${id} ${monday}`;
        });
      });
    });
    gaps.sort((one, other) => one - other);
    expect(gaps[Math.floor(gaps.length * 0.95)]).toBeLessThanOrEqual(5);
    expect(hidden).toEqual([]);
  });

  it("says every week, every note and every title without a hole in the text", () => {
    expect(wrong(({ request, season }) => [headline(request, season), ...seasonNotes(request, season), ...season.weeks.flatMap((week) => Object.values(weekWords(week, request, season)))]
      .map((text) => /undefined|null|NaN|\[object/.test(text) && text))).toEqual([]);
  });
});

describe("the three samples that were read as a head coach would", () => {
  it("Base 3: everything has its time, and it is joined before it is whole", () => {
    const season = buildSeason(base);
    expect(headline(base, season)).toBe("Hay tiempo de trabajarlo todo antes del 22 de mayo");
    expect(season.blocks.map(({ stage }) => stage).filter((stage, i, all) => stage !== all[i - 1])).toEqual(["aprender", "partes", "entero", "competir", "descanso", "seguir"]);
    const joined = new Set(season.weeks.filter(({ stage }) => stage === "partes").flatMap(({ classes }) => classes.flatMap(({ routine }) => routine!.flatMap(({ join }) => join))));
    expect(ROUTINE.base3!.map(({ text }) => text).filter((text) => !joined.has(text))).toEqual([]);
    // As if it were the day, before the first time that they do compete.
    const trial = season.weeks.findIndex(({ trial: day }) => day);
    expect(season.weeks.slice(0, trial).some(({ rehearsal }) => rehearsal)).toBe(true);
  });

  it("Iniciación: the cartwheel that she wants arrives, comes back and is there on the day", () => {
    const season = buildSeason(beginners);
    expect(headline(beginners, season)).toMatch(/^Rueda lateral: de enero a marzo$/);
    const day = season.weeks.find(({ main }) => main)!;
    expect(day.classes.at(-1)!.show).toEqual(expect.arrayContaining(["rue-lateral", "bar-salto"]));
    const last = season.weeks.slice(day.n - 5, day.n).filter(({ classes }) => classes.some(({ goals }) => goals.includes("rue-lateral")));
    expect(last.length).toBeGreaterThan(1);
    expect(season.weeks[day.n - 1]!.rehearsal).toBe(true);
  });

  it("Peques: a movement a week, and nobody decides in September what they will like", () => {
    const season = buildSeason(little);
    const choosing = season.weeks.filter(({ play }) => play === "repetir" || play === "ensenar");
    expect(choosing.length).toBeGreaterThan(5);
    expect(choosing.every(({ classes, choose }) => choose!.length > 1 && classes.every(({ goals }) => !goals.length))).toBe(true);
  });

  it("gives an easy week two thirds of the class, and the rest is free", () => {
    const easy = classOf(base, ["rod-atras", "pin-voltereta"], 1);
    const strong = classOf(base, ["rod-atras", "pin-voltereta"], 3);
    const work = (draft: typeof easy) => draft.parts.reduce((sum, { minutes }) => sum + minutes, 0);
    expect(work(easy)).toBeLessThan(work(strong));
    expect(work(easy) + easy.free).toBe(120);
  });
});

describe("what she marks changes the year", () => {
  it("«Todavía no» keeps it for longer and says what no longer arrives; «Ya sale» gives its place to the next one", () => {
    const before = buildSeason(base);
    const later = buildSeason({ ...base, more: { "rue-rondada": 3, "bar-rondada": 3 } });
    const last = (season: typeof before) => season.blocks.filter(({ goals }) => goals.some(({ id, kind }) => id === "rue-rondada" && kind !== "repaso")).at(-1)!.n;
    expect(last(later)).toBeGreaterThan(last(before));
    expect(later.later.map(({ id }) => id)).toContain("bar-rondada");
    const sooner = buildSeason({ ...base, out: { "rue-rondada": "2026-09-14" } });
    expect(last(sooner)).toBeLessThan(last(before));
  });

  it("does not change what is already behind", () => {
    const before = buildSeason(base);
    const after = buildSeason({ ...base, more: { "bar-rondada": 1 } });
    const block = before.blocks.find(({ goals }) => goals.some(({ id, kind }) => id === "bar-rondada" && kind === "nuevo"))!.n;
    expect(after.blocks.slice(0, block)).toEqual(before.blocks.slice(0, block));
  });

  it("whatever she taps today, the weeks behind stay as they were", { timeout: 30_000 }, () => {
    const three: SeasonAnswers = { ...base, who: "base1", minutes: 90, known: [...USUAL_KNOWN.base1], trials: [] };
    let taps = 0;
    for (const answers of [three, beginners]) {
      for (const today of ["2026-11-18", "2027-01-19", "2027-03-10"]) {
        const before = buildSeason(answers);
        const behind = (season: typeof before) => JSON.stringify(season.weeks.filter(({ sunday }) => sunday < today).map(({ load, classes }) => ({ load, classes })));
        const here = before.blocks.find(({ to, goals }) => to >= today && goals.some(({ kind }) => kind !== "repaso"))!;
        for (const { id } of here.goals.filter(({ kind }) => kind !== "repaso")) {
          for (const mark of [{ out: { [id]: today } }, { more: { [id]: 1 } }]) {
            taps += 1;
            const after = buildSeason({ ...answers, ...mark });
            expect(behind(after), `${id} on ${today}`).toBe(behind(before));
            // The button that she pressed is still there, to take it back.
            expect(after.blocks[here.n]!.goals.some((one) => one.id === id && one.kind !== "repaso"), `${id} on ${today}`).toBe(true);
          }
        }
      }
    }
    expect(taps).toBeGreaterThan(10);
  });
});

describe("the answers", () => {
  it("are read back as they were saved, and drop a card that is no longer in the library", () => {
    expect(readAnswers(JSON.parse(JSON.stringify(base)))).toEqual(base);
    expect(readAnswers({ ...base, known: ["rod-atras", "retirado", "rod-atras"], out: { retirado: "2026-10-01" }, more: { retirado: 1 }, started: ["paloma", "otra"] })).toMatchObject({ known: ["rod-atras"], out: {}, more: {}, started: ["paloma"] });
    expect(readAnswers({ ...base, name: "Ana" })).toBeNull();
    expect(readAnswers(null)).toBeNull();
  });

  it.each([
    ["to", { to: "2026-09-14" }], ["to", { to: "2028-01-01" }], ["main", { main: "2027-07-01" }], ["trials", { trials: ["2026-01-01"] }],
    ["off", { off: [{ from: "2027-01-02", to: "2027-01-01", name: "x" }] }], ["days", { days: [] }], ["days", { days: [1, 1] }], ["minutes", { minutes: 10 }],
    ["girls", { girls: 0 }], ["wish", { wish: ["rod-atras", "bar-salto", "pin-pared", "rue-lateral"] }], ["from", { from: "2026-02-30" }],
    // Without four digits the days stop adding up: the year would never end, and the server with it.
    ["from", { from: "0000-01-01", to: "0000-06-01", main: null, trials: [] }], ["to", { from: "9998-11-26", to: "9999-12-31", main: null, trials: [] }],
    ["off", { off: [{ from: "0002-01-02", to: "2027-01-01", name: "x" }] }], ["out", { out: { "rod-atras": "0000-01-01" } }], ["since", { since: "0000-01-01" }],
  ])("refuse a wrong %s", (path, change) => {
    const read = seasonAnswersSchema.safeParse({ ...base, ...change });
    expect(read.success).toBe(false);
    expect(read.error!.issues.map((issue) => issue.path[0])).toContain(path);
  });

  it("know when Easter is, and which holidays fall inside", () => {
    expect([2026, 2027, 2028, 2030].map(easter)).toEqual(["2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21"]);
    expect(usualHolidays("2026-09-14", "2027-06-25", "ES").map(({ name }) => name)).toEqual(["Fiesta del 12 de octubre", "Puente de diciembre", "Navidad", "Semana Santa"]);
    expect(usualHolidays("2027-01-04", "2027-06-25", "MX").map(({ name }) => name)).toEqual(["Navidad", "Semana Santa"]);
  });

  it("start from what the club knows of the group, inside what is allowed", () => {
    const first = firstAnswers({ today: "2026-12-27", country: "ES", days: [4, 2, 4], minutes: 92, girls: 40, youngest: 2 });
    expect(first).toMatchObject({ from: "2026-12-27", to: "2027-06-25", days: [2, 4], minutes: 90, girls: 24, youngest: 3, main: null });
    expect(seasonAnswersSchema.safeParse(first).success).toBe(true);
    expect(firstAnswers({ today: "2027-05-03", country: null, days: [], minutes: null, girls: 0, youngest: null }).to).toBe("2028-06-25");
    // Any day of the year, what the form opens with can be saved.
    for (let date = "2027-01-01"; date <= "2027-12-31"; date = plus(date, 3)) {
      expect(seasonAnswersSchema.safeParse(firstAnswers({ today: date, country: "ES", days: [2], minutes: 60, girls: 9, youngest: 8 })).success, date).toBe(true);
    }
  });

  it("the next season starts where the last one ended", () => {
    const next = firstAnswers({ today: "2027-09-06", country: "ES", days: [2, 4], minutes: 60, girls: 12, youngest: 8, before: beginners });
    expect(next.known).toEqual(expect.arrayContaining(["rue-lateral", "bar-salto", "rod-adelante", "pin-pared"]));
    expect(next.known.length).toBeGreaterThan(withSteps(beginners.known).size + 10);
  });

  it("changed in January, the year goes on from there with what they had learnt", () => {
    const today = "2027-01-20";
    const form = answersToday(base, today);
    expect(form.known).toEqual(expect.arrayContaining(["par-vuelta-atras", "bar-vertical", "rue-rondada"]));
    expect(form.known).not.toContain("bar-rondada");
    expect(form.started).toEqual(expect.arrayContaining(["paloma", "puente", "rol", "arco"]));
    const saved = answersFrom({ ...form, days: [1, 3] }, today);
    expect(saved).toMatchObject({ since: "2027-01-18", out: {}, days: [1, 3] });
    const season = buildSeason(saved);
    expect(season.weeks.filter(({ over }) => over).every(({ sunday, block, classes }) => sunday < "2027-01-18" && block === null && classes.every(({ goals }) => !goals.length))).toBe(true);
    // The stages do not move: it is not September again.
    const stage = (year: typeof season, date: string) => year.weeks.find(({ monday }) => monday === mondayOf(date))!.stage;
    for (const date of ["2027-02-01", "2027-03-08", "2027-04-26", "2027-05-22"]) expect(stage(season, date), date).toBe(stage(buildSeason(base), date));
    const again = new Set(season.blocks.flatMap(({ goals, own }) => [...goals.filter(({ kind }) => kind === "nuevo").map(({ id }) => id), ...own.map(({ id }) => id)]));
    for (const id of [...form.known, ...form.started]) expect(again.has(id), id).toBe(false);
    expect(season.weeks.some(({ first }) => first)).toBe(false);
  });

  it("a season that has not begun is saved as it is written", () => {
    const saved = answersFrom({ ...base, from: "2027-01-11", out: { "rod-atras": "2027-01-12" }, more: { "rod-atras": 1 } }, "2026-12-27");
    expect(saved).toMatchObject({ since: null, out: {}, more: {}, started: [] });
    expect(answersToday(base, "2026-09-16")).toBe(base);
  });

  it("another level keeps only what suits it", () => {
    const saved = answersFrom({ ...beginners, who: "peques" }, "2026-09-14");
    expect(saved).toMatchObject({ main: null, trials: [], wish: [] });
    const up = answersFrom({ ...answersToday(base, "2027-01-20"), who: "base1" }, "2027-01-20");
    expect(up.started.every((id) => NO_CARD.base1!.some((one) => one.id === id))).toBe(true);
  });

  it("has every thing it names in the library", () => {
    const ids = new Set(EXERCISES.map(({ id }) => id));
    const named = (Object.keys(ROUTINE) as Who[]).flatMap((who) => [...ROUTINE[who]!.flatMap((one) => one.ids), ...NO_CARD[who]!.flatMap(({ needs, card: own }) => [...(needs ?? []), ...(own ? [own] : [])])]);
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
    for (const who of Object.keys(ROUTINE) as Who[]) {
      // Nothing without a card is left out of the routine, and nothing in the routine is without its entry.
      expect(new Set(ROUTINE[who]!.flatMap(({ own }) => own ?? []))).toEqual(new Set(NO_CARD[who]!.map(({ id }) => id)));
    }
    expect(plus("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("leaves room in the class for what is done besides the exercises, without dropping a goal", () => {
    const busy: SeasonAnswers = { ...base, who: "base2", minutes: 90, days: [2, 4], known: [...USUAL_KNOWN.base2] };
    const classes = buildSeason(busy).weeks.flatMap((week) => (week.stage === "aprender" || week.stage === "partes" ? week.classes.map((one) => ({ one, load: week.load })) : []));
    const others = ({ own, routine }: (typeof classes)[number]["one"]) => (own ? 1 : 0) + (routine?.length ?? 0);
    const crowded = classes.filter(({ one, load }) => one.goals.length && others(one) && classOf(busy, one.goals, load).free < others(one) * OTHER_MINUTES);
    expect(crowded.length).toBeGreaterThan(0);
    for (const { one, load } of crowded) {
      const draft = classOf(busy, one.goals, load, others(one));
      expect(draft.free).toBeGreaterThanOrEqual(others(one) * OTHER_MINUTES);
      expect([...draft.goals].sort()).toEqual([...one.goals].sort());
      expect(draft.parts.reduce((all, { minutes }) => all + minutes, 0) + draft.free).toBe(90);
    }
  });
});
