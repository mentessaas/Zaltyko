import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("a person suspended from the super admin panel, on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  const profile = (changes: { suspended: boolean; canLogin: boolean }) =>
    db.execute(sql`insert into public.profiles (user_id, role, tenant_id, can_login, is_suspended)
      values (${academy.owner.userId}::uuid, 'owner', ${randomUUID()}::uuid, ${changes.canLogin}, ${changes.suspended})
      on conflict (user_id) do update set can_login = excluded.can_login, is_suspended = excluded.is_suspended`);
  const enter = () => resolveOwnerScope({ userId: academy.owner.userId, organizationId: academy.organizationId });

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("SUSPENDED_PERSON");
  });

  it("loses the club at once, and gets it back when the suspension is lifted", async () => {
    await profile({ suspended: false, canLogin: true });
    expect((await enter()).member.role).toBe("owner");
    await profile({ suspended: true, canLogin: true });
    await expect(enter()).rejects.toMatchObject({ status: 403 });
    await profile({ suspended: false, canLogin: false });
    await expect(enter()).rejects.toMatchObject({ status: 403 });
    await profile({ suspended: false, canLogin: true });
    expect((await enter()).member.role).toBe("owner");
  });

  it("does not ask for an old profile to whoever never had one", async () => {
    await db.execute(sql`delete from public.profiles where user_id = ${academy.owner.userId}::uuid`);
    expect((await enter()).member.role).toBe("owner");
  });
});
