import type { ReactElement } from "react";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async (request: Request) => ({ id: request.headers.get("x-ci-user")! }) }));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));

import { POST as pay } from "@/app/api/v1/owner/billing/manual-payments/route";
import { splitPayment } from "@/components/club/fees/amounts";
import type { ClubFeesProps } from "@/components/club/fees/ClubFees";
import { ClubFeesScreen, type FeeFilters } from "@/components/club/fees/ClubFeesScreen";
import { db } from "@/db";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { charge, family } from "./helpers/family-fixture";
import { type Actor, addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** What the page would send to the browser. */
async function screen(academy: Academy, actor: Actor, filters: Partial<FeeFilters> = {}, locationId?: string) {
  const scope = await resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId, locationId });
  const shell = (await ClubFeesScreen({ scope, userId: actor.userId, filters: { paid: false, pages: 1, ...filters } })) as ReactElement<{ children: ReactElement<ClubFeesProps> }>;
  return shell.props.children.props;
}

describe.skipIf(!disposablePgEnabled)("Cobros on disposable PostgreSQL", () => {
  let academy: Academy;
  let month: string;
  let groups: { base: string; mini: string; south: string };
  let girls: Record<"alma" | "noa" | "eva" | "sur", string>;
  const late = () => addDays(academy.today, -3);

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("COBROS", 2);
    const south = academy.locationIds[1]!;
    month = `${academy.today.slice(0, 7)}-01`;
    const before = `${addDays(month, -1).slice(0, 7)}-01`;
    groups = { base: await academy.group("Base"), mini: await academy.group("Mini"), south: await academy.group("Sur", { locationId: south }) };
    girls = { alma: await academy.athlete("Alma", "Vidal"), noa: await academy.athlete("Noa", "Vidal"), eva: await academy.athlete("Eva", "Ros"), sur: await academy.athlete("Sara", "Sur") };
    await academy.existingMembership(groups.base, girls.alma);
    await academy.existingMembership(groups.mini, girls.alma);
    await academy.existingMembership(groups.mini, girls.noa);
    await academy.existingMembership(groups.base, girls.eva);
    await academy.existingMembership(groups.south, girls.sur);
    const vidal = await family(academy, [girls.alma, girls.noa], { name: "Pilar", email: "pilar-c@example.invalid", phone: "+34600222001" });
    const ros = await family(academy, [girls.eva], { name: "Inés", email: "ines-c@example.invalid", phone: "+34600222002" });
    const sur = await family(academy, [girls.sur], { name: "Sol", email: "sol-c@example.invalid", phone: "+34600222003" });
    // Alma owes last month and this one; Noa, this one; Eva has paid; Sara owes at the other site.
    await charge(academy, { family: vidal, athleteId: girls.alma, reference: "C-1", cents: 4500, dueOn: addDays(academy.today, -30), period: before });
    await charge(academy, { family: vidal, athleteId: girls.alma, reference: "C-2", cents: 4500, dueOn: late(), period: month });
    await charge(academy, { family: vidal, athleteId: girls.noa, reference: "C-3", cents: 3000, dueOn: late(), period: month });
    await charge(academy, { family: ros, athleteId: girls.eva, reference: "C-4", cents: 4500, dueOn: late(), period: month, paidCents: 4500 });
    await charge(academy, { family: sur, athleteId: girls.sur, reference: "C-5", cents: 2000, dueOn: late(), period: month, locationId: south });
    // Not issued: it is nobody's debt.
    await charge(academy, { family: ros, athleteId: girls.eva, reference: "C-6", cents: 9900, dueOn: late(), period: month, invoiceStatus: "draft" });
  });
  const group = (props: ClubFeesProps, id: string) => props.month.groups.filter(({ groupId }) => groupId === id).map(({ outstandingCents, charges, paid }) => [outstandingCents, charges, paid]);

  it("says who owes, who has paid and how each group is going", async () => {
    const props = await screen(academy, academy.owner);
    expect(props.pending.totals).toMatchObject([{ currency: "EUR", outstandingCents: 14000 }]);
    expect(props.month).toMatchObject({ month, totals: [{ currency: "EUR", billedCents: 14000, collectedCents: 4500 }] });
    expect(props.pending.items.map(({ payerName, overdueCents }) => [payerName, overdueCents])).toEqual([["Pilar Tutora", 12000], ["Sol Tutora", 2000]]);
    // Alma counts in her two groups; the ones of last month are owed too, though they are not of this month.
    expect([group(props, groups.base), group(props, groups.mini), group(props, groups.south)]).toEqual([[[9000, 2, 1]], [[12000, 2, 0]], [[2000, 1, 0]]]);
    expect(props.paid.total).toBe(1);
    const { paid } = await screen(academy, academy.owner, { paid: true });
    expect(paid.items).toMatchObject([{ payerName: "Inés Tutora", paidCents: 4500, athletes: [{ name: "Eva Ros", groupIds: [groups.base] }] }]);
  });

  it("counts as paid what was prepared ahead, and does not ask for a month that is behind", async () => {
    const club = await seedAcademy("AHEAD");
    const next = `${addDays(`${club.today.slice(0, 7)}-28`, 6).slice(0, 7)}-01`;
    const [paid, owing] = [await club.athlete("Vega"), await club.athlete("Lola")];
    const [one, two] = [await family(club, [paid], { name: "Raquel", email: "raquel-a@example.invalid", phone: "+34600222011" }), await family(club, [owing], { name: "Pat", email: "pat-a@example.invalid", phone: "+34600222012" })];
    await charge(club, { family: one, athleteId: paid, reference: "A-1", cents: 7700, dueOn: addDays(next, 4), period: next, paidCents: 7700 });
    await charge(club, { family: two, athleteId: owing, reference: "A-2", cents: 3500, dueOn: addDays(next, 4), period: next });
    const props = await screen(club, club.owner, { paid: true });
    expect(props.month).toMatchObject({ ahead: next, totals: [] });
    expect([props.pending.total, props.paid.total]).toEqual([1, 1]);
    expect(props.paid.items).toMatchObject([{ payerName: "Raquel Tutora", paidCents: 7700 }]);
    expect((await screen(academy, academy.owner)).month.ahead).toBeNull();
  });

  it("filters both lists by group and keeps the total of the club", async () => {
    const mini = await screen(academy, academy.owner, { groupId: groups.mini });
    expect([mini.pending.total, mini.paid.total, mini.pending.totals[0]!.outstandingCents]).toEqual([1, 0, 14000]);
    expect(mini.pending.items[0]!.charges.map(({ groupIds }) => groupIds)).toEqual([[groups.base, groups.mini], [groups.base, groups.mini], [groups.mini]]);
    const base = await screen(academy, academy.owner, { groupId: groups.base });
    expect([base.pending.total, base.paid.total]).toEqual([1, 1]);
  });

  it("shows an admin of one site only its money, and nobody else any", async () => {
    const admin = await academy.member("admin", academy.locationIds[1]);
    const props = await screen(academy, admin);
    expect(props.pending.totals).toMatchObject([{ outstandingCents: 2000 }]);
    expect([props.paid.total, props.month.totals[0]!.billedCents, props.groups.map(({ name }) => name)]).toEqual([0, 2000, ["Sur"]]);
    expect(JSON.stringify(props)).not.toMatch(/Pilar|Vidal|Eva|C-1/);
    await expect(screen(academy, await academy.member("manager"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(screen(academy, await academy.member("coach", academy.locationIds[0]))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("spreads one payment over the fees, oldest first, and repeating it changes nothing", async () => {
    const [vidal] = (await screen(academy, academy.owner)).pending.items;
    const parts = splitPayment(10000, vidal!.charges).map((part) => ({ ...part, key: commandKey() }));
    expect(parts.map(({ charge: one, cents }) => [one.invoiceReference, cents])).toEqual([["C-1", 4500], ["C-2", 4500], ["C-3", 1000]]);
    const receivedAt = new Date().toISOString();
    const send = async () => {
      const codes: number[] = [];
      for (const part of parts) {
        const response = await pay(
          new Request("https://zaltyko.test/api/v1/owner/billing/manual-payments", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": part.key, "x-ci-user": academy.owner.userId },
            body: JSON.stringify({ organizationId: academy.organizationId, chargeId: part.charge.chargeId, amountCents: part.cents, method: "bank_transfer", receivedAt, expectedOutstandingCents: Number(part.charge.outstandingCents) }),
          })
        );
        codes.push(response.status);
      }
      return codes;
    };
    expect(await send()).toEqual([201, 201, 201]);
    expect(await send()).toEqual([201, 201, 201]);
    const count = await db.execute(sql`select count(*)::int as payments, sum(amount_cents)::int as cents from zaltyko.payments where organization_id = ${academy.organizationId}::uuid and family_id = ${vidal!.familyId}::uuid`);
    expect(count.rows).toEqual([{ payments: 3, cents: 10000 }]);
    // Somebody else, with the list from before, writes down the same money.
    const other = { ...parts[2]!, key: commandKey() };
    parts.splice(0, 3, other);
    expect(await send()).toEqual([409]);
    expect((await db.execute(sql`select count(*)::int as payments from zaltyko.payments where organization_id = ${academy.organizationId}::uuid and family_id = ${vidal!.familyId}::uuid`)).rows).toEqual([{ payments: 3 }]);
    const after = await screen(academy, academy.owner);
    expect(after.pending.items.find(({ familyId }) => familyId === vidal!.familyId)).toMatchObject({ outstandingCents: 2000, paidCents: 1000 });
    expect(after.month.totals).toMatchObject([{ collectedCents: 10000, billedCents: 14000 }]);
    expect(group(after, groups.base)).toEqual([[0, 2, 2]]);
  });
});
