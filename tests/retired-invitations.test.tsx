// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ tables: [] as string[], profiles: [] as unknown[] }));

/** Any table that is read or written is noted: the pages must touch none. */
vi.mock("@/db", async () => {
  const { getTableName } = await vi.importActual<typeof import("drizzle-orm")>("drizzle-orm");
  const query = () => {
    const chain: Record<string, unknown> = {
      from: (table: Parameters<typeof getTableName>[0]) => {
        fixture.tables.push(getTableName(table));
        return chain;
      },
      leftJoin: () => chain,
      innerJoin: () => chain,
      where: () => chain,
      groupBy: () => chain,
      orderBy: () => chain,
      limit: async () => {
        const table = fixture.tables.at(-1);
        // An invitation of the old panel that nobody answered.
        if (table === "invitations") return [{ token: "old-token", role: "coach", status: "pending" }];
        return table === "profiles" ? fixture.profiles : [];
      },
    };
    return chain;
  };
  return { db: { select: query } };
});
vi.mock("@/lib/auth/legacy-academy-access", () => ({
  inspectLegacyAcademySchema: vi.fn(async () => "present"),
  findLegacyAcademyMemberships: vi.fn(async () => []),
  isAvailableLegacyAcademy: vi.fn(() => true),
}));

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) } })),
}));

import UsersAdminPage from "@/app/dashboard/users/page";
import RetiredInvitationPage, { metadata } from "@/app/invite/[[...path]]/page";
import { resolveUserHome } from "@/lib/auth/resolve-user-home";
import { isRetiredLaunchApi } from "@/lib/launch/essential-routes";

const SRC = join(process.cwd(), "src");
const RETIRED = ["/api/invitations", "/api/athletes/invite", "/api/link-requests", "/api/admin/users"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

beforeEach(() => {
  fixture.tables = [];
  fixture.profiles = [];
});
afterEach(cleanup);

describe("the invitations of the old panel are retired", () => {
  it("answers 410 to every address that made, listed or accepted one, and to nothing next to them", () => {
    for (const path of [
      "/api/invitations",
      "/api/invitations/complete",
      "/api/invitations/11111111-1111-4111-8111-111111111111",
      "/api/athletes/invite",
      "/api/athletes/invite/complete-profile",
      "/api/athletes/invite/state/some-token",
      "/api/athletes/invite/cancel/11111111-1111-4111-8111-111111111111",
      "/api/link-requests",
      "/api/link-requests/11111111-1111-4111-8111-111111111111",
      "/api/admin/users",
    ]) {
      expect(isRetiredLaunchApi(path), path).toBe(true);
    }
    for (const path of [
      "/api/athletes",
      "/api/athletes/import",
      "/api/super-admin/users",
      "/api/academy-memberships/11111111-1111-4111-8111-111111111111",
      "/api/v1/owner/staff/invitations",
      "/api/v1/staff/invitations/accept",
    ]) {
      expect(isRetiredLaunchApi(path), path).toBe(false);
    }
  });

  it("leaves no handler behind and nobody calling them", () => {
    for (const route of RETIRED) expect(existsSync(join(SRC, "app", route)), route).toBe(false);
    const allowed = new Set(["src/lib/launch/essential-routes.ts"]);
    const callers = sourceFiles(SRC)
      .map((file) => relative(process.cwd(), file))
      .filter((file) => !allowed.has(file))
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        return RETIRED.some((route) => new RegExp(`(?<!/super-admin)${route}(?![\\w-])`).test(source));
      });
    expect(callers).toEqual([]);
    // It reads the whole of src: slow on a busy machine.
  }, 60_000);

  it("does not send anybody who signs in to one of them", async () => {
    const home = await resolveUserHome({ userId: "user-1", email: "coach@example.test" });
    expect(home).toMatchObject({ destination: "owner_setup", redirectUrl: "/owner/setup", reason: "missing-profile" });
    expect(fixture.tables).toEqual(["profiles"]);
  });

  it("tells whoever opens an old link to ask for another, whatever the link says", () => {
    render(<RetiredInvitationPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Esta invitación ya no vale");
    expect(screen.getByText(/pide a tu club/i)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /entrar/i })[0]?.getAttribute("href")).toBe("/auth/login");
    expect(screen.queryByRole("button")).toBeNull();
    expect(fixture.tables).toEqual([]);
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("keeps the old list of accounts, which now invites from the panel of the club", async () => {
    fixture.profiles = [
      { id: "profile-1", role: "owner", tenantId: "tenant-1", name: "Dirección", email: "owner@example.test", academyCount: 1 },
    ];
    render(await UsersAdminPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("owner@example.test")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Invitar al equipo" }).getAttribute("href")).toBe("/owner/staff");
    expect(screen.getByRole("link", { name: "Invitar a las familias" }).getAttribute("href")).toBe("/owner/familias");
    expect(screen.queryByText(/pendientes|vincular/i)).toBeNull();
    expect(fixture.tables).not.toContain("invitations");
    expect(fixture.tables).not.toContain("academy_link_requests");
  });
});
