import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { adviceFor, type AdviceId } from "@/modules/business-week/domain/advice";
import type { ClubFacts, WeekGymnast, WeekRequest } from "@/modules/business-week/domain/facts";
import { weekView } from "@/modules/business-week/domain/view";
import { CLUB_RULES_FLAG, isClubRulesEnabled } from "@/modules/club-rules/config";
import { courseOfCountry, monthOfCourse, monthsLeft, seasonOf, SPANISH_COURSE, type Course } from "@/modules/club-rules/domain/course";
import { clubRulesSchema, NO_RULES } from "@/modules/club-rules/domain/rules";
import { proposedName, wasHere } from "@/modules/extra-charges/domain/extra-charge";

import { factsOf, INVENTED_CLUBS } from "./helpers/invented-clubs";

const CHILE = courseOfCountry("CL")!;
const levante = (day: string, more: Partial<ClubFacts> = {}): ClubFacts => ({ ...factsOf(INVENTED_CLUBS.find(({ id }) => id === "levante")!, day), ...more });
const find = (facts: ClubFacts, id: AdviceId) => adviceFor(facts).find((one) => one.id === id);

it("is off unless it is turned on, and needs the new look", () => {
  expect(isClubRulesEnabled({ [CLUB_RULES_FLAG]: "true" })).toBe(false);
  expect(isClubRulesEnabled({ [CLUB_RULES_FLAG]: "true", ZALTYKO_NEW_UI_ENABLED: "true" })).toBe(true);
  expect(readFileSync(".env.example", "utf8")).toContain(`${CLUB_RULES_FLAG}=false`);
});

describe("the course", () => {
  it("is proposed only where it is known, and no country gets the one of Spain", () => {
    expect([courseOfCountry("es"), courseOfCountry("CO"), courseOfCountry("US"), courseOfCountry("toString")]).toEqual([SPANISH_COURSE, null, null, null]);
    expect(CHILE).toEqual({ start: 3, end: 12, ask: 11 });
  });
  it("counts the months that are left as it always did in Spain", () => {
    const before = (month: number) => (month >= 7 ? Math.min(10, 19 - month) : 7 - month);
    for (let month = 1; month <= 12; month += 1) expect(monthsLeft(`2027-${String(month).padStart(2, "0")}-15`, SPANISH_COURSE), String(month)).toBe(before(month));
    expect([monthsLeft("2027-03-10", CHILE), monthsLeft("2027-12-10", CHILE), monthsLeft("2027-01-10", CHILE), monthOfCourse("2027-01-10", CHILE)]).toEqual([10, 1, 10, null]);
  });
  it("names the season and says who was already here", () => {
    expect(seasonOf("2026-12-31", SPANISH_COURSE)).toEqual({ from: "2026-08-01", opens: "2026-06-01", name: "2026-27" });
    expect(seasonOf("2027-01-31", CHILE)).toEqual({ from: "2026-02-01", opens: "2025-12-01", name: "2026" });
    expect(seasonOf("2027-02-01", CHILE)).toEqual({ from: "2027-02-01", opens: "2026-12-01", name: "2027" });
    // A course that begins in January: its enrolments are of December.
    expect(seasonOf("2026-12-10", { start: 1, end: 11, ask: 10 })).toEqual({ from: "2026-12-01", opens: "2026-10-01", name: "2027" });
    expect(proposedName("enrolment", "2027-03-05", CHILE)).toBe("Matrícula 2027");
    expect([wasHere("2026-09-10", "2027-03-05", CHILE), wasHere("2026-09-10", "2027-03-05")]).toEqual([true, false]);
  });
  it("is one that makes sense for any three months, every day of two years", () => {
    for (let start = 1; start <= 12; start += 1) for (let end = 1; end <= 12; end += 1) {
      if (start === end) continue;
      const course: Course = { start, end, ask: end };
      for (let month = 0; month < 24; month += 1) {
        const day = `${2026 + Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}-15`;
        const { from, opens } = seasonOf(day, course);
        const days = (Date.parse(day) - Date.parse(from)) / 86_400_000;
        expect(days >= 0 && days < 366 && opens < from && monthsLeft(day, course) >= 1 && monthsLeft(day, course) <= 12, `${day} ${start}-${end}`).toBe(true);
      }
    }
  });
});

