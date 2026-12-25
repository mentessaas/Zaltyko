import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Proof that somebody controls a mailbox, and not only that it was confirmed once
 * (docs/architecture/adr/0037-an-invitation-asks-for-the-mailbox-again.md).
 *
 * The seal travels only inside the recovery email: who has it has just read that
 * mailbox. It says when it was made, and it is worth nothing for another email.
 */

/** In the address of the email's link, and only there. */
export const MAILBOX_SEAL_PARAM = "mailbox";
/** Where the callback leaves it, out of reach of the page and its telemetry. */
export const MAILBOX_SEAL_COOKIE = "zk-mailbox-seal";
/** In `app_metadata` of the account, which only the service role can write. */
export const MAILBOX_PROOF_KEY = "mailbox_proof";

/** As long as the link that carries it. */
const SEAL_SECONDS = 3_600;
const SEAL = /^(\d{10})-([0-9a-f]{64})$/u;

export const mailboxSealCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: SEAL_SECONDS,
} as const;

/**
 * Carries the seal from the address of an email's link to the cookie. It is
 * never made here, only carried: whoever uses it checks it against the account.
 */
export function keepMailboxSeal(
  jar: { set: (name: string, value: string, options: typeof mailboxSealCookie) => unknown },
  params: URLSearchParams
): void {
  const seal = params.get(MAILBOX_SEAL_PARAM);
  if (seal) jar.set(MAILBOX_SEAL_COOKIE, seal, mailboxSealCookie);
}

/** The key never leaves the server and the text before the email keeps this use apart from any other. */
function signature(email: string, madeAt: string): Buffer {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is needed to seal a mailbox");
  return createHmac("sha256", key).update(`zaltyko mailbox seal v1|${madeAt}|${email.trim().toLowerCase()}`).digest();
}

/** Only digits, letters and a hyphen: the list of allowed addresses in Supabase reads dots and slashes. */
export function sealMailbox(email: string, now = Date.now()): string {
  const madeAt = String(Math.floor(now / 1_000));
  return `${madeAt}-${signature(email, madeAt).toString("hex")}`;
}

export function isMailboxSealOf(email: string, seal: string | null | undefined, now = Date.now()): boolean {
  const [, madeAt, mark] = SEAL.exec(seal ?? "") ?? [];
  if (!madeAt || !mark) return false;
  const age = Math.floor(now / 1_000) - Number(madeAt);
  // A minute of margin: two servers never have exactly the same time.
  if (age < -60 || age > SEAL_SECONDS) return false;
  return timingSafeEqual(Buffer.from(mark, "hex"), signature(email, madeAt));
}
