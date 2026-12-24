import { beforeEach, describe, expect, it, vi } from "vitest";

import { OperationalError } from "@/modules/shared/domain/operational-error";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn(), run: vi.fn(), accept: vi.fn(), withdraw: vi.fn(), status: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<object>()), rateLimit: mocks.limit }));
vi.mock("@/modules/assistant/application/tools", () => ({ runAssistant: mocks.run }));
vi.mock("@/modules/assistant/application/storage", () => ({
  acceptAssistant: mocks.accept, withdrawAssistant: mocks.withdraw, getAssistantStatus: mocks.status,
}));

import { POST } from "@/app/api/v1/owner/assistant/[tool]/route";
import { DELETE, PUT } from "@/app/api/v1/owner/assistant/route";

const ORG = "0198d1f0-0000-4000-8000-000000000001";
const USER = "0198d1f0-0000-4000-8000-000000000002";
const scope = { organization: { id: ORG }, member: { id: "m", role: "owner", locationScopeMode: "all" } };
const CANARY = "CANARIO-Lucía";

const send = (tool = "notice", options: { address?: string; origin?: string | null; body?: string } = {}) =>
  POST(
    new Request(`https://zaltyko.test/api/v1/owner/assistant/${tool}?${options.address ?? `organizationId=${ORG}&locationId=todas`}`, {
      method: "POST",
      headers: options.origin === null ? {} : { origin: options.origin ?? "https://zaltyko.test" },
      body: options.body ?? JSON.stringify({ brief: CANARY }),
    }),
    { params: Promise.resolve({ tool }) }
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ZALTYKO_ASSISTANT_ENABLED", "true");
  vi.stubEnv("ZALTYKO_ASSISTANT_PROVIDER", "");
  vi.stubEnv("AWS_BEARER_TOKEN_BEDROCK", "k");
  mocks.user.mockResolvedValue({ id: USER });
  mocks.scope.mockResolvedValue(scope);
  mocks.limit.mockResolvedValue({ success: true });
  // As the real one: the limit of the person goes before anything else.
  mocks.run.mockImplementation(async ({ admit }) => {
    await admit(scope);
    return { outcome: "proposed", proposal: { title: "t", body: "b" } };
  });
  mocks.status.mockResolvedValue({ accepted: true, suspended: false, uses: 0, limit: 200 });
});

describe("The routes of the assistant", () => {
  it("answers with a proposal that nobody else may keep", async () => {
    const response = await send();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.run).toHaveBeenCalledWith(expect.objectContaining({ tool: "notice", userId: USER, organizationId: ORG, locationId: null, input: { brief: CANARY } }));
  });
  it("does not exist with the flag off, not even to say who is there", async () => {
    vi.stubEnv("ZALTYKO_ASSISTANT_ENABLED", "false");
    expect((await send()).status).toBe(503);
    expect(mocks.user).not.toHaveBeenCalled();
  });
  it("asks for the same web and for a session", async () => {
    expect((await send("notice", { origin: "https://evil.example" })).status).toBe(403);
    expect((await send("notice", { origin: null })).status).toBe(403);
    mocks.user.mockResolvedValue(null);
    expect((await send()).status).toBe(401);
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it.each(["", `organizationId=${ORG}`, "locationId=todas", `organizationId=x&locationId=todas`, `organizationId=${ORG}&locationId=`])(
    "never chooses the academy or the site for her: «%s»",
    async (address) => {
      expect((await send("notice", { address })).status).toBe(400);
      expect(mocks.run).not.toHaveBeenCalled();
    }
  );
  it("knows only its five tools", async () => {
    expect((await send("delete_athlete")).status).toBe(400);
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("cuts a body that is too long or is not one", async () => {
    expect((await send("notice", { body: "x".repeat(2_200_000) })).status).toBe(413);
    expect((await send("notice", { body: `{${CANARY}` })).status).toBe(400);
  });
  it("counts by person and academy, and without a counter there is no call", async () => {
    mocks.limit.mockResolvedValue({ success: false, limit: 0, remaining: 0, reset: 0 });
    expect((await send()).status).toBe(429);
    const { identifier, limit, onBackendError } = mocks.limit.mock.calls[0]![0];
    expect(identifier).toBe(`assistant:${ORG}:${USER}`);
    // Either of these would let calls through when Redis is down.
    expect(identifier).not.toContain(":tenant:");
    expect(onBackendError).toBeUndefined();
    expect(limit).toBe(10);
  });
  it("an error never brings back what she wrote", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.run.mockRejectedValue(new Error(`Failed query: params: ${CANARY}`));
    const response = await send();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(CANARY);
    expect(JSON.stringify(said.mock.calls)).not.toContain(CANARY);
    mocks.run.mockRejectedValue(new OperationalError("FORBIDDEN", "No puedes.", 403));
    expect((await send()).status).toBe(403);
  });
  it("turning it on and off is of the academy of the session", async () => {
    const init = (method: string, body?: object) => ({ method, headers: { origin: "https://zaltyko.test" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const url = `https://zaltyko.test/api/v1/owner/assistant?organizationId=${ORG}&locationId=todas`;
    expect((await PUT(new Request(url, init("PUT", { version: "2026-12-24" })))).status).toBe(200);
    expect(mocks.accept).toHaveBeenCalledWith(scope, USER, "2026-12-24");
    expect((await PUT(new Request(url, init("PUT", { version: "2026-12-24", organizationId: "x" })))).status).toBe(400);
    expect((await DELETE(new Request(url, init("DELETE")))).status).toBe(200);
    expect(mocks.withdraw).toHaveBeenCalledWith(scope, USER);
    // Always as management: a coach's door is not used here.
    expect(mocks.scope).toHaveBeenCalledWith({ userId: USER, organizationId: ORG });
  });
});
