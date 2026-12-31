import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LEOTARD_COLORS, LEOTARD_CUTS } from "@/lib/club-ui/design";
import { sportWords } from "@/modules/club-rules/domain/rules";
import { agesOf, BRING, trialGroup, trialRulesSchema, trialSettings } from "@/modules/club-rules/domain/trials";
import { isTrialBookingEnabled, TRIAL_BOOKING_FLAG } from "@/modules/trial-booking/config";
import { isFull, placesLeft } from "@/modules/trial-booking/application/offer";
import { bookingActionSchema, canDo, clubLine, createBookingSchema, safeName, suits, type BookingState, type BookingView, type TrialOption } from "@/modules/trial-booking/domain/booking";
import { bookingMail, type BookingMail } from "@/modules/trial-booking/domain/mails";
import { trialBookingText } from "@/modules/user-notices/domain/user-notice";

const look = { color: LEOTARD_COLORS[0], cut: LEOTARD_CUTS[0], shape: "leotard" as const };
const option = (id: string, more: Partial<TrialOption> = {}): TrialOption => ({ id, name: id, look, sport: "gaf", ages: [5, 8], competes: false, place: null, hours: "", days: [], full: false, ...more });
const ID = "a0000000-0000-4000-8000-000000000001";

it("is off unless it is turned on, with the rules of the club", () => {
  const all = { [TRIAL_BOOKING_FLAG]: "true", ZALTYKO_CLUB_RULES_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" };
  expect(isTrialBookingEnabled(all)).toBe(true);
  for (const one of Object.keys(all)) expect(isTrialBookingEnabled({ ...all, [one]: "false" })).toBe(false);
  expect(readFileSync(".env.example", "utf8")).toContain(`${TRIAL_BOOKING_FLAG}=false`);
});

describe("which groups", () => {
  const group = { id: ID, name: "Escuela", sport: "gr" as const, competes: false, ages: [5, 8] as [number, number] };
  it("are open unless they compete or something is missing to choose them, and the club has the last word", () => {
    expect(trialGroup(group, undefined)).toMatchObject({ on: true, wanted: true, most: 1 });
    expect(trialGroup({ ...group, sport: "gam" }, undefined).most).toBe(2);
    expect(trialGroup({ ...group, competes: true }, undefined).on).toBe(false);
    expect(trialGroup({ ...group, competes: true }, { groups: { [ID]: { on: true, most: 3 } } })).toMatchObject({ on: true, most: 3 });
    expect(trialGroup({ ...group, sport: null }, { groups: { [ID]: { on: true } } })).toMatchObject({ on: false, wanted: true });
    expect(trialGroup({ ...group, ages: null }, undefined).on).toBe(false);
    expect(trialGroup({ ...group, ages: null }, { groups: { [ID]: { ages: [3, 5] } } })).toMatchObject({ on: true, ages: [3, 5] });
  });
  it("say no age when there are few, and forget the two ends when there are many", () => {
    expect([agesOf([2019, 2018], 2027), agesOf([2019, 2018, 2021], 2027), agesOf([1990, 2017, 2018, 2018, 2018, 2019, 2019, 2024], 2027)]).toEqual([null, [6, 9], [8, 10]]);
  });
  it("suit by sport, age and whether they have competed", () => {
    const all = [option("a"), option("b", { sport: "gr" }), option("c", { competes: true }), option("d", { ages: [9, 12] })];
    const ids = (more: Partial<Parameters<typeof suits>[1]>) => suits(all, { sport: "gaf", born: 2019, experience: "none", year: 2027, ...more }).map(({ id }) => id);
    expect(ids({})).toEqual(["a"]);
    expect(ids({ experience: "competed" })).toEqual(["c"]);
    expect(ids({ sport: null })).toEqual(["a", "b"]);
    expect(ids({ born: 2018 })).toEqual(["d"]);
    expect(ids({ born: 2000 })).toEqual([]);
  });
  it("are full with who waits, and never when nobody has said how many fit", () => {
    expect([placesLeft({ capacity: 6, taken: 5, waiting: 1 }), isFull({ capacity: 6, taken: 5, waiting: 1 }), isFull({ capacity: 6, taken: 5, waiting: 0 }), isFull({ capacity: null, taken: 90, waiting: 0 })]).toEqual([0, true, false, false]);
  });
});

it("keeps of the rules only what the club has changed, and what makes sense", () => {
  expect(trialSettings(undefined)).toEqual({ cents: 0, hold: 48, auto: true, remind: true, bring: BRING });
  expect(trialSettings({ bring: { gr: "" }, hold: 24 })).toMatchObject({ hold: 24, bring: { ...BRING, gr: "" } });
  for (const bad of [{ hold: 12 }, { cents: -1 }, { groups: { uno: {} } }, { groups: { [ID]: { ages: [9, 5] } } }, { groups: { [ID]: { most: 0 } } }, { bring: { gr: "x".repeat(301) } }, { more: 1 }]) expect(trialRulesSchema.safeParse(bad).success, JSON.stringify(bad).slice(0, 60)).toBe(false);
  expect(sportWords("mx").gam).toBe("artística varonil");
  expect(sportWords("CL").gam).toBe("artística masculina");
});

describe("what a family sends", () => {
  const good = {
    linkToken: "a".repeat(32), submissionId: ID, contactName: "Marta", contactEmail: "M@Example.com", contactPhone: null, athleteGivenName: "Mía", athleteBirthYear: 2019, privacyConsent: true, website: null,
    sport: "gr", experience: "none", want: { kind: "book", groupId: ID, sessionId: ID },
  };
  it("needs a day, a group or nothing at all, and nothing else comes in", () => {
    expect(createBookingSchema.safeParse(good).success).toBe(true);
    for (const want of [{ kind: "wait", groupId: ID }, { kind: "talk" }]) expect(createBookingSchema.safeParse({ ...good, want }).success).toBe(true);
    for (const bad of [{ want: { kind: "book", groupId: ID } }, { want: { kind: "talk", groupId: ID } }, { privacyConsent: false }, { athleteBirthYear: null }, { message: "hola" }, { sport: "artistic" }, { organizationId: ID }]) expect(createBookingSchema.safeParse({ ...good, ...bad }).success, JSON.stringify(bad)).toBe(false);
    for (const bad of [{ action: "move" }, { action: "drop" }, { action: "cancel", key: 1 }]) expect(bookingActionSchema.safeParse(bad).success).toBe(false);
  });
  it("can only be done from where it makes sense", () => {
    const states: BookingState[] = ["sent", "talk", "asked", "booked", "waiting", "offered", "accepted", "passed", "cancelled", "dropped"];
    expect(states.filter((state) => canDo("accept", state))).toEqual(["offered"]);
    expect(states.filter((state) => canDo("move", state))).toEqual(["sent", "asked", "booked"]);
    expect(states.filter((state) => canDo("wait", state))).toEqual(["sent", "passed"]);
    expect(["cancelled", "dropped", "passed", "talk"].some((state) => canDo("cancel", state as BookingState))).toBe(false);
  });
});

describe("what is written to a family", () => {
  const view: BookingView = {
    key: "a".repeat(32), club: "Club Alborada", state: "booked", name: "Mía", group: { name: "Escuela", look, hours: "", place: null }, day: { sessionId: ID, day: "miércoles 13 de enero", time: "17:00", away: 2 },
    over: false, until: "viernes 15 de enero a las 18:00", bring: BRING.gr, price: null, hold: 48, open: true, others: [],
  };
  const mails: BookingMail[] = ["prove", "booked", "offered", "class_off", "dropped", "reminder"];
  it("says what happens and where to change it, in words of both sides of the ocean", () => {
    for (const mail of mails) {
      const { subject, text, html } = bookingMail(mail, view, "https://zaltyko.example/prueba/x");
      expect(subject, mail).toContain("Club Alborada");
      expect(text, mail).toContain("https://zaltyko.example/prueba/x");
      expect(html, mail).toContain('href="https://zaltyko.example/prueba/x"');
      expect(`${subject} ${text}`, mail).not.toMatch(/undefined|null|NaN|\b(os|vosotr[oa]s|podéis|venís)\b|niñ/i);
    }
    expect(bookingMail("booked", view, "x").text).toContain("Miércoles 13 de enero a las 17:00, Escuela.");
    expect(bookingMail("booked", { ...view, price: "5 €" }, "x").text).toContain("cuesta 5 €");
  });
  it("asks first whether the address is theirs, for a day and for the line", () => {
    expect(bookingMail("prove", view, "x")).toMatchObject({ subject: "Confirma la clase de prueba en Club Alborada", text: expect.stringContaining("Confirmar: x") });
    expect(bookingMail("prove", { ...view, day: null }, "x").subject).toContain("lista de espera");
  });
  it("never carries a link or a message that somebody typed as a name", () => {
    expect([safeName("María José"), safeName("D’Angelo"), safeName("Ana-Lía")]).toEqual(["María José", "D’Angelo", "Ana-Lía"]);
    for (const bad of ["www.malo.example", "Gana 500 €", "ven: malo", "a".repeat(41), "http//x", " "]) {
      expect(safeName(bad), bad).toBeNull();
      for (const mail of mails) expect(bookingMail(mail, { ...view, name: bad }, "https://z").text).not.toContain(bad === " " ? "  " : bad);
    }
  });
});

it("tells the club in one line what there is and what is left for her", () => {
  const base = { group: "Escuela", when: "miércoles 13 de enero a las 17:00", over: false, until: "viernes", sport: "gr" as const, experience: "none" as const, version: 1 };
  expect(clubLine("Mía", { ...base, state: "booked" })).toEqual({ text: "Mía viene a probar en Escuela el miércoles 13 de enero a las 17:00.", todo: null });
  expect(clubLine("Mía", { ...base, state: "booked", over: true }).todo).toContain("crea su ficha");
  expect(clubLine("Mía", { ...base, state: "asked" }).todo).toBeTruthy();
  expect(["waiting", "offered", "passed", "cancelled", "dropped", "talk"].map((state) => trialBookingText(state, "Norte")?.title ?? null)).toEqual([null, null, null, null, null, "Nueva solicitud de prueba"]);
  expect(trialBookingText("toString", "Norte")).toBeNull();
});
