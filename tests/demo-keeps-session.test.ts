// @vitest-environment jsdom
import { stringToBase64URL } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "@/lib/supabase/client";
import { installDemoFetch } from "@/modules/demo/demo-guard";

// tests/setup.ts puts a fake client in its place: here the real one has to answer.
vi.unmock("@/lib/supabase/client");

/**
 * Somebody who is signed in and opens /demo when her session needs renewing.
 * The real supabase-js runs here, with the real cookie: an answer it takes as
 * final removes the session, and the lists kept on the device go with it.
 */

const HOUR = 3600;
const COOKIE = "sb-club-auth-token";
const now = () => Math.floor(Date.now() / 1000);

function session(name: string, expiresAt: number) {
  return {
    access_token: `${name}-access`,
    refresh_token: `${name}-refresh`,
    token_type: "bearer",
    expires_in: HOUR,
    expires_at: expiresAt,
    user: { id: "coach-1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
  };
}

const originalFetch = window.fetch;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://club.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});

afterEach(() => {
  window.fetch = originalFetch;
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("the demo and the session of whoever opens it", () => {
  it("an expired session survives the demo and is renewed after leaving it", async () => {
    const network = vi.fn(async () => Response.json(session("new", now() + HOUR)));
    window.fetch = network as unknown as typeof fetch;
    document.cookie = `${COOKIE}=base64-${stringToBase64URL(JSON.stringify(session("old", now() - HOUR)))}; path=/`;
    const cookie = document.cookie;

    const leaveDemo = installDemoFetch(window, { responders: [] });
    const { auth } = createClient();
    const events: string[] = [];
    auth.onAuthStateChange((event) => void events.push(event));
    // Longer than supabase-js keeps trying (30 s) and waits to try again (60 s).
    await vi.advanceTimersByTimeAsync(3 * 60_000);

    expect(events).not.toContain("SIGNED_OUT");
    expect(document.cookie).toBe(cookie);
    expect(network).not.toHaveBeenCalled();

    leaveDemo();
    await vi.advanceTimersByTimeAsync(3 * 60_000);

    expect(network).toHaveBeenCalledTimes(1);
    expect(events).toContain("TOKEN_REFRESHED");
    expect(events).not.toContain("SIGNED_OUT");
    expect((await auth.getSession()).data.session?.access_token).toBe("new-access");
    await auth.stopAutoRefresh();
  });
});
