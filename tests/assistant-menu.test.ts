import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ available: vi.fn(), status: vi.fn() }));
vi.mock("@/modules/assistant/application/storage", () => ({ isAssistantAvailable: mocks.available, getAssistantStatus: mocks.status }));

describe("Who finds the assistant in the menu", () => {
  let offered: typeof import("@/modules/assistant/application/menu").isAssistantOffered;
  beforeEach(async () => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.stubEnv("ZALTYKO_ASSISTANT_ENABLED", "true");
    vi.stubEnv("ZALTYKO_ASSISTANT_PROVIDER", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    mocks.available.mockResolvedValue(true);
    mocks.status.mockResolvedValue({ accepted: false });
    ({ isAssistantOffered: offered } = await import("@/modules/assistant/application/menu"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("the owner always, the rest of the management once it is on, a coach never", async () => {
    expect(await offered({ role: "owner" }, "org")).toBe(true);
    for (const role of ["admin", "manager", "coach"]) expect(await offered({ role }, "org"), role).toBe(false);
    mocks.status.mockResolvedValue({ accepted: true });
    for (const role of ["admin", "manager"]) expect(await offered({ role }, "org"), role).toBe(true);
    expect(await offered({ role: "coach" }, "org")).toBe(false);
    // Whether the tables are there is asked once, not in every page.
    expect(mocks.available).toHaveBeenCalledTimes(1);
  });
  it("nobody without the flag, the tables, an academy or an answer of the database", async () => {
    expect(await offered({ role: "owner" }, null)).toBe(false);
    expect(await offered(null, "org")).toBe(false);
    mocks.status.mockRejectedValue(new Error("down"));
    expect(await offered({ role: "admin" }, "org")).toBe(false);
    vi.stubEnv("ZALTYKO_ASSISTANT_ENABLED", "false");
    expect(await offered({ role: "owner" }, "org")).toBe(false);
  });
  it("nobody when its tables are not there", async () => {
    mocks.available.mockResolvedValue(false);
    expect(await offered({ role: "owner" }, "org")).toBe(false);
  });
});
