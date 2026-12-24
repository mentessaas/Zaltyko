import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ verifyOtp: vi.fn(), updateUser: vi.fn(), exchangeCodeForSession: vi.fn() }));
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Record<string, unknown> }>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, options: Record<string, unknown>) => void jar.set(name, { value, options }),
    delete: (cookie: string | { name: string }) => void jar.delete(typeof cookie === "string" ? cookie : cookie.name),
  }),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
const rateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<typeof import("@/lib/rate-limit")>()), rateLimit }));

import { GET as callback } from "@/app/auth/callback/route";
import { GET as open, POST as press } from "@/app/auth/confirm/route";
import { EMAIL_LINK_COOKIE } from "@/lib/auth/email-link";
import { MAILBOX_SEAL_COOKIE, sealMailbox } from "@/lib/auth/mailbox-proof";

const ORIGIN = "https://zaltyko.test";
const EMAIL = "ana@example.invalid";
const TOKEN_HASH = `pkce_${"a".repeat(56)}`;
const FAILED = `${ORIGIN}/auth/login?error=callback_failed`;
const link = (params: Record<string, string>) =>
  open(new Request(`${ORIGIN}/auth/confirm?${new URLSearchParams({ token_hash: TOKEN_HASH, type: "email", ...params })}`) as never);
const button = (origin = ORIGIN) =>
  press(new Request(`${ORIGIN}/auth/confirm`, { method: "POST", headers: { origin } }) as never);

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-role");
  vi.resetAllMocks();
  jar.clear();
  rateLimit.mockResolvedValue({ success: true, limit: 10, remaining: 9, reset: 0 });
  auth.verifyOtp.mockResolvedValue({ data: { user: { id: "user-1", email: EMAIL } }, error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
});

describe("a link of an email that points to us", () => {
  it("opening it confirms nothing, however many times a scanner does it", async () => {
    for (let visit = 0; visit < 3; visit += 1) {
      const response = await link({});
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(`${ORIGIN}/confirmar-correo`);
      expect(response.headers.get("location")).not.toContain(TOKEN_HASH);
    }
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(jar.get(EMAIL_LINK_COOKIE)?.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("the button confirms once, keeps the terms she accepted and goes where the sign-up asked", async () => {
    await link({
      redirect_to: `${ORIGIN}/auth/callback?next=%2Fowner&legal_consent_version=v1-2026-10-26&legal_consent_proof=signup:abc`,
    });
    const response = await button();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/owner`);
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: TOKEN_HASH });
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { legal_consent_version: "v1-2026-10-26", legal_consent_proof: "signup:abc" } });
    expect(jar.has(MAILBOX_SEAL_COOKIE)).toBe(false);
    expect((await button()).headers.get("location")).toBe(FAILED);
    expect(auth.verifyOtp).toHaveBeenCalledOnce();
  });

  it("a recovery carries the seal that came in the email, and never makes one", async () => {
    const seal = sealMailbox(EMAIL);
    await link({ type: "recovery", redirect_to: `${ORIGIN}/auth/callback?next=%2Freset-password%3Fnext%3D%252Fowner&mailbox=${seal}` });
    expect((await button()).headers.get("location")).toBe(`${ORIGIN}/reset-password?next=%2Fowner`);
    expect(jar.get(MAILBOX_SEAL_COOKIE)).toMatchObject({ value: seal, options: { httpOnly: true } });
    // The code of Supabase is short: whoever guesses it gets no proof of the mailbox with it.
    jar.clear();
    await link({ type: "recovery", redirect_to: `${ORIGIN}/auth/callback?next=%2Freset-password` });
    await button();
    expect(auth.verifyOtp).toHaveBeenCalledTimes(2);
    expect(jar.has(MAILBOX_SEAL_COOKIE)).toBe(false);
  });

  it("counts the attempts, because Supabase sees our address and not theirs", async () => {
    await link({ type: "recovery" });
    rateLimit.mockResolvedValue({ success: false, limit: 10, remaining: 0, reset: 0 });
    expect((await button()).headers.get("location")).toBe(FAILED);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("does nothing from another site, with another kind of link or with one already used", async () => {
    await link({});
    expect((await button("https://evil.example")).headers.get("location")).toBe(FAILED);
    for (const params of [{ type: "email_change" }, { type: "magiclink" }, { type: "invite" }, { token_hash: "short" }]) {
      jar.clear();
      expect((await link(params as Record<string, string>)).headers.get("location")).toBe(FAILED);
      expect(jar.size).toBe(0);
    }
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    await link({ type: "recovery", redirect_to: "https://evil.example/x?next=//evil.example" });
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: { code: "otp_expired" } });
    expect((await button()).headers.get("location")).toBe(FAILED);
    expect(jar.has(MAILBOX_SEAL_COOKIE)).toBe(false);
    await link({ type: "recovery", redirect_to: "https://evil.example/x?next=//evil.example" });
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: "user-1", email: EMAIL } }, error: null });
    expect((await button()).headers.get("location")).toBe(`${ORIGIN}/auth/redirect`);
  });

  it("the emails that wait for Elvis's yes point to the button and never to the link that confirms by itself", () => {
    for (const [name, type] of [["confirmation", "email"], ["recovery", "recovery"]]) {
      const html = readFileSync(`supabase/templates/candidates/${name}.html`, "utf8");
      expect(html).toContain(`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=${type}&amp;redirect_to={{ .RedirectTo }}`);
      expect(html).not.toContain("ConfirmationURL");
    }
  });
});

describe("the link of the recovery email of today", () => {
  const back = (query: string) => callback(new Request(`${ORIGIN}/auth/callback?${query}`) as never);

  it("moves the seal to a cookie the page cannot read, and only once the session is open", async () => {
    const seal = sealMailbox(EMAIL);
    await expect(back(`code=synthetic&next=%2Freset-password&mailbox=${seal}`)).rejects.toThrow("REDIRECT:/reset-password");
    expect(jar.get(MAILBOX_SEAL_COOKIE)).toMatchObject({ value: seal, options: { httpOnly: true } });
    jar.clear();
    auth.exchangeCodeForSession.mockResolvedValue({ error: { code: "bad_code_verifier" } });
    await expect(back(`code=synthetic&mailbox=${seal}`)).rejects.toThrow("REDIRECT:/auth/login?error=callback_failed");
    expect(jar.size).toBe(0);
    auth.exchangeCodeForSession.mockResolvedValue({ error: { code: "flow_state_expired" } });
    await expect(back(`code=synthetic&next=%2Freset-password%3Fnext%3D%252Fowner&mailbox=${seal}`)).rejects.toThrow("REDIRECT:/reset-password?next=%2Fowner");
    // Used up or late: she is told and can ask for another, without a seal.
    await expect(back(`error=access_denied&next=%2Freset-password%3Fnext%3D%252Fstaff%252Faccept&mailbox=${seal}`)).rejects.toThrow("REDIRECT:/reset-password?next=%2Fstaff%2Faccept");
    expect(jar.size).toBe(0);
  });
});
