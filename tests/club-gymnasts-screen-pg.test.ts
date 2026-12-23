import type { ReactElement } from "react";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async (request: Request) => ({ id: request.headers.get("x-ci-user")! }) }));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ success: true, limit: 1000, remaining: 999, reset: Math.floor(Date.now() / 1000) + 60 }),
}));

import { POST as assign } from "@/app/api/v1/owner/athlete-intake/[athleteId]/assign/route";
import { POST as join } from "@/app/api/v1/owner/groups/[groupId]/memberships/route";
import type { ClubGymnastsProps } from "@/components/club/gymnasts/ClubGymnasts";
import { ClubGymnastsScreen } from "@/components/club/gymnasts/ClubGymnastsScreen";
import { db } from "@/db";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, commandKey, seedAcademy } from "./helpers/group-class-fixture";

/** What the page would send to the browser for this person. */
async function screenFor(academy: Awaited<ReturnType<typeof seedAcademy>>, actor: Actor, locationId?: string) {
  const scope = await resolveOwnerScope({ userId: actor.userId, organizationId: academy.organizationId, locationId, surface: "coach_operations" });
  const shell = (await ClubGymnastsScreen({ scope, filters: { archived: false } })) as ReactElement<{ children: ReactElement<ClubGymnastsProps> }>;
  return shell.props.children.props;
}

describe.skipIf(!disposablePgEnabled)("Gimnastas on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let north: string;
  let south: string;
  let groups: { north: string; other: string; south: string };
  let athletes: { nora: string; olga: string; lone: string };

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("PANTALLA", 2);
    [north, south] = academy.locationIds as [string, string];
    groups = { north: await academy.group("Norte"), other: await academy.group("Norte dos"), south: await academy.group("Sur", { locationId: south }) };
    athletes = { nora: await academy.athlete("Nora"), olga: await academy.athlete("Olga"), lone: await academy.athlete("Lone") };
    await academy.existingMembership(groups.north, athletes.nora);
    await academy.existingMembership(groups.south, athletes.olga);
    await db.execute(sql`update zaltyko.people set date_of_birth = '2015-01-02' where organization_id = ${academy.organizationId}::uuid`);
  });
  const names = (props: ClubGymnastsProps) => props.initial.items.map(({ givenName }) => givenName);

  it("sends each person only what is hers, in the page itself", async () => {
    const owner = await screenFor(academy, academy.owner, north);
    // The site of the address does not narrow who sees the whole club.
    expect([names(owner), owner.scope.locationId, owner.sites]).toEqual([["Lone", "Nora", "Olga"], null, []]);
    expect(owner.scope).toMatchObject({ coach: false, canPlace: true });

    const coach = await academy.member("coach", north);
    await db.execute(sql`insert into zaltyko.member_location_scopes (organization_id, member_id, location_id) values (${academy.organizationId}::uuid, ${coach.memberId}::uuid, ${south}::uuid)`);
    const [first, second] = [await screenFor(academy, coach, north), await screenFor(academy, coach, south)];
    expect([names(first), first.scope.locationId]).toEqual([["Nora"], north]);
    expect([names(second), second.scope.locationId]).toEqual([["Olga"], south]);
    expect(first.sites.map(({ id }) => id).sort()).toEqual([north, south].sort());
    expect(first.scope).toMatchObject({ coach: true, canPlace: false });
    expect(JSON.stringify(first)).not.toMatch(/2015-01-02|adults|overdue|Olga|Sur/);

    const admin = await academy.member("admin", south);
    const seen = await screenFor(academy, admin);
    expect([names(seen), seen.scope.canPlace, seen.initial.withoutGroup]).toEqual([["Olga"], false, 0]);
  });

  it("asks the server for each group the way the server accepts", async () => {
    const send = (url: string, body: object) =>
      new Request(`https://zaltyko.test${url}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://zaltyko.test", "idempotency-key": commandKey(), "x-ci-user": academy.owner.userId },
        body: JSON.stringify({ organizationId: academy.organizationId, startsOn: academy.today, ...body }),
      });
    const joinGroup = (groupId: string, athleteId: string) =>
      join(send(`/api/v1/owner/groups/${groupId}/memberships`, { athleteId, status: "active" }), { params: Promise.resolve({ groupId }) });

    // Why the screen does not offer these two: the server would say she does not exist.
    expect((await joinGroup(groups.north, athletes.lone)).status).toBe(404);
    expect((await joinGroup(groups.south, athletes.nora)).status).toBe(404);
    // And what it asks instead.
    expect((await joinGroup(groups.other, athletes.nora)).status).toBe(201);
    const first = await assign(send(`/api/v1/owner/athlete-intake/${athletes.lone}/assign`, { groupId: groups.north }), {
      params: Promise.resolve({ athleteId: athletes.lone }),
    });
    expect(first.status).toBe(201);
    expect((await screenFor(academy, academy.owner)).initial.withoutGroup).toBe(0);
  });
});
