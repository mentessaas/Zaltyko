// @vitest-environment jsdom
import Link from "next/link";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/super-admin/users/123", useRouter: () => ({}) }));
vi.mock("@/components/owner-dashboard/OwnerSignOutButton", () => ({ OwnerSignOutButton: ({ everywhere }: { everywhere?: boolean }) => <button type="button">{everywhere ? "Cerrar en todas partes" : "Cerrar sesión"}</button> }));

import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { AdminShell } from "@/components/club/admin/AdminShell";
import { adminGroups } from "@/components/club/admin/sections";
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

describe("the super admin", () => {
  it("places every screen of the registry once, and none in the drawer of the forgotten", () => {
    const items = getSuperAdminNavigation();
    const groups = adminGroups(items);
    expect(groups.flatMap((group) => group.items.map(({ key }) => key)).sort()).toEqual(items.map(({ key }) => key).sort());
    expect(groups.map(({ title }) => title)).not.toContain("Más");
    // A new one is shown all the same.
    expect(adminGroups([...items, { ...items[0]!, key: "new", href: "/super-admin/new" }]).at(-1)).toMatchObject({ title: "Más", items: [{ key: "new" }] });
  });

  it("says where she is from an inner page and always stays at night", () => {
    render(<AdminShell><h1>Persona</h1></AdminShell>);
    const current = screen.getAllByRole("link", { current: "page" });
    expect(new Set(current.map((link) => link.textContent))).toEqual(new Set(["Usuarios"]));
    expect(document.querySelector(".dark .club")).not.toBeNull();
    expect(screen.queryByText(/Modo (día|noche)/)).toBeNull();
    // As it always did there.
    expect(screen.getByText("Cerrar en todas partes")).toBeTruthy();
  });
});
