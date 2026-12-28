// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
const auth = vi.hoisted(() => ({ signUp: vi.fn(), signInWithOAuth: vi.fn() }));
const pushToast = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ pushToast }) }));
vi.mock("@/lib/security/pwned-password", () => ({ checkPwnedPassword: async () => ({ pwned: false }), PWNED_PASSWORD_MESSAGE: "" }));

import { TeamInvitationAcceptance } from "@/app/staff/accept/TeamInvitationAcceptance";
import { FamilyInvitationAcceptance } from "@/components/family-portal/FamilyInvitationAcceptance";
import { RegisterForm } from "@/components/RegisterForm";
import { isInvitationPath, keepInvitation, takeKeptInvitation } from "@/lib/auth/kept-invitation";
import { NewUiProvider } from "@/lib/club-ui/new-ui";

const TOKEN = "c".repeat(43);
const user = userEvent.setup();
const show = (screenOf: React.ReactNode) => render(<NewUiProvider on>{screenOf}</NewUiProvider>);
let signedIn: boolean;
let sent: string[];
beforeEach(() => {
  [signedIn, sent] = [false, []];
  Object.values(auth).forEach((mock) => mock.mockReset());
  router.push.mockReset();
  pushToast.mockReset();
  keepInvitation("/staff/accept", null);
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)).token);
    if (!signedIn) return Response.json({}, { status: 401 });
    return Response.json({ ok: true, data: { organization: { id: "o", name: "Club Marea" }, role: "coach", locations: [{ id: "l", name: "Pabellón" }], academyName: "Club Marea", grantViewAthletes: true } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("who is invited to a club and has no account", () => {
  it.each([
    ["the team", "/staff/accept", TeamInvitationAcceptance, "Club Marea te invita a su equipo"],
    ["a family", "/familia/aceptar", FamilyInvitationAcceptance, "Club Marea te invita a ver a tu gimnasta"],
  ] as const)("comes back to her invitation when she has one, without touching the link again: %s", async (_who, path, Page, title) => {
    const stored = vi.spyOn(Storage.prototype, "setItem");
    window.history.replaceState(null, "", `${path}#token=${TOKEN}`);
    const page = show(<Page />);
    const open = await screen.findByRole("link", { name: "Crear una cuenta con ese correo" });
    // The same tab: on a phone, the other one is lost.
    expect([open.getAttribute("href"), open.getAttribute("target")]).toEqual([`/auth/register?next=${encodeURIComponent(path)}`, null]);
    fireEvent.click(open);
    page.unmount();
    signedIn = true;
    show(<Page />);
    expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
    expect(new Set(sent)).toEqual(new Set([TOKEN]));
    // Memory only, never storage nor the address.
    expect(stored).not.toHaveBeenCalled();
    expect(window.location.href).not.toContain(TOKEN);
  });

  it("gives the invitation back once, and only to its own page", () => {
    keepInvitation("/staff/accept", TOKEN);
    expect(takeKeptInvitation("/familia/aceptar")).toBeNull();
    expect(takeKeptInvitation("/staff/accept")).toBeNull();
    keepInvitation("/staff/accept", TOKEN);
    expect([takeKeptInvitation("/staff/accept"), takeKeptInvitation("/staff/accept")]).toEqual([TOKEN, null]);
    expect([isInvitationPath("/staff/accept"), isInvitationPath("/owner"), isInvitationPath(undefined), isInvitationPath(["/staff/accept"])]).toEqual([true, false, false, false]);
  });

  it("opens an account for her, not a club: no trial, no terms of a club, and back to the invitation", async () => {
    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    show(<RegisterForm invitedTo="/familia/aceptar" />);
    expect(screen.getByText(/Con el correo al que te invitaron\. Al terminar, ves a tu gimnasta\./)).toBeTruthy();
    expect(screen.queryByText(/Prueba Club|diriges un club|Tipo de cuenta/)).toBeNull();
    await user.type(screen.getByLabelText("Nombre completo"), "Raquel Díaz");
    await user.type(screen.getByLabelText("Correo electrónico"), "raquel@example.test");
    await user.type(screen.getByLabelText("Contraseña"), "synthetic-password");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/familia/aceptar"));
    const { data, emailRedirectTo } = auth.signUp.mock.calls[0]![0].options;
    expect(data).toEqual({ full_name: "Raquel Díaz", initial_role: "parent", directory_account: false });
    expect(emailRedirectTo).toContain(encodeURIComponent("/familia/aceptar"));
    // The next screen says it: a notice on top would cover its button.
    expect(pushToast).not.toHaveBeenCalled();
  });

  it("says what is missing next to its field", async () => {
    show(<RegisterForm invitedTo="/staff/accept" />);
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    const name = screen.getByLabelText("Nombre completo");
    expect(screen.getByRole("alert").textContent).toBe("Necesitamos tu nombre para crear la cuenta.");
    expect([name.getAttribute("aria-invalid"), name.getAttribute("aria-describedby"), document.activeElement]).toEqual(["true", "fullName-problem", name]);
    await user.type(name, "Noelia Vera");
    await user.type(screen.getByLabelText("Correo electrónico"), "noelia@club");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(screen.getByRole("alert").id).toBe("email-problem");
    expect(pushToast).not.toHaveBeenCalled();
  });
});
