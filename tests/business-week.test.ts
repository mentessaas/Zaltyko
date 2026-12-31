import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BUSINESS_WEEK_FLAG, isBusinessWeekEnabled, mayUseBusinessWeek } from "@/modules/business-week/config";
import { adviceFor, isAdviceId, type Advice, type AdviceId } from "@/modules/business-week/domain/advice";
import type { ClubFacts, WeekGymnast, WeekMark, WeekRequest } from "@/modules/business-week/domain/facts";
import { buildWeek, MOST } from "@/modules/business-week/domain/week";
import { weekdayOf } from "@/modules/group-season/domain/words-of-days";

import { factsOf, INVENTED_CLUBS, plus } from "./helpers/invented-clubs";

const LEVANTE = INVENTED_CLUBS.find(({ id }) => id === "levante")!;
const base = factsOf(LEVANTE, "2027-01-11");
/** One group with room, and nothing else to say. */
const quiet: ClubFacts = { ...base, gymnasts: [], requests: [], debts: [], lists: { count: 0, id: null, name: null }, groups: [{ ...base.groups[1]!, id: "g", name: "Iniciación", capacity: 14, taken: 5 }] };
const gymnast = (id: string, more: Partial<WeekGymnast> = {}): WeekGymnast => ({
  id, name: `Vega${id}`, paused: false, born: "2018-05-01", family: `f${id}`, guardian: "Marta", phone: null, group: "g", from: "2025-09-08", to: null, seen: [], ...more,
});
const class_ = (day: string, here: boolean, excused = false) => ({ day, here, excused });
const five = ["1", "2", "3", "4", "5"].map((id) => gymnast(id));
const request = (id: string, more: Partial<WeekRequest> = {}): WeekRequest => ({ id, asks: "Raquel", phone: "600123123", email: "r@example.com", gymnast: "Mía", year: 2018, on: "2027-01-08", answered: null, ...more });
/** The currency is written with a space that does not break. */
const plain = <T>(one: T): T => (one ? (JSON.parse(JSON.stringify(one).replaceAll("\u00a0", " ")) as T) : one);
const find = (facts: ClubFacts, id: AdviceId) => plain(adviceFor(facts).find((one) => one.id === id));
const mark = (advice: AdviceId, about: string[], on: string, state: WeekMark["state"] = "done"): WeekMark => ({ advice, about, on, state });

describe("the switch and who may see it", () => {
  it("is off unless it is turned on, and needs the new look", () => {
    expect(isBusinessWeekEnabled({})).toBe(false);
    expect(isBusinessWeekEnabled({ [BUSINESS_WEEK_FLAG]: "true" })).toBe(false);
    expect(isBusinessWeekEnabled({ [BUSINESS_WEEK_FLAG]: "true", ZALTYKO_NEW_UI_ENABLED: "true" })).toBe(true);
    expect(readFileSync(".env.example", "utf8")).toContain(`${BUSINESS_WEEK_FLAG}=false`);
  });
  it("is for who sees the money and the families of every site", () => {
    const may = (role: string, locationScopeMode = "all") => mayUseBusinessWeek({ role, locationScopeMode });
    expect([may("owner"), may("admin"), may("manager"), may("coach"), may("admin", "selected"), mayUseBusinessWeek(null)]).toEqual([true, true, false, false, false, false]);
  });
});

it("knows its own advice and nothing that every object has", () => {
  expect(["cobrar", "toString", "constructor", "__proto__", ""].map(isAdviceId)).toEqual([true, false, false, false, false]);
});

