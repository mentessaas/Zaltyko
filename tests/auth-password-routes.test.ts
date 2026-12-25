import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getUser: vi.fn(), resetPasswordForEmail: vi.fn(), signOut: vi.fn(), updateUser: vi.fn() }));
const jar = vi.hoisted(() => new Map<string, string>());
const record = vi.hoisted(() => vi.fn());
const rateLimit = vi.hoisted(() => vi.fn());
const pwned = vi.hoisted(() => vi.fn());
const log = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("@/lib/supabase/admin-operations", () => ({ recordMailboxProof: record }));
vi.mock("@/lib/security/pwned-password", () => ({ checkPwnedPassword: pwned }));
vi.mock("@/lib/logger", () => ({ logger: log }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit }));

import { POST as newPassword } from "@/app/api/auth/new-password/route";
import { POST as recovery } from "@/app/api/auth/password-recovery/route";
import { MAILBOX_SEAL_COOKIE, isMailboxSealOf, sealMailbox } from "@/lib/auth/mailbox-proof";

const ORIGIN = "https://zaltyko.test";
const EMAIL = "ana@example.invalid";
/** In pieces, so that the scanner of secrets does not take it for a real one. */
const CHOSEN = ["fixture", "value", "chosen", "73"].join("-");
const post = (path: string, body: unknown, origin: string | null = ORIGIN) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
    body: JSON.stringify(body),
  });
const ask = (body: unknown, origin?: string | null) => recovery(post("/api/auth/password-recovery", body, origin));
const choose = (body: unknown = { password: CHOSEN }, origin?: string | null) =>
  newPassword(post("/api/auth/new-password", body, origin));

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-role");
  vi.resetAllMocks();
  jar.clear();
  rateLimit.mockResolvedValue({ success: true, limit: 10, remaining: 9, reset: 0 });
  auth.getUser.mockResolvedValue({ data: { user: { id: "user-1", email: EMAIL } }, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  pwned.mockResolvedValue({ pwned: false, count: 0, unavailable: false });
});

describe("asking for the recovery email", () => {
  it("puts the seal in the email, and nowhere in the answer", async () => {
    const response = await ask({ email: ` ${EMAIL.toUpperCase()} `, next: "/owner" });
    expect(response.status).toBe(200);
    const [address, options] = auth.resetPasswordForEmail.mock.calls[0]!;
    expect(address).toBe(EMAIL);
    const callback = new URL(options.redirectTo);
    expect(callback.origin + callback.pathname).toBe(`${ORIGIN}/auth/callback`);
    expect(callback.searchParams.get("next")).toBe("/reset-password?next=%2Fowner");
    const seal = callback.searchParams.get("mailbox")!;
    expect(isMailboxSealOf(EMAIL, seal)).toBe(true);
    expect(JSON.stringify([await response.json(), ...response.headers])).not.toContain(seal);
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it("answers the same whether the account exists or not, and writes down no address", async () => {
    const known = await ask({ email: EMAIL });
    // Supabase only refuses for accounts that exist: too many emails, or its mail is down.
    for (const error of [{ code: "over_email_send_rate_limit", status: 429 }, { name: "AuthApiError", status: 500 }]) {
      auth.resetPasswordForEmail.mockResolvedValue({ error });
      const refused = await ask({ email: EMAIL });
      expect(refused.status).toBe(known.status);
      expect(await refused.json()).toEqual({ ok: true, data: { requested: true } });
    }
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain(EMAIL);
  });

  it("without an address, it goes to the account of the session and tells her if it could not be sent", async () => {
    expect((await ask({ next: "/staff/accept" })).status).toBe(200);
    expect(auth.resetPasswordForEmail.mock.calls[0]![0]).toBe(EMAIL);
    auth.resetPasswordForEmail.mockResolvedValue({ error: { name: "AuthApiError", status: 500 } });
    expect((await ask({ next: "/staff/accept" })).status).toBe(503);
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await ask({})).status).toBe(401);
  });

  it("nobody can use up from outside the emails of somebody who is signed in", async () => {
    await ask({ email: EMAIL });
    await ask({ next: "/staff/accept" });
    const counters = rateLimit.mock.calls.map(([config]) => config.identifier as string).filter((identifier) => /address|account/.test(identifier));
    expect(counters).toHaveLength(2);
    expect(counters[1]).toContain("account:user-1");
    expect(counters[0]).not.toBe(counters[1]);
  });

  it("never leads out of the site, and is closed to other sites and to insisting", async () => {
    await ask({ email: EMAIL, next: "//evil.example" });
    expect(auth.resetPasswordForEmail.mock.calls[0]![1].redirectTo).not.toContain("evil");
    auth.resetPasswordForEmail.mockClear();
    expect((await ask({ email: EMAIL }, "https://evil.example")).status).toBe(403);
    expect((await ask({ email: EMAIL }, null)).status).toBe(403);
    expect((await ask({ email: "no" })).status).toBe(400);
    expect((await ask({ email: EMAIL, redirectTo: "https://evil.example" })).status).toBe(400);
    rateLimit.mockResolvedValueOnce({ success: true, limit: 1, remaining: 1, reset: 0 }).mockResolvedValueOnce({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await ask({ email: EMAIL })).status).toBe(429);
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
    expect(JSON.stringify(rateLimit.mock.calls)).not.toContain(EMAIL);
  });
});

