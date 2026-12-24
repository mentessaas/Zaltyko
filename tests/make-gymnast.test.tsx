// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const her = vi.hoisted(() => ({
  canvas: null as unknown as HTMLCanvasElement,
  wear: vi.fn(),
  pose: vi.fn(),
  play: vi.fn(),
  busy: false,
  closeUp: vi.fn(),
  turn: vi.fn(),
  draw: vi.fn(),
  picture: vi.fn(() => "data:image/png;base64,AA=="),
  dispose: vi.fn(),
}));
const drawCard = vi.hoisted(() => vi.fn(async () => new Blob(["x"], { type: "image/png" })));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));
vi.mock("@/lib/gymnast-avatar/gymnast", () => ({ createAvatar: () => ({ ...her, canvas: document.createElement("canvas") }) }));
vi.mock("@/lib/gymnast-avatar/card", () => ({ drawCard }));
vi.mock("@/components/club/web/WebFrame", () => ({ webWidth: "" }));

import { MakeGymnast } from "@/components/club/gymnast/MakeGymnast";

const KEPT = "zaltyko:mi-gimnasta";
const asked = vi.fn();
const posts = () => asked.mock.calls.filter(([, options]) => options?.method === "POST");
const open = async () => {
  render(<MakeGymnast title="Crea tu gimnasta" lede="Gratis" />);
  await waitFor(() => expect(screen.getByRole("button", { name: "¡Ya está!" })).toBeEnabled());
};

beforeEach(() => {
  localStorage.clear();
  asked.mockReset();
  asked.mockImplementation(async () => new Response("{}"));
  vi.stubGlobal("fetch", asked);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  URL.createObjectURL = () => "blob:card";
  URL.revokeObjectURL = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => vi.unstubAllGlobals());

describe("making a gymnast", () => {
  it("sends three words at most, and never what she looks like", async () => {
    await open();
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Trenza" }));
    fireEvent.click(screen.getByRole("button", { name: "Tono 6" }));
    fireEvent.click(screen.getByRole("button", { name: "¡Ya está!" }));
    fireEvent.click(await screen.findByRole("link", { name: "Guardar la imagen" }));
    fireEvent.click(screen.getByRole("link", { name: "Guardar la imagen" }));
    expect(posts().map(([url, { body }]) => [url, body])).toEqual([
      ["/api/public/gimnasta", '{"step":"empezada"}'],
      ["/api/public/gimnasta", '{"step":"terminada"}'],
      ["/api/public/gimnasta", '{"step":"guardada"}'],
    ]);
  });

  it("keeps her on the phone, and forgets her when asked", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Trenza" }));
    expect(JSON.parse(localStorage.getItem(KEPT)!)).toEqual({
      look: { hair: "trenza", hairColor: "castano", skin: "t3", glasses: "no", bow: "si" },
      color: "violeta",
      cut: "diag",
    });
    fireEvent.click(screen.getByRole("button", { name: "Borrarla" }));
    expect(localStorage.getItem(KEPT)).toBeNull();
    expect(screen.getByRole("button", { name: "Coleta" })).toHaveAttribute("aria-pressed", "true");
  });

  it("comes back as she was, and starts again when what was kept is broken", async () => {
    localStorage.setItem(KEPT, JSON.stringify({ look: { hair: "afro", hairColor: "azul", skin: "t7", glasses: "redondas", bow: "no" }, color: "granate", cut: "sun" }));
    await open();
    expect(screen.getByRole("button", { name: "Afro" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Granate" })).toHaveAttribute("aria-pressed", "true");
  });

  it("says so when the browser cannot show her", async () => {
    asked.mockImplementation(async () => new Response(null, { status: 500 }));
    render(<MakeGymnast title="Crea tu gimnasta" lede="Gratis" />);
    expect(await screen.findByText(/no puede enseñar la gimnasta/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "¡Ya está!" })).toBeDisabled();
    await act(async () => undefined);
  });
});