describe("whoever has written", () => {
  it("is offered the group of her age with a day that is in the timetable", () => {
    const one = find({ ...quiet, gymnasts: five, requests: [request("r")] }, "contestar")!;
    expect(one).toMatchObject({ title: "Contesta hoy a Raquel", why: "Pidió una prueba para Mía hace 3 días y sigue sin respuesta.", open: { place: "requests" } });
    expect(one.people[0]).toMatchObject({ name: "Raquel", line: "Mía, de 2018. Escribió hace 3 días. Hay sitio en Iniciación", phone: "600123123" });
    expect(one.people[0]!.text).toBe("Hola, Raquel. Soy Clara, de Club Levante. Gracias por escribirnos y perdona la espera. Para Mía tenemos sitio en Iniciación, lunes y miércoles a las 18:00. ¿Te viene bien que pruebe el miércoles 13 de enero, a las 18:00? Solo hace falta ropa cómoda y, si tiene el pelo largo, recogido.");
  });
  it("is told that there is no place, and never one that was already offered", () => {
    const facts = { ...quiet, gymnasts: five, groups: [{ ...quiet.groups[0]!, capacity: 6 }], requests: [request("a"), request("b", { asks: "Ana", on: "2027-01-10" })] };
    const [a, b] = find(facts, "contestar")!.people;
    expect(a!.text).toContain("tenemos sitio en Iniciación");
    expect(b!.text).toContain("no queda sitio");
    expect(b!.text).not.toContain("perdona la espera");
  });
  it("is asked when she can come if nobody knows the ages or how many fit", () => {
    for (const facts of [{ ...quiet, requests: [request("r")] }, { ...quiet, gymnasts: five, requests: [request("r", { year: null })] }, { ...quiet, gymnasts: five, groups: [{ ...quiet.groups[0]!, capacity: null }], requests: [request("r")] }]) {
      const [person] = find(facts, "contestar")!.people;
      expect(person!.text).toContain("¿Qué tardes te vienen bien?");
      expect(person!.line).not.toContain("sitio");
    }
  });
  it("is not told of a place that the line already has", () => {
    const facts = { ...quiet, gymnasts: five, groups: [{ ...quiet.groups[0]!, capacity: 7, kept: 2 }], requests: [request("r")] };
    expect(find(facts, "contestar")!.people[0]!.text).toContain("no queda sitio");
  });
  it("never starts in a group that competes", () => {
    const facts = { ...quiet, gymnasts: five, groups: [{ ...quiet.groups[0]!, competes: true }], requests: [request("r")] };
    expect(find(facts, "contestar")!.people[0]!.text).not.toContain("Iniciación");
  });
  it("answered here is not asked again, and is called five days later if it is still open", () => {
    const facts = (today: string) => ({ ...quiet, today, gymnasts: five, requests: [request("r")], marks: [mark("contestar", ["r"], "2027-01-11")] });
    expect(find(facts("2027-01-12"), "contestar") ?? find(facts("2027-01-12"), "decidir")).toBeUndefined();
    expect(find(facts("2027-01-18"), "decidir")).toMatchObject({ title: "Llama a Raquel, que no ha dicho si se apunta", why: "Le contestaste hace 7 días y su solicitud sigue abierta." });
    // One more that arrives is not hidden by the first.
    expect(find({ ...facts("2027-01-13"), requests: [request("r"), request("new")] }, "contestar")!.about).toEqual(["new"]);
  });
});

