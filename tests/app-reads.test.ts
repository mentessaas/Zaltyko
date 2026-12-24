import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mocks = vi.hoisted(() => ({ user: vi.fn(), scope: vi.fn(), limit: vi.fn() }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/lib/rate-limit", async (original) => ({ ...(await original<object>()), rateLimit: mocks.limit }));

import { appRead, scopeOf } from "@/app/api/v1/app/read";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const CLUB = "aaaaaaaa-0000-4000-8000-000000000001";
const schema = z.object({ organizationId: z.guid() }).strict();
const ask = (query = `organizationId=${CLUB}`) => new Request(`https://zaltyko.test/api/v1/app/today?${query}`);

beforeEach(() => {
  mocks.user.mockReset().mockResolvedValue({ id: "someone" });
  mocks.scope.mockReset();
  mocks.limit.mockReset().mockResolvedValue({ success: true });
});

describe("the reads of the mobile app", () => {
  it("read nothing for who is not signed in, nor for a badly made question", async () => {
    const read = vi.fn();
    mocks.user.mockResolvedValue(null);
    expect((await appRead(ask(), schema, read)).status).toBe(401);
    mocks.user.mockResolvedValue({ id: "someone" });
    for (const query of ["", "organizationId=1", `organizationId=${CLUB}&userId=another`]) {
      expect((await appRead(ask(query), schema, read)).status).toBe(400);
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("are for the person of the session, private and with a limit", async () => {
    const read = vi.fn().mockResolvedValue({ classes: [] });
    const answer = await appRead(ask(), schema, read);
    expect(read).toHaveBeenCalledWith("someone", { organizationId: CLUB });
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect(await answer.json()).toMatchObject({ data: { classes: [] } });
    mocks.limit.mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
    expect((await appRead(ask(), schema, read)).status).toBe(429);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("answer the same for a club that is not hers and for one that does not exist", async () => {
    mocks.scope.mockRejectedValue(new OperationalError("FORBIDDEN", "Sin acceso a esta zona de la dirección", 403));
    const answer = await appRead(ask(), schema, (userId, query) => scopeOf(userId, query));
    expect(answer.status).toBe(404);
    expect(JSON.stringify(await answer.json())).not.toContain("dirección");
  });

  it("ask for a seat of the direction only where it is needed", async () => {
    mocks.scope.mockResolvedValue({});
    await scopeOf("someone", { organizationId: CLUB });
    await scopeOf("someone", { organizationId: CLUB }, "management");
    expect(mocks.scope.mock.calls.map(([input]) => input.surface)).toEqual(["coach_operations", "management"]);
  });
});
