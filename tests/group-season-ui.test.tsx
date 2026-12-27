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
  off: OFF, days: [1, 2, 4, 5], minutes: 150, girls: 6, youngest: 10, picks: {}, controls: [], past: [],
};
const start = firstAnswers({ today: TODAY, country: "ES", days: [1, 3, 5], minutes: 60, girls: 10, youngest: 7 });
const props = (change: Partial<GroupSeasonProps> = {}): GroupSeasonProps => ({
  organizationId: "o", locationId: "l", group: { id: "g", name: "Delfines" }, look, today: TODAY,
  saved: { answers, revision: 4 }, start, country: "ES", sessions: [{ id: "s1", date: "2027-01-22" }], back: { href: "/owner/club", label: "Volver a Club" }, ...change,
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
    expect(screen.getByText(/Los niveles de México son de USA Gymnastics/)).toBeTruthy();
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
      expect(body.blocks.map(({ kind }: { kind: string }) => kind)).toEqual(["warmup", "technique", "technique", "choreography", "conditioning", "cooldown"]);
      expect(body.blocks[1]).toMatchObject({ apparatus: "uneven_bars", discipline: "gaf", durationMinutes: 25, content: expect.stringContaining("B5: Kippe, 2 × 3") });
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
