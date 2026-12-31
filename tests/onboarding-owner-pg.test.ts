import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const sent = vi.hoisted(() => [] as Array<{ to: string; html: string; dedupeKey?: string }>);
vi.mock("@/lib/email/email-service", () => ({
  sendEmailWithLogging: async (options: { to: string; html: string; dedupeKey?: string }) => (sent.push(options), true),
}));

import { POST as unsubscribe } from "@/app/api/unsubscribe/route";
import { db } from "@/db";
import { hasMarketingOptOut } from "@/lib/email/marketing-consent";
import { nextPending, processOnboardingOwnerStep, sendOnboardingOwnerStep } from "@/lib/onboarding-owner-integration";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("welcome emails of a club of the new sign-up, on disposable PostgreSQL", () => {
  let club: Awaited<ReturnType<typeof seedAcademy>>;
  const ownerEmail = () => `ci-gc-${club.owner.userId}@example.invalid`;
  const mine = () => sent.filter((mail) => mail.to === ownerEmail());
  const send = async () => {
    sent.length = 0;
    return sendOnboardingOwnerStep({ organizationId: club.organizationId, step: "d0", force: true });
  };

  beforeAll(async () => {
    assertDisposablePostgres();
    process.env.UNSUBSCRIBE_HMAC_SECRET ??= "ci-unsubscribe-secret-of-at-least-32-characters";
    club = await seedAcademy("BIENVENIDA");
  });

  it("writes to the owner and asks first for the gymnasts, then for the group", async () => {
    expect(await send()).toMatchObject({ outcome: "sent", nextStepKey: "gymnasts" });
    expect(mine()[0]!.html).toContain(`/owner/setup?organizationId=${club.organizationId}&amp;paso=lista`);
    expect(mine()[0]!.dedupeKey).toBe(`onboarding-owner:${club.organizationId}:d0`);
    await club.athlete("Alma");
    expect(await send()).toMatchObject({ nextStepKey: "group" });
  });

  it("ticks off what is done and names the next step in the subject", async () => {
    await send();
    expect(mine()[0]!.html).toContain("· hecho");
    expect(mine()[0]!.html).toContain("Tus grupos <span");
  });

  it("finds the club by its age for the reminder of two days", async () => {
    await db.execute(sql`update zaltyko.organizations set created_at = now() - interval '48 hours' where id = ${club.organizationId}::uuid`);
    process.env.ONBOARDING_OWNER_SEQUENCE_ENABLED = "true";
    sent.length = 0;
    // Under the test runner nothing is sent: the scan is what is being proved.
    const run = await processOnboardingOwnerStep("d2");
    delete process.env.ONBOARDING_OWNER_SEQUENCE_ENABLED;
    expect(run.scanned).toBeGreaterThanOrEqual(1);
  });

  it("leaving from the email stops this sequence and nothing else", async () => {
    await send();
    const link = mine()[0]!.html.match(/\/unsubscribe\?token=([^"]+)"/)![1]!;
    const answer = await unsubscribe(
      new Request("http://localhost/api/unsubscribe", { method: "POST", body: JSON.stringify({ token: decodeURIComponent(link) }) }) as never,
      {} as never
    );
    expect(answer.status).toBe(200);
    expect(await send()).toMatchObject({ outcome: "skipped", reason: "LEFT_THIS_SEQUENCE" });
    // The common sender asks this of every other email.
    expect(await hasMarketingOptOut(ownerEmail())).toBe(false);
  });

  it("never reminds a club only because nobody else coaches in it", async () => {
    expect(nextPending({ clubName: "c", email: "e", name: null, hasGymnasts: true, hasGroups: true, hasTimetable: true, hasList: true, hasTeam: false }, club.organizationId)?.key).toBe("team");
  });

  it("says nothing to a club that was closed", async () => {
    await db.execute(sql`update zaltyko.organizations set status = 'suspended' where id = ${club.organizationId}::uuid`);
    expect(await send()).toMatchObject({ outcome: "skipped" });
    expect(sent).toHaveLength(0);
  });
});
