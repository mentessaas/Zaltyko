import { Children, isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.hoisted(() => vi.fn());
const getConsentRequirement = vi.hoisted(() => vi.fn());
const dbLimit = vi.hoisted(() => vi.fn());
const findLegacyAcademyMemberships = vi.hoisted(() => vi.fn());
const resolveUserHome = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({}),
}));

const resolveOwnerScope = vi.hoisted(() => vi.fn());
vi.mock("@/components/club/setup/SetupScreen", () => ({ SetupScreen: () => null }));
vi.mock("@/modules/owner-dashboard/application/club-setup", () => ({
  canSetUp: ({ member }: { member: { role: string } }) => member.role === "owner",
}));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({ limit: dbLimit }),
      }),
    }),
  },
}));

vi.mock("@/db/zaltyko-schema", () => ({
  organizationMembers: {
    id: "organization_members.id",
    userId: "organization_members.user_id",
    status: "organization_members.status",
    role: "organization_members.role",
  },
}));

// The menu of the club asks whether a coach may have a space of her own.
vi.mock("@/modules/coach-account/application/coach-account", () => ({ isCoachAccountAvailable: async () => false }));
const waitingInvitation = vi.hoisted(() => vi.fn());
vi.mock("@/modules/staff/application/waiting-invitation", () => ({ waitingInvitation }));
vi.mock("@/lib/auth/legacy-academy-access", () => ({
  findLegacyAcademyMemberships,
}));

vi.mock("@/lib/auth/resolve-user-home", () => ({ resolveUserHome }));

vi.mock("drizzle-orm", () => ({
  and: vi.fn(),
  eq: vi.fn(),
  inArray: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ auth: { getUser } }),
}));

vi.mock("@/modules/organizations/application/owner-signup-consent", () => ({
  getOwnerContractualConsentRequirement: getConsentRequirement,
}));

import { ClubStep } from "@/components/club/setup/SetupLazy";
import { SetupScreen } from "@/components/club/setup/SetupScreen";
import { OwnerSetupForm } from "@/components/owner-dashboard/OwnerSetupForm";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { WaitingInvitation } from "@/components/club/setup/WaitingInvitation";
import OwnerSetupPage from "@/app/owner/setup/page";

function findSetupForm(page: ReactElement) {
  if (page.type === OwnerSetupForm) return page;
  const children = Children.toArray(page.props.children);
  for (const child of children) {
    if (!isValidElement(child)) continue;
    const form = findSetupForm(child);
    if (form) return form;
  }
  return undefined;
}

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({
    data: { user: { id: "synthetic-user", user_metadata: {} } },
    error: null,
  });
  getConsentRequirement.mockReset();
  dbLimit.mockReset().mockResolvedValue([]);
  findLegacyAcademyMemberships.mockReset().mockResolvedValue([]);
  resolveUserHome.mockReset();
});

describe("lectura de aceptación contractual antes del setup Owner", () => {
  it("pasa al formulario el requisito leído con el usuario autenticado verificado", async () => {
    const requirement = {
      policyVersion: "v2-2026-10-14",
      requiresAcceptance: true,
      reason: "existing_account",
    } as const;
    getConsentRequirement.mockResolvedValue(requirement);

    const page = await OwnerSetupPage({});
    const form = findSetupForm(page);

    expect(getUser).toHaveBeenCalledOnce();
    expect(getConsentRequirement).toHaveBeenCalledWith({
      id: "synthetic-user",
      user_metadata: {},
    });
    expect(form?.props.contractualConsent).toEqual(requirement);
  });

  it("falla cerrada si la lectura de política o consentimiento falla", async () => {
    getConsentRequirement.mockRejectedValue(new Error("store unavailable"));

    const page = await OwnerSetupPage({});
    const form = findSetupForm(page);

    expect(form?.props.contractualConsent).toBeNull();
  });

  it("no consulta consentimiento ni muestra setup sin usuario Auth verificado", async () => {
    getUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "auth unavailable" },
    });

    await expect(OwnerSetupPage({})).rejects.toThrow(
      "NEXT_REDIRECT:/auth/login?next=/owner/setup"
    );
    expect(getConsentRequirement).not.toHaveBeenCalled();
  });

  it("no muestra el formulario si existe una academia legacy sin acceso activo", async () => {
    findLegacyAcademyMemberships.mockResolvedValue([
      { academyId: "legacy-academy-suspended", membershipRole: "owner" },
    ]);
    resolveUserHome.mockResolvedValue({ destination: "owner_setup" });

    const page = await OwnerSetupPage({});

    expect(findSetupForm(page)).toBeUndefined();
    expect(dbLimit).not.toHaveBeenCalled();
    expect(getConsentRequirement).not.toHaveBeenCalled();
  });

  it("solo trata la relación canónica ausente como cuenta nueva", async () => {
    dbLimit.mockRejectedValue({
      code: "42P01",
      table: "organization_members",
      message: 'relation "zaltyko.organization_members" does not exist',
    });
    getConsentRequirement.mockResolvedValue(null);

    const page = await OwnerSetupPage({});

    expect(findSetupForm(page)).toBeDefined();
  });

  it("no oculta errores genéricos de lectura canónica como ausencia", async () => {
    dbLimit.mockRejectedValue(new Error("connection reset"));

    await expect(OwnerSetupPage({})).rejects.toThrow("connection reset");
    expect(getConsentRequirement).not.toHaveBeenCalled();
  });

  it("envía a una persona entrenadora a Pasar lista en vez de ofrecer crear academia", async () => {
    const coachOrganizationId = "10000000-0000-4000-8000-000000000001";
    dbLimit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ organizationId: coachOrganizationId }]);

    await expect(OwnerSetupPage({})).rejects.toThrow(
      `NEXT_REDIRECT:/owner/attendance?organizationId=${coachOrganizationId}`
    );
    expect(getConsentRequirement).not.toHaveBeenCalled();
  });
});

