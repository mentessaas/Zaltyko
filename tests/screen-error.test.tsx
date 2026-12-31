// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const logged = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", async (original) => ({
  ...(await original<typeof import("@/lib/logger")>()),
  logger: { error: logged, warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST } from "@/app/api/v1/screen-error/route";
import { useReportedError } from "@/lib/use-reported-error";

const ORIGIN = "https://zaltyko.com";
const send = (body: unknown, origin: string | null = ORIGIN) =>
  POST(
    new Request(`${ORIGIN}/api/v1/screen-error`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );

beforeEach(() => logged.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a screen that breaks in somebody's browser is written in the server", () => {
  it("writes the kind and the page, and nothing else", async () => {
    expect((await send({ kind: "TypeError", path: "/owner/athletes", digest: "12345" })).status).toBe(204);
    expect(logged).toHaveBeenCalledExactlyOnceWith("Screen error: TypeError in /owner/athletes", undefined, { digest: "12345" });
  });

  it.each([
    [{ kind: "TypeError: Marta Ruiz", path: "/owner" }],
    [{ kind: "TypeError", path: "/owner?email=marta@club.es" }],
    [{ kind: "TypeError", path: "https://otro.example/owner" }],
    [{ kind: "TypeError", path: `/${"a".repeat(200)}` }],
    ["not json"],
  ])("refuses what could carry data or is not ours: %j", async (body) => {
    expect((await send(body)).status).toBe(400);
    expect(logged).not.toHaveBeenCalled();
  });

  it("only listens to our own pages", async () => {
    expect((await send({ kind: "TypeError", path: "/owner" }, "https://otro.example")).status).toBe(403);
    expect(logged).not.toHaveBeenCalled();
  });

  it("is what the error screens send, without the message nor the ids of the address", () => {
    const beacon = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", beacon);
    window.history.replaceState({}, "", "/owner/athletes/3f2b8c1e-1111-4222-8333-444455556666?name=Marta");
    function Broken() {
      useReportedError(new TypeError("Marta Ruiz has no group"));
      return null;
    }
    render(<Broken />);
    expect(beacon).toHaveBeenCalledOnce();
    const [url, init] = beacon.mock.calls[0]!;
    expect(url).toBe("/api/v1/screen-error");
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(JSON.parse(init.body)).toEqual({ kind: "TypeError", path: "/owner/athletes/id" });
  });
});
