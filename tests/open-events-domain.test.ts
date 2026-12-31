import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { clubMessageSchema, isClubPageFlagOn, slugOf } from "@/modules/club-page/domain/club-page";
import { createCoachEventSchema, fileName, fileTypeOf, goSchema, isOpenEventsFlagOn, opennessSchema } from "@/modules/club-events/domain/open-event";

describe("open events and the page of a club, the rules without a database (ADR-0042)", () => {
  it("both switches are off by default, and neither works by itself", () => {
    const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
    expect(isOpenEventsFlagOn(env({}))).toBe(false);
    expect(isOpenEventsFlagOn(env({ ZALTYKO_OPEN_EVENTS_ENABLED: "true" }))).toBe(false);
    expect(isClubPageFlagOn(env({ ZALTYKO_CLUB_PAGE_ENABLED: "true" }))).toBe(false);
    const example = readFileSync(".env.example", "utf8");
    for (const flag of ["ZALTYKO_OPEN_EVENTS_ENABLED", "ZALTYKO_CLUB_PAGE_ENABLED"]) expect(example).toContain(`\n${flag}=false\n`);
  });

  it("what was saved stays said: the page that comes back does not draw the form again", () => {
    // Found on the test site: with a key that changes on saving, «Guardado.» went away at once.
    expect(readFileSync("src/app/owner/club/ficha/page.tsx", "utf8")).not.toMatch(/<ClubPageEditor[^>]*\bkey=/);
    expect(readFileSync("src/components/club/events/OrganisedEvent.tsx", "utf8")).not.toMatch(/<OpennessPiece\s+key=/);
  });

  it("a coach opens a course or a show, never a competition, and nothing of gymnasts fits in it", () => {
    const course = {
      clientRequestId: "00000000-0000-4000-8000-000000000001", kind: "course", title: "Curso", startsOn: "2027-03-01", endsOn: "2027-03-01", startsAt: null, place: "Málaga", priceCents: null, places: null,
      details: null, contact: null, seenBy: "everybody",
    };
    expect(createCoachEventSchema.safeParse(course).success).toBe(true);
    for (const wrong of [{ kind: "competition" }, { forClubs: true }, { categories: [] }, { endsOn: "2027-02-01" }, { seenBy: "all" }]) expect(createCoachEventSchema.safeParse({ ...course, ...wrong }).success).toBe(false);
  });

  it("somebody has to be able to go, and who goes alone says that they are of age", () => {
    expect(opennessSchema.safeParse({ seenBy: "link", forClubs: false, forPeople: false }).success).toBe(false);
    expect(goSchema.safeParse({ name: "Eva", adult: false }).success).toBe(false);
    expect(goSchema.safeParse({ name: "  Eva ", adult: true }).data?.name).toBe("Eva");
  });

  it("a document is what its bytes say, whatever its name is", () => {
    const bytes = (text: string) => new TextEncoder().encode(text);
    expect(fileTypeOf(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(fileTypeOf(bytes("ID3x"))).toBe("audio/mpeg");
    expect(fileTypeOf(new Uint8Array([0xff, 0xfb, 0x90]))).toBe("audio/mpeg");
    for (const other of ["<html>", "PK\u0003\u0004", "MZ", " %PDF-", ""]) expect(fileTypeOf(bytes(other))).toBeNull();
    expect(fileName("Bases_2027.pdf")).toBe("Bases 2027");
    expect(fileName("../../etc/passwd\u202Efdp.pdf")).not.toMatch(/[/\u202E]/);
    expect(fileName(".pdf")).toBe("Documento");
    expect(fileName("a".repeat(300)).length).toBe(80);
  });

  it("the address of a club is of plain letters, and may be empty for the service to name it", () => {
    expect(slugOf("Club Rítmica Bahía")).toBe("club-ritmica-bahia");
    expect(slugOf("  ¡Gimnasia & Más!  ")).toBe("gimnasia-mas");
    expect(slugOf("体操")).toBe("");
    expect(slugOf("á".repeat(200)).length).toBeLessThanOrEqual(60);
  });

  it("a message says who writes and how to answer, and its subject cannot carry other headers", () => {
    const message = { slug: "club", name: "Eva", email: "eva@example.com", text: "Hola, ¿tenéis sitio?" };
    expect(clubMessageSchema.safeParse(message).success).toBe(true);
    for (const wrong of [{ name: "" }, { email: "eva" }, { email: "eva@example.com\nBcc: x@y.com" }, { text: " " }, { text: "x".repeat(1501) }, { to: "x@y.com" }]) expect(clubMessageSchema.safeParse({ ...message, ...wrong }).success, JSON.stringify(wrong)).toBe(false);
    expect(clubMessageSchema.safeParse({ ...message, name: "Eva\nBcc: x@y.com" }).data?.name ?? "").not.toContain("\n");
  });
});
