import { z } from "zod";

/**
 * A link of an email of Supabase that points to us (`/auth/confirm`) instead of
 * to Supabase. Opening it does nothing: it waits here, in an `HttpOnly` cookie,
 * until she presses the button. The scanners of the mail open links, but do not
 * press buttons (ADR-0037).
 */
export const EMAIL_LINK_COOKIE = "zk-email-link";

export const emailLinkCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 900,
} as const;

/** Only these two: changing the email of an account, or an invitation of Supabase, do not come through here. */
const emailLinkSchema = z
  .object({
    tokenHash: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/u),
    type: z.enum(["email", "recovery"]),
    /** The query of the callback she would have gone back to: where next and the terms she accepted. */
    query: z.string().max(3_000),
  })
  .strict();

export type EmailLink = z.infer<typeof emailLinkSchema>;

/** `redirect_to` is the address the form asked for: only its query is read, so it never leads out. */
export function emailLinkFromAddress(params: URLSearchParams): EmailLink | null {
  let query = "";
  try {
    query = new URL(params.get("redirect_to") ?? "").search;
  } catch {
    // Without a readable address she goes where everybody goes after signing in.
  }
  return emailLinkSchema.safeParse({ tokenHash: params.get("token_hash"), type: params.get("type"), query }).data ?? null;
}

export function emailLinkFromCookie(value: string | undefined): EmailLink | null {
  try {
    return emailLinkSchema.safeParse(JSON.parse(value ?? "")).data ?? null;
  } catch {
    return null;
  }
}
