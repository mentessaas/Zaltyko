import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  updateUser: vi.fn(),
  exchange: vi.fn(),
  adminUpdate: vi.fn(),
  rateLimit: vi.fn(),
  saved: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mocks.getUser, updateUser: mocks.updateUser, exchangeCodeForSession: mocks.exchange, resend: vi.fn() },
  })),
}));
vi.mock("@/lib/supabase/admin-operations", () => ({ updateAuthUserEmail: mocks.adminUpdate }));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  rateLimit: mocks.rateLimit,
}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

const PROFILE = {
  id: "profile-1", userId: "user-1", name: "Marta", role: "owner", createdAt: null, phone: null, bio: null, photoUrl: null,
};
vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [PROFILE] }) }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        // As Drizzle does.
        if (Object.keys(values).length === 0) throw new Error("No values to set");
        mocks.saved.push(values);
        return { where: async () => undefined };
      },
    }),
  },
}));

import { PATCH } from "@/app/api/profile/route";
import { GET } from "@/app/auth/callback/route";

const patch = (body: unknown) =>
  PATCH(
    new Request("https://zaltyko.test/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.saved = [];
  mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "marta@example.test" } } });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.rateLimit.mockResolvedValue({ success: true, limit: 5, remaining: 4, reset: 0 });
});

describe("changing the email of an account", () => {
  it("asks the new mailbox and keeps the email of today", async () => {
    const response = await patch({ email: " Nueva@Example.test " });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { email: "marta@example.test", emailChangeRequested: true, name: "Marta" },
    });
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith(
      { email: "nueva@example.test" },
      { emailRedirectTo: "https://zaltyko.test/auth/callback?email_change=1" }
    );
    expect(mocks.adminUpdate).not.toHaveBeenCalled();
    expect(mocks.saved).toEqual([]);
  });

  it("answers the same when Supabase refuses: it may be somebody else's email", async () => {
    const free = await (await patch({ email: "libre@example.test" })).json();
    for (const code of ["email_exists", "over_email_send_rate_limit", "unexpected_failure"]) {
      mocks.updateUser.mockResolvedValueOnce({ error: { code, status: 422, name: "AuthApiError" } });
      const refused = await patch({ email: "ocupado@example.test" });
      expect(refused.status, code).toBe(200);
      expect(await refused.json(), code).toEqual(free);
    }
  });

  it("limits the emails of each account before it asks Supabase or saves anything", async () => {
    mocks.rateLimit.mockResolvedValueOnce({ success: false, limit: 5, remaining: 0, reset: 0 });
    const response = await patch({ email: "nueva@example.test", name: "Otra" });
    expect(response.status).toBe(429);
    expect(mocks.rateLimit).toHaveBeenCalledWith(expect.objectContaining({ identifier: "/api/profile:email:user-1" }));
    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.saved).toEqual([]);
  });

  it("does not ask when it is the same email, and saves the rest", async () => {
    const response = await patch({ email: "Marta@example.test", name: "Marta Ruiz" });
    await expect(response.json()).resolves.toMatchObject({
      data: { name: "Marta Ruiz", email: "marta@example.test", emailChangeRequested: false },
    });
    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect((await patch({ email: "marta@example.test" })).status).toBe(400);
  });

  it.each([["{"], ["[]"], ['{"email":"marta"}'], [`{"email":"${"a".repeat(250)}@example.test"}`]])(
    "refuses what is not a profile (%s)",
    async (body) => {
      const response = await PATCH(new Request("https://zaltyko.test/api/profile", { method: "PATCH", body }));
      expect(response.status).toBe(400);
      expect(mocks.updateUser).not.toHaveBeenCalled();
    }
  );

  it("only the super admin writes an email without asking its mailbox", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
      });
    const writers = files(join(process.cwd(), "src"))
      .map((file) => relative(process.cwd(), file))
      .filter((file) => file !== "src/lib/supabase/admin-operations.ts")
      .filter((file) => /updateAuthUserEmail|updateUserById/.test(readFileSync(file, "utf8")));
    expect(writers.sort()).toEqual([
      "src/app/api/super-admin/athletes/activate-access/route.ts",
      "src/app/api/super-admin/users/[profileId]/route.ts",
    ]);
  }, 60_000);
});

describe("coming back from the email of the change", () => {
  const back = (query: string) =>
    GET(new Request(`https://zaltyko.test/auth/callback?email_change=1${query}`) as never);

  it.each([
    ["&code=abc", "/correo-nuevo"],
    ["&message=Confirmation+link+accepted", "/correo-nuevo?falta=1"],
    ["&error=access_denied&error_code=otp_expired", "/correo-nuevo?error=1"],
    ["", "/correo-nuevo?error=1"],
    // An error always wins: nothing has changed.
    ["&error=access_denied&code=abc&next=%2Fowner", "/correo-nuevo?error=1"],
  ])("tells what has happened and opens no session (%s)", async (query, place) => {
    await expect(back(query)).rejects.toThrow(new Error(`REDIRECT:${place}`));
    expect(mocks.exchange).not.toHaveBeenCalled();
  });
});
