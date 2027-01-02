import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as Array<{ to: string; subject: string; text: string; key: string }>, fail: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/send-once", () => ({
  sendOnce: async (message: { to: string; subject: string; text: string; key: string }) => {
    if (mail.fail) return false;
    mail.sent.push(message);
    return true;
  },
}));

import { db } from "@/db";
import { campToDecide, commandCamp, commandSignup, createCamp, getCamp, listCamps } from "@/modules/camps/application/camps";
import { deliverCampMail, deliverCampMails, eraseCampNames, runCampMails } from "@/modules/camps/application/rounds";
import { actOnPlace, createSignup, readPlace, readPublicCamp } from "@/modules/camps/application/signups";
import { areCampsInstalled, forgetCampsInstalled } from "@/modules/camps/application/storage";
import type { CampInput, CreateSignup } from "@/modules/camps/domain/camp";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { addDays, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

async function run(statement: string) {
  const client = new Client({ connectionString: process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

describe.skipIf(!disposablePgEnabled)("the camp of a club, on disposable PostgreSQL", () => {
  let academy: Academy;
  let other: Academy;
  let today: string;
  const day = (n: number) => addDays(today, n);
  const at = (n: number) => new Date(`${day(n)}T10:00:00Z`);
  const scope = (of = academy) => resolveOwnerScope({ userId: of.owner.userId, organizationId: of.organizationId });
  const input = (more: Partial<CampInput> = {}): CampInput => ({
    sport: "gr", name: "Campus de prueba", place: null, startsOn: day(30), endsOn: day(34), opensAt: "09:00", closesAt: "14:00", decideOn: day(20), priceCents: 7500, costCents: 15_000, places: 2, minimum: 2,
    ageFrom: 5, ageTo: 14, bring: "Agua.", outsiders: true, showsPlan: true, day: [{ at: "09:00", what: "Ballet" }], week: ["Pelota"], ...more,
  });
  const open = async (more: Partial<CampInput> = {}, of = academy) => {
    const id = await createCamp({ scope: await scope(of), userId: of.owner.userId, clientRequestId: randomUUID(), camp: input(more) });
    return (await getCamp(await scope(of), id))!.camp;
  };
  const family = (campToken: string, more: Partial<CreateSignup> = {}): CreateSignup => ({
    campToken, submissionId: randomUUID(), contactName: "Marta Gil", contactEmail: `f-${randomUUID()}@example.invalid`, contactPhone: null, athleteGivenName: "Leire", athleteBirthYear: Number(day(30).slice(0, 4)) - 9,
    ours: false, privacyConsent: true, website: null, ...more,
  });
  const keyOf = async (id: string) => String((await db.execute(sql`select key from zaltyko.camp_signups where id = ${id}::uuid`)).rows[0]!.key);
  /** As a family does: it signs up, and presses in the email that comes. */
  const signUp = async (token: string, more: Partial<CreateSignup> = {}) => {
    const { id } = await createSignup(family(token, more));
    const key = await keyOf(id);
    return { id, key, state: (await actOnPlace(key, "confirm")).state };
  };
  const command = async (campId: string, action: "go" | "cancel" | CampInput, version?: number, of = academy) => {
    const its = await scope(of);
    const seen = { organizationId: of.organizationId, version: version ?? (await getCamp(its, campId))!.camp.version };
    return commandCamp({ scope: its, userId: of.owner.userId, campId, command: typeof action === "string" ? { action, ...seen } : { action: "change", ...seen, camp: action } });
  };
  const signup = async (campId: string, signupId: string, action: "paid" | "unpaid" | "remove", of = academy) => commandSignup({ scope: await scope(of), userId: of.owner.userId, campId, signupId, action });
  const states = async (campId: string) => (await getCamp(await scope(), campId))!.signups.map(({ state }) => state);
  const subjects = () => mail.sent.map(({ subject }) => subject);

  beforeAll(async () => {
    assertDisposablePostgres();
    await run(readFileSync("docs/deployment/candidates/20261231220000_camps_candidate.sql", "utf8"));
    forgetCampsInstalled();
    academy = await seedAcademy("CAMPS");
    other = await seedAcademy("CAMPS OTHER");
    today = academy.today;
  }, 60_000);
  beforeEach(() => {
    vi.stubEnv("ZALTYKO_CAMPS_ENABLED", "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    mail.sent = [];
    mail.fail = false;
  });
  afterEach(async () => {
    await db.execute(sql`delete from zaltyko.camps`);
    await db.execute(sql`delete from public.email_logs where to_email = 'camps@example.invalid'`);
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    await run("drop table zaltyko.camp_signups, zaltyko.camps");
    forgetCampsInstalled();
  });

  it("is as reviewed, and nobody but the server reaches it", async () => {
    expect(await areCampsInstalled()).toBe(true);
    await expect(db.transaction(async (tx) => { await tx.execute(sql`set local role authenticated`); await tx.execute(sql`select 1 from zaltyko.camp_signups`); })).rejects.toThrow();
  });

  it("is published once, and shows families nothing of what is only for the club", async () => {
    const clientRequestId = randomUUID();
    const make = async () => createCamp({ scope: await scope(), userId: academy.owner.userId, clientRequestId, camp: input() });
    const id = await make();
    expect(await make()).toBe(id);
    const { camp } = (await getCamp(await scope(), id))!;
    const seen = (await readPublicCamp(camp.token))!;
    expect(seen).toMatchObject({ name: "Campus de prueba", ages: [5, 14], full: false, closed: false, status: "open", hours: "de 9:00 a 14:00", week: [{ what: "Pelota" }] });
    expect(JSON.stringify(seen)).not.toMatch(/15000|150|cost/iu);
    expect(await readPublicCamp("0".repeat(32))).toBeNull();
    expect((await listCamps(await scope())).camps).toMatchObject([{ id, count: { in: 0, missing: 2, even: 2 } }]);
    expect((await listCamps(await scope(other))).camps).toEqual([]);
    expect(await getCamp(await scope(other), id)).toBeNull();
    await expect(createCamp({ scope: await scope(), userId: academy.owner.userId, clientRequestId: randomUUID(), camp: input({ startsOn: today, endsOn: day(4), decideOn: today }) })).rejects.toMatchObject({ code: "INVALID_DATE_RANGE" });
  });

  it("holds nothing until somebody presses in the email, and then fills the places in order", async () => {
    const { id, token } = await open();
    const asked = family(token);
    const { id: first, replayed } = await createSignup(asked);
    expect([replayed, await createSignup(asked)]).toEqual([false, { id: first, replayed: true }]);
    expect(await states(id)).toEqual(["sent"]);
    await deliverCampMail(first);
    expect(mail.sent[0]).toMatchObject({ to: asked.contactEmail, subject: "Confirma tu plaza: Campus de prueba" });
    expect(mail.sent[0]!.text).toContain(`/campus/plaza/${await keyOf(first)}`);
    expect((await signUp(token)).state).toBe("in");
    expect((await actOnPlace(await keyOf(first), "confirm")).state).toBe("in");
    const late = await signUp(token);
    expect([late.state, (await readPublicCamp(token))!.full]).toEqual(["waiting", true]);
    await expect(actOnPlace(late.key, "confirm")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    // Whoever leaves gives the place to the first of the line, who hears of it.
    const { state, tell } = await actOnPlace(await keyOf(first), "leave");
    expect([state, tell, (await readPlace(late.key))!.state]).toEqual(["out", [late.id], "in"]);
    await deliverCampMails(tell);
    expect(subjects().at(-1)).toBe("Hay sitio: Campus de prueba");
  });

  it("gives the last place to one of two that press at once", async () => {
    const { token } = await open({ places: 1, minimum: 1 });
    const keys = await Promise.all([1, 2].map(async () => keyOf((await createSignup(family(token))).id)));
    expect((await Promise.all(keys.map((key) => actOnPlace(key, "confirm")))).map(({ state }) => state).sort()).toEqual(["in", "waiting"]);
  });

  it("refuses who is not for it: by age, from outside, once begun", async () => {
    const { token } = await open({ outsiders: false });
    await expect(createSignup(family(token, { ours: true, athleteBirthYear: 1990 }))).rejects.toMatchObject({ code: "INVALID_RELATION" });
    await expect(createSignup(family(token))).rejects.toMatchObject({ code: "INVALID_RELATION" });
    const { id } = await createSignup(family(token, { ours: true }));
    await expect(actOnPlace(await keyOf(id), "confirm", at(30))).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    await expect(createSignup(family(token, { ours: true }), at(30))).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    await expect(createSignup(family("0".repeat(32)))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("writes to one address five times a day at most, and gives nothing away", async () => {
    const { id, token } = await open();
    const contactEmail = "many@example.invalid";
    for (let n = 0; n < 5; n += 1) expect((await createSignup(family(token, { contactEmail }))).replayed).toBe(false);
    expect(await createSignup(family(token, { contactEmail }))).toEqual({ id: "", replayed: true });
    expect(await states(id)).toHaveLength(5);
  });

  it("goes ahead or is called off, and only who has a place or waits hears of it", async () => {
    const { id, token } = await open();
    await expect(command(id, "go")).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    const [first] = [await signUp(token), await signUp(token), await signUp(token)];
    await createSignup(family(token));
    await deliverCampMails(await command(id, "go"));
    expect(subjects()).toEqual(["Se hace: Campus de prueba", "Se hace: Campus de prueba"]);
    expect(mail.sent[0]!.text).toMatch(/Son 75\s€/u);
    await signup(id, first.id, "paid");
    await expect(signup(id, first.id, "paid")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    mail.sent = [];
    await deliverCampMails(await command(id, "cancel"));
    expect(subjects()).toHaveLength(3);
    expect(mail.sent.filter(({ text }) => text.includes("te lo devuelve"))).toHaveLength(1);
    await expect(command(id, "go")).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    expect((await readPublicCamp(token))!.closed).toBe(true);
    // Whoever had not confirmed is not asked to any more.
    expect(await runCampMails()).toEqual({ off: false, sent: 0 });
  });

  it("changes without losing who is in, tells what matters, and more places are for who waits", async () => {
    const { id, token, version } = await open();
    const all = [await signUp(token), await signUp(token), await signUp(token)];
    expect(await command(id, input({ bring: "Nada." }))).toEqual([]);
    await expect(command(id, input(), version)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(command(id, input({ places: 1, minimum: 1 }))).rejects.toMatchObject({ code: "INVALID_RELATION" });
    await expect(command(id, input({ sport: "gam" }))).rejects.toMatchObject({ code: "INVALID_RELATION" });
    const told = await command(id, input({ places: 3, startsOn: day(37), endsOn: day(41) }));
    expect(told.sort()).toEqual(all.map((one) => one.id).sort());
    expect(await states(id)).toEqual(["in", "in", "in"]);
    await deliverCampMails(told);
    expect(subjects().sort()).toEqual(["Cambia Campus de prueba", "Cambia Campus de prueba", "Hay sitio: Campus de prueba"]);
    await expect(command(id, input({ places: 3, startsOn: day(600), endsOn: day(604) }))).rejects.toMatchObject({ code: "INVALID_DATE_RANGE" });
    await expect(command(id, input({ places: 3, startsOn: today, endsOn: day(3), decideOn: today }))).rejects.toMatchObject({ code: "INVALID_DATE_RANGE" });
  });

  it("takes somebody out, gives the place to the next one and remembers what has to be given back", async () => {
    const { id, token } = await open();
    const [first, , third] = [await signUp(token), await signUp(token), await signUp(token)];
    await signup(id, first.id, "paid");
    expect((await signup(id, first.id, "remove")).sort()).toEqual([first.id, third.id].sort());
    expect((await getCamp(await scope(), id))!.summary.count).toMatchObject({ in: 2, waiting: 0, owed: 1, income: 15_000, result: 0 });
    await signup(id, first.id, "unpaid");
    expect((await getCamp(await scope(), id))!.summary.count.owed).toBe(0);
  });

  it("does not lose a message under another one, nor sends one twice because she writes down a payment", async () => {
    const { id, token } = await open();
    const first = await signUp(token);
    await command(id, "go");
    await command(id, input({ priceCents: 8000 }));
    await signup(id, first.id, "paid");
    await signup(id, first.id, "unpaid");
    await signup(id, first.id, "paid");
    expect(await runCampMails()).toEqual({ off: false, sent: 1 });
    expect([subjects(), mail.sent[0]!.key]).toEqual([["Se hace: Campus de prueba"], expect.stringMatching(/:going:4$/u)]);
  });

  it("forgets before who never confirmed, who left and whoever the club erases, with what the log of emails keeps", async () => {
    const { id, token } = await open();
    const [left, erased, stays, owed] = [await signUp(token), await signUp(token), await signUp(token), await signUp(token)];
    const { id: never } = await createSignup(family(token));
    const log = (signupId: string, key: string | null) => db.execute(sql`insert into public.email_logs (to_email, subject, status, idempotency_key, metadata) values ('camps@example.invalid', 'x', 'failed', ${key}, ${JSON.stringify({ dedupeKey: `camp:${signupId}:prove:1:x` })}::jsonb)`);
    for (const one of [left.id, erased.id, never]) await log(one, null);
    await log(stays.id, `email:camp:${stays.id}:prove:1:x`);
    await actOnPlace(left.key, "leave");
    await signup(id, owed.id, "remove");
    await signup(id, owed.id, "paid");
    await expect(signup(id, erased.id, "erase")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await signup(id, erased.id, "remove");
    await signup(id, erased.id, "erase");
    expect(await readPlace(erased.key)).toBeNull();
    expect(await eraseCampNames(at(1))).toEqual({ camps: 0, signups: 0 });
    expect(await eraseCampNames(at(8))).toEqual({ camps: 0, signups: 2 });
    const kept = (await getCamp(await scope(), id))!.signups.filter(({ name }) => name).map((one) => one.id);
    expect(kept.sort()).toEqual([stays.id, owed.id].sort());
    const logs = await db.execute(sql`select metadata ->> 'dedupeKey' as key from public.email_logs where to_email = 'camps@example.invalid'`);
    expect(logs.rows).toEqual([{ key: `camp:${stays.id}:prove:1:x` }]);
  });

  it("is of its club and of whoever runs it", async () => {
    const { id, token } = await open();
    const { id: who } = await signUp(token);
    const its = await scope();
    await expect(commandCamp({ scope: await scope(other), userId: other.owner.userId, campId: id, command: { action: "cancel", organizationId: other.organizationId, version: 1 } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(signup(id, who, "remove", other)).rejects.toMatchObject({ code: "NOT_FOUND" });
    for (const role of ["manager", "coach"] as const) await expect(getCamp({ ...its, member: { ...its.member, role } }, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getCamp({ ...its, member: { ...its.member, locationScopeMode: "selected" } } as typeof its, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("reminds the club the day of deciding, and only while nobody has decided", async () => {
    const { id, token } = await open();
    await signUp(token);
    expect(await campToDecide(await scope(), at(19))).toBeNull();
    expect(await campToDecide(await scope(), at(20))).toEqual({ id, name: "Campus de prueba", in: 1, minimum: 2 });
    await command(id, "go");
    expect(await campToDecide(await scope(), at(20))).toBeNull();
  });

  it("tries again what did not go out, and forgets every name thirty days after", async () => {
    const { id, token } = await open();
    const { id: who, key } = await signUp(token);
    await db.execute(sql`update zaltyko.camp_signups set mail = 'place' where id = ${who}::uuid`);
    mail.fail = true;
    expect(await deliverCampMail(who)).toBe(false);
    mail.fail = false;
    expect(await runCampMails()).toEqual({ off: false, sent: 1 });
    expect(await runCampMails()).toEqual({ off: false, sent: 0 });
    expect(await eraseCampNames(at(64))).toEqual({ camps: 0, signups: 0 });
    vi.stubEnv("ZALTYKO_CAMPS_ENABLED", "false");
    expect(await eraseCampNames(at(66))).toEqual({ camps: 1, signups: 1 });
    expect((await db.execute(sql`select count(*)::int as n from zaltyko.camp_signups where given_name is not null`)).rows[0]).toEqual({ n: 0 });
    vi.stubEnv("ZALTYKO_CAMPS_ENABLED", "true");
    expect([(await getCamp(await scope(), id))!.signups[0]!.name, await readPlace(key), await readPublicCamp(token)]).toEqual([null, null, null]);
  });

  it("does nothing at all with the switch off", async () => {
    const { token } = await open();
    vi.stubEnv("ZALTYKO_CAMPS_ENABLED", "false");
    expect([await readPublicCamp(token), await readPlace("a".repeat(32)), await runCampMails()]).toEqual([null, null, { off: true, sent: 0 }]);
    await expect(createSignup(family(token))).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE" });
    await expect(listCamps(await scope())).rejects.toMatchObject({ code: "FEATURE_NOT_AVAILABLE" });
  });
});