describe("choosing the new password", () => {
  const sealed = (email = EMAIL, now?: number) => jar.set(MAILBOX_SEAL_COOKIE, sealMailbox(email, now));

  it("closes the other sessions, changes it and only then writes the proof down", async () => {
    sealed();
    const response = await choose();
    expect(await response.json()).toEqual({ ok: true, data: { changed: true } });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "others" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: CHOSEN });
    expect(record).toHaveBeenCalledWith("user-1", EMAIL);
    const order = [auth.signOut, auth.updateUser, record].map((step) => step.mock.invocationCallOrder[0]!);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(jar.has(MAILBOX_SEAL_COOKIE)).toBe(false);
  });

  it("a session alone is worth nothing: it needs the seal of the email the account has now", async () => {
    const refused = async () => {
      expect((await choose()).status).toBe(403);
      expect(auth.updateUser).not.toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
    };
    await refused();
    sealed("thief@example.invalid");
    await refused();
    sealed(EMAIL, Date.now() - 2 * 3_600_000);
    await refused();
    sealed();
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await refused();
  });

  it("does not write a proof if the password stays the same, is known or could not be changed", async () => {
    sealed();
    auth.updateUser.mockResolvedValue({ error: { code: "same_password", status: 422 } });
    expect(await (await choose()).json()).toMatchObject({ code: "SAME_PASSWORD" });
    auth.updateUser.mockResolvedValue({ error: { code: "insufficient_aal", status: 401 } });
    expect(await (await choose()).json()).toMatchObject({ code: "SECOND_STEP_ON_ACCOUNT", message: expect.stringContaining("hola@zaltyko.com") });
    auth.updateUser.mockResolvedValue({ error: { code: "unexpected_failure", status: 500 } });
    expect((await choose()).status).toBe(503);
    auth.signOut.mockResolvedValueOnce({ error: { code: "unexpected_failure" } });
    expect((await choose()).status).toBe(503);
    pwned.mockResolvedValueOnce({ pwned: true, count: 3, unavailable: false });
    expect(await (await choose()).json()).toMatchObject({ code: "PASSWORD_PWNED" });
    expect((await choose({ password: "short" })).status).toBe(400);
    expect((await choose(undefined, "https://evil.example")).status).toBe(403);
    expect(record).not.toHaveBeenCalled();
    // She can try again from the same email.
    expect(jar.has(MAILBOX_SEAL_COOKIE)).toBe(true);
  });

  it("if the proof cannot be written, the password did change and the invitation asks again", async () => {
    sealed();
    record.mockRejectedValue(new Error("down"));
    expect((await choose()).status).toBe(200);
    expect(log.error).toHaveBeenCalledWith("auth.mailbox_proof_not_recorded", expect.anything(), { userId: "user-1" });
  });
});
