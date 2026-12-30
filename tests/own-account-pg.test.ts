import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ erase: vi.fn(), files: vi.fn(), account: vi.fn(), payments: vi.fn() }));
vi.mock("@/modules/data-rights/application/erase-files", () => ({ removeFiles: mocks.files }));
vi.mock("@/lib/supabase/admin-operations", () => ({ deleteAuthUserIfPresent: mocks.account }));
// It has its own suite too (family-payment-methods-pg.test.ts).
vi.mock("@/modules/family-payment-methods/application/family-payment-methods-service", () => ({ stopFamilyPaymentsOfUser: mocks.payments }));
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
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
  const emailOf = (userId: string) => `ci-gc-${userId}@example.invalid`;

  beforeAll(assertDisposablePostgres);
  beforeEach(() => mocks.erase.mockReset().mockResolvedValue({}));

  it("lets a coach go, with a recent sign-in and her address in any capitals", async () => {
    const club = await seedAcademy("OWN ACCOUNT");
    const coach = await club.member("coach");
    expect(await getOwnAccount(coach.userId)).toEqual({ email: emailOf(coach.userId), clubs: [] });
    await expect(eraseOwnAccount({ userId: coach.userId, email: ` ${emailOf(coach.userId).toUpperCase()} `, signedInAt: ago(2) })).resolves.toEqual({ erased: true });
    expect(mocks.erase.mock.calls[0]![1]).toEqual({ userId: coach.userId, profileId: null, actorUserId: coach.userId });
  });

  it("takes the photos away before the account, so that a failure can be tried again", async () => {
    const club = await seedAcademy("OWN ACCOUNT PHOTO");
    const coach = await club.member("coach");
    await eraseOwnAccount({ userId: coach.userId, email: emailOf(coach.userId), signedInAt: ago(1) });
    const { deleteAuthAccount } = mocks.erase.mock.calls[0]![0];
    mocks.files.mockRejectedValueOnce(new Error("storage"));
    await expect(deleteAuthAccount(coach.userId)).rejects.toThrow("storage");
    expect(mocks.account).not.toHaveBeenCalled();
    // Nor while she would go on paying.
    mocks.payments.mockRejectedValueOnce(new Error("payments"));
    await expect(deleteAuthAccount(coach.userId)).rejects.toThrow("payments");
    expect(mocks.account).not.toHaveBeenCalled();
    await deleteAuthAccount(coach.userId);
    expect(mocks.payments).toHaveBeenLastCalledWith({ userId: coach.userId, actorUserId: coach.userId });
    expect(mocks.files).toHaveBeenLastCalledWith(coach.userId);
    expect(mocks.account).toHaveBeenCalledWith(coach.userId);
  });

  it("stops another address, an old session and one that never signed in", async () => {
    const club = await seedAcademy("OWN ACCOUNT OLD");
    const coach = await club.member("coach");
    const own = { userId: coach.userId, email: emailOf(coach.userId), signedInAt: ago(2) };
    await expect(eraseOwnAccount({ ...own, email: "otra@example.invalid" })).rejects.toMatchObject({ status: 422 });
    for (const signedInAt of [ago(11), null]) {
      await expect(eraseOwnAccount({ ...own, signedInAt })).rejects.toMatchObject({ status: 401 });
    }
    await expect(eraseOwnAccount({ ...own, userId: randomUUID() })).rejects.toMatchObject({ status: 404 });
    expect(mocks.erase).not.toHaveBeenCalled();
  });

  it("never leaves a club without anybody in charge, and lets go of one who shares it", async () => {
    const club = await seedAcademy("OWN ACCOUNT OWNER");
    const own = { userId: club.owner.userId, email: emailOf(club.owner.userId), signedInAt: ago(1) };
    expect((await getOwnAccount(own.userId))!.clubs).toEqual([{ id: club.organizationId, name: "CI group classes OWN ACCOUNT OWNER" }]);
    await expect(eraseOwnAccount(own)).rejects.toMatchObject({ status: 409 });
    expect(mocks.erase).not.toHaveBeenCalled();
    await club.member("owner");
    await expect(eraseOwnAccount(own)).resolves.toEqual({ erased: true });
  });

  it("says in plain words what the engine refuses", async () => {
    const club = await seedAcademy("OWN ACCOUNT ENGINE");
    const coach = await club.member("coach");
    const own = { userId: coach.userId, email: emailOf(coach.userId), signedInAt: ago(2) };
    mocks.erase.mockRejectedValueOnce(new AccountErasureError("ACCOUNT_ERASURE_BLOCKED_REFERENCE", "public.secret_table.user_id", 409));
    await expect(eraseOwnAccount(own)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("hola@zaltyko.com") });
    // The account is gone and only an old profile stays: for her it is done.
    mocks.erase.mockImplementationOnce(async () => {
      await db.execute(sql`update zaltyko.organization_members set status = 'revoked' where user_id = ${own.userId}::uuid`);
      await db.execute(sql`delete from auth.users where id = ${own.userId}::uuid`);
      throw new Error("the profile did not go");
    });
    await expect(eraseOwnAccount(own)).resolves.toEqual({ erased: true });
  });
});
