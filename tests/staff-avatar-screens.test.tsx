// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { configure, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const made = vi.hoisted(() => vi.fn());
const one = vi.hoisted(() => ({
  wear: vi.fn(), pose: vi.fn(), play: vi.fn(), gesture: vi.fn(), busy: false, closeUp: vi.fn(), turn: vi.fn(), rest: vi.fn(),
  draw: vi.fn(), picture: vi.fn(() => "data:image/png;base64,AA=="), dispose: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));
vi.mock("@/lib/gymnast-avatar/gymnast", () => ({
  createAvatar: (_files: unknown, options: unknown) => (made(options), { ...one, canvas: document.createElement("canvas") }),
}));
vi.mock("@/lib/gymnast-avatar/card", () => ({ drawCard: async () => new Blob(["x"]) }));

import { AccountMenu } from "@/components/club/AccountMenu";
import { CoachCard } from "@/components/club/coach/CoachCard";
import { MyAvatar } from "@/components/club/gymnast/MyAvatar";
import { Team } from "@/components/club/home/Team";
import { FIRST_COACH_LOOK } from "@/lib/gymnast-avatar/look";
import { PERSONAL_AVATAR_TABLES } from "@/modules/data-rights/application/catalog";
import { readStaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";
import type { TeamPerson } from "@/modules/owner-dashboard/application/club-home";

const saved = readStaffAvatar({ ...FIRST_COACH_LOOK, body: "hombre", face: "barba", color: "cielo", cut: "band" })!;
const hers = readStaffAvatar({ ...FIRST_COACH_LOOK, color: "violeta", cut: "v" })!;
const asked = vi.fn();
const sent = () =>
  asked.mock.calls.filter(([url]) => url === "/api/v1/staff/avatar").map(([, { method, body }]) => [method, body && JSON.parse(body)]);

// Many buttons, looked for by their name: slow on a busy computer.
vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  asked.mockImplementation(async () => new Response(JSON.stringify({ ok: true, data: {} })));
  vi.stubGlobal("fetch", asked);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("whoever coaches draws themself", () => {
  it("saves the eight codes and goes back to where it came from", async () => {
    render(<MyAvatar saved={null} stored={false} back="/entrenadora/perfil" />);
    fireEvent.click(screen.getByRole("button", { name: "Barba" }));
    fireEvent.click(screen.getByRole("button", { name: "Onda" }));
    fireEvent.click(screen.getByRole("button", { name: "Cielo" }));
    expect(screen.queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/entrenadora/perfil"));
    expect(sent()).toEqual([["PUT", { look: { ...FIRST_COACH_LOOK, face: "barba" }, color: "cielo", cut: "wave" }]]);
    expect(made).toHaveBeenCalledWith(expect.objectContaining({ who: "woman" }));
  });

  it("is a woman or a man, chosen at the top, and surprises do not change that", async () => {
    render(<MyAvatar saved={null} stored={false} back="/owner" />);
    expect(screen.getByRole("button", { name: "Mujer" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(made).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Hombre" }));
    await waitFor(() => expect(made).toHaveBeenLastCalledWith(expect.objectContaining({ who: "man" })));
    for (let i = 0; i < 6; i += 1) fireEvent.click(screen.getByRole("button", { name: "Sorpréndeme" }));
    expect(screen.getByRole("button", { name: "Hombre" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(sent()[0]?.[1]).toMatchObject({ look: { body: "hombre" } }));
  });

  it("begins with the one of the public page only if it was a coach", () => {
    const kept = { look: { hair: "afro", hairColor: "negro", skin: "t7", glasses: "no", bow: "no" }, coach: { ...FIRST_COACH_LOOK, hair: "rapado" }, color: "granate", cut: "v" };
    localStorage.setItem("zaltyko:mi-gimnasta", JSON.stringify({ ...kept, shape: "leotard" }));
    render(<MyAvatar saved={null} stored={false} back="/owner" />);
    expect(screen.getByRole("button", { name: "Melena" })).toHaveAttribute("aria-pressed", "true");
    cleanup();
    localStorage.setItem("zaltyko:mi-gimnasta", JSON.stringify({ ...kept, shape: "tracksuit" }));
    render(<MyAvatar saved={null} stored={false} back="/owner" />);
    expect(screen.getByRole("button", { name: "Rapado" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Granate" })).toHaveAttribute("aria-pressed", "true");
  });

  it("asks before removing it, also when it cannot be drawn any more", async () => {
    render(<MyAvatar saved={null} stored back="/owner" />);
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(sent()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Sí, borrar" }));
    await waitFor(() => expect(sent()).toEqual([["DELETE", undefined]]));
  });

  it("is on the card of her profile, and claps when it is tapped", async () => {
    const account = { displayName: "Marta Prueba", disciplines: ["gaf" as const], countryCode: "ES", zone: null, revision: 1 };
    render(<CoachCard account={account} avatar={saved} />);
    const button = screen.getByRole("button", { name: /Tu avatar/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(one.gesture).toHaveBeenCalledWith("aplaude");
    cleanup();
    render(<CoachCard account={account} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is offered in the menu of the account only when it is on", () => {
    render(<AccountMenu />);
    expect(screen.queryByText("Tu avatar")).not.toBeInTheDocument();
    cleanup();
    render(<AccountMenu avatar="/tu-avatar" />);
    expect(screen.getByText("Tu avatar")).toHaveAttribute("href", "/tu-avatar");
  });
});

describe("the faces of a team", () => {
  const person = (key: string, name: string, extra: Partial<TeamPerson> = {}): TeamPerson => ({
    key, name, role: "coach", you: false, staffProfileId: null, account: true, groupIds: [], accessChange: null, ...extra,
  });
  const show = (people: TeamPerson[]) =>
    render(
      <Team
        organizationId="o" team={{ people, withoutAccess: [], invitations: [], invite: null }} groups={[]} readOnly
        recordsHref={null} onAsk={vi.fn()} onSaved={vi.fn()} onFailed={vi.fn()}
      />
    );

  it("stays as it was, and asks for nothing, when nobody has drawn themself", () => {
    show([person("1", "Marta Prueba")]);
    expect(screen.queryByText("MP")).not.toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it("draws who has one, once, and gives the rest their initials", async () => {
    show([person("1", "Marta Prueba", { avatar: hers }), person("2", "Luis Ensayo", { avatar: saved }), person("3", "Ana Muestra"), person("4", "Leo Boceto", { avatar: saved })]);
    const [marta, luis, ana] = screen.getAllByRole("listitem");
    await waitFor(() => expect(luis!.querySelector("img")).not.toBeNull());
    expect(marta!.querySelector("img")).not.toBeNull();
    expect(within(ana!).getByText("AM")).toBeInTheDocument();
    // One of each body for the whole team, and never the two at once.
    await waitFor(() => expect(one.dispose).toHaveBeenCalledTimes(2));
    expect(made.mock.calls.map(([{ who }]) => who).sort()).toEqual(["man", "woman"]);
    expect(asked.mock.calls.map(([url]) => url).sort()).toEqual(["/gimnasta/adulto.bin", "/gimnasta/hombre.bin"]);
    expect(one.picture).toHaveBeenCalledTimes(3);
  });

  it("never leaves an empty circle: who has no name yet gets the figure of a person", () => {
    show([person("1", "", { role: "owner" }), person("2", "Luis Ensayo", { avatar: saved }), person("3", "Ana Muestra")]);
    const [nobody, , ana] = screen.getAllByRole("listitem");
    expect(nobody!.querySelector("[aria-hidden] svg")).not.toBeNull();
    expect(ana!.querySelector("[aria-hidden] svg")).toBeNull();
  });
});

describe("what the privacy policy says about it", () => {
  const line = readFileSync("src/app/politica-privacidad/page.tsx", "utf8").split("\n").find((text) => text.includes("Avatar opcional")) ?? "";

  it("names everything that is kept, and a new column needs a new word", () => {
    const words = { body: "si es de mujer o de hombre", hair: "peinado", hair_color: "color de pelo", skin: "tono de piel", glasses: "gafas", face: "cara", color: "color y el dibujo del chándal", cut: "dibujo del chándal" };
    const kept = PERSONAL_AVATAR_TABLES[0].columns.filter((column) => !["user_id", "created_at", "updated_at"].includes(column));
    expect(Object.keys(words).sort()).toEqual([...kept].sort());
    for (const word of Object.values(words)) expect(line).toContain(word);
  });

  it("says who sees it, that it is voluntary and how it is removed, and the page leads there", () => {
    for (const words of [/no es una foto/i, /quien gestiona el equipo/, /familias/, /voluntario/, /consentimiento hasta que lo borres/]) expect(line).toMatch(words);
    render(<MyAvatar saved={null} stored={false} back="/owner" />);
    expect(screen.getByRole("link", { name: /política de privacidad/i })).toHaveAttribute("href", "/politica-privacidad");
  });
});