describe("whoever stops coming", () => {
  const gone = (days: string[], more: Partial<WeekGymnast> = {}) => gymnast("9", { name: "Luna", seen: [class_("2026-12-09", true), ...days.map((day) => class_(day, false))], ...more });
  it("is called after three classes in a row and twelve days, and not after the holidays", () => {
    expect(find({ ...quiet, gymnasts: [gone(["2026-12-21", "2027-01-08"])] }, "ausentes")).toBeUndefined();
    expect(find({ ...quiet, gymnasts: [gone(["2027-01-04", "2027-01-06", "2027-01-08"])] }, "ausentes")).toBeUndefined();
    // The three days before Christmas, seen on the first Monday of January.
    expect(find({ ...quiet, today: "2027-01-04", gymnasts: [gone(["2026-12-16", "2026-12-18", "2026-12-21"])] }, "ausentes")).toBeUndefined();
    const one = find({ ...quiet, gymnasts: [gone(["2026-12-14", "2026-12-21", "2027-01-08"])] }, "ausentes")!;
    expect(one).toMatchObject({ title: "Llama a la familia de Luna", why: "Ha faltado a las últimas tres clases." });
    expect(one.people[0]).toMatchObject({ name: "Marta", line: "Luna, Iniciación. Ha faltado a las últimas tres clases" });
    expect(find({ ...quiet, open: false, gymnasts: [gone(["2026-12-14", "2026-12-21", "2027-01-08"])] }, "ausentes")).toBeUndefined();
  });
  it("gets the call and not the bill, and two of the same family are one call", () => {
    const days = ["2026-12-14", "2026-12-21", "2027-01-08"];
    const facts = { ...quiet, gymnasts: [gone(days), gone(days, { id: "8", name: "Vera" })], debts: [{ family: "f9", payer: "Marta", phone: null, gymnasts: ["Luna"], cents: 4000, since: "2026-12-05", months: ["2026-12"], group: "g" }] };
    const one = find(facts, "ausentes")!;
    expect(one.title).toBe("Llama a la familia de Luna y Vera");
    expect(one.people).toHaveLength(1);
    expect(one.people[0]!.text).toContain("Luna y Vera no han venido a las últimas tres clases y quería saber cómo están.");
    expect(find(facts, "cobrar")).toBeUndefined();
  });
  it("of age answers for herself, and one with no family written down is still called", () => {
    const days = ["2026-12-14", "2026-12-21", "2027-01-08"];
    const adult = find({ ...quiet, gymnasts: [gone(days, { born: "1990-01-01", guardian: null, family: null })] }, "ausentes")!;
    expect(adult).toMatchObject({ title: "Llama a Luna", people: [{ name: "Luna" }] });
    expect(adult.people[0]!.text).toContain("Hola, Luna. Soy Clara, de Club Levante. No has venido a las últimas tres clases y quería saber cómo estás.");
    const alone = find({ ...quiet, director: null, gymnasts: [gone(days, { guardian: null, family: null })] }, "ausentes")!;
    expect(alone.people[0]).toMatchObject({ name: "Familia de Luna" });
    expect(alone.people[0]!.text).toContain("Hola. Te escribo de Club Levante. Luna no ha venido");
  });
  it("is not called while her place is kept for her, nor is her mother if she is of age", () => {
    const days = ["2026-12-14", "2026-12-21", "2027-01-08"];
    expect(find({ ...quiet, gymnasts: [gone(days, { paused: true })] }, "ausentes")).toBeUndefined();
    const phone = (more: Partial<WeekGymnast>) => find({ ...quiet, gymnasts: [gone(days, { phone: "600123123", ...more })] }, "ausentes")!.people[0]!.phone;
    expect([phone({}), phone({ born: "2007-01-01" }), phone({ born: "2007-01-01", guardian: "Luna" })]).toEqual(["600123123", null, "600123123"]);
  });
  it("keeps a name of two words whole", () => {
    const one = find({ ...quiet, gymnasts: [gone(["2026-12-14", "2026-12-21", "2027-01-08"], { name: "María José", guardian: "Juan Carlos" })] }, "ausentes")!;
    expect(one.title).toBe("Llama a la familia de María José");
    expect(one.people[0]!.text).toMatch(/^Hola, Juan Carlos\. /);
  });
  it("is left in peace for three weeks after the call", () => {
    const facts = (today: string) => ({ ...quiet, today, gymnasts: [gone(["2026-12-14", "2026-12-21", "2027-01-08"])], marks: [mark("ausentes", ["9"], "2027-01-11")] });
    expect(find(facts("2027-01-25"), "ausentes")).toBeUndefined();
    expect(find(facts("2027-02-01"), "ausentes")).toBeDefined();
  });
});

describe("a group that empties", () => {
  const left = ["6", "7", "8"].map((id) => gymnast(id, { to: "2026-12-20" }));
  it("is looked at, and nobody new is sent there if there is another one", () => {
    const other = { ...quiet.groups[0]!, id: "h", name: "Otro", fee: 4000 };
    const facts = { ...quiet, groups: [...quiet.groups, other], gymnasts: [...five, ...left, ...["a", "b", "c"].map((id) => gymnast(id, { group: "h" }))], requests: [request("r")] };
    expect(find(facts, "fuga")).toMatchObject({ title: "Mira qué pasa en Iniciación", why: "En dos meses se han ido tres de ocho. En el resto del club, nadie." });
    expect(find(facts, "contestar")!.people[0]!.line).toContain("Hay sitio en Otro");
  });
  it("is not one that was closed, nor one that somebody left for another", () => {
    expect(find({ ...quiet, gymnasts: [...left, ...five.slice(0, 2)] }, "fuga")).toBeUndefined();
    expect(find({ ...quiet, gymnasts: [...five, ...left.map((one) => ({ ...one, to: null }))] }, "fuga")).toBeUndefined();
  });
});