describe("con la interfaz nueva encendida", () => {
  const organizationId = "a0000000-0000-4000-8000-000000000001";
  const at = (paso: string) => OwnerSetupPage({ searchParams: Promise.resolve({ organizationId, paso }) });
  beforeEach(() => {
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "true");
    getConsentRequirement.mockResolvedValue({ policyVersion: "v2", requiresAcceptance: true });
    resolveOwnerScope.mockReset().mockResolvedValue({ member: { role: "owner" } });
  });
  afterEach(() => void vi.unstubAllEnvs());

  it("empieza por el club con el mismo requisito de aceptación", async () => {
    const page = await OwnerSetupPage({});
    expect(page.type).toBe(ClubStep);
    expect(page.props).toEqual({ consent: { policyVersion: "v2", requiresAcceptance: true }, ownerUserId: "synthetic-user" });
  });

  it("a quien espera un club no le pregunta cómo se llama el suyo, salvo que lo pida", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "synthetic-user", email: "noelia@example.test", email_confirmed_at: "2026-12-28T10:00:00Z", user_metadata: {} } }, error: null });
    waitingInvitation.mockResolvedValue({ club: "Club Marea", to: "team" });
    const page = await OwnerSetupPage({});
    expect(page.type).toBe(WaitingInvitation);
    expect(page.props).toEqual({ club: "Club Marea", to: "team" });
    expect((await OwnerSetupPage({ searchParams: Promise.resolve({ nuevo: "1" }) })).type).toBe(ClubStep);
    waitingInvitation.mockResolvedValue(null);
    expect((await OwnerSetupPage({})).type).toBe(ClubStep);
    // Solo es una ayuda: si falla, el alta sigue.
    waitingInvitation.mockRejectedValue(new Error("down"));
    expect((await OwnerSetupPage({})).type).toBe(ClubStep);
  });

  it("no lo dice a quien no ha confirmado su correo", async () => {
    waitingInvitation.mockClear();
    getUser.mockResolvedValue({ data: { user: { id: "synthetic-user", email: "otra@example.test", user_metadata: {} } }, error: null });
    expect((await OwnerSetupPage({})).type).toBe(ClubStep);
    expect(waitingInvitation).not.toHaveBeenCalled();
  });

  it("abre los pasos siguientes solo a quien puede, y a nadie más", async () => {
    const page = await at("lista");
    expect(page.type).toBe(SetupScreen);
    expect(resolveOwnerScope).toHaveBeenCalledWith({ userId: "synthetic-user", organizationId });
    resolveOwnerScope.mockResolvedValue({ member: { role: "manager" } });
    await expect(at("horario")).rejects.toThrow(`NEXT_REDIRECT:/owner?organizationId=${organizationId}`);
    resolveOwnerScope.mockRejectedValue(new OperationalError("FORBIDDEN", "No", 403));
    await expect(at("lista")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("no abre esos pasos con el interruptor apagado ni con un paso inventado", async () => {
    expect((await at("otro")).type).toBe(ClubStep);
    vi.stubEnv("ZALTYKO_NEW_UI_ENABLED", "false");
    expect(findSetupForm(await at("lista"))).toBeTruthy();
    expect(resolveOwnerScope).not.toHaveBeenCalled();
  });
});
