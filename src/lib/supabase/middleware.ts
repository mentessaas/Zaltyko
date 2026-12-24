import {
  combineChunks,
  createServerClient,
  DEFAULT_COOKIE_OPTIONS,
  stringFromBase64URL,
  type CookieOptions,
} from "@supabase/ssr";
import type { NextRequest } from "next/server";

import { logger } from "@/lib/logger";

export interface SessionCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

/** With Supabase down its client retries for half a minute: do not add that to the wait of the page. */
const RENEWAL_LIMIT_MS = 5_000;
const JUST_SIGNED_IN_SECONDS = 60;
/** The session is over. Any other refusal, such as too many requests, may pass. */
const SESSION_OVER = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  // The client turns session_not_found into this error, without a code.
  "AuthSessionMissingError",
  "session_expired",
  "user_not_found",
  "user_banned",
]);

/** The client fails outside any try with a session it cannot read, so it never gets to see one. */
async function isReadable(cookieName: string, request: NextRequest): Promise<boolean> {
  try {
    const text = (await combineChunks(cookieName, (name) => request.cookies.get(name)?.value)) ?? "";
    const session: unknown = JSON.parse(text.startsWith("base64-") ? stringFromBase64URL(text.slice("base64-".length)) : text);
    return typeof session === "object" && session !== null;
  } catch {
    return false;
  }
}

/**
 * Renews the session of a request when it has run out, and returns the cookies
 * the response has to save. A session still in force is returned as it came:
 * password sign-in writes it from the page, and Safari drops what a page writes
 * after seven days, but not what the server saves.
 *
 * Pages cannot save cookies while they render, so without this a renewed
 * session never reached the browser. `request` is updated for the page behind.
 *
 * This decides nothing about access: every page and API still verifies the user.
 */
export async function renewSession(request: NextRequest): Promise<SessionCookie[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  // The session of this project, whole or in numbered pieces.
  const cookieName = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  const sent = request.cookies.getAll().filter(({ name }) => name.replace(/\.\d+$/, "") === cookieName);
  if (!sent.length) return [];
  if (!(await isReadable(cookieName, request))) {
    for (const { name } of sent) request.cookies.delete(name);
    return sent.map(({ name }) => ({ name, value: "", options: { ...DEFAULT_COOKIE_OPTIONS, maxAge: 0 } }));
  }

  const changed: SessionCookie[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const supabase = createServerClient(url, key, {
      cookies: { getAll: () => request.cookies.getAll(), setAll: (cookies) => void changed.push(...cookies) },
    });
    const result = await Promise.race([
      supabase.auth.getSession(),
      new Promise<null>((resolve) => {
        timer = setTimeout(resolve, RENEWAL_LIMIT_MS, null);
      }),
    ]);
    const refusal = result ? result.error && (result.error.code ?? result.error.name) : "no_answer";
    if (!result || (refusal && !SESSION_OVER.has(refusal))) {
      logger.warn("The session could not be renewed for now", { reason: refusal });
      return [];
    }

    if (changed.length) {
      for (const { name, value } of changed) {
        if (value) request.cookies.set(name, value);
        else request.cookies.delete(name);
      }
      return changed;
    }

    const { session } = result.data;
    if (!session) return [];
    // Not on what Next loads in the background, which could arrive after a
    // sign-out and undo it, except right after signing in: that is how the first
    // screen opens. `sec-fetch-dest` does not tell them apart: public/sw.js asks
    // again for every screen, as a plain fetch.
    const opensScreen = request.headers.get("accept")?.includes("text/html");
    const age = Date.now() / 1000 - ((session.expires_at ?? 0) - session.expires_in);
    if (!opensScreen && age > JUST_SIGNED_IN_SECONDS) return [];
    return sent.map(({ name, value }) => ({ name, value, options: DEFAULT_COOKIE_OPTIONS }));
  } catch (error) {
    logger.warn("The session could not be renewed", { error });
    return [];
  } finally {
    clearTimeout(timer);
  }
}
