import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const kv = vi.hoisted(() => {
  const both = { incr: vi.fn(), expire: vi.fn(), exec: vi.fn() };
  return { both, multi: vi.fn(() => both), mget: vi.fn() };
});
const limits = vi.hoisted(() => ({ rateLimit: vi.fn(), configured: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@vercel/kv", () => ({ kv }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: limits.rateLimit,
  isKvConfigured: limits.configured,
  getClientIdentifier: () => "ip:test",
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));

import { POST } from "@/app/api/public/gimnasta/route";
import { countStep, readCounts } from "@/lib/gymnast-avatar/counts";

const send = (body: string, headers: Record<string, string> = { origin: "https://zaltyko.test" }) =>
  POST(new Request("https://zaltyko.test/api/public/gimnasta", { method: "POST", headers, body }));

beforeEach(() => {
  vi.clearAllMocks();
  limits.rateLimit.mockResolvedValue({ success: true, limit: 30, remaining: 29, reset: 0 });
  limits.configured.mockReturnValue(true);
  kv.both.incr.mockReturnValue(kv.both);
  kv.both.expire.mockReturnValue(kv.both);
  kv.both.exec.mockResolvedValue([1, 1]);
  vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
});

afterEach(() => vi.unstubAllEnvs());

describe("the counter of /crea-tu-gimnasta", () => {
  it("adds one to the total of the day and stores nothing else", async () => {
    expect((await send('{"step":"terminada"}')).status).toBe(204);
    expect(kv.both.incr).toHaveBeenCalledTimes(1);
    expect(kv.both.incr.mock.calls[0]).toEqual([expect.stringMatching(/^gimnasta:\d{4}-\d{2}-\d{2}:terminada$/)]);
    expect(kv.both.exec).toHaveBeenCalledTimes(1);
  });

  it("counts by the day of Madrid, and lets it go after a year or so", async () => {
    await countStep("empezada", new Date("2026-12-24T23:30:00Z"));
    expect(kv.both.incr).toHaveBeenCalledWith("gimnasta:2026-12-25:empezada");
    expect(kv.both.expire).toHaveBeenCalledWith("gimnasta:2026-12-25:empezada", 400 * 24 * 60 * 60);
  });

  it.each(['{"step":"otra"}', '{"step":"empezada","look":"x"}', "", "[]", "no"])("refuses %s", async (body) => {
    expect((await send(body)).status).toBe(400);
    expect(kv.multi).not.toHaveBeenCalled();
  });

  it("refuses a long body, another site and too many", async () => {
    expect((await send(`{"step":"empezada"}${" ".repeat(80)}`)).status).toBe(413);
    expect((await send('{"step":"empezada"}', { origin: "https://otra.test" })).status).toBe(403);
    expect((await send('{"step":"empezada"}', {})).status).toBe(403);
    limits.rateLimit.mockResolvedValue({ success: false, limit: 30, remaining: 0, reset: 0 });
    expect((await send('{"step":"empezada"}')).status).toBe(429);
    expect(kv.multi).not.toHaveBeenCalled();
  });

  it("does not read a body that says it is long", async () => {
    const request = new Request("https://zaltyko.test/api/public/gimnasta", {
      method: "POST",
      headers: { origin: "https://zaltyko.test", "content-length": "5000" },
      body: '{"step":"empezada"}',
    });
    const read = vi.spyOn(request, "text");
    expect((await POST(request)).status).toBe(413);
    expect(read).not.toHaveBeenCalled();
  });

  it("is not there when the page is not", async () => {
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "false");
    expect((await send('{"step":"empezada"}')).status).toBe(404);
    expect(kv.multi).not.toHaveBeenCalled();
  });

  it("does not bother her when it cannot count", async () => {
    kv.both.exec.mockRejectedValue(new Error("down"));
    expect((await send('{"step":"empezada"}')).status).toBe(204);
    limits.configured.mockReturnValue(false);
    expect((await send('{"step":"empezada"}')).status).toBe(204);
    expect(await readCounts()).toBeNull();
  });

  it("reads the last days, today first, with zero where nobody came", async () => {
    kv.mget.mockResolvedValue([5, 3, 1, null, null, null]);
    expect(await readCounts(2, new Date("2026-12-24T12:00:00Z"))).toEqual([
      { day: "2026-12-24", empezada: 5, terminada: 3, guardada: 1 },
      { day: "2026-12-23", empezada: 0, terminada: 0, guardada: 0 },
    ]);
  });
});
