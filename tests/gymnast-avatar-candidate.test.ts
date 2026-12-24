import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BOWS, GLASSES, HAIR_COLORS, HAIR_STYLES, SKIN_TONES } from "@/lib/gymnast-avatar/look";
import { AVATAR_COLUMNS } from "@/modules/gymnast-avatar/application/gymnast-avatar-service";
import { REVIEWED_DISPOSITION_OPTIONAL_GROUPS } from "@/modules/data-rights/application/canonical-disposition-policy";
import {
  OPTIONAL_ATHLETE_AVATAR_EXPORT_TABLES,
  OPTIONAL_EXPORT_MODULE_GROUPS,
  OPTIONAL_INCLUDED_EXPORT_TABLES,
} from "@/modules/data-rights/application/catalog";

const FILE = "20261224120000_athlete_avatars_candidate.sql";
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const sql = read(`docs/deployment/candidates/${FILE}`);
const body = sql.replace(/--[^\n]*/g, "").toLowerCase();

describe("where the gymnast of each family is kept", () => {
  it("is only a candidate, with its fingerprint written down", () => {
    expect(sql).toContain("CANDIDATE ONLY");
    for (const file of readdirSync(join(process.cwd(), "supabase/migrations"))) {
      expect(read(`supabase/migrations/${file}`), file).not.toContain("athlete_avatars");
    }
    expect(read("docs/deployment/candidates/README.md")).toContain(createHash("sha256").update(sql).digest("hex"));
  });

  it("adds one table, closed to every client, and touches nothing else", () => {
    expect(body.match(/create table/g)).toHaveLength(1);
    expect(body.match(/alter table/g)).toHaveLength(2);
    expect(body).toContain("alter table zaltyko.athlete_avatars enable row level security;");
    expect(body).toContain("alter table zaltyko.athlete_avatars force row level security;");
    expect(body).toContain("revoke all on table zaltyko.athlete_avatars from public, anon, authenticated, service_role;");
    expect(body).not.toMatch(/\bgrant\b|create policy|drop |insert into|update zaltyko|delete from/);
    expect(body.indexOf("raise exception")).toBeLessThan(body.indexOf("create table"));
  });

  it("goes with the gymnast, with her club and with the account that saved her", () => {
    expect(body).toContain("organization_id uuid not null references zaltyko.organizations(id) on delete cascade");
    expect(body).toContain("references zaltyko.athletes(organization_id, id) on delete cascade");
    expect(body).toContain("saved_by_user_id uuid not null references auth.users(id) on delete cascade");
    // Who let the club see her: without that account there is no permission left.
    expect(body).toContain("shown_to_club_by_user_id uuid references auth.users(id) on delete set null");
  });

  it("keeps codes: no picture, no words about her", () => {
    expect(body).not.toMatch(/bytea|jsonb|name text|note|weight|height|body /);
    for (const list of [HAIR_STYLES, HAIR_COLORS, SKIN_TONES, GLASSES, BOWS]) {
      for (const { id } of list) expect(id).toMatch(/^[a-z0-9-]{1,20}$/);
    }
  });

  it("is known by the service and by the return of data of a club, which gets a count and no values", () => {
    const [table] = OPTIONAL_ATHLETE_AVATAR_EXPORT_TABLES;
    const columns = [...body.slice(body.indexOf("create table"), body.indexOf("primary key")).matchAll(/^ {2}([a-z_]+) (?:uuid|text|timestamptz)/gm)].map(([, name]) => name!);
    expect(columns).toHaveLength(12);
    expect([...AVATAR_COLUMNS].sort()).toEqual([...columns].sort());
    expect([...table.columns].sort()).toEqual([...columns].sort());
    const place = OPTIONAL_EXPORT_MODULE_GROUPS.findIndex((group) => group === OPTIONAL_ATHLETE_AVATAR_EXPORT_TABLES);
    expect(REVIEWED_DISPOSITION_OPTIONAL_GROUPS[place]).toEqual([{ table: "athlete_avatars", category: "family_private_preferences", scoped: true }]);
    expect(OPTIONAL_INCLUDED_EXPORT_TABLES.some(({ name }) => name === "athlete_avatars")).toBe(false);
  });
});
