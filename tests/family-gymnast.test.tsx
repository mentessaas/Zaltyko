// @vitest-environment jsdom
import { configure, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const her = vi.hoisted(() => ({
  wear: vi.fn(), pose: vi.fn(), play: vi.fn(), gesture: vi.fn(), busy: false, closeUp: vi.fn(), turn: vi.fn(), rest: vi.fn(), draw: vi.fn(),
  picture: vi.fn(() => "data:image/png;base64,AA=="), dispose: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));
vi.mock("@/lib/gymnast-avatar/gymnast", () => ({
  createAvatar: () => Object.defineProperty({ ...her, canvas: document.createElement("canvas") }, "busy", { get: () => her.busy }),
}));
vi.mock("@/lib/gymnast-avatar/card", () => ({ drawCard: async () => new Blob(["x"]) }));

import { FamilyHome } from "@/components/club/family/FamilyHome";
import { FamilyGymnast } from "@/components/club/gymnast/FamilyGymnast";
import { HerGymnast } from "@/components/club/gymnast/HerGymnast";
import { resolveLeotards } from "@/lib/club-ui/design";
import { FIRST_BOY_LOOK, FIRST_LOOK } from "@/lib/gymnast-avatar/look";
import { DEMO_FAMILY, demoClock, demoFamilyHome } from "@/modules/demo/demo-club";

const HER = "11111111-1111-4111-8111-111111111111";
const ADDRESS = `/api/v1/family/gymnasts/${HER}/avatar`;
const AFRO = { ...FIRST_LOOK, hair: "afro" } as const;
const leotard = resolveLeotards([{ id: "g" }]).get("g")!;
const asked = vi.fn();
const sent = () => asked.mock.calls.filter(([url]) => url === ADDRESS).map(([, { method, body }]) => [method, body && JSON.parse(body)]);
const make = (extra: Partial<Parameters<typeof FamilyGymnast>[0]> = {}) =>
  render(<FamilyGymnast athleteId={HER} name="Alma" leotard={leotard} saved={null} shownToClub={false} {...extra} />);

// Many buttons, looked for by their name: slow on a busy computer.
vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  vi.clearAllMocks();
  her.busy = false;
  localStorage.clear();
  asked.mockImplementation(async () => new Response(JSON.stringify({ ok: true, data: {} })));
  vi.stubGlobal("fetch", asked);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("making the gymnast of the profile", () => {
  it("saves what was chosen, not shown to the club unless a parent says so", async () => {
    make();
    fireEvent.click(screen.getByRole("button", { name: "Afro" }));
    expect(screen.getByRole("checkbox", { name: "Que también se vea en su club" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/familia/gimnastas/${HER}`));
    expect(router.refresh).toHaveBeenCalled();
    // Nobody touched what the club sees: it is not decided again.
    expect(sent()).toEqual([["PUT", { look: AFRO }]]);
  });

  it("shows her to the club when a parent says so", async () => {
    make({ saved: AFRO });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(sent()).toEqual([["PUT", { look: AFRO, showToClub: true }]]));
  });

  it("does not offer another leotard", () => {
    make();
    expect(screen.queryByRole("button", { name: "Pico" })).not.toBeInTheDocument();
    expect(screen.getByText(/El maillot es el de su grupo/)).toBeInTheDocument();
  });

  it("begins with the one made on the public page, unless there is one saved", () => {
    localStorage.setItem("zaltyko:mi-gimnasta", JSON.stringify({ look: { ...FIRST_LOOK, hair: "corto" } }));
    make();
    expect(screen.getByRole("button", { name: "Corto" })).toHaveAttribute("aria-pressed", "true");
    cleanup();
    make({ saved: AFRO });
    expect(screen.getByRole("button", { name: "Afro" })).toHaveAttribute("aria-pressed", "true");
  });

  it("stays, says why and can be tried again when it could not be saved", async () => {
    asked.mockImplementation(async (url: string) => (url === ADDRESS ? new Response("{}", { status: 503 }) : new Response("{}")));
    make();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.getByText(/No se ha podido completar/)).toBeInTheDocument());
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(sent()).toHaveLength(2));
  });

  it("says that it is saving, saves once and keeps the focus", async () => {
    let answer: (response: Response) => void = () => undefined;
    asked.mockImplementation((url: string) => (url === ADDRESS ? new Promise((done) => (answer = done)) : Promise.resolve(new Response("{}"))));
    make({ saved: AFRO, shownToClub: true });
    const save = screen.getByRole("button", { name: "Guardar" });
    save.focus();
    fireEvent.click(save);
    fireEvent.click(save);
    expect(screen.getByText("Guardando…")).toHaveAttribute("role", "status");
    expect(save).toHaveFocus();
    expect(sent()).toHaveLength(1);
    answer(new Response(JSON.stringify({ ok: true, data: {} })));
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
  });

  it("asks before removing her, and only when there is one", async () => {
    make();
    expect(screen.queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    cleanup();
    make({ saved: AFRO });
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(sent()).toHaveLength(0);
    expect(screen.getByRole("group", { name: "¿Borramos su gimnasta?" })).toContainElement(screen.getByRole("button", { name: "No" }));
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(screen.getByRole("button", { name: "Borrar" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, borrar" }));
    await waitFor(() => expect(sent()).toEqual([["DELETE", undefined]]));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
  });
});

describe("her on a profile", () => {
  it("keeps the leotard until she comes, does an element when asked and leaves nothing running", async () => {
    const { unmount } = render(<HerGymnast look={AFRO} leotard={leotard} name="Alma">maillot</HerGymnast>);
    expect(screen.getByText("maillot")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: /La gimnasta de Alma/ });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByText("maillot")).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(her.play).toHaveBeenCalledWith("mortal");
    unmount();
    expect(her.dispose).toHaveBeenCalledTimes(1);
  });

  it("keeps the leotard when she cannot come", async () => {
    asked.mockImplementation(async () => new Response(null, { status: 500 }));
    render(<HerGymnast look={AFRO} leotard={leotard} name="Alma">maillot</HerGymnast>);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.getByText("maillot")).toBeInTheDocument();
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("is offered on the family's screen only when it is on", () => {
    const [big, small] = DEMO_FAMILY as [string, string];
    const show = (id: string) => {
      cleanup();
      return render(<FamilyHome home={demoFamilyHome(id)!} now={demoClock()} />);
    };
    show(big);
    expect(screen.queryByRole("link", { name: /su gimnasta/ })).not.toBeInTheDocument();
    vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "true");
    show(big);
    expect(screen.getByRole("link", { name: "Cambiar su gimnasta" })).toHaveAttribute("href", `/familia/gimnastas/${big}/su-gimnasta`);
    expect(screen.getByRole("button", { name: /La gimnasta de/ })).toBeInTheDocument();
    show(small);
    expect(screen.getByRole("link", { name: "Crear su gimnasta" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /La gimnasta de/ })).not.toBeInTheDocument();
  });

  it("is offered to a boy too, in the singlet of his group", async () => {
    vi.stubEnv("ZALTYKO_GYMNAST_AVATAR_ENABLED", "true");
    const home = demoFamilyHome(DEMO_FAMILY[1]!)!;
    render(<FamilyHome home={{ ...home, look: { ...home.look, shape: "singlet" } }} now={demoClock()} />);
    expect(screen.getByRole("link", { name: "Crear su gimnasta" })).toBeInTheDocument();
    cleanup();
    const singlet = { ...leotard, shape: "singlet" } as const;
    make({ name: "Hugo", leotard: singlet });
    expect(screen.getByRole("button", { name: "Tupé" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(sent()).toEqual([["PUT", { look: FIRST_BOY_LOOK }]]));
    cleanup();
    render(<HerGymnast look={FIRST_BOY_LOOK} leotard={singlet} name="Hugo">maillot</HerGymnast>);
    await waitFor(() => expect(screen.getByRole("button", { name: /El gimnasta de Hugo/ })).toBeEnabled());
    expect(her.wear).toHaveBeenLastCalledWith(FIRST_BOY_LOOK, expect.objectContaining({ shape: "singlet" }));
  });
});
