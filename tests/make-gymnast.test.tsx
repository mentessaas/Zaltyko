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
  rest: vi.fn(),
  draw: vi.fn(),
  picture: vi.fn(() => "data:image/png;base64,AA=="),
  dispose: vi.fn(),
}));
const drawCard = vi.hoisted(() => vi.fn(async () => new Blob(["x"], { type: "image/png" })));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));
vi.mock("@/lib/gymnast-avatar/gymnast", () => ({
  createAvatar: () => Object.defineProperty({ ...her, canvas: document.createElement("canvas") }, "busy", { get: () => her.busy }),
}));
vi.mock("@/lib/gymnast-avatar/card", () => ({ drawCard }));
vi.mock("@/components/club/web/WebFrame", () => ({ webWidth: "" }));

import { MakeGymnast } from "@/components/club/gymnast/MakeGymnast";

const KEPT = "zaltyko:mi-gimnasta";
const asked = vi.fn();
const letGo = vi.fn();
const posts = () => asked.mock.calls.filter(([, options]) => options?.method === "POST");
const open = async () => {
  render(<MakeGymnast title="Crea tu gimnasta" lede="Gratis" />);
  await waitFor(() => expect(screen.getByRole("button", { name: "¡Ya está!" })).toBeEnabled());
};

beforeEach(() => {
  vi.clearAllMocks();
  her.busy = false;
  localStorage.clear();
  asked.mockReset();
  asked.mockImplementation(async () => new Response("{}"));
  vi.stubGlobal("fetch", asked);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  URL.createObjectURL = () => "blob:card";
  URL.revokeObjectURL = letGo;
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
    // What else is asked for: her body and her movements, the same for everybody.
    const rest = asked.mock.calls.filter(([, options]) => options?.method !== "POST").map(([url]) => url as string);
    expect(rest.sort()).toEqual(["/gimnasta/cuerpo.bin", "/gimnasta/movimientos.json"]);
    expect(posts().every(([, options]) => options.credentials === "omit")).toBe(true);
  });

  it("counts a beginning too when she is finished as she came", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "¡Ya está!" }));
    await screen.findByRole("link", { name: "Guardar la imagen" });
    expect(posts().map(([, { body }]) => body)).toEqual(['{"step":"empezada"}', '{"step":"terminada"}']);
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

  it("comes back as she was", async () => {
    localStorage.setItem(KEPT, JSON.stringify({ look: { hair: "afro", hairColor: "azul", skin: "t7", glasses: "redondas", bow: "no" }, color: "granate", cut: "sun" }));
    await open();
    expect(screen.getByRole("button", { name: "Afro" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Granate" })).toHaveAttribute("aria-pressed", "true");
  });

  it.each(["{", "null", '{"look":{"hair":"x"}}', '{"look":{"hair":"afro","__proto__":{"skin":"t1"}}}'])("starts again when what was kept is %s", async (kept) => {
    localStorage.setItem(KEPT, kept);
    await open();
    expect(screen.getByRole("button", { name: "Coleta" })).toHaveAttribute("aria-pressed", "true");
  });

  it("can be turned and stopped without dragging, and keeps the focus while she moves", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Girarla" }));
    expect(her.turn).toHaveBeenCalledWith(expect.any(Number), true);
    fireEvent.click(screen.getByRole("button", { name: "Parar" }));
    expect(her.rest).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Seguir" }));
    expect(her.rest).toHaveBeenLastCalledWith(false);

    const mortal = screen.getByRole("button", { name: "Mortal" });
    mortal.focus();
    fireEvent.click(mortal);
    her.busy = true;
    await waitFor(() => expect(mortal).toHaveAttribute("aria-disabled", "true"));
    expect(mortal).toHaveFocus();
    fireEvent.click(mortal);
    expect(her.play).toHaveBeenCalledTimes(1);
  });

  it("says that she was forgotten, each time", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Borrarla" }));
    expect(screen.getByRole("status")).toHaveTextContent("Borrada de este móvil.");
    fireEvent.click(screen.getByRole("button", { name: "Trenza" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("leaves nothing behind when she goes to another page", async () => {
    const { unmount } = render(<MakeGymnast title="Crea tu gimnasta" lede="Gratis" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "¡Ya está!" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "¡Ya está!" }));
    await screen.findByRole("link", { name: "Guardar la imagen" });
    unmount();
    expect(her.dispose).toHaveBeenCalledTimes(1);
    expect(letGo).toHaveBeenCalledWith("blob:card");
    const drawn = her.draw.mock.calls.length;
    await new Promise((done) => setTimeout(done, 60));
    expect(her.draw).toHaveBeenCalledTimes(drawn);
  });

  it("says so when she does not arrive", async () => {
    asked.mockImplementation(async () => new Response(null, { status: 500 }));
    render(<MakeGymnast title="Crea tu gimnasta" lede="Gratis" />);
    expect(await screen.findByText(/no ha llegado/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "¡Ya está!" })).toBeDisabled();
    await act(async () => undefined);
  });
});