describe("the rest", () => {
  it("asks for a fee with a week of delay, by family", () => {
    const debt = { family: "f1", payer: "Ana", phone: null, gymnasts: ["Noa", "Vera"], cents: 8050, since: "2026-11-05", months: ["2026-11", "2026-12", "2026-12"], group: "g" };
    const one = find({ ...quiet, debts: [debt, { ...debt, family: "f2", since: "2027-01-06" }] }, "cobrar")!;
    expect(one).toMatchObject({ title: "Pide 80,50 € que faltan por cobrar", why: "Hay una familia con más de una semana de retraso. La cuota más antigua es de noviembre." });
    expect(one.people[0]!.text).toBe("Hola, Ana. Soy Clara, de Club Levante. Nos salen pendientes las cuotas de noviembre y diciembre de Noa y Vera: 80,50 € en total. Si ya está hecho, dímelo y lo corrijo. Y si necesitas otra fecha, me dices.");
  });
  it("does not take a list that was pasted for families that have just arrived", () => {
    const old = gymnast("0", { from: "2025-09-08" });
    const began = (n: number) => Array.from({ length: n }, (_, k) => gymnast(`n${k}`, { from: "2026-12-10" }));
    expect(find({ ...quiet, gymnasts: [old, ...began(2)] }, "nuevas")!.people).toHaveLength(2);
    expect(find({ ...quiet, gymnasts: [old, ...began(40)] }, "nuevas")).toBeUndefined();
    expect(find({ ...quiet, gymnasts: began(2) }, "nuevas")).toBeUndefined();
  });
  it("offers the link only to a club that can have it and does not", () => {
    expect(find({ ...quiet, gymnasts: five, link: null }, "enlace")).toMatchObject({ open: { main: true } });
    for (const facts of [{ ...quiet, gymnasts: five }, { ...quiet, gymnasts: five, link: null, requests: null }, { ...quiet, link: null }]) expect(find(facts, "enlace")).toBeUndefined();
  });
  it("speaks of the school year only where it goes from September to June, and of a Spanish law only in Spain", () => {
    const may = { ...factsOf(LEVANTE, "2027-05-10") };
    expect(find(may, "renovar")).toBeDefined();
    expect(find({ ...may, country: "CO", course: null }, "renovar")).toBeUndefined();
    const january = { ...base, country: "MX", groups: base.groups.map((group) => ({ ...group, taken: 4 })) };
    expect(find(january, "amiga")!.sources.some(({ kind }) => kind === "ley")).toBe(false);
  });
  it("says nothing of an empty club, and does not break", () => {
    const week = buildWeek({ ...quiet, groups: [], link: null, director: null });
    expect(week).toEqual({ queue: [], others: [], health: { gymnasts: 0, fill: null, change: 0, owed: 0, months: [] } });
  });
});

describe("no more than three a week", () => {
  const marea = INVENTED_CLUBS.find(({ id }) => id === "marea")!;
  it("counts what she has already done or left for another week", () => {
    const queue = (marks: WeekMark[]) => buildWeek(factsOf(marea, "2027-01-11", marks)).queue;
    const all = queue([]);
    expect(all).toHaveLength(MOST);
    const one = queue([mark(all[0]!.id, all[0]!.about, "2027-01-11")]);
    expect(one.map(({ id }) => id)).toEqual(all.slice(1).map(({ id }) => id));
    expect(queue(all.map(({ id, about }, n) => mark(id, about, "2027-01-11", n ? "later" : "done")))).toEqual([]);
    // What was put off is back on the next Monday.
    expect(buildWeek(factsOf(marea, "2027-01-18", all.map(({ id, about }) => mark(id, about, "2027-01-15", "later")))).queue).toHaveLength(MOST);
  });
  it("gives one of each area, and leaves the rest closed", () => {
    const { queue, others } = buildWeek(factsOf(marea, "2027-01-11"));
    expect(new Set(queue.map(({ area }) => area)).size).toBe(queue.length);
    expect(others.some((one) => queue.includes(one))).toBe(false);
  });
});

const NUMBERS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const words = (one: Advice) => [one.title, one.why, one.mind ?? "", one.money?.how ?? "", one.message?.to ?? "", one.message?.text ?? "", ...one.steps, ...one.people.flatMap(({ line, name, text }) => [line, name, text ?? ""])];

