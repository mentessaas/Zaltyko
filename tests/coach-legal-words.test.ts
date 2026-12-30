import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/** What the legal texts promise about a coach's own account is what the code does (ADR-0036). */
const page = (name: string) => readFileSync(`src/app/${name}/page.tsx`, "utf8");
const columnsOf = (file: string, table: string) =>
  [
    ...readFileSync(`docs/deployment/candidates/${file}`, "utf8")
      .split(`create table zaltyko.${table} (`)[1]!
      .split("\n);")[0]!
      .matchAll(/^ {2}([a-z_]+) (?:uuid|text|jsonb|char|integer|timestamptz)/gm),
  ].map(([, name]) => name);

describe("the legal words about a coach's own account", () => {
  it("names everything that is kept of her", () => {
    // A new column has to be told in the privacy policy before it is added here.
    expect(columnsOf("20261224170000_coach_accounts_candidate.sql", "coach_accounts")).toEqual([
      "user_id", "display_name", "disciplines", "country_code", "zone", "terms_version", "accepted_at", "suspended_at", "revision", "created_at", "updated_at",
    ]);
    expect(columnsOf("20261224200000_coach_profile_candidate.sql", "coach_profile_entries")).toEqual([
      "id", "user_id", "kind", "title", "place", "started_on", "ended_on", "organization_id", "club_answer", "asked_at", "answered_at", "confirmed_name",
      "revision", "client_request_id", "created_at", "updated_at",
    ]);
    for (const fact of ["tu nombre, qué entrenas, tu país", "tu zona", "tus planes de clase", "trabajos, titulaciones, cursos y competiciones", "su dirección ve tu nombre y las fechas"]) {
      expect(page("politica-privacidad")).toContain(fact);
    }
  });

  it("is only said to be there when it is open", () => {
    expect(page("terminos")).toContain("Esto vale cuando estas cuentas estén abiertas en Zaltyko.");
    expect(page("politica-privacidad")).toContain("Cuenta propia de quien entrena, cuando estén abiertas:");
  });
});
