import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isExtraChargesEnabled } from "@/modules/extra-charges/config";
import { prepareExtraSchema } from "@/modules/extra-charges/application/extra-charges";
import { seasonOf, SPANISH_COURSE } from "@/modules/club-rules/domain/course";
import { cleanName, EXTRA_KINDS, linesOf, NAME_MAX, proposedName, sameThing, slices, wasHere } from "@/modules/extra-charges/domain/extra-charge";
import { OPTIONAL_INCLUDED_EXPORT_TABLES } from "@/modules/data-rights/application/catalog";

const FILE = "20261228180000_extra_charges_candidate.sql";
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const sql = read(`docs/deployment/candidates/${FILE}`);
const body = sql.replace(/--[^\n]*/g, "").toLowerCase();
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("the rules of what is charged besides the month", () => {
  it("begins the season in August and proposes the name of the one that runs", () => {
    expect(["2026-07-31", "2026-08-01", "2026-12-28", "2027-06-30"].map((day) => seasonOf(day, SPANISH_COURSE).name)).toEqual(["2025-26", "2026-27", "2026-27", "2026-27"]);
    expect(proposedName("enrolment", "2026-12-28")).toBe("Matrícula 2026-27");
    expect(proposedName("enrolment", "2099-09-01")).toBe("Matrícula 2099-00");
    // A licence ends with the year.
    expect(["2026-11-30", "2026-12-01", "2027-01-10"].map((day) => proposedName("licence", day))).toEqual(["Licencia 2026", "Licencia 2027", "Licencia 2027"]);
    expect([proposedName("competition", "2026-12-28"), proposedName("other", "2026-12-28")]).toEqual(["", ""]);
  });

  it("knows the same thing by any spelling", () => {
    expect(cleanName("  Trofeo   de\u00a0Reyes ")).toBe("Trofeo de Reyes");
    expect(sameThing("MATRÍCULA 2026-27", " matrícula  2026-27")).toBe(true);
    expect(sameThing("Matrícula 2026-27", "Matrícula 2027-28")).toBe(false);
  });

  it("asks the other price only of whoever was here before this season", () => {
    expect([wasHere("2026-07-31", "2026-12-28"), wasHere("2026-08-01", "2026-12-28"), wasHere(null, "2026-12-28")]).toEqual([true, false, false]);
    const girls = [{ athleteId: "old", since: "2025-09-01" }, { athleteId: "new", since: "2026-09-01" }, { athleteId: "unknown", since: null }];
    expect(linesOf(girls, { cents: 3000, returningCents: 2000 }, "2026-12-28")).toEqual([{ athleteId: "old", cents: 2000 }, { athleteId: "new", cents: 3000 }, { athleteId: "unknown", cents: 3000 }]);
    expect(linesOf(girls, { cents: 3000, returningCents: null }, "2026-12-28").every(({ cents }) => cents === 3000)).toBe(true);
  });

  it("sends the big clubs in parts and never splits two sisters", () => {
    const girls = Array.from({ length: 125 }, (_, index) => ({ familyId: `f${index < 2 ? 0 : index < 60 ? index : Math.floor(index / 2)}`, index }));
    const parts = slices(girls);
    expect(parts.flat()).toHaveLength(125);
    expect(parts.every((part) => part.length <= 60)).toBe(true);
    for (const familyId of new Set(girls.map((one) => one.familyId))) expect(parts.filter((part) => part.some((one) => one.familyId === familyId)), familyId).toHaveLength(1);
    expect(slices([])).toEqual([]);
  });

  it("reads only a request that can be right", () => {
    const good = { organizationId: id(1), locationId: null, kind: "licence", name: " Licencia  2027 ", cents: 6000, returningCents: null, federationCents: 5000, dueDate: "2027-01-12", athleteIds: [id(2), id(3)], expectedCents: 12000 };
    expect(prepareExtraSchema.parse(good).name).toBe("Licencia 2027");
    for (const wrong of [
      { cents: 0 }, { cents: -100 }, { cents: 30.5 }, { cents: 2_000_000_001 }, { returningCents: 0 }, { federationCents: -1 }, { name: "   " }, { name: "x".repeat(NAME_MAX + 1) }, { name: "a\u0000b" },
      { dueDate: "2027-02-30" }, { athleteIds: [] }, { athleteIds: [id(2), id(2)] }, { athleteIds: Array.from({ length: 61 }, (_, n) => id(n + 1)) }, { kind: "enrolment" }, { kind: "fine" }, { extra: true }, { sites: null }, { locationId: "x" },
    ]) expect(prepareExtraSchema.safeParse({ ...good, ...wrong }).success, JSON.stringify(wrong).slice(0, 80)).toBe(false);
  });
});

describe("where it is kept", () => {
  it("is only a candidate, with its fingerprint written down", () => {
    expect(sql).toContain("CANDIDATE ONLY");
    for (const file of readdirSync(join(process.cwd(), "supabase/migrations"))) expect(read(`supabase/migrations/${file}`), file).not.toContain("extra_charges");
    expect(read("docs/deployment/candidates/README.md")).toContain(createHash("sha256").update(sql).digest("hex"));
  });

  it("adds one table, closed to every client, and touches nothing else", () => {
    expect(body.match(/create table/g)).toHaveLength(1);
    expect(body.match(/alter table/g)).toHaveLength(2);
    expect(body).toContain("alter table zaltyko.extra_charges enable row level security;");
    expect(body).toContain("alter table zaltyko.extra_charges force row level security;");
    expect(body).toMatch(/revoke all on table zaltyko\.extra_charges from public, anon, authenticated, service_role;/);
    expect(body).not.toMatch(/\bgrant\b|create policy|drop |insert into|update zaltyko|delete from/);
    expect(body.indexOf("raise exception")).toBeLessThan(body.indexOf("create table"));
  });

  it("knows the same kinds as the code and lets nobody be charged twice for the same", () => {
    const kinds = /kind in \(([^)]+)\)/.exec(body)![1]!.match(/[a-z]+/g);
    expect(kinds).toEqual([...EXTRA_KINDS]);
    expect(body).toMatch(/create unique index extra_charges_once_uq\s+on zaltyko\.extra_charges\s*\(organization_id, kind, lower\(name\), athlete_id\)/);
  });

  it("goes in what a club takes with it, column by column", () => {
    const table = OPTIONAL_INCLUDED_EXPORT_TABLES.find(({ name }) => name === "extra_charges")!;
    const columns = [...body.slice(body.indexOf("create table"), body.indexOf("primary key")).matchAll(/^ {2}([a-z_]+) (?:uuid|text|integer|timestamptz)/gm)].map(([, name]) => name!);
    expect(columns.length).toBeGreaterThan(6);
    expect([...table.expectedColumns].sort()).toEqual([...columns].sort());
  });

  it("is off unless it is switched on, with the new look", () => {
    const on = { ZALTYKO_EXTRA_CHARGES_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" };
    expect(isExtraChargesEnabled(on)).toBe(true);
    expect(isExtraChargesEnabled({})).toBe(false);
    for (const name of Object.keys(on)) expect(isExtraChargesEnabled({ ...on, [name]: "false" }), name).toBe(false);
    expect(read(".env.example")).toContain("ZALTYKO_EXTRA_CHARGES_ENABLED=false");
  });
});
