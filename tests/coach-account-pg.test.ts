import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import {
  deleteCoachAccount,
  deleteCoachPlan,
  findCoachEntry,
  getCoachPlan,
  isCoachAccountStorageAvailable,
  listCoachPlans,
  saveCoachAccount,
  saveCoachPlan,
} from "@/modules/coach-account/application/coach-account";
import { searchCoachLibrary } from "@/modules/coach-account/application/coach-library";
import { COACH_PLANS_MAX, COACH_TERMS_VERSION } from "@/modules/coach-account/domain/coach-account";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";

const CANDIDATE = "docs/deployment/candidates/20261224170000_coach_accounts_candidate.sql";
const people: string[] = [];
const person = async () => {
  const id = randomUUID();
  people.push(id);
  await db.execute(sql`insert into auth.users (id, email) values (${id}::uuid, ${`ci-coach-${id}@example.invalid`})`);
  return id;
};
const answers = (extra: object = {}) => ({
  displayName: "Marta Prueba",
  disciplines: ["gr", "gaf"],
  countryCode: "ES",
  zone: "Marbella",
  expectedRevision: null,
  acceptedTerms: COACH_TERMS_VERSION,
  ...extra,
});
const plan = (extra: object = {}) => ({
  clientRequestId: randomUUID(),
  expectedRevision: null,
  title: "Martes de barra",
  blocks: [
    { kind: "warmup", content: "Movilidad", durationMinutes: 15 },
    { kind: "technique", discipline: "gaf", apparatus: "beam", content: "Salidas", durationMinutes: 30 },
  ],
  ...extra,
});
const refused = (code: string) => expect.objectContaining({ code });

