import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));

import { readSessionStart } from "@/lib/auth/session-start";

const session = (claims: unknown) => mocks.client.mockResolvedValue({ auth: { getClaims: async () => ({ data: claims ? { claims } : null, error: null }) } });

describe("when this session began", () => {
  it("is the last time somebody proved who she is in it, not when the token was renewed", async () => {
    const claims = { sub: "ana", iat: 9_999, amr: [{ method: "password", timestamp: 1_000 }, { method: "totp", timestamp: 1_060 }] };
    session(claims);
    expect(await readSessionStart("ana")).toEqual(new Date(1_060_000));
  });
  it.each([
    ["another person", { sub: "eva", amr: [{ method: "password", timestamp: 1 }] }],
    ["no date", { sub: "ana", amr: ["pwd"] }],
    ["nothing about it", { sub: "ana" }],
    ["no session", null],
  ])("is unknown with %s", async (_name, claims) => {
    session(claims);
    expect(await readSessionStart("ana")).toBeNull();
  });
});
