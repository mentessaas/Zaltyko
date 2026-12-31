// @vitest-environment jsdom
import Link from "next/link";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/super-admin/users/123", useRouter: () => ({}) }));
vi.mock("@/components/owner-dashboard/OwnerSignOutButton", () => ({ OwnerSignOutButton: ({ everywhere }: { everywhere?: boolean }) => <button type="button">{everywhere ? "Cerrar en todas partes" : "Cerrar sesión"}</button> }));

import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { AdminShell } from "@/components/club/admin/AdminShell";
import { adminGroups, currentTab, isRedrawn } from "@/components/club/admin/sections";
import { familyOffer, Invitation, teamOffer, type InvitationPhase } from "@/components/club/entry/Invitation";
import { InvitationPageShell } from "@/components/invitations/InvitationPageShell";
import { NewUiProvider } from "@/lib/club-ui/new-ui";
import { getSuperAdminNavigation } from "@/lib/navigation/registry";

afterEach(cleanup);
const auth = (
  <AuthPageShell title="Hola de nuevo" description="Larga" brief="Corta" footer={<Link href="/auth/register">Crea una cuenta</Link>} sideTitle="Lado" sideDescription="Texto" highlights={["Uno"]}>
    <form aria-label="Entrar"><input aria-label="Correo" /></form>
  </AuthPageShell>
);

describe("the door", () => {
  it("does not change while the switch is off", () => {
    render(auth);
    expect(document.querySelector(".club")).toBeNull();
    expect(screen.getByText("Larga")).toBeTruthy();
    expect(screen.getByText("Uno")).toBeTruthy();
  });

  it("keeps the same form, footer and way back with the switch on", async () => {
    render(<NewUiProvider on>{auth}</NewUiProvider>);
    await waitFor(() => expect(document.querySelector(".club")).not.toBeNull());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Hola de nuevo");
    expect(screen.getByText("Corta")).toBeTruthy();
    expect(within(screen.getByRole("form", { name: "Entrar" })).getByLabelText("Correo")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crea una cuenta" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver" }).getAttribute("href")).toBe("/");
  });

  it("dresses the invitations too", async () => {
    render(<NewUiProvider on><InvitationPageShell eyebrow="Equipo" title="Invitación" description="Revisa" highlights={["El enlace caduca."]} form={<button type="button">Aceptar</button>} /></NewUiProvider>);
    await waitFor(() => expect(document.querySelector(".club")).not.toBeNull());
    expect(screen.getByRole("button", { name: "Aceptar" })).toBeTruthy();
    expect(screen.getByText("El enlace caduca.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver al acceso" }).getAttribute("href")).toBe("/auth/login");
  });
});

describe("an invitation", () => {
  const team = teamOffer({ organization: { name: "Club Marea" }, role: "coach", locations: [{ name: "Norte" }, { name: "Sur" }] });
  const show = async (phase: InvitationPhase, extra: object = {}) => {
    const calls = { onRetry: vi.fn(), onAccept: vi.fn(), recovery: { state: "idle" as const, send: vi.fn() } };
    render(<Invitation phase={phase} offer={team} accepted={{ title: "Ya estás en el equipo", detail: "Aparecerán en Hoy.", href: "/owner", action: "Entrar en el club" }} busy={false} back={{ path: "/staff/accept", keep: () => {} }} {...calls} {...extra} />);
    return { title: (await screen.findByRole("heading", { level: 1 })).textContent, ...calls };
  };

  it("says who invites her, what she will do and where", async () => {
    const { title, onAccept } = await show("ready");
    expect(title).toBe("Club Marea te invita a su equipo");
    expect(screen.getByText(/Vas a entrenar en Norte y Sur/)).toBeTruthy();
    screen.getByRole("button", { name: "Aceptar" }).click();
    expect(onAccept).toHaveBeenCalledOnce();
    expect(familyOffer({ academyName: "Club Marea", grantViewAthletes: false }).detail).toContain("decidirá después");
  });

  it("sends her to her mailbox before accepting when her account is older, and says so if the email cannot go out", async () => {
    const { title, recovery } = await show("proof");
    expect(title).toBe("Elige una contraseña nueva");
    expect(screen.queryByRole("button", { name: "Aceptar" })).toBeNull();
    screen.getByRole("button", { name: "Mándame el correo" }).click();
    expect(recovery.send).toHaveBeenCalledOnce();
    cleanup();
    const { onRetry } = await show("proof", { recovery: { state: "asked", send: vi.fn() } });
    expect(screen.getByRole("status").textContent).toContain("vuelve a esta pantalla");
    screen.getByRole("button", { name: "Ya la he cambiado" }).click();
    expect(onRetry).toHaveBeenCalledOnce();
    cleanup();
    await show("proof", { recovery: { state: "failed", send: vi.fn() } });
    expect(screen.getByRole("alert").textContent).toContain("tu invitación sigue valiendo");
    cleanup();
  });

  it("never offers to accept before reading it, when it cannot be opened or once it is done", async () => {
    for (const [phase, title] of [["checking", "Un momento"], ["missing", "Falta el enlace"], ["login", "Entra para ver tu invitación"], ["invalid", "No podemos abrir esta invitación"], ["accepted", "Ya estás en el equipo"]] as const) {
      expect((await show(phase)).title).toBe(title);
      expect(screen.queryByRole("button", { name: "Aceptar" })).toBeNull();
      cleanup();
    }
  });

  it("explains a lost answer and a club that cannot take anybody", async () => {
    await show("uncertain");
    expect(screen.getByRole("alert").textContent).toContain("No sabemos si se ha aceptado");
    cleanup();
    await show("ready", { blocked: true });
    expect((screen.getByRole("button", { name: "Aceptar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the super admin", () => {
  it("places every screen of the registry once, and none in the drawer of the forgotten", () => {
    const items = getSuperAdminNavigation();
    const groups = adminGroups(items);
    expect(groups.flatMap((group) => group.items.map(({ key }) => key)).sort()).toEqual(items.map(({ key }) => key).sort());
    expect(groups.map(({ title }) => title)).not.toContain("Lo demás");
    // They read the old system, where a club of today never is.
    for (const gone of ["academies", "public-academies", "billing", "support"]) expect(items.map(({ key }) => key)).not.toContain(gone);
    // A new one is shown all the same.
    expect(adminGroups([...items, { ...items[0]!, key: "new", href: "/super-admin/new" }]).at(-1)).toMatchObject({ title: "Lo demás", items: [{ key: "new" }] });
  });

  it("knows under which of the four she is, also from an inner page", () => {
    expect(currentTab("/super-admin")).toBe("/super-admin/dashboard");
    expect(currentTab("/super-admin/clubes/1")).toBe("/super-admin/clubes");
    expect(currentTab("/super-admin/users/123")).toBe("/super-admin/mas");
    render(<AdminShell><h1>Persona</h1></AdminShell>);
    expect(screen.getAllByRole("link", { current: "page" }).map((link) => link.textContent)).toEqual(["Más"]);
    // As it always did there.
    expect(screen.getByText("Cerrar en todas partes")).toBeTruthy();
  });

  it("only a screen that is not redrawn yet stays at night", () => {
    render(<AdminShell><h1>Persona</h1></AdminShell>);
    expect(screen.getByRole("heading").closest(".dark .club-old")).not.toBeNull();
    expect(screen.getByRole("navigation").closest(".dark")).toBeNull();
    expect(isRedrawn("/super-admin/clubes/1")).toBe(true);
    expect(isRedrawn("/super-admin/clubes-viejos")).toBe(false);
  });
});
