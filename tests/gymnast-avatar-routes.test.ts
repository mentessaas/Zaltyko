import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ saveFamilyAvatar: vi.fn(), removeFamilyAvatar: vi.fn() }));
const user = vi.hoisted(() => vi.fn());
const limit = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/modules/gymnast-avatar/application/gymnast-avatar-service", () => service);
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: user }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: limit,
  getClientIdentifier: () => "ip",
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));

import { DELETE, PUT } from "@/app/api/v1/family/gymnasts/[athleteId]/avatar/route";
import { FIRST_LOOK } from "@/lib/gymnast-avatar/look";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const HER = "11111111-1111-4111-8111-111111111111";
const good = { look: FIRST_LOOK, showToClub: false };
const call = (method: "PUT" | "DELETE", body?: unknown, { athleteId = HER, origin = "https://zaltyko.test" } = {}) =>
  (method === "PUT" ? PUT : DELETE)(
    new Request(`https://zaltyko.test/api/v1/family/gymnasts/${athleteId}/avatar`, {
      method,
      headers: { origin },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { params: Promise.resolve({ athleteId }) }
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ZALTYKO_FAMILY_ACCESS_ENABLED", "true");
  vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "true");
  user.mockResolvedValue({ id: "parent" });
  limit.mockResolvedValue({ success: true });
  service.saveFamilyAvatar.mockResolvedValue(undefined);
  service.removeFamilyAvatar.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("the gymnast in the account of the family", () => {
  it("is saved by the account of the session, with nothing else that came along", async () => {
    const answer = await call("PUT", good);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect(service.saveFamilyAvatar).toHaveBeenCalledWith({ userId: "parent", athleteId: HER, look: FIRST_LOOK, showToClub: false });
  });

  it("leaves what the club sees as it was when nobody changed it", async () => {
    expect((await call("PUT", { look: FIRST_LOOK })).status).toBe(200);
    expect(service.saveFamilyAvatar).toHaveBeenCalledWith({ userId: "parent", athleteId: HER, look: FIRST_LOOK, showToClub: undefined });
  });

  it.each([
    [{ ...good, look: { ...FIRST_LOOK, hair: "otro" } }],
    [{ ...good, look: { ...FIRST_LOOK, name: "Alma" } }],
    [{ ...good, userId: "somebody" }],
    [{ showToClub: true }],
    [{ ...good, showToClub: "true" }],
    [null],
    [[]],
  ])("refuses %j", async (body) => {
    expect((await call("PUT", body)).status).toBe(400);
    expect(service.saveFamilyAvatar).not.toHaveBeenCalled();
  });

  it("asks who it is, from where and how often, before anything", async () => {
    expect((await call("PUT", good, { origin: "https://otra.test" })).status).toBe(403);
    expect((await call("DELETE", undefined, { origin: "https://otra.test" })).status).toBe(403);
    user.mockResolvedValue(null);
    expect((await call("PUT", good)).status).toBe(401);
    user.mockResolvedValue({ id: "parent" });
    limit.mockResolvedValue({ success: false });
    expect((await call("PUT", good)).status).toBe(429);
    expect(service.saveFamilyAvatar).not.toHaveBeenCalled();
  });

  it("answers the same for a gymnast that is not theirs and for an address that is not one", async () => {
    service.saveFamilyAvatar.mockRejectedValue(new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404));
    const foreign = await call("PUT", good);
    const wrong = await call("PUT", good, { athleteId: "x" });
    expect([foreign.status, wrong.status]).toEqual([404, 404]);
    expect(await foreign.json()).toEqual(await wrong.json());
  });

  it("cannot be saved while it is off, but can always be removed", async () => {
    vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "false");
    expect((await call("PUT", good)).status).toBe(503);
    expect(service.saveFamilyAvatar).not.toHaveBeenCalled();
    expect((await call("DELETE")).status).toBe(200);
    vi.stubEnv("ZALTYKO_FAMILY_ACCESS_ENABLED", "false");
    expect((await call("DELETE")).status).toBe(200);
    expect(service.removeFamilyAvatar).toHaveBeenCalledTimes(2);
    expect(service.removeFamilyAvatar).toHaveBeenCalledWith({ userId: "parent", athleteId: HER });
  });
});
