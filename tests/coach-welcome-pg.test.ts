import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const sent = vi.hoisted(() => [] as Array<{ to: string; text: string }>);
vi.mock("@/lib/email/email-service", () => ({
  sendEmailWithLogging: async (mail: { to: string; text: string }) => (sent.push(mail), true),
}));

import { db } from "@/db";
import { welcomeCoach } from "@/modules/staff/application/coach-welcome";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("the welcome of a coach, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  beforeAll(async () => {
    assertDisposablePostgres();
    club = await seedAcademy("BIENVENIDA ENTRENADORA");
  });

  it("writes to a coach, and not to the owner nor to a club that closed", async () => {
    const coach = await club.member("coach", club.locationIds[0]);
    expect(await welcomeCoach(coach.memberId)).toBe(true);
    expect(sent[0]!.to).toBe(`ci-gc-${coach.userId}@example.invalid`);
    expect(await welcomeCoach(club.owner.memberId)).toBe(false);
    await db.execute(sql`update zaltyko.organizations set status = 'suspended' where id = ${club.organizationId}::uuid`);
    expect(await welcomeCoach(coach.memberId)).toBe(false);
    expect(sent).toHaveLength(1);
  });
});
