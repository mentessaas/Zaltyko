import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ saveMyAvatar: vi.fn(), removeMyAvatar: vi.fn() }));
const user = vi.hoisted(() => vi.fn());
const limit = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/modules/gymnast-avatar/application/staff-avatar-service", () => service);
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: user }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: limit, rateLimitExceededResponse: () => new Response(null, { status: 429 }) }));

import { DELETE, PUT } from "@/app/api/v1/staff/avatar/route";
import { FIRST_COACH_LOOK, FIRST_LOOK } from "@/lib/gymnast-avatar/look";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const good = { look: FIRST_COACH_LOOK, color: "violeta", cut: "v" };
const call = (method: "PUT" | "DELETE", body?: unknown, origin = "https://zaltyko.test") =>
  (method === "PUT" ? PUT : DELETE)(
    new Request("https://zaltyko.test/api/v1/staff/avatar", {
      method,
      headers: { origin },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    })
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ZALTYKO_STAFF_AVATAR_ENABLED", "true");
  user.mockResolvedValue({ id: "coach" });
  limit.mockResolvedValue({ success: true });
  service.saveMyAvatar.mockResolvedValue(undefined);
  service.removeMyAvatar.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("the drawing of whoever coaches or runs a club", () => {
  it("is saved for the account of the session and for nobody else", async () => {
    const answer = await call("PUT", good);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect(service.saveMyAvatar).toHaveBeenCalledWith("coach", good);
  });

  it.each([
    [{ ...good, look: { ...FIRST_COACH_LOOK, face: "otra" } }],
    [{ ...good, look: FIRST_LOOK }],
    [{ ...good, look: { ...FIRST_COACH_LOOK, body: "otro" } }],
    [{ ...good, look: { ...FIRST_COACH_LOOK, body: undefined } }],
    [{ ...good, look: { ...FIRST_COACH_LOOK, name: "Marta" } }],
    [{ ...good, color: "beige" }],
    [{ ...good, cut: "<svg>" }],
    [{ ...good, userId: "somebody" }],
    [null],
    ["{"],
  ])("refuses %j", async (body) => {
    expect((await call("PUT", body)).status).toBe(400);
    expect(service.saveMyAvatar).not.toHaveBeenCalled();
  });

  it("asks who it is, from where and how often, before anything", async () => {
    expect((await call("PUT", good, "https://otra.test")).status).toBe(403);
    expect((await call("DELETE", undefined, "https://otra.test")).status).toBe(403);
    user.mockResolvedValue(null);
    expect((await call("PUT", good)).status).toBe(401);
    expect((await call("DELETE")).status).toBe(401);
    user.mockResolvedValue({ id: "coach" });
    limit.mockResolvedValue({ success: false });
    expect((await call("PUT", good)).status).toBe(429);
    expect(service.saveMyAvatar).not.toHaveBeenCalled();
    expect(service.removeMyAvatar).not.toHaveBeenCalled();
  });

  it("does not exist while it is off, but what was saved can always be removed", async () => {
    vi.stubEnv("ZALTYKO_STAFF_AVATAR_ENABLED", "false");
    expect((await call("PUT", good)).status).toBe(404);
    expect((await call("DELETE")).status).toBe(200);
    expect(service.removeMyAvatar).toHaveBeenCalledWith("coach");
  });

  it("says no in the words of the service, and nothing of a failure", async () => {
    service.saveMyAvatar.mockRejectedValue(new OperationalError("NOT_FOUND", "Esta página no existe.", 404));
    expect((await call("PUT", good)).status).toBe(404);
    service.saveMyAvatar.mockRejectedValue(new Error("connection to db.internal failed"));
    const failed = await call("PUT", good);
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("db.internal");
  });
});
