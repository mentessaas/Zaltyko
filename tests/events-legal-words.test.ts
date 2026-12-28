import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { CLUB_EVENTS_FLAG, NAMES_DAYS } from "@/modules/club-events/domain/club-event";

/** What the legal texts promise about events between clubs is what the code does (ADR-0038). */
const page = (name: string) => readFileSync(`src/app/${name}/page.tsx`, "utf8");
const QUESTION = "¿Qué pasa con los datos de los menores?";

async function answer(flag: "true" | "false") {
  vi.resetModules();
  vi.stubEnv(CLUB_EVENTS_FLAG, flag);
  vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
  const { CLUB_FAQS } = await import("@/lib/launch/public-faqs");
  return CLUB_FAQS.find(({ question }) => question === QUESTION)!.answer;
}

afterEach(() => vi.unstubAllEnvs());

describe("the legal words about events between clubs", () => {
  it("gives the same days everywhere", async () => {
    expect(page("contrato-datos")).toContain(`los borramos ${NAMES_DAYS} días después del último día.`);
    expect(page("politica-privacidad")).toContain(`En Zaltyko, los nombres y las notas se borran ${NAMES_DAYS} días después`);
    expect(await answer("true")).toContain(`en Zaltyko se borran ${NAMES_DAYS} días después`);
  });

  it("names every fact that an entry carries", () => {
    // A new column of a gymnast in the entry has to be told here, in the contract and in the privacy policy.
    const table = readFileSync("docs/deployment/candidates/20261228180000_club_events_candidate.sql", "utf8")
      .split("create table zaltyko.club_event_entries (")[1]!
      .split("\n);")[0]!;
    const columns = [...table.matchAll(/^ {2}([a-z_]+) (?:uuid|text|integer|smallint|timestamptz|boolean|date|numeric)/gm)].map(([, name]) => name);
    expect(columns).toEqual([
      "id", "organization_id", "event_id", "event_club_id", "category_id", "athlete_id", "given_name", "family_name", "birth_year",
      "coach_name", "team", "pass_order", "status", "revision", "created_at", "updated_at",
    ]);
    for (const name of ["contrato-datos", "politica-privacidad"]) {
      for (const fact of ["el nombre, los apellidos, el año de nacimiento, la categoría", "equipo", "quién entrena", "[Ss]i pide jueces, (también )?el nombre y el nivel de quien"]) {
        expect(page(name)).toMatch(new RegExp(fact));
      }
    }
  });

  it("does not speak of events in the public questions while there are none", async () => {
    expect(await answer("false")).toMatch(/^Cada academia ve solo lo suyo\. Una entrenadora ve/);
    expect(await answer("true")).toMatch(/^Cada academia ve solo lo suyo\. Si va a un evento de otro club, elige ella/);
  });
});
