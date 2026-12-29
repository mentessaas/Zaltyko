// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
const policy = vi.hoisted(() => ({ value: { status: "ready", readOnly: false } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/owner-dashboard/owner-plan-usage-store", () => ({ useOwnerPlanPolicy: () => policy.value }));

import { ClassBuilder } from "@/components/club/plan/ClassBuilder";
import { ClassPlan, type ClassPlanProps } from "@/components/club/plan/ClassPlan";
import { GroupSeason, type GroupSeasonProps } from "@/components/club/season/GroupSeason";
import { resolveLeotards } from "@/lib/club-ui/design";
import { firstAnswers, type PlayAnswers } from "@/modules/group-season/domain/answers";
import { classDay, type PlayDay } from "@/modules/group-season/domain/class-day";
import type { MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import { buildSeason } from "@/modules/group-season/domain/season";
import { nameOf } from "@/modules/group-season/domain/words";

const look = resolveLeotards([{ id: "g" }]).get("g")!;
const TODAY = "2027-01-20";
const OFF = [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }, { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" }];
/** They do not compete: a cartwheel by the summer. */
const answers: PlayAnswers = {
  who: "iniciacion", from: "2026-09-14", to: "2027-06-25", main: "2027-06-17", off: OFF, days: [1, 3, 5], minutes: 60, girls: 10, youngest: 7,
  known: ["sal-saltos", "sal-cajon", "rod-balancin", "rod-cuna", "pin-conejo", "par-colgada", "bar-jirafa"], wish: ["rue-lateral"], out: {}, more: {}, since: null,
};
/** They compete Base 4. */
const competing: MacroAnswers = {
  who: "base4", programme: "rfeg-2027", from: "2026-09-07", to: "2027-07-16", main: "2027-06-21", name: "Nacional Base", meets: [{ date: "2027-02-20", name: "Control de club" }],
  off: OFF, days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 10, picks: {}, exercises: [], own: null, asks: [], controls: [], past: [],
};
const start = firstAnswers({ today: TODAY, country: "ES", days: [1, 3, 5], minutes: 60, girls: 10, youngest: 7 });
const props = (change: Partial<GroupSeasonProps> = {}): GroupSeasonProps => ({
  organizationId: "o", locationId: "l", group: { id: "g", name: "Delfines" }, look, today: TODAY,
  saved: { answers, revision: 4 }, start, country: "ES", sports: ["gaf"], sessions: [{ id: "s1", date: "2027-01-22" }], back: { href: "/owner/club", label: "Volver a Club" },
  pages: { year: "/season", routines: "/season?ver=ejercicios" }, ...change,
});
/** Something they are learning by then. */
const GOAL = (() => {
  const { id } = buildSeason(answers).blocks.find(({ to, goals }) => to >= TODAY && goals.some(({ kind }) => kind === "nuevo"))!.goals.find(({ kind }) => kind === "nuevo")!;
  return { id, name: nameOf(id) };
})();
const calls = () => vi.mocked(fetch).mock.calls.map(([url, init]) => ({ url: String(url), method: init!.method, body: JSON.parse(String(init!.body)) }));
const answer = (revision: number) => Response.json({ ok: true, data: { revision } });

beforeEach(() => {
  let revision = 4;
  vi.stubGlobal("fetch", vi.fn(async () => answer((revision += 1))));
  vi.stubGlobal("scrollTo", vi.fn());
  HTMLDialogElement.prototype.showModal = function open() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  policy.value = { status: "ready", readOnly: false };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockReset();
});

describe("the season of a group that does not compete", () => {
  it("answers first whether they arrive, and opens on the week of the next class", () => {
    render(<GroupSeason {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Rueda lateral: /);
    expect(within(screen.getByRole("region", { name: "La semana" })).getByText(/Del 18 al 24 de enero/)).toBeTruthy();
    const days = within(screen.getByRole("list", { name: "Clases de la semana" }));
    expect(days.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)).toEqual(["Lunes 18", "Miércoles 20", "Viernes 22"]);
    // Only the class that is in the timetable has a plan to open.
    expect(days.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/owner/attendance/plan?organizationId=o&locationId=l&sessionId=s1"]);
  });

  it("goes from week to week with the arrows, and shows how each class is made", () => {
    render(<GroupSeason {...props()} />);
    const year = screen.getByRole("group", { name: /^El año, semana a semana/ });
    fireEvent.keyDown(year, { key: "ArrowRight" });
    expect(screen.getByText(/Del 25 al 31 de enero/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    fireEvent.click(screen.getByRole("button", { name: /^Ver la clase del viernes 22/ }));
    const dialog = within(screen.getByRole("dialog", { name: "La clase del viernes 22 de enero" }));
    expect(dialog.getByText(/^Calentamiento/)).toBeTruthy();
    expect(dialog.queryByRole("button", { name: "No, este no" })).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog", { name: /La clase del/ })).toBeNull();
  });

  it("«Todavía no» changes the year at once, says what is lost and sends only where the taps end", async () => {
    let free: (value: Response) => void = () => undefined;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((resolve) => { free = resolve; }));
    render(<GroupSeason {...props()} />);
    const marks = () => screen.getAllByRole("group", { name: GOAL.name })[0]!;
    fireEvent.click(within(marks()).getByRole("button", { name: "Todavía no" }));
    expect(within(marks()).getByRole("button", { name: "Todavía no" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toMatch(new RegExp(`^${GOAL.name} sigue unas semanas más`));
    // Two more taps while the first one is on its way.
    fireEvent.click(within(marks()).getByRole("button", { name: "Ya sale" }));
    fireEvent.click(within(marks()).getByRole("button", { name: "Ya sale" }));
    expect(calls()).toHaveLength(1);
    free(answer(5));
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls()[0]).toMatchObject({ url: "/api/v1/owner/groups/g/season", method: "PUT", body: { expectedRevision: 4, answers: { more: { [GOAL.id]: 1 } } } });
    expect(calls()[1]!.body).toMatchObject({ expectedRevision: 5, answers: { out: {}, more: {} } });
  });

  it("goes back to what is saved when it could not be kept, and says why", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ detail: "Alguien ha cambiado la temporada." }, { status: 409 }));
    render(<GroupSeason {...props()} />);
    const mark = () => within(screen.getAllByRole("group", { name: GOAL.name })[0]!).getByRole("button", { name: "Ya sale" });
    fireEvent.click(mark());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("No se ha guardado. Alguien ha cambiado la temporada."));
    expect(mark().getAttribute("aria-pressed")).toBe("false");
  });

  it("takes what somebody else saved when the page is read again", () => {
    const { rerender } = render(<GroupSeason {...props()} />);
    rerender(<GroupSeason {...props({ saved: { answers: { ...answers, girls: 6 }, revision: 7 } })} />);
    expect(screen.getByText(/6 gimnastas\./)).toBeTruthy();
    // An older page does not take it back.
    rerender(<GroupSeason {...props()} />);
    expect(screen.getByText(/6 gimnastas\./)).toBeTruthy();
  });

  it("changed in January, saves from this week on with what they had learnt", async () => {
    render(<GroupSeason {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    expect(form.getByText(/a día de hoy/)).toBeTruthy();
    fireEvent.click(form.getByRole("button", { name: "viernes" }));
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body.answers).toMatchObject({ days: [1, 3], since: "2027-01-18", out: {}, more: {} });
    expect(calls()[0]!.body.answers.known.length).toBeGreaterThan(answers.known.length);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Temporada guardada.");
  });

  it("does not save an impossible season: it says what is wrong and stays open", () => {
    render(<GroupSeason {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    fireEvent.change(form.getByLabelText("Terminan"), { target: { value: "2026-09-01" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    expect(form.getByRole("alert").textContent).toBe("La temporada tiene que acabar después de empezar.");
    fireEvent.change(form.getByLabelText("Terminan"), { target: { value: "" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    expect(form.getByRole("alert").textContent).toBe("Falta una fecha, o no está entera.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is prepared from what the club knows, with what a group like that usually brings", async () => {
    render(<GroupSeason {...props({ saved: null })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El curso de Delfines");
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    expect(form.getByRole("group", { name: "Minutos: 60" })).toBeTruthy();
    expect(form.getByText(/Hemos marcado lo que suele traer/)).toBeTruthy();
    // With the cartwheel go its steps; without the handstand against the wall there is no cartwheel either.
    const known = within(form.getByRole("group", { name: "Ya sale: Rueda y rondada" }));
    fireEvent.click(known.getByRole("button", { name: "Rueda lateral" }));
    const wall = within(form.getByRole("group", { name: /^Ya sale: .*[Pp]ino/ })).getByRole("button", { name: "Pino a la pared" });
    expect(wall.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(wall);
    expect(known.getByRole("button", { name: "Rueda lateral" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body).toMatchObject({ expectedRevision: null, answers: { who: "iniciacion", since: null } });
  });

  it("is removed only after asking", async () => {
    render(<GroupSeason {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    fireEvent.click(screen.getByRole("button", { name: "Quitar la temporada" }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Quitarla" }));
    await waitFor(() => expect(calls()).toEqual([{ url: "/api/v1/owner/groups/g/season", method: "DELETE", body: { organizationId: "o", locationId: "l", expectedRevision: 4 } }]));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El curso de Delfines"));
  });

  it("only looks when the plan of the club is read-only, and prepares the next one when it is over", () => {
    policy.value = { status: "ready", readOnly: true };
    const { unmount } = render(<GroupSeason {...props()} />);
    for (const name of ["Cambiar los datos", "Ya sale", "Todavía no"]) expect(screen.queryAllByRole("button", { name })).toHaveLength(0);
    unmount();
    policy.value = { status: "ready", readOnly: false };
    render(<GroupSeason {...props({ today: "2027-09-06" })} />);
    expect(screen.getByText(/Terminó el 25 de junio/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Preparar la siguiente" })).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: "Ya sale" })).toHaveLength(0);
  });

  it("asks for a new one when the old one cannot be read", () => {
    render(<GroupSeason {...props({ saved: { answers: null, revision: 2 } })} />);
    expect(screen.getByText(/ya no se puede leer/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Preparar la temporada" })).toBeTruthy();
  });
});

describe("the macrocycle of a group that competes", () => {
  const macro = (change: Partial<GroupSeasonProps> = {}) => props({ saved: { answers: competing, revision: 4 }, sessions: [{ id: "s1", date: "2027-01-21" }], ...change });
  const markOf = (name: string) => screen.getByRole("combobox", { name: `Dominio de ${name}, de 0 a 4` }) as HTMLSelectElement;

  it("says first whether the requirements arrive, and opens on this week with its sessions", () => {
    render(<GroupSeason {...macro()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Base 4, con sus 13 requisitos a tiempo");
    expect(screen.getByText(/Programa técnico de artística femenina de la RFEG 2027, página 8/)).toBeTruthy();
    expect(screen.getByText("8,50")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Microciclo 20. Del 18 al 24 de enero" })).toBeTruthy();
    const sessions = within(screen.getByRole("list", { name: "Sesiones" }));
    expect(sessions.getAllByRole("heading", { level: 4 }).map(({ textContent }) => textContent)).toEqual(["lunes 18", "martes 19", "jueves 21", "viernes 22"]);
    // Only the class that is in the timetable has a plan to open.
    expect(sessions.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/owner/attendance/plan?organizationId=o&locationId=l&sessionId=s1"]);
    expect(document.body.textContent).not.toMatch(/undefined|NaN|\[object/);
  });

  it("opens on the week of the next class, also on a Sunday and in the holidays", () => {
    for (const [today, week] of [["2027-01-24", 21], ["2026-12-28", 18], ["2026-09-01", 1], ["2027-09-01", 45]] as const) {
      const { unmount } = render(<GroupSeason {...macro({ today })} />);
      expect(screen.getByRole("button", { name: new RegExp(`^Microciclo ${week}\\.`) }).getAttribute("aria-pressed"), today).toBe("true");
      unmount();
    }
  });

  it("goes from week to week with the arrows of the keyboard, over the holidays", async () => {
    render(<GroupSeason {...macro({ today: "2026-12-15" })} />);
    const week = (n: number) => screen.getByRole("button", { name: new RegExp(`^Microciclo ${n}\\.`) });
    expect(week(15).getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(week(15), { key: "ArrowRight" });
    await waitFor(() => expect(document.activeElement).toBe(week(16)));
    expect(week(17).hasAttribute("disabled")).toBe(true);
    fireEvent.keyDown(week(16), { key: "ArrowRight" });
    await waitFor(() => expect(document.activeElement).toBe(week(18)));
    fireEvent.click(screen.getByRole("button", { name: "Microciclo anterior" }));
    expect(week(16).getAttribute("aria-pressed")).toBe("true");
  });

  it("is made again from what she marks, says what is lost and keeps it with its day", async () => {
    render(<GroupSeason {...macro()} />);
    expect(markOf("Flic-flac atrás desde una pierna").value).toBe("0");
    fireEvent.change(markOf("Rol adelante con agarre de manos, a posición de espaldas"), { target: { value: "1" } });
    expect(screen.getByRole("status").textContent).toMatch(/^Rol adelante con agarre de manos, a posición de espaldas: 1 sobre 4\. El plan sigue desde ahí\./);
    expect(screen.getAllByText("marcado 20 ene")).toHaveLength(1);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]).toMatchObject({ method: "PUT", body: { expectedRevision: 4, answers: { controls: [{ on: TODAY, marks: { "bb-rol": 1 } }], past: [] } } });
  });

  it("chooses another element of the Code where the programme leaves it open", async () => {
    render(<GroupSeason {...macro({ saved: { answers: { ...competing, who: "base6" }, revision: 4 } })} />);
    const pick = screen.getByRole("combobox", { name: "Elemento para Giro del grupo 3" }) as HTMLSelectElement;
    expect(pick.value).toBe("3.101");
    fireEvent.change(pick, { target: { value: "3.201" } });
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body.answers).toMatchObject({ picks: { "bb-giro-g3": "3.201" }, past: [{ until: "2027-01-18", was: { picks: {} } }] });
  });

  it("asks for the level and the day, and does not invent a programme for another country", async () => {
    const { unmount } = render(<GroupSeason {...props({ saved: null })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    fireEvent.click(form.getByRole("button", { name: "Base 2" }));
    expect(form.queryByText("¿Qué les sale ya?")).toBeNull();
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    expect(form.getByRole("alert").textContent).toBe("Di qué día compiten: el plan se cuenta hacia atrás desde ahí.");
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-06-21" } });
    // There is time after the day, without touching the end of the season.
    expect((form.getByLabelText("Terminan") as HTMLInputElement).value).toBe("2027-07-16");
    fireEvent.click(form.getByRole("button", { name: "Añadir competición" }));
    fireEvent.change(form.getByLabelText("Día"), { target: { value: "2027-05-08" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body).toMatchObject({ expectedRevision: null, answers: { who: "base2", main: "2027-06-21", meets: [{ name: "Autonómico", date: "2027-05-08" }], past: [] } });
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Plan gráfico" })).toBeTruthy());
    unmount();
    render(<GroupSeason {...props({ saved: null, country: "MX" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    expect(screen.getByRole("group", { name: "Compiten en femenil, por niveles" })).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Compiten en femenil, por niveles" })).getByRole("button", { name: "Nivel 6" }));
    expect(screen.getByText("Desde 8 años. Para subir: 32,00 en la suma, con 7,60 como mínimo en cada aparato.")).toBeTruthy();
    expect(screen.getByText(/En México los niveles son de USA Gymnastics, que no deja copiar ni resumir/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Base 2" })).toBeNull();
  });

  it("brings the holidays of the months that are added, and not the ones that she took out", () => {
    render(<GroupSeason {...props({ saved: null })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog"));
    const off = () => form.getAllByLabelText("Qué es").map((one) => (one as HTMLInputElement).value);
    expect(off()).toEqual(["Semana Santa"]);
    fireEvent.change(form.getByLabelText("Empiezan"), { target: { value: "2026-09-07" } });
    expect(off()).toEqual(["Fiesta del 12 de octubre", "Puente de diciembre", "Navidad", "Semana Santa"]);
    fireEvent.click(form.getByRole("button", { name: "Quitar Puente de diciembre" }));
    // A date that is being written, letter by letter, changes nothing.
    fireEvent.change(form.getByLabelText("Empiezan"), { target: { value: "" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    expect(form.getByRole("alert").textContent).toBe("Falta una fecha, o no está entera.");
    for (const value of ["0002-09-14", "2026-09-14"]) fireEvent.change(form.getByLabelText("Empiezan"), { target: { value } });
    expect(off()).toEqual(["Fiesta del 12 de octubre", "Navidad", "Semana Santa"]);
  });

  it("keeps what is behind when the data changes", async () => {
    render(<GroupSeason {...macro()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    expect(form.getByText(/Lo que ya ha pasado se queda como estaba/)).toBeTruthy();
    fireEvent.click(form.getByRole("button", { name: "viernes" }));
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body.answers).toMatchObject({ days: [1, 2, 4], past: [{ until: "2027-01-18", was: { days: [1, 2, 4, 5] } }] });
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Sesiones" })).getAllByRole("heading", { level: 4 })).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: /^Microciclo 10\./ }));
    expect(within(screen.getByRole("list", { name: "Sesiones" })).getAllByRole("heading", { level: 4 })).toHaveLength(4);
  });

  it("a day or a name written by hand is no longer the event between clubs that it was; the rest are", async () => {
    const [A, B, C] = ["a", "b", "c"].map((one) => `${one}0000000-0000-4000-8000-000000000001`);
    const linked = { ...competing, mainEvent: A, meets: [{ date: "2027-02-20", name: "Trofeo Marea", event: B }, { date: "2027-05-08", name: "Autonómico", event: C }] };
    render(<GroupSeason {...macro({ saved: { answers: linked, revision: 4 } })} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog"));
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-06-26" } });
    fireEvent.change(form.getAllByLabelText("Día")[0]!, { target: { value: "2027-02-27" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    const { answers } = calls()[0]!.body as { answers: Record<string, unknown> };
    expect(answers).toMatchObject({ main: "2027-06-26" });
    expect(answers).not.toHaveProperty("mainEvent");
    expect(answers.meets).toEqual([{ date: "2027-02-27", name: "Trofeo Marea" }, { date: "2027-05-08", name: "Autonómico", event: C }]);
  });

  it("only looks when the plan of the club is read-only, and goes on to the next one with its marks", () => {
    policy.value = { status: "ready", readOnly: true };
    const { unmount } = render(<GroupSeason {...macro()} />);
    expect(screen.queryByRole("button", { name: "Cambiar los datos" })).toBeNull();
    expect(screen.getAllByRole("combobox").every((one) => one.hasAttribute("disabled"))).toBe(true);
    unmount();
    policy.value = { status: "ready", readOnly: false };
    const today = "2027-09-06";
    render(<GroupSeason {...macro({ today, start: firstAnswers({ today, country: "ES", days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 11, before: competing }) })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Base 4: compitieron el 21 de junio");
    expect(screen.getAllByRole("combobox").every((one) => one.hasAttribute("disabled"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la siguiente" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Base 4" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the routines of a group that competes", () => {
  const routines = (change: Partial<GroupSeasonProps> = {}, more: Partial<MacroAnswers> = {}) =>
    render(<GroupSeason {...props({ saved: { answers: { ...competing, ...more }, revision: 4 }, showing: "routines", today: "2027-05-20", ...change })} />);
  const panel = () => within(screen.getByRole("tabpanel"));
  const tab = (name: RegExp) => fireEvent.click(screen.getByRole("tab", { name }));
  const sheet = () => within(screen.getByRole("list", { name: "La hoja del ejercicio" }));

  it("are the other page of the season, with the D of each apparatus and their sum", () => {
    const { unmount } = render(<GroupSeason {...props({ saved: { answers: competing, revision: 4 } })} />);
    expect(screen.getByRole("link", { name: "Los ejercicios" }).getAttribute("href")).toBe("/season?ver=ejercicios");
    unmount();
    routines({}, { who: "base6" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Base 6: 11,00 de nota D");
    expect(screen.getAllByRole("tab").map(({ textContent }) => textContent)).toEqual(["Salto2,00", "Paralelas2,60", "Barra3,40", "Suelo3,00"]);
    expect(screen.getByRole("link", { name: "La temporada" }).getAttribute("href")).toBe("/season");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Barra/ }), { key: "ArrowRight" });
    expect([document.activeElement?.textContent, screen.getByRole("tabpanel").getAttribute("aria-labelledby")]).toEqual(["Suelo3,00", "routine-tab-FX"]);
    expect(panel().getByText(/Solo una línea acrobática con mortal.*nota D 2,90/)).toBeTruthy();
  });

  it("change by one line, are judged at once, and are kept with the season", async () => {
    routines({}, { who: "base6" });
    const first = panel().getAllByRole("button", { name: "Probar" })[0]!;
    fireEvent.click(first);
    expect(screen.getByRole("tab", { name: /Barra/ }).textContent).toBe("Barra3,50");
    await waitFor(() => expect(calls()).toHaveLength(1));
    const { answers: sent } = calls()[0]!.body;
    expect([sent.routines.who, Object.keys(sent.routines.free), sent.controls, sent.past]).toEqual(["base6", ["BB"], [], []]);
    fireEvent.click(panel().getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect([calls()[1]!.body.answers.routines, screen.getByRole("tab", { name: /Barra/ }).textContent]).toEqual([undefined, "Barra3,40"]);
  });

  it("put, move, join and take out lines, and say what no longer follows", async () => {
    routines({}, { who: "base6" });
    fireEvent.click(sheet().getByRole("button", { name: "Subir la línea 9, Salida: mortal atrás" }));
    expect(panel().getByText("La salida está en la línea 8: tiene que ser la última.")).toBeTruthy();
    // The button goes away with what it undoes: the focus stays next to it.
    panel().getByRole("button", { name: "Volver al propuesto" }).focus();
    fireEvent.click(panel().getByRole("button", { name: "Volver al propuesto" }));
    expect(document.activeElement).toBe(panel().getByRole("button", { name: "Deshacer" }));
    fireEvent.click(sheet().getAllByRole("button", { name: "Seguida con la siguiente" })[1]!);
    expect(panel().getByText(/Falta: −0,50 de la D/)).toBeTruthy();
    fireEvent.click(panel().getByRole("button", { name: "Deshacer" }));
    fireEvent.change(panel().getByLabelText("Añadir un elemento"), { target: { value: "2.305" } });
    expect(sheet().getAllByRole("listitem")).toHaveLength(10);
    fireEvent.click(sheet().getByRole("button", { name: "Quitar la línea 9, Zancada con cambio" }));
    expect(sheet().getAllByRole("listitem")).toHaveLength(9);
    tab(/Paralelas/);
    fireEvent.change(sheet().getByLabelText("Elemento de la línea 5"), { target: { value: "5.202" } });
    expect(panel().getByText("Línea 5: sigue en la inferior: falta el cambio de banda.")).toBeTruthy();
    expect(panel().getByText("Primero arregla el orden de la hoja.")).toBeTruthy();
    await waitFor(() => expect(calls().at(-1)!.body.answers.routines.free.UB).toContain("5.202"));
  });

  it("share the mark of each element with the season, and say what to do the day it is not ready", async () => {
    routines({}, { who: "base6" });
    // The turn is worked in the season; the wolf jump only here.
    fireEvent.change(sheet().getByLabelText("Dominio de Giro completo"), { target: { value: "2" } });
    expect(document.activeElement).toBe(sheet().getByLabelText("Dominio de Giro completo"));
    fireEvent.change(sheet().getByLabelText("Dominio de Salto lobo"), { target: { value: "1" } });
    const advice = () => within(screen.getByRole("list", { name: "Qué hacer con lo que no está listo" })).getAllByRole("listitem").map(({ textContent }) => textContent);
    expect(advice()).toEqual(expect.arrayContaining(["Salto lobo: deja su sitio a salto gato, A.", "Giro completo: que lo intente. Si no sale, no suma; si lo omite, −1,00 más."]));
    // A salto that she does not do alone is never something to try.
    expect(advice().find((text) => text?.startsWith("Salida"))).toBe("Salida: mortal atrás: fuera mientras no lo haga sola.");
    fireEvent.click(panel().getByRole("button", { name: /Con lo que domina/ }));
    expect(sheet().queryAllByRole("combobox")).toHaveLength(0);
    expect(sheet().getByText(/^cambia hoy/)).toBeTruthy();
    await waitFor(() => expect(calls().at(-1)!.body.answers.routines).toBeTruthy());
    const { controls, routines: kept } = calls().at(-1)!.body.answers;
    expect([controls, kept.free.BB]).toEqual([[{ on: "2027-05-20", marks: { "bb-giro-g3": 2 } }], expect.stringContaining("2.112=1")]);
  });

  it("of Base 1 to 5 have the content of the programme: she says the order and what its page leaves open", async () => {
    routines();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Base 4: 8,\d0 de nota D$/);
    const codes = () => sheet().getAllByText(/^(Entrada|R\d|Salida)$/).map(({ textContent }) => textContent);
    fireEvent.click(sheet().getByRole("button", { name: "Subir R3" }));
    expect(codes()).toEqual(["Entrada", "R1", "R3", "R2", "R4", "Salida"]);
    fireEvent.change(sheet().getByLabelText("R1, elemento 2"), { target: { value: "2.110" } });
    expect(sheet().getByText("Los elementos de la serie tienen que ser diferentes: sin requisito.")).toBeTruthy();
    fireEvent.click(panel().getByRole("button", { name: "Deshacer" }));
    fireEvent.click(panel().getByRole("button", { name: "Probar" }));
    expect(screen.getByRole("tab", { name: /Barra/ }).textContent).toBe("Barra2,30");
    tab(/Suelo/);
    fireEvent.change(sheet().getByLabelText("Dominio de Flic-flac atrás desde una pierna"), { target: { value: "2" } });
    expect(screen.getByRole("list", { name: "Qué hacer con lo que no está listo" }).textContent).toContain("R4: fuera mientras no lo haga sola");
    await waitFor(() => expect(calls().at(-1)!.body.answers.routines.given).toEqual({ BB: { order: [0, 1, 3, 2, 4, 5], picks: { "R2.0.0": "bb-vert2s" } } }));
  });

  it("say before changing the level that hers start again, and go on when only the days change", async () => {
    const own = { who: "base6" as const, free: { BB: "1.201 2.101+2.202 6.104" } };
    routines({ showing: "year" }, { who: "base6", routines: own });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Delfines" }));
    const warning = "Los ejercicios que has cambiado son de Base 6. Con otro nivel empiezan de nuevo.";
    expect(form.queryByText(warning)).toBeNull();
    fireEvent.click(form.getByRole("button", { name: "Base 7" }));
    expect(form.getByText(warning)).toBeTruthy();
    fireEvent.click(form.getByRole("button", { name: "Base 6" }));
    expect(form.queryByText(warning)).toBeNull();
    fireEvent.click(form.getByRole("button", { name: "viernes" }));
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body.answers.routines).toEqual(own);
  });

  it("take the focus along with the line that moves, and leave it on something that can be pressed", () => {
    routines({}, { who: "base6" });
    const press = (name: string) => {
      const button = sheet().getByRole("button", { name });
      button.focus();
      fireEvent.click(button);
      return document.activeElement?.getAttribute("aria-label");
    };
    expect(press("Subir la línea 3, Salto split a dos pies")).toBe("Subir la línea 2, Salto split a dos pies");
    // Already the first one: the button that is left goes back down.
    expect(press("Subir la línea 2, Salto split a dos pies")).toBe("Bajar la línea 1, Salto split a dos pies");
    cleanup();
    routines();
    expect(press("Subir R2")).toBe("Bajar R2");
  });

  it("stay on their feet the day that nothing is ready, and count the same above and below", () => {
    const { unmount } = routines({}, { who: "base6", routines: { who: "base6", free: { BB: "6.104=0" } } });
    fireEvent.click(panel().getByRole("button", { name: /Con lo que domina/ }));
    expect(sheet().queryAllByRole("listitem")).toHaveLength(0);
    expect(panel().getByText("Sin salida: −0,50 y cuentan 7 elementos.")).toBeTruthy();
    unmount();
    // What she only tries is on the sheet and does not count: in the D, nor in what is checked.
    routines({}, { who: "base7" });
    tab(/Suelo/);
    fireEvent.change(sheet().getAllByLabelText(/^Dominio de/)[1]!, { target: { value: "2" } });
    fireEvent.click(panel().getByRole("button", { name: /Con lo que domina/ }));
    expect(sheet().getByText(/que lo intente; si no sale, no suma/)).toBeTruthy();
    const all = screen.getByRole("tabpanel").textContent!;
    const [, acro, dance] = /Cuentan (\d) de acrobacia y (\d) de danza/.exec(all)!;
    expect(Number(acro) + Number(dance)).toBe(Number(/Valor de (\d) elementos/.exec(all)![1]));
  });

  it("do not undo over somebody else, nor what was not saved", async () => {
    routines({}, { who: "base6" });
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ detail: "Alguien ha cambiado la temporada." }, { status: 409 }));
    fireEvent.click(panel().getAllByRole("button", { name: "Probar" })[0]!);
    const undo = () => panel().getByRole("button", { name: "Deshacer" }) as HTMLButtonElement;
    expect(undo().disabled).toBe(false);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Alguien ha cambiado la temporada."));
    expect([undo().disabled, screen.getByRole("tab", { name: /Barra/ }).textContent]).toEqual([true, "Barra3,40"]);
  });

  it("know what she already does when it is repeated, and do not grow past what is kept", () => {
    routines({}, { who: "base6", routines: { who: "base6", free: { BB: "1.201 2.101+2.202+2.112=4 4.107 3.101 4.109 5.208+6.104" } } });
    fireEvent.change(panel().getByLabelText("Añadir un elemento"), { target: { value: "2.112" } });
    expect(sheet().getAllByLabelText("Dominio de Salto lobo").map((one) => (one as HTMLSelectElement).value)).toEqual(["4", "4"]);
    cleanup();
    const full = ["1.201", ...Array.from({ length: 22 }, () => "4.107"), "6.104"].join(" ");
    routines({}, { who: "base6", routines: { who: "base6", free: { BB: full } } });
    expect(sheet().getAllByRole("listitem")).toHaveLength(24);
    expect((panel().getByLabelText("Añadir un elemento") as HTMLSelectElement).disabled).toBe(true);
    for (const text of screen.getByRole("tabpanel").querySelectorAll("li p")) expect(text.textContent).not.toMatch(/^(Añade|Repite)/);
  });

  it("say that hers start again also when the next season is of another level", () => {
    const today = "2027-09-06";
    const before = { ...competing, who: "base6" as const, routines: { who: "base6", free: { BB: "1.201 6.104" } } };
    render(<GroupSeason {...props({ today, saved: { answers: before, revision: 4 }, start: firstAnswers({ today, country: "ES", days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 11, before }) })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la siguiente" }));
    const form = within(screen.getByRole("dialog"));
    expect(form.queryByText(/empiezan de nuevo/)).toBeNull();
    fireEvent.click(form.getByRole("button", { name: "Base 7" }));
    expect(form.getByText(/son de Base 6. Con otro nivel empiezan de nuevo/)).toBeTruthy();
  });

  it("choose the vault that the season trains, and never offer another entry as the next one", async () => {
    routines({}, { who: "base6" });
    tab(/Salto/);
    expect(panel().getByText(/con la misma entrada/).parentElement?.textContent).toContain("Medio con medio giro");
    fireEvent.click(panel().getByRole("radio", { name: /Yamashita con medio giro/ }));
    await waitFor(() => expect(calls().at(-1)!.body.answers.picks).toEqual({ "vt-g1": "1.11" }));
    expect(screen.getByRole("tab", { name: /Salto/ }).textContent).toBe("Salto2,40");
    // With the name that she has just pressed.
    expect(screen.getByRole("status").textContent).toMatch(/^Yamashita con medio giro, en su sitio\./);
  });

  it("only look when the plan of the club is read-only, or the season is over", () => {
    policy.value = { status: "ready", readOnly: true };
    const { unmount } = routines({}, { who: "base6" });
    expect([panel().queryAllByRole("button", { name: /Probar|Deshacer|Subir|Quitar/ }), sheet().getAllByRole("combobox").every((one) => (one as HTMLSelectElement).disabled)]).toEqual([[], true]);
    unmount();
    policy.value = { status: "ready", readOnly: false };
    routines({ today: "2027-08-30" }, { who: "base6" });
    expect(panel().queryAllByRole("button", { name: /Probar|Deshacer/ })).toEqual([]);
    cleanup();
    // Who does not compete has no routines: it is the season.
    render(<GroupSeason {...props({ showing: "routines" })} />);
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("what the season gives to the class of a day", () => {
  const season = buildSeason(answers);
  const dateOf = (find: (one: (typeof season.weeks)[number]["classes"][number], week: (typeof season.weeks)[number]) => unknown) =>
    season.weeks.flatMap((week) => week.classes.map((one) => ({ one, week }))).find(({ one, week }) => find(one, week))!.one.date;
  const day = (date: string) => classDay(answers, date, 60) as PlayDay | null;

  it("opens the builder with what is for that day chosen", () => {
    const { builder, minutes } = day(dateOf(({ goals }, { load }) => load === 3 && goals.length > 1))!;
    const onUse = vi.fn();
    render(<ClassBuilder look={look} minutes={minutes} girls={10} season={builder!} replaces={false} onUse={onUse} onClose={vi.fn()} />);
    expect(screen.getByText(/^En la temporada toca: .+\. Cámbialo si hoy no va\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ponerlo en el plan" }));
    expect((onUse.mock.calls[0]![0] as { blocks: Array<{ kind: string }> }).blocks.at(-1)!.kind).toBe("cooldown");
  });

  it("makes the class of an easy week shorter, and says why", () => {
    const easy = day(dateOf(({ goals }, { load, first, back }) => load === 1 && goals.length && !first && !back))!;
    expect(easy.minutes).toBe(40);
    expect(easy.builder!.said).toMatch(/Son 40 de los 60 minutos/);
  });

  it("has nothing to choose when they show it, or it is not a day of theirs", () => {
    expect(day("2027-01-19")).toBeNull();
    expect(day(dateOf(({ show }) => show))!.builder).toBeNull();
  });

  describe("of who competes", () => {
    const view: ClassPlanProps["view"] = {
      session: { id: "s1", classTemplateId: "c1", startsAt: "2027-01-14T16:00:00Z", started: false, cancelled: false, canMarkBlocks: false },
      plan: null, template: { exists: false, revision: null }, canManageTemplate: false, objectiveOptions: [], libraryAvailable: false,
    };
    const show = (minutes: number) =>
      render(
        <ClassPlan
          organizationId="o" locationId="l" name="Delfines" look={look} when="Jueves" view={view} disciplines={["gaf"]} library={[]} animations={false} builder={{ minutes, girls: 6 }}
          season={{ groupName: "Delfines", href: "/t", ready: true, day: classDay(competing, "2027-01-14", minutes) }} mine={[]} copied={null} here="/x" back="/y"
        />
      );

    it("puts the session of the macrocycle in the form, and nothing is kept until she saves it", async () => {
      show(150);
      expect(screen.getByText("Microciclo 19, ordinario.")).toBeTruthy();
      expect(screen.queryByText(/esta clase no dura lo mismo/)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Usar la sesión del macrociclo" }));
      expect(screen.getByText(/Es la sesión del macrociclo/)).toBeTruthy();
      // It is made already: there is nothing to prepare over it.
      expect(screen.queryByRole("button", { name: "Prepárame la clase" })).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
      await waitFor(() => expect(calls()).toHaveLength(1));
      const { body, url } = calls()[0]!;
      expect(url).toBe("/api/v1/owner/sessions/s1/plan");
      expect(body).toMatchObject({ source: "manual", expectedRevision: null, focus: "Macrociclo. Microciclo 19, ordinario. Preparatorio general" });
      expect(body.blocks.map(({ kind }: { kind: string }) => kind)).toEqual(["warmup", "technique", "technique", "choreography", "conditioning", "conditioning", "flexibility"]);
      expect(body.blocks[1]).toMatchObject({ apparatus: "uneven_bars", discipline: "gaf", durationMinutes: 25, content: expect.stringContaining("B5: Kippe, 2 × 3") });
      expect(body.blocks[4].content).toMatch(/^General\n· .+, \d × \d+/);
      expect(body.blocks[5].content).toMatch(/^Especial\n· .+, \d × \d+/);
    });

    it("goes back to the class without it, and says when the class does not last the same", () => {
      show(90);
      expect(screen.getByText(/La sesión es de 150 minutos y esta clase no dura lo mismo/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Usar la sesión del macrociclo" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(screen.getByRole("button", { name: "Usar la sesión del macrociclo" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Escribirlo de cero" }));
      expect(screen.queryByText(/Es la sesión del macrociclo/)).toBeNull();
    });
  });
});
