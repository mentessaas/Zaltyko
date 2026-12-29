import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GROUP_SEASON_ANSWER_FIELDS, OPTIONAL_INCLUDED_EXPORT_TABLES } from "@/modules/data-rights/application/catalog";
import { SEASON_COLUMNS } from "@/modules/group-season/application/season-service";
import { isGroupSeasonEnabled } from "@/modules/group-season/config";
import { firstAnswers } from "@/modules/group-season/domain/answers";

const FILE = "20261227160000_group_seasons_candidate.sql";
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const sql = read(`docs/deployment/candidates/${FILE}`);
const body = sql.replace(/--[^\n]*/g, "").toLowerCase();

describe("where the season of each group is kept", () => {
  it("is only a candidate, with its fingerprint written down", () => {
    expect(sql).toContain("CANDIDATE ONLY");
    for (const file of readdirSync(join(process.cwd(), "supabase/migrations"))) {
      expect(read(`supabase/migrations/${file}`), file).not.toContain("group_seasons");
    }
    expect(read("docs/deployment/candidates/README.md")).toContain(createHash("sha256").update(sql).digest("hex"));
  });

  it("adds one table, closed to every client, and touches nothing else", () => {
    expect(body.match(/create table/g)).toHaveLength(1);
    expect(body.match(/alter table/g)).toHaveLength(2);
    expect(body).toContain("alter table zaltyko.group_seasons enable row level security;");
    expect(body).toContain("alter table zaltyko.group_seasons force row level security;");
    expect(body).toContain("revoke all on table zaltyko.group_seasons from public, anon, authenticated, service_role;");
    expect(body).not.toMatch(/\bgrant\b|create policy|drop |insert into|update zaltyko|delete from/);
    expect(body.indexOf("raise exception")).toBeLessThan(body.indexOf("create table"));
  });

  it("goes with its group and its academy, and no gymnast is in it", () => {
    expect(body).toContain("references zaltyko.groups(organization_id, id) on delete cascade");
    expect(body).toContain("references zaltyko.organizations(id) on delete cascade");
    expect(body).not.toMatch(/athlete|people|guardian|family/);
  });

  it("is known by the service and by what a club takes with it, field by field", () => {
    const table = OPTIONAL_INCLUDED_EXPORT_TABLES.find(({ name }) => name === "group_seasons")!;
    const columns = [...body.slice(body.indexOf("create table"), body.indexOf("primary key")).matchAll(/^ {2}([a-z_]+) (?:uuid|jsonb|smallint|integer|timestamptz)/gm)].map(([, name]) => name!);
    expect(columns).toHaveLength(8);
    expect([...SEASON_COLUMNS].sort()).toEqual([...columns].sort());
    expect([...table.expectedColumns].sort()).toEqual([...columns].sort());
    const answers = firstAnswers({ today: "2026-12-27", country: "ES", days: [], minutes: null, girls: 0, youngest: null });
    // These two are there only when somebody has changed a routine, or has put an event between clubs as the main one.
    expect([...GROUP_SEASON_ANSWER_FIELDS].sort()).toEqual([...Object.keys(answers), "routines", "mainEvent"].sort());
  });

  it("is off unless it is switched on, with the class builder and the new look", () => {
    const on = { ZALTYKO_GROUP_SEASON_ENABLED: "true", ZALTYKO_CLASS_BUILDER_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" };
    expect(isGroupSeasonEnabled(on)).toBe(true);
    expect(isGroupSeasonEnabled({})).toBe(false);
    for (const name of Object.keys(on)) expect(isGroupSeasonEnabled({ ...on, [name]: "false" }), name).toBe(false);
    expect(read(".env.example")).toContain("ZALTYKO_GROUP_SEASON_ENABLED=false");
  });
});
