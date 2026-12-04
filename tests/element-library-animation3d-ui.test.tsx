// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createViewer: vi.fn(),
  viewer: {
    setTime: vi.fn(), setView: vi.fn(), setFollow: vi.fn(), setTrail: vi.fn(),
    setTeaching: vi.fn(), setBiomechanics: vi.fn(),
    render: vi.fn(), resize: vi.fn(), setActive: vi.fn(), dispose: vi.fn(),
  },
}));

vi.mock("@/modules/element-library/animation3d/viewer", () => ({ createViewer: mocks.createViewer }));

import { ElementAnimation3D } from "@/modules/element-library/animation3d/ElementAnimation3D";

const clip = {
  formatVersion: 3,
  edition: "fig-wag-2025-2028",
  elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
  apparatus: "floor",
  apparatusParams: { floorSize: 12 },
  fps: 30,
  duration: 1,
  bones: ["pelvis"],
  quatScale: 10000,
  posScale: 1000,
  root: [[0, 0, 0]],
  com: [[0, 900, 0]],
  quats: [[0, 0, 0, 10000]],
  phases: [
    { t: 0, name: "Inicio", cue: "Mantén el cuerpo alineado.", student: "Ponte recta.", why: "La tensión transmite la fuerza.", error: "Espalda arqueada.", fix: "Aprieta el abdomen.", key: 0.3, focus: ["trunk"], angle: "shoulder" },
    { t: 0.6, name: "Batida", cue: "Empuja el suelo con los pies.", student: "Salta alto.", why: "La altura se decide aquí.", error: "Cabeza atrás.", fix: "Mira al frente.", key: 0.8, focus: ["legs", "arms"], angle: "knee" },
    { t: 0.9, name: "Recepción", cue: "Flexiona para amortiguar." },
  ],
  source: "fisica",
};

function jsonResponse(data: unknown) {
  return { ok: true, json: async () => ({ data }) };
}

function renderAnimation() {
  return render(<ElementAnimation3D
    elementId="00000000-0000-4000-8000-000000000001"
    edition={clip.edition}
    elementKey={clip.elementKey}
    organizationId="00000000-0000-4000-8000-000000000002"
    locationId="00000000-0000-4000-8000-000000000003"
  />);
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(clip)));
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  mocks.createViewer.mockReset().mockResolvedValue(mocks.viewer);
  for (const value of Object.values(mocks.viewer)) value.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ElementAnimation3D", () => {
  it("si WebGL no está disponible, deja las fases en texto y no crea canvas", async () => {
    mocks.createViewer.mockRejectedValueOnce(new Error("WebGL unavailable"));
    const { container } = renderAnimation();

    expect(await screen.findByText("La animación no se puede mostrar en este dispositivo.")).toBeTruthy();
    expect(screen.getAllByText("Batida").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Empuja el suelo con los pies.").length).toBeGreaterThan(0);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("no muestra nada cuando la API devuelve data null", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(null) as Response);
    const { container } = renderAnimation();
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(mocks.createViewer).not.toHaveBeenCalled();
  });

  it("con movimiento reducido inicia pausada en el instante clave de la fase central", async () => {
    renderAnimation();

    expect(await screen.findByRole("button", { name: "Reproducir" })).toBeTruthy();
    await waitFor(() => expect(mocks.createViewer).toHaveBeenCalledOnce());
    expect((screen.getByRole("slider", { name: "Tiempo de la animación" }) as HTMLInputElement).value).toBe("0.8");
    expect(mocks.viewer.setTime).toHaveBeenCalledWith(0.8);
  });

  it("muestra el contenido de entrenador y cambia al texto de alumno", async () => {
    renderAnimation();

    expect(await screen.findByText("Error típico")).toBeTruthy();
    // reduced motion starts on the middle phase (Batida)
    expect(screen.getByText("Cabeza atrás.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Alumno" }));
    expect(screen.queryByText("Error típico")).toBeNull();
    expect(screen.getAllByText("Salta alto.").length).toBeGreaterThan(0);
  });

  it("avanza por fases, salta al instante clave y actualiza el foco", async () => {
    renderAnimation();

    fireEvent.click(await screen.findByRole("button", { name: /^Inicio/ }));
    expect((screen.getByRole("slider", { name: "Tiempo de la animación" }) as HTMLInputElement).value).toBe("0.3");
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect((screen.getByRole("slider", { name: "Tiempo de la animación" }) as HTMLInputElement).value).toBe("0.8"));
    expect(screen.getAllByText("Fase 2 de 3").length).toBeGreaterThan(0);
    expect(mocks.viewer.setTeaching).toHaveBeenLastCalledWith({ focus: ["legs", "arms"], angle: "knee" });
  });

  it("deshabilita la navegación en los extremos y permite seleccionar una fase", async () => {
    renderAnimation();

    fireEvent.click(await screen.findByRole("button", { name: /^Inicio/ }));
    fireEvent.click(screen.getByRole("button", { name: "Paso a paso" }));
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^Recepción/ }));
    expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
    expect(screen.getAllByText("Fase 3 de 3").length).toBeGreaterThan(0);
  });

  it("activa y oculta los puntos clave y la biomecánica", async () => {
    renderAnimation();

    expect(await screen.findByText(/vueltas\/s/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Puntos clave" }));
    expect(mocks.viewer.setTeaching).toHaveBeenLastCalledWith({ focus: [], angle: null });
    fireEvent.click(screen.getByRole("button", { name: "Biomecánica" }));
    expect(screen.queryByText(/vueltas\/s/)).toBeNull();
    expect(mocks.viewer.setBiomechanics).toHaveBeenLastCalledWith(false);
  });
});
