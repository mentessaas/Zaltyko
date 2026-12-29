import { describe, expect, it } from "vitest";

import { readSessionStart } from "@/lib/auth/session-start";

const session = (claims: unknown) => ({ auth: { getClaims: async () => ({ data: claims ? { claims } : null, error: null }) } }) as never;

describe("when this session began", () => {
  it("is the last time somebody proved who she is in it, not when the token was renewed", async () => {
    const claims = { sub: "ana", iat: 9_999, amr: [{ method: "password", timestamp: 1_000 }, { method: "totp", timestamp: 1_060 }] };
    expect(await readSessionStart(session(claims), "ana")).toEqual(new Date(1_060_000));
  });
  it.each([
    ["another person", { sub: "eva", amr: [{ method: "password", timestamp: 1 }] }],
    ["no date", { sub: "ana", amr: ["pwd"] }],
    ["nothing about it", { sub: "ana" }],
    ["no session", null],
  ])("is unknown with %s", async (_name, claims) => {
    expect(await readSessionStart(session(claims), "ana")).toBeNull();
  });
});