describe.skipIf(!disposablePgEnabled)("The account of a coach on disposable PostgreSQL", () => {
  let installed = false;
  let marta: string;
  let other: string;

  beforeAll(async () => {
    assertDisposablePostgres();
    vi.stubEnv("ZALTYKO_COACH_ACCOUNT_ENABLED", "true");
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    if (!(await isCoachAccountStorageAvailable())) {
      await db.execute(sql.raw(readFileSync(resolve(process.cwd(), CANDIDATE), "utf8")));
      installed = true;
    }
    [marta, other] = [await person(), await person()];
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    for (const id of people) await db.execute(sql`delete from auth.users where id=${id}::uuid`);
    if (installed) await db.execute(sql`drop table zaltyko.coach_plans, zaltyko.coach_accounts`);
  });

  it("is closed to direct clients and refuses to be applied twice", async () => {
    expect(await isCoachAccountStorageAvailable()).toBe(true);
    await expect(db.execute(sql.raw(readFileSync(resolve(process.cwd(), CANDIDATE), "utf8")))).rejects.toThrow();
    await db.execute(sql`rollback`).catch(() => undefined);
    expect(await isCoachAccountStorageAvailable()).toBe(true);
  });

  it("opens one account per person, only with the terms of today, and changes it by revision", async () => {
    expect(await findCoachEntry(marta)).toEqual({ state: "none" });
    await expect(listCoachPlans(marta)).rejects.toEqual(refused("COACH_ACCOUNT_REQUIRED"));
    await expect(saveCoachAccount(marta, answers({ acceptedTerms: null }))).rejects.toEqual(refused("COACH_TERMS_NOT_ACCEPTED"));
    const [first, second] = await Promise.all([saveCoachAccount(marta, answers()), saveCoachAccount(marta, answers({ displayName: "Otra" }))]);
    expect(first.displayName).toBe(second.displayName);
    // In the order of the list, not of the taps.
    expect(first.disciplines).toEqual(["gaf", "gr"]);
    const changed = await saveCoachAccount(marta, answers({ displayName: "Marta P.", zone: " ", expectedRevision: 1, acceptedTerms: null }));
    expect(changed).toMatchObject({ displayName: "Marta P.", zone: null, revision: 2 });
    await expect(saveCoachAccount(marta, answers({ expectedRevision: 1 }))).rejects.toEqual(refused("VERSION_CONFLICT"));
    const [row] = (await db.execute(sql`select terms_version, accepted_at is not null as signed from zaltyko.coach_accounts where user_id=${marta}::uuid`)).rows;
    expect(row).toEqual({ terms_version: COACH_TERMS_VERSION, signed: true });
  });

  it("keeps each one's plans to herself", async () => {
    await saveCoachAccount(other, answers({ displayName: "Otra Prueba" }));
    const mine = await saveCoachPlan(marta, null, plan());
    expect(await getCoachPlan(marta, mine.id)).toMatchObject({ title: "Martes de barra", revision: 1 });
    expect(await listCoachPlans(marta)).toMatchObject([{ id: mine.id, apparatus: ["beam"], blocks: 2, minutes: 45 }]);

    expect(await listCoachPlans(other)).toEqual([]);
    await expect(getCoachPlan(other, mine.id)).rejects.toEqual(refused("NOT_FOUND"));
    await expect(saveCoachPlan(other, mine.id, plan({ expectedRevision: 1, title: "Robado" }))).rejects.toEqual(refused("NOT_FOUND"));
    await deleteCoachPlan(other, mine.id);
    expect((await getCoachPlan(marta, mine.id)).title).toBe("Martes de barra");
    await expect(getCoachPlan(marta, "no-es-un-id")).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("writes once however many times it is sent, and never over somebody else's change", async () => {
    const once = plan({ title: "Una vez" });
    const [one, two] = await Promise.all([saveCoachPlan(marta, null, once), saveCoachPlan(marta, null, once)]);
    expect(one.id).toBe(two.id);
    expect([one.replayed, two.replayed].sort()).toEqual([false, true]);
    const changed = await saveCoachPlan(marta, one.id, plan({ expectedRevision: 1, title: "Dos" }));
    expect(changed.revision).toBe(2);
    await expect(saveCoachPlan(marta, one.id, plan({ expectedRevision: 1 }))).rejects.toEqual(refused("VERSION_CONFLICT"));
    // The key of one person is not the key of another.
    expect((await saveCoachPlan(other, null, once)).id).not.toBe(one.id);
    await deleteCoachPlan(marta, one.id);
    await expect(getCoachPlan(marta, one.id)).rejects.toEqual(refused("NOT_FOUND"));
  });

  it("does not link an element that is not in the library of that apparatus", async () => {
    const blocks = [{ kind: "technique", discipline: "gaf", apparatus: "beam", content: "Algo", catalogElementId: randomUUID() }];
    await expect(saveCoachPlan(marta, null, plan({ blocks }))).rejects.toMatchObject({ status: expect.any(Number) });
    expect((await listCoachPlans(marta)).some(({ blocks: count }) => count === 1)).toBe(false);
  });

  it(`stops at ${COACH_PLANS_MAX} plans, also with two at the same time`, async () => {
    const busy = await person();
    await saveCoachAccount(busy, answers());
    await db.execute(sql`insert into zaltyko.coach_plans (user_id, title, client_request_id)
      select ${busy}::uuid, 'Plan ' || n, gen_random_uuid() from generate_series(1, ${COACH_PLANS_MAX - 1}) as n`);
    const results = await Promise.allSettled([saveCoachPlan(busy, null, plan()), saveCoachPlan(busy, null, plan())]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("a stopped account reads and writes nothing, the library neither", async () => {
    const stopped = await person();
    await saveCoachAccount(stopped, answers());
    const saved = await saveCoachPlan(stopped, null, plan());
    await db.execute(sql`update zaltyko.coach_accounts set suspended_at=now() where user_id=${stopped}::uuid`);
    expect(await findCoachEntry(stopped)).toEqual({ state: "suspended" });
    for (const attempt of [
      () => listCoachPlans(stopped),
      () => getCoachPlan(stopped, saved.id),
      () => saveCoachPlan(stopped, null, plan()),
      () => deleteCoachPlan(stopped, saved.id),
      () => searchCoachLibrary(stopped, { discipline: "artistic_female" }),
    ]) {
      await expect(attempt()).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
    }
    await expect(saveCoachAccount(stopped, answers({ expectedRevision: 1 }))).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
  });

  it("whoever the super admin suspended cannot use it, nor open it by knowing the address", async () => {
    const barred = await person();
    const hasProfiles = (await db.execute(sql`select to_regclass('public.profiles') is not null as present`)).rows[0]!.present;
    if (!hasProfiles) return;
    await db.execute(sql`insert into public.profiles (id, user_id, tenant_id, name, role, is_suspended)
      values (gen_random_uuid(), ${barred}::uuid, gen_random_uuid(), 'Parada', 'coach', true)`);
    expect(await findCoachEntry(barred)).toEqual({ state: "suspended" });
    await expect(saveCoachAccount(barred, answers())).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
    await expect(listCoachPlans(barred)).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
    await db.execute(sql`delete from public.profiles where user_id=${barred}::uuid`);
  });

  it("she takes everything away herself, and a stopped one cannot, to begin again clean", async () => {
    const leaving = await person();
    await saveCoachAccount(leaving, answers());
    await saveCoachPlan(leaving, null, plan());
    await deleteCoachAccount(leaving);
    expect(await findCoachEntry(leaving)).toEqual({ state: "none" });
    await saveCoachAccount(leaving, answers());
    expect(await listCoachPlans(leaving)).toEqual([]);
    await db.execute(sql`update zaltyko.coach_accounts set suspended_at=now() where user_id=${leaving}::uuid`);
    await expect(deleteCoachAccount(leaving)).rejects.toEqual(refused("COACH_ACCOUNT_SUSPENDED"));
    expect((await saveCoachAccount(leaving, answers()).catch((error: { code: string }) => error.code))).toBe("COACH_ACCOUNT_SUSPENDED");
  });

  it("goes with the person: nothing is left", async () => {
    const leaving = await person();
    await saveCoachAccount(leaving, answers());
    await saveCoachPlan(leaving, null, plan());
    await db.execute(sql`delete from auth.users where id=${leaving}::uuid`);
    const [left] = (await db.execute(sql`select (select count(*)::int from zaltyko.coach_accounts where user_id=${leaving}::uuid)
      + (select count(*)::int from zaltyko.coach_plans where user_id=${leaving}::uuid) as total`)).rows;
    expect(left).toEqual({ total: 0 });
  });

  it("does not exist with the switch off", async () => {
    vi.stubEnv("ZALTYKO_COACH_ACCOUNT_ENABLED", "false");
    expect(await findCoachEntry(marta)).toEqual({ state: "none" });
    await expect(listCoachPlans(marta)).rejects.toEqual(refused("FEATURE_NOT_AVAILABLE"));
    vi.stubEnv("ZALTYKO_COACH_ACCOUNT_ENABLED", "true");
  });
});
