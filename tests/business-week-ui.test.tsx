// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BusinessWeek } from "@/components/club/week/BusinessWeek";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { BusinessWeekView, WeekTask } from "@/modules/business-week/domain/view";

const ORG = "a0000000-0000-4000-8000-000000000001";
const look = resolveLeotards([{ id: "g" }]).get("g")!;
const person = (n: number, name = `Familia ${n}`) => ({ id: `p${n}`, name, line: `Gimnasta${n}, Peques. Ha faltado a las últimas tres clases`, look, text: `Hola, ${name}.` });
const task = (id: string, more: Partial<WeekTask> = {}): WeekTask => ({
  id, title: `Haz ${id}`, why: "Porque sí.", minutes: 5, look, steps: ["Primer paso.", "Segundo paso."], people: [], sources: [{ kind: "nuestro", text: "Idea nuestra." }], about: ["club"], ...more,
});
const week = (tasks: WeekTask[], more: Partial<BusinessWeekView> = {}): BusinessWeekView => ({
  organizationId: ORG, club: "Club", day: "lunes 11 de enero", nextMonday: "lunes 18 de enero", started: true, tasks, others: [],
  health: { gymnasts: 60, fill: 80, change: -2, owed: "120 €", months: [{ month: "2026-11", joined: 3, left: 1 }, { month: "2026-12", joined: 0, left: 2 }, { month: "2027-01", joined: 1, left: 0 }] }, ...more,
});
const sent = () => vi.mocked(fetch).mock.calls.map(([, init]) => ({ method: init!.method, ...JSON.parse(String(init!.body)) }));
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const title = () => screen.getByRole("heading", { level: 1 });
const writeText = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, data: { saved: true } })));
  vi.stubGlobal("scrollTo", vi.fn());
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Tu semana", () => {
  it("opens with one thing to do, and nothing else open", () => {
    const { container } = render(<BusinessWeek week={week([task("contestar", { people: [person(1)] }), task("cobrar"), task("listas")], { others: [task("amiga")] })} />);
    expect(title().textContent).toBe("Haz contestar");
    expect(screen.getByText("Son 5 minutos. Después, dos cosas más.")).toBeTruthy();
    expect(container.querySelectorAll("details[open]")).toHaveLength(0);
    expect(screen.queryByText("Haz cobrar")).toBeNull();
    expect(screen.queryByRole("group", { name: "A quién" })).toBeNull();
    // One button to press; the others are words.
    expect(container.querySelectorAll("button.bg-club-go, a.bg-club-go")).toHaveLength(1);
  });

  it("one button takes her from family to family until it is done", async () => {
    render(<BusinessWeek week={week([task("ausentes", { people: [person(1), person(2)], about: ["g1", "g2", "g3"] }), task("cobrar", { minutes: 8 })])} />);
    press("Copiar el mensaje");
    await waitFor(() => expect(screen.getByRole("button", { name: "Siguiente: Familia 2" })).toBeTruthy());
    expect(writeText).toHaveBeenLastCalledWith("Hola, Familia 1.");
    press("Siguiente: Familia 2");
    expect(screen.getByTestId("message").textContent).toBe("Hola, Familia 2.");
    press("Copiar el mensaje");
    await waitFor(() => expect(screen.getByRole("button", { name: "Hecho" })).toBeTruthy());
    expect(within(screen.getByRole("group", { name: "A quién" })).getAllByRole("button").map((one) => one.textContent)).toEqual(["Familia 1, copiado", "Familia 2, copiado"]);
    press("Hecho");
    await waitFor(() => expect(title().textContent).toBe("Hecho. ¿Tienes otros 8 minutos?"));
    expect(document.activeElement).toBe(title());
    expect(sent()).toEqual([{ method: "POST", organizationId: ORG, mark: expect.stringMatching(/^[0-9a-f-]{36}$/), advice: "ausentes", state: "done", about: ["g1", "g2", "g3"] }]);
    press("Sí, la siguiente");
    expect(title().textContent).toBe("Haz cobrar");
    expect(screen.getByText("Son 5 minutos. Es lo último de esta semana.".replace("5", "8"))).toBeTruthy();
  });

  it("stops when she says so, and goes on where it was", async () => {
    render(<BusinessWeek week={week([task("cobrar"), task("listas")])} />);
    press("Esta semana no");
    await waitFor(() => expect(title().textContent).toBe("De acuerdo. ¿Tienes 5 minutos?"));
    expect(sent()[0]).toMatchObject({ state: "later" });
    press("Por hoy vale");
    expect(title().textContent).toBe("Por hoy, ya está");
    expect(screen.getByText("Queda una cosa para esta semana. Sigue aquí cuando quieras.")).toBeTruthy();
    press("Ver la siguiente");
    expect(title().textContent).toBe("Haz listas");
    press("Hecho");
    await waitFor(() => expect(title().textContent).toBe("Ya está por esta semana"));
    expect(screen.getByText("El lunes 18 de enero te decimos qué toca.")).toBeTruthy();
  });

  it("undoes the last one with its own mark", async () => {
    render(<BusinessWeek week={week([task("cobrar")])} />);
    press("Hecho");
    await waitFor(() => expect(title().textContent).toBe("Ya está por esta semana"));
    press("Deshacer lo último");
    await waitFor(() => expect(title().textContent).toBe("Haz cobrar"));
    const [saved, undone] = sent();
    expect(undone).toEqual({ method: "DELETE", organizationId: ORG, mark: saved.mark });
  });

  it("says it when it could not be saved, and stays where it was", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
    render(<BusinessWeek week={week([task("cobrar"), task("listas")])} />);
    press("Hecho");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("No se ha guardado. No hay conexión. Vuelve a intentarlo cuando la recuperes."));
    expect(title().textContent).toBe("Haz cobrar");
    press("Hecho");
    await waitFor(() => expect(title().textContent).toMatch(/^Hecho\./));
  });

  it("leaves the message selected when it cannot be copied", async () => {
    writeText.mockRejectedValue(new Error("no"));
    render(<BusinessWeek week={week([task("contestar", { people: [person(1)] })])} />);
    press("Copiar el mensaje");
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("cópialo tú"));
    expect(String(window.getSelection())).toBe("Hola, Familia 1.");
    expect(screen.getByRole("button", { name: "Copiar el mensaje" })).toBeTruthy();
  });

  it("does not show twenty names at once, and tells two with the same name apart", () => {
    const people = Array.from({ length: 22 }, (_, n) => person(n + 1, n < 2 ? "Raquel" : undefined));
    render(<BusinessWeek week={week([task("cobrar", { people })])} />);
    const names = () => within(screen.getByRole("group", { name: "A quién" })).getAllByRole("button").map((one) => one.textContent);
    expect(names()).toEqual(["Raquel, por Gimnasta1", "Raquel, por Gimnasta2", "Familia 3", "Familia 4", "Ver las 22"]);
    press("Ver las 22");
    expect(names()).toHaveLength(22);
  });

  it("goes to the place where a thing is done, when it is only done there", () => {
    render(<BusinessWeek week={week([task("listas", { open: { href: "/owner?sessionId=s", label: "Pasarla ahora", main: true } })])} />);
    expect(screen.getByRole("link", { name: "Pasarla ahora" }).getAttribute("href")).toBe("/owner?sessionId=s");
    expect(screen.getByRole("button", { name: "Ya está hecho" })).toBeTruthy();
  });

  it("offers the telephone, or the address of who left no telephone", () => {
    render(<BusinessWeek week={week([task("contestar", { people: [{ ...person(1), phone: "600 12-31 23" }, { ...person(2), email: "a@example.com" }] })])} />);
    expect(screen.getByRole("link", { name: "Llamar al 600 12-31 23" }).getAttribute("href")).toBe("tel:600123123");
    press("Familia 2");
    expect(screen.getByRole("link", { name: "Escribir a a@example.com" }).getAttribute("href")).toBe("mailto:a@example.com");
  });

  it("opens WhatsApp with the message written, and then goes to the next one", () => {
    render(<BusinessWeek week={week([task("contestar", { people: [{ ...person(1), phone: "+34600123123" }, person(2)] })])} />);
    const link = screen.getByRole("link", { name: "Abrirlo en WhatsApp" });
    expect(link.getAttribute("href")).toBe(`https://wa.me/34600123123?text=${encodeURIComponent("Hola, Familia 1.")}`);
    fireEvent.click(link);
    press("Siguiente: Familia 2");
    expect(screen.queryByRole("link", { name: "Abrirlo en WhatsApp" })).toBeNull();
  });

  it("opens what can wait, and does not count it among those of the week", async () => {
    render(<BusinessWeek week={week([task("cobrar")], { others: [task("amiga")] })} />);
    press("Haz amiga");
    expect(title().textContent).toBe("Haz amiga");
    expect(screen.getByText("Son 5 minutos.")).toBeTruthy();
    press("Hecho");
    await waitFor(() => expect(title().textContent).toBe("Hecho. ¿Tienes otros 5 minutos?"));
  });

  it("invites a club with nothing in it, and rests when there is nothing to do", () => {
    const { rerender } = render(<BusinessWeek week={week([], { started: false })} />);
    expect(title().textContent).toBe("Cada semana, una cosa que hacer");
    rerender(<BusinessWeek key="2" week={week([])} />);
    expect(title().textContent).toBe("Esta semana no hace falta nada");
  });
});
