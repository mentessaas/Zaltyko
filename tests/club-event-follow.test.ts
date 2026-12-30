import { describe, expect, it } from "vitest";

import type { EventPoster } from "@/modules/club-events/domain/club-event";
import { askThrough, calendarFile } from "@/modules/club-events/domain/follow";
import { buildMacroSeason, eventIn, macroAnswersSchema, sameDay, withEvent, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { answersOf, draftOf, seasonAnswersSchema } from "@/modules/group-season/domain/answers";

const poster: EventPoster = {
  kind: "competition", discipline: "gaf", title: "II Trofeo; Marea, «peques»", organiser: "Club Marea", organiserCountry: "España", logoUrl: null, startsOn: "2027-02-27", endsOn: "2027-02-28",
  startsAt: "09:30", place: "Pabellón Marea, pista 2", closesOn: "2027-02-10", priceCents: null, teamPriceCents: null, currency: "EUR", places: null, clubPlaces: null,
  asksJudge: false, details: null, contact: "Marta, 612 345 678", categories: [],
};

describe("asking whoever organises", () => {
  const ask = (contact: string | null, currency = "EUR") => askThrough({ contact, currency });
  it.each([
    ["Marta, 612 345 678", { whatsapp: "34612345678", phone: "612345678", mail: null }],
    ["+34 612-345-678 (tardes)", { whatsapp: "34612345678", phone: "+34612345678", mail: null }],
    ["0034612345678", { whatsapp: "34612345678", phone: "+34612345678", mail: null }],
    // A telephone of a house is not on WhatsApp, and of another country nobody knows how it begins.
    ["952 12 34 56", { whatsapp: null, phone: "952123456", mail: null }],
    ["Marta marta.ruiz@club-marea.es", { whatsapp: null, phone: null, mail: "marta.ruiz@club-marea.es" }],
    ["marta2027@club.es o 712345678.", { whatsapp: "34712345678", phone: "712345678", mail: "marta2027@club.es" }],
    // What comes after the number is not part of it, and one address is one address.
    ["612 345 678 (17-20 h)", { whatsapp: "34612345678", phone: "612345678", mail: null }],
    ["Tel. (+34) 612 34 56 78 17-20h", { whatsapp: "34612345678", phone: "612345678", mail: null }],
    ["+351 912 345 678", { whatsapp: "351912345678", phone: "+351912345678", mail: null }],
    ["marta@club.es/pepe@club.es", { whatsapp: null, phone: null, mail: "marta@club.es" }],
    ["@clubmarea", { whatsapp: null, phone: null, mail: null }],
    ["Grupo de las 10:30, sala 4", { whatsapp: null, phone: null, mail: null }],
    [null, { whatsapp: null, phone: null, mail: null }],
  ])("%s", (contact, found) => expect(ask(contact)).toEqual(found));
  it("a Mexican mobile, only when the event is in pesos", () => {
    expect(ask("55 1234 5678", "MXN")).toEqual({ whatsapp: "525512345678", phone: "5512345678", mail: null });
    expect(ask("55 1234 5678")).toEqual({ whatsapp: null, phone: "5512345678", mail: null });
  });
});

describe("the days in her calendar", () => {
  const text = calendarFile(poster, new Date("2026-12-28T20:00:00Z"));
  const lines = text.split("\r\n");
  const whole = text.replaceAll("\r\n ", "").split("\r\n");

  it("are the event, whole, and the last one to enter", () => {
    expect(whole.filter((line) => /^DT(START|END)/.test(line))).toEqual([
      "DTSTART;VALUE=DATE:20270227", "DTEND;VALUE=DATE:20270301", "DTSTART;VALUE=DATE:20270210", "DTEND;VALUE=DATE:20270211",
    ]);
    expect(whole).toContain("SUMMARY:II Trofeo\\; Marea\\, «peques»\\, a las 09:30");
    expect(whole).toContain("LOCATION:Pabellón Marea\\, pista 2");
    expect(new Set(whole.filter((line) => line.startsWith("UID:"))).size).toBe(2);
    expect(calendarFile({ ...poster, closesOn: poster.startsOn }, new Date()).match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it("is a file that every calendar reads: short lines, and nothing written by a club begins one", () => {
    const long = calendarFile({ ...poster, title: "Ñandú ".repeat(20).trim(), place: "Sitio\nEND:VCALENDAR\r\nX-MALO:1" }, new Date());
    for (const line of [...lines, ...long.split("\r\n")]) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(long.replaceAll("\r\n ", "")).toContain(`SUMMARY:${"Ñandú ".repeat(20).trim()}`);
    expect(long.split("\r\n").filter((line) => /^(END:VCALENDAR|X-MALO)/.test(line))).toEqual(["END:VCALENDAR"]);
  });
});

describe("the event in a macrocycle", () => {
  const ID = "a0000000-0000-4000-8000-000000000002";
  const OTHER = "a0000000-0000-4000-8000-000000000003";
  const answers: MacroAnswers = {
    who: "base3", programme: "rfeg-2027", from: "2026-09-14", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [{ date: "2027-05-08", name: "Autonómico" }],
    off: [], days: [2, 4], minutes: 90, girls: 9, youngest: 8, picks: {}, exercises: [], own: null, asks: [], controls: [], past: [],
  };
  const event = { id: ID, name: "Trofeo Marea", date: "2027-02-27" };
  const TODAY = "2026-12-28";

  it("what comes out is what the form would save, and the plan competes that day", () => {
    const next = withEvent(answers, event, false, TODAY);
    const read = macroAnswersSchema.parse(next);
    expect(read.meets).toEqual([{ date: "2027-02-27", name: "Trofeo Marea", event: ID }, { date: "2027-05-08", name: "Autonómico" }]);
    expect(eventIn(read, ID)).toEqual({ main: false, date: "2027-02-27" });
    const week = buildMacroSeason(read).weeks.find(({ meets }) => meets.some(({ date }) => date === "2027-02-27"));
    expect(week?.meets[0]).toMatchObject({ name: "Trofeo Marea", kind: "control" });
    // What is behind stays as it was planned.
    expect(read.past).toEqual([{ until: "2026-12-28", was: { meets: answers.meets } }]);
  });

  it("on a day that already has one it is the same one, also the main one", () => {
    expect(sameDay(answers, { id: ID, date: "2027-05-08" })).toBe("Autonómico");
    expect(sameDay(answers, { id: ID, date: "2027-06-21" })).toBe("Nacional Base");
    expect(sameDay(answers, event)).toBeNull();
    expect(sameDay(withEvent(answers, event, false, TODAY), event)).toBeNull();
    expect(withEvent(answers, { ...event, date: "2027-05-08" }, false, TODAY).meets).toEqual([{ date: "2027-05-08", name: "Trofeo Marea", event: ID }]);
    expect(withEvent(answers, { ...event, date: "2027-06-21" }, false, TODAY)).toMatchObject({ main: "2027-06-21", name: "Trofeo Marea", mainEvent: ID, meets: answers.meets, to: answers.to });
  });

  it("the main one moves with its day, and the one that it took the place of keeps being an event", () => {
    const main = withEvent({ ...answers, mainEvent: OTHER }, { ...event, date: "2027-07-10" }, true, TODAY);
    expect(main).toMatchObject({ main: "2027-07-10", mainEvent: ID, to: "2027-08-04" });
    expect(main.meets.at(-1)).toEqual({ date: "2027-06-21", name: "Nacional Base", event: OTHER });
    const moved = withEvent(main, { ...event, date: "2027-07-03" }, false, TODAY);
    expect(moved).toMatchObject({ main: "2027-07-03", mainEvent: ID });
    expect(moved.meets).toEqual(main.meets);
  });

  it("what cannot be is said in words, and never saved", () => {
    const why = (next: MacroAnswers) => seasonAnswersSchema.safeParse(next).error?.issues[0]?.message;
    expect(why(withEvent(answers, { ...event, date: "2027-07-01" }, false, TODAY))).toBe("Las demás competiciones van antes de la principal.");
    expect(why(withEvent(answers, { ...event, date: "2026-09-01" }, false, TODAY))).toBe("Una competición queda fuera de la temporada.");
    expect(why(withEvent(answers, { ...event, date: "2027-12-01" }, true, TODAY))).toBe("Son demasiados meses: una temporada es un curso.");
    const full = { ...answers, meets: Array.from({ length: 6 }, (_, n) => ({ date: `2027-0${n + 1}-10`, name: `Control ${n}` })).slice(0, 5).concat({ date: "2027-06-10", name: "Otro" }) };
    expect(why(withEvent(full, event, false, TODAY))).toContain("Hasta 6 competiciones");
    expect(withEvent(answers, { ...event, name: "T".repeat(120) }, false, TODAY).meets[0]!.name).toHaveLength(40);
    // An emoji is never cut in two: the database refuses half of one.
    expect(withEvent(answers, { ...event, name: `${"T".repeat(39)}🏆` }, false, TODAY).meets[0]!.name).toBe("T".repeat(39));
  });

  it("the form keeps which one it is, and a season without competing never takes it", () => {
    const linked = withEvent(withEvent(answers, event, false, TODAY), { id: OTHER, name: "Final", date: "2027-06-21" }, false, TODAY);
    const draft = draftOf(linked);
    expect(seasonAnswersSchema.parse(answersOf(draft))).toEqual(linked);
    expect(seasonAnswersSchema.safeParse(answersOf({ ...draft, who: "iniciacion", minutes: 60 })).success).toBe(true);
  });
});
