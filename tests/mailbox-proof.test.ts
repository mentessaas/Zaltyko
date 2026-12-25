import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isMailboxSealOf, sealMailbox } from "@/lib/auth/mailbox-proof";
import { needsMailboxProof, type InvitedAccount } from "@/modules/staff/application/invited-account";

vi.mock("@/db", () => ({ db: {} }));

const NOW = Date.UTC(2026, 11, 24, 18, 0, 0);
const hour = 3_600_000;

beforeEach(() => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-role"));
afterEach(() => vi.unstubAllEnvs());

describe("the seal that travels in the recovery email", () => {
  it("is worth an hour, for that mailbox only", () => {
    const seal = sealMailbox(" Ana@Example.Invalid ", NOW);
    expect(isMailboxSealOf("ana@example.invalid", seal, NOW)).toBe(true);
    expect(isMailboxSealOf("ana@example.invalid", seal, NOW + hour)).toBe(true);
    expect(isMailboxSealOf("ana@example.invalid", seal, NOW + hour + 1_000)).toBe(false);
    expect(isMailboxSealOf("ana@example.invalid", seal, NOW - 2 * 60_000)).toBe(false);
    // He sealed his own mailbox and then changed the email of the account to hers.
    expect(isMailboxSealOf("bea@example.invalid", seal, NOW)).toBe(false);
  });

  it("cannot be made up, stretched or read with another key", () => {
    const seal = sealMailbox("ana@example.invalid", NOW);
    const [madeAt, mark] = seal.split("-") as [string, string];
    for (const forged of [null, undefined, "", madeAt, `${madeAt}-${"0".repeat(64)}`, `${Number(madeAt) + 60}-${mark}`, `${seal}0`, `x${seal}`]) {
      expect(isMailboxSealOf("ana@example.invalid", forged, NOW)).toBe(false);
    }
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "another-key");
    expect(isMailboxSealOf("ana@example.invalid", seal, NOW)).toBe(false);
  });

  it("has no email inside, nor anything that Supabase's list of addresses reads", () => {
    expect(sealMailbox("ana@example.invalid", NOW)).toMatch(/^\d{10}-[0-9a-f]{64}$/);
  });

  it("without the key there is no seal, instead of one that anybody could make", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => sealMailbox("ana@example.invalid", NOW)).toThrow();
  });
});

describe("which accounts are asked for the mailbox again", () => {
  const issued = new Date(NOW);
  const old: InvitedAccount = { email: "ana@example.invalid", onlyOAuth: false, openedAt: new Date(NOW - 30 * 24 * hour), proof: null };
  const proof = (email: string, at: number) => ({ ...old, proof: { email, at: new Date(at) } });

  it.each([
    ["an account from before the link", old, true],
    ["the same, and nobody knows since when", { ...old, openedAt: null }, true],
    ["a proof from before the link", proof("ana@example.invalid", NOW - 1), true],
    ["a proof of another mailbox", proof("bea@example.invalid", NOW + hour), true],
    ["a proof that cannot be read", proof("ana@example.invalid", Number.NaN), true],
    ["a proof after the link", proof("ana@example.invalid", NOW + hour), false],
    ["only Google", { ...old, onlyOAuth: true }, false],
    ["an account opened after the link", { ...old, openedAt: new Date(NOW + 1) }, false],
  ])("%s", (_name, account, asked) => {
    expect(needsMailboxProof(account, issued)).toBe(asked);
    expect(needsMailboxProof(account, issued.toISOString())).toBe(asked);
  });
});
