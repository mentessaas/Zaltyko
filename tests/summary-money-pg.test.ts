import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/db";
import { getOwnerDashboard } from "@/modules/owner-dashboard/application/get-owner-dashboard";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { type Actor, seedAcademy } from "./helpers/group-class-fixture";

describe.skipIf(!disposablePgEnabled)("who reads about overdue balances in the summary, on disposable PostgreSQL", () => {
  let academy: Awaited<ReturnType<typeof seedAcademy>>;
  let manager: Actor;
  const notices = async (actor: Actor) =>
    (await getOwnerDashboard({ userId: actor.userId, organizationId: academy.organizationId })).priorities.map(({ title }) => title);

  beforeAll(async () => {
    assertDisposablePostgres();
    academy = await seedAcademy("SUMMARY_MONEY");
    manager = await academy.member("manager");
    for (const [key, title] of [["overdue_collections", "Cobros pendientes"], ["underutilized_class", "Plazas libres"]]) {
      const version = Math.floor(Math.random() * 1_000_000_000) + 1;
      const rule = randomUUID();
      await db.execute(sql`insert into zaltyko.insight_rule_versions (id, key, version, name, severity, cooldown_hours, default_cta_key)
        values (${rule}::uuid, ${key}, ${version}, ${title}, 'warning', 24, 'review')`);
      await db.execute(sql`insert into zaltyko.insights (organization_id, rule_version_id, series_key, severity, priority_score, impact_score,
          urgency_score, confidence_score, actionability_score, entity_type, title, detail, cta_key, detected_at, last_seen_at)
        values (${academy.organizationId}::uuid, ${rule}::uuid, ${`${key}:${rule}`}, 'warning', 90, 90, 90, 90, 90, 'organization', ${title}, 'Detalle', 'review', now(), now())`);
    }
  });

  it("is the direction, and not the coordinator, who keeps the rest of her notices", async () => {
    expect((await notices(academy.owner)).sort()).toEqual(expect.arrayContaining(["Cobros pendientes", "Plazas libres"]));
    const hers = await notices(manager);
    expect(hers).toContain("Plazas libres");
    expect(hers).not.toContain("Cobros pendientes");
  });
});
