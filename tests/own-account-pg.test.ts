import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ erase: vi.fn() }));
// The engine has its own suite (account-erasure-pg.test.ts): here, who may start it.
vi.mock("@/modules/data-rights/application/account-erasure", async (original) => ({
  ...(await original<typeof import("@/modules/data-rights/application/account-erasure")>()),
  eraseUserAccount: mocks.erase,
}));
vi.mock("@/modules/coach-account/application/coach-profile", () => ({ withoutQuestions: (_: string, leave: () => unknown) => leave() }));

import { db } from "@/db";
import { AccountErasureError } from "@/modules/data-rights/application/account-erasure";
import { eraseOwnAccount, getOwnAccount } from "@/modules/data-rights/application/own-account";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("who may erase her own account, on disposable PostgreSQL", () => {
  const signIn = (userId: string, minutesAgo: number | null) =>
    db.execute(sql`update auth.users set last_sign_in_at = ${minutesAgo === null ? null : new Date(Date.now() - minutesAgo * 60_000).toISOString()}::timestamptz where id = ${userId}::uuid`);
  const emailOf = (userId: string) => `ci-gc-${userId}@example.invalid`;

  beforeAll(async () => {
    assertDisposablePostgres();
    await db.execute(sql`alter table auth.users add column if not exists last_sign_in_at timestamptz`);
  });
  beforeEach(() => mocks.erase.mockReset().mockResolvedValue({}));

  it("lets a coach go, with a recent sign-in and her address in any capitals", async () => {
    const club = await seedAcademy("OWN ACCOUNT");
    const coach = await club.member("coach");
    await signIn(coach.userId, 2);
    expect(await getOwnAccount(coach.userId)).toEqual({ email: emailOf(coach.userId), signedInRecently: true, clubs: [] });
    await expect(eraseOwnAccount({ userId: coach.userId, email: ` ${emailOf(coach.userId).toUpperCase()} ` })).resolves.toEqual({ erased: true });
    expect(mocks.erase.mock.calls[0]![1]).toEqual({ userId: coach.userId, profileId: null, actorUserId: coach.userId });
  });

  it("stops another address, an old session and one that never signed in", async () => {
    const club = await seedAcademy("OWN ACCOUNT OLD");
    const coach = await club.member("coach");
    const own = { userId: coach.userId, email: emailOf(coach.userId) };
    await signIn(coach.userId, 2);
    await expect(eraseOwnAccount({ ...own, email: "otra@example.invalid" })).rejects.toMatchObject({ status: 422 });
    for (const minutes of [11, null]) {
      await signIn(coach.userId, minutes);
      await expect(eraseOwnAccount(own)).rejects.toMatchObject({ status: 403 });
    }
    await expect(eraseOwnAccount({ ...own, userId: randomUUID() })).rejects.toMatchObject({ status: 404 });
    expect(mocks.erase).not.toHaveBeenCalled();
  });

  it("never leaves a club without anybody in charge, and lets go of one who shares it", async () => {
    const club = await seedAcademy("OWN ACCOUNT OWNER");
    const own = { userId: club.owner.userId, email: emailOf(club.owner.userId) };
    await signIn(own.userId, 1);
    expect((await getOwnAccount(own.userId))!.clubs).toEqual([{ id: club.organizationId, name: "CI group classes OWN ACCOUNT OWNER" }]);
    await expect(eraseOwnAccount(own)).rejects.toMatchObject({ status: 409 });
    expect(mocks.erase).not.toHaveBeenCalled();
    await club.member("owner");
    await expect(eraseOwnAccount(own)).resolves.toEqual({ erased: true });
  });

  it("says in plain words what the engine refuses", async () => {
    const club = await seedAcademy("OWN ACCOUNT ENGINE");
    const coach = await club.member("coach");
    const own = { userId: coach.userId, email: emailOf(coach.userId) };
    await signIn(own.userId, 1);
    mocks.erase.mockRejectedValueOnce(new AccountErasureError("ACCOUNT_ERASURE_BLOCKED_REFERENCE", "public.secret_table.user_id", 409));
    await expect(eraseOwnAccount(own)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("hola@zaltyko.com") });
    // The account is gone and only an old profile stays: for her it is done.
    mocks.erase.mockRejectedValueOnce(new AccountErasureError("ACCOUNT_ERASURE_PROFILE_BLOCKED", "profile", 409));
    await expect(eraseOwnAccount(own)).resolves.toEqual({ erased: true });
  });
});