describe("every day of a course in four invented clubs", () => {
  it.each(INVENTED_CLUBS.map((club) => [club.tag, club] as const))("%s", (_, club) => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (let day = "2026-09-14"; day <= "2027-07-31"; day = plus(day, 3)) {
      const facts = factsOf(club, day);
      const all = adviceFor(facts);
      const { queue, health } = buildWeek(facts);
      const check = (good: boolean, what: string, more = "") => { if (!good && wrong.length < 20) wrong.push(`${day} ${what} ${more}`); };
      check(queue.length <= MOST, "más de tres");
      check(health.gymnasts === club.girls.filter((girl) => girl.from <= day && (!girl.to || girl.to > day)).length, "gimnastas");
      const wrote = new Map<string, string>();
      const promised = new Map<string, number>();
      for (const one of all) {
        seen.add(one.id);
        check(one.title.length <= 82 && one.minutes > 0 && one.steps.length > 0 && one.sources.length > 0 && one.about.length > 0, "ficha", one.id);
        check(one.area !== "servicio" || (!one.money && !/€|cuota/.test(`${one.title} ${one.why}`)), "pone precio a una gimnasta", one.title);
        for (const text of words(one)) {
          check(!/undefined|NaN|null|\[object|Infinity|(?<!:)\/\/|\bg\d|\bf\d/.test(text.replace(/https:\S+/g, "")), "palabra rota", text);
          check(!/ {2}|\.\.|,,| \.|¿¿/.test(text), "puntuación", text);
          check(!/\buna (grupo|mes|elemento)\b|\bun (familia|plaza|cuota|clase)\b|\by (I(?![aeo])|Hi)/.test(text), "concordancia", text);
          check(!/\bniñas?\b|apuntada\b|contenta|bienvenida|guapa/i.test(text), "da por hecho que es chica", text);
          for (const [, name, n, month] of text.matchAll(/(lunes|martes|miércoles|jueves|viernes|sábado|domingo) (\d+) de ([a-z]+)/g)) {
            const months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
            const near = [-1, 0, 1].map((k) => `${Number(day.slice(0, 4)) + k}-${String(months.indexOf(month!) + 1).padStart(2, "0")}-${n!.padStart(2, "0")}`);
            check(near.some((date) => weekdayOf(date) === name && Math.abs(Date.parse(date) - Date.parse(day)) < 70 * 86_400_000), "día de la semana", text);
          }
        }
        for (const { id, text } of one.people) {
          if (!text) continue;
          // One message for each family: gymnasts and families go by hers.
          const family = facts.gymnasts.find((girl) => girl.id === id)?.family ?? id;
          check(!wrote.has(family), `dos mensajes a la vez: ${one.id} y ${wrote.get(family)}`, text);
          wrote.set(family, one.id);
          const group = facts.groups.find(({ name }) => text.includes(`tenemos sitio en ${name},`));
          if (group) {
            promised.set(group.id, (promised.get(group.id) ?? 0) + 1);
            check(!group.competes, "manda a competir a quien empieza", text);
            check(!group.next || text.includes(`el ${weekdayOf(group.next.day)} `), "otro día", text);
          }
        }
        if (one.id === "ausentes") {
          for (const id of one.about) {
            const girl = facts.gymnasts.find((each) => each.id === id)!;
            const run = [...girl.seen].reverse().findIndex(({ here }) => here);
            check(girl.to === null && (run === -1 ? girl.seen.length : run) >= 2, "no falta", girl.name);
          }
        }
        if (one.id === "fuga") {
          const gone = facts.gymnasts.filter((girl) => girl.group === one.group && girl.to && Date.parse(day) - Date.parse(girl.to) < 60 * 86_400_000);
          check(one.why.startsWith(`En dos meses se han ido ${NUMBERS[gone.length] ?? gone.length} de `), "bajas", one.why);
        }
        if (one.id === "cobrar") check(one.stake === facts.debts.filter(({ family }) => one.about.includes(family)).reduce((sum, { cents }) => sum + cents, 0), "deuda");
      }
      for (const [id, times] of promised) { const group = facts.groups.find((each) => each.id === id)!; check(times <= group.capacity! - group.taken, "promete dos veces la misma plaza", group.name); }
      const leaving = all.find(({ id }) => id === "fuga")?.group;
      const name = facts.groups.find(({ id }) => id === leaving)?.name;
      if (name) for (const one of all.filter(({ id }) => id === "amiga" || id === "horario")) check(!one.message!.text.includes(`${name}`), "llena el grupo que se vacía", one.title);
    }
    expect(wrong).toEqual([]);
    expect(seen.size).toBeGreaterThan(5);
  });
});