describe("the week of a club of each country", () => {
  it("asks who goes on in the month of its course, with its words", () => {
    const spain = find(levante("2027-05-10"), "renovar")!;
    expect(spain.message!.text).toContain("¿Contamos contigo en septiembre?");
    expect(spain.message!.text).toContain("te los decimos en junio");
    const chile = { country: "CL", currency: "CLP", course: CHILE };
    expect(find(levante("2027-05-10", chile), "renovar")).toBeUndefined();
    // The same club in November, as if its course were the one of Chile.
    const november = find(levante("2026-11-10", chile), "renovar")!;
    expect(november.message!.text).toContain("¿Contamos contigo en marzo?");
    expect(november.message!.text).toContain("te los decimos en diciembre");
    expect(JSON.stringify(november)).not.toMatch(/septiembre|junio|mayo/);
    expect(find(levante("2027-06-10", { country: "MX", course: courseOfCountry("MX") }), "renovar")!.message!.text).toContain("te los decimos en julio");
  });
  it("says nothing of a course that nobody has said", () => {
    for (const day of ["2026-09-14", "2026-11-10", "2027-05-10"]) for (const id of ["horario", "amiga", "renovar", "secundaria"] as const) expect(find(levante(day, { country: "CO", course: null }), id), `${id} ${day}`).toBeUndefined();
    const open = levante("2027-01-11");
    open.groups = open.groups.map((group) => ({ ...group, taken: 2 }));
    expect(JSON.stringify(weekView(open, "o", "/n"))).toContain("Hasta junio");
    const view = JSON.stringify(weekView({ ...open, country: "CO", course: null }, "o", "/n"));
    expect(view).toContain("es lo que hay en juego");
    expect(view).not.toMatch(/Hasta junio|todo el curso/);
  });
});

describe("women's artistic, men's artistic and rhythmic", () => {
  const base = levante("2027-01-11");
  const girl = (id: string, group: string): WeekGymnast => ({ id, name: `Vega${id}`, paused: false, born: "2018-05-01", family: `f${id}`, guardian: "Marta", phone: null, group, from: "2025-09-08", to: null, seen: [] });
  const request: WeekRequest = { id: "r", asks: "Raquel", phone: null, email: null, gymnast: "Mía", year: 2018, on: "2027-01-08", answered: null };
  const club = (...sports: Array<ClubFacts["groups"][number]["sport"]>): ClubFacts => ({
    ...base, debts: [], requests: [request],
    groups: sports.map((sport, n) => ({ ...base.groups[1]!, id: `g${n}`, name: `Grupo ${n}`, capacity: 14, taken: 3, competes: false, sport })),
    gymnasts: sports.flatMap((_, n) => [1, 2, 3].map((k) => girl(`${n}${k}`, `g${n}`))),
  });
  it("are never chosen for whoever asks for a trial", () => {
    const [person] = find(club("gaf", "gam", "gr"), "contestar")!.people;
    expect(person!.text).toContain("Tenemos sitio en artística femenina, artística masculina y rítmica. ¿Qué le apetece probar a Mía?");
    expect(person!.line).not.toContain("Grupo");
    expect(find(club("gam", "gam"), "contestar")!.people[0]!.text).toContain("tenemos sitio en Grupo 0");
  });
  it("have each its own to settle before the next course, and only those that the club has", () => {
    const may = (...sports: Parameters<typeof club>) => find({ ...club(...sports), today: "2027-05-10", groups: club(...sports).groups.map((one) => ({ ...one, competes: true })) }, "renovar")!.steps.join(" ");
    expect(may("gr")).toContain("En rítmica");
    expect(may("gr")).not.toContain("artística");
    expect(may("gaf", "gam")).toMatch(/En artística femenina.*En artística masculina/);
  });
});

describe("what the club does not want", () => {
  it("is not said, and hides nobody who owes behind it", () => {
    const facts = levante("2027-01-11");
    for (const { id } of adviceFor(facts)) expect(find({ ...facts, off: [id] }, id)).toBeUndefined();
    const gone = { ...facts.gymnasts[0]!, id: "x", family: "fx", paused: false, to: null, seen: ["2026-12-14", "2026-12-21", "2027-01-08"].map((day) => ({ day, here: false, excused: false })) };
    const debt = { family: "fx", payer: "Ana", phone: null, gymnasts: ["Luna"], cents: 4000, since: "2026-12-05", months: ["2026-12"], group: null };
    const one = { ...facts, open: true, marks: [], gymnasts: [gone], debts: [debt] };
    expect(find(one, "cobrar")).toBeUndefined();
    expect(find({ ...one, off: ["ausentes"] }, "cobrar")!.about).toEqual(["fx"]);
  });
  it("is kept only if it makes sense", () => {
    const good = { course: { start: 3, end: 12, ask: 11 }, off: ["amiga"], sports: { "a0000000-0000-4000-8000-000000000001": "gam" } };
    expect(clubRulesSchema.safeParse(good).success).toBe(true);
    expect(clubRulesSchema.safeParse(NO_RULES).success).toBe(true);
    for (const bad of [{ ...good, course: { start: 3, end: 3, ask: 1 } }, { ...good, course: { start: 0, end: 13, ask: 1 } }, { ...good, off: ["borrar"] }, { ...good, sports: { uno: "gam" } }, { ...good, sports: { "a0000000-0000-4000-8000-000000000001": "artistic" } }, { ...good, more: 1 }]) expect(clubRulesSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});
