// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
const policy = vi.hoisted(() => ({ value: { status: "ready", readOnly: false } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/owner-dashboard/owner-plan-usage-store", () => ({ useOwnerPlanPolicy: () => policy.value }));

import { ClassBuilder } from "@/components/club/plan/ClassBuilder";
import { GroupSeason, type GroupSeasonProps } from "@/components/club/season/GroupSeason";
import { resolveLeotards } from "@/lib/club-ui/design";
import { firstAnswers, type SeasonAnswers } from "@/modules/group-season/domain/answers";
import { classDay } from "@/modules/group-season/domain/class-day";
import { USUAL_KNOWN } from "@/modules/group-season/domain/levels";
import { buildSeason } from "@/modules/group-season/domain/season";

const look = resolveLeotards([{ id: "g" }]).get("g")!;
const TODAY = "2027-01-20";
const answers: SeasonAnswers = {
  who: "base3", from: "2026-09-14", to: "2027-06-25", main: "2027-05-22", trials: [], off: [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }, { from: "2027-03-22", to: "2027-03-29", name: "Semana Santa" }],
  days: [1, 3, 5], minutes: 120, girls: 10, youngest: 9, known: [...USUAL_KNOWN.base3], wish: [], out: {}, more: {}, since: null, started: [],
};
const start = firstAnswers({ today: TODAY, country: "ES", days: [1, 3, 5], minutes: 120, girls: 10, youngest: 9 });
const props = (change: Partial<GroupSeasonProps> = {}): GroupSeasonProps => ({
  organizationId: "o", locationId: "l", group: { id: "g", name: "Base 3" }, look, today: TODAY,
  saved: { answers, revision: 4 }, start, sessions: [{ id: "s1", date: "2027-01-22" }], back: { href: "/owner/club", label: "Volver a Club" }, ...change,
});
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

describe("the season of a group", () => {
  it("answers first whether they arrive, and opens on the week of the next class", () => {
    render(<GroupSeason {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Hay tiempo de trabajarlo todo antes del 22 de mayo");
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
    const marks = () => screen.getAllByRole("group", { name: "Salida en rondada" })[0]!;
    fireEvent.click(within(marks()).getByRole("button", { name: "Todavía no" }));
    expect(within(marks()).getByRole("button", { name: "Todavía no" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toMatch(/^Salida en rondada sigue unas semanas más/);
    // Two more taps while the first one is on its way.
    fireEvent.click(within(marks()).getByRole("button", { name: "Ya sale" }));
    fireEvent.click(within(marks()).getByRole("button", { name: "Ya sale" }));
    expect(calls()).toHaveLength(1);
    free(answer(5));
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls()[0]).toMatchObject({ url: "/api/v1/owner/groups/g/season", method: "PUT", body: { expectedRevision: 4, answers: { more: { "bar-rondada": 1 } } } });
    expect(calls()[1]!.body).toMatchObject({ expectedRevision: 5, answers: { out: {}, more: {} } });
  });

  it("goes back to what is saved when it could not be kept, and says why", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ detail: "Alguien ha cambiado la temporada." }, { status: 409 }));
    render(<GroupSeason {...props()} />);
    const mark = () => within(screen.getAllByRole("group", { name: "Salida en rondada" })[0]!).getByRole("button", { name: "Ya sale" });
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
    const form = within(screen.getByRole("dialog", { name: "La temporada de Base 3" }));
    expect(form.getByText(/a día de hoy/)).toBeTruthy();
    expect(form.getByRole("button", { name: "Vertical en la barra" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(form.getByRole("button", { name: "viernes" }));
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body.answers).toMatchObject({ days: [1, 3], since: "2027-01-18", out: {}, more: {} });
    expect(calls()[0]!.body.answers.known).toContain("bar-vertical");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Temporada guardada.");
  });

  it("does not save an impossible season: it says what is wrong and stays open", () => {
    render(<GroupSeason {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Base 3" }));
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
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El curso de Base 3");
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog", { name: "La temporada de Base 3" }));
    expect(form.getByRole("group", { name: "Minutos: 120" })).toBeTruthy();
    fireEvent.click(form.getByRole("button", { name: /^Base 1/ }));
    expect(form.getByText(/Hemos marcado lo que suele traer/)).toBeTruthy();
    expect(form.getByRole("button", { name: "Pino a la pared" }).getAttribute("aria-pressed")).toBe("true");
    // Without the handstand against the wall there is no cartwheel either.
    fireEvent.click(form.getByRole("button", { name: "Pino a la pared" }));
    expect(form.getByRole("button", { name: "Rueda lateral" }).getAttribute("aria-pressed")).toBe("false");
    expect(form.getByRole("button", { name: "Voltereta adelante" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(form.getByLabelText("Compiten"), { target: { value: "2027-05-22" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0]!.body).toMatchObject({ expectedRevision: null, answers: { who: "base1", main: "2027-05-22", since: null } });
  });

  it("is removed only after asking", async () => {
    render(<GroupSeason {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    fireEvent.click(screen.getByRole("button", { name: "Quitar la temporada" }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Quitarla" }));
    await waitFor(() => expect(calls()).toEqual([{ url: "/api/v1/owner/groups/g/season", method: "DELETE", body: { organizationId: "o", locationId: "l", expectedRevision: 4 } }]));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El curso de Base 3"));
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

describe("what the season gives to the class of a day", () => {
  const season = buildSeason(answers);
  const dateOf = (find: (one: (typeof season.weeks)[number]["classes"][number], week: (typeof season.weeks)[number]) => unknown) =>
    season.weeks.flatMap((week) => week.classes.map((one) => ({ one, week }))).find(({ one, week }) => find(one, week))!.one.date;

  it("opens the builder with what is for that day chosen, and puts the routine in the plan", () => {
    const date = dateOf(({ routine, goals }, { stage }) => stage === "partes" && routine && goals.length);
    const day = classDay(answers, date, 120)!;
    const onUse = vi.fn();
    render(<ClassBuilder look={look} minutes={day.minutes} girls={10} season={day.builder!} replaces={false} onUse={onUse} onClose={vi.fn()} />);
    expect(screen.getByText(/^En la temporada toca: .+\. Cámbialo si hoy no va\./)).toBeTruthy();
    expect(screen.getByText("Y además, de la temporada")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ponerlo en el plan" }));
    const { blocks } = onUse.mock.calls[0]![0] as { blocks: Array<{ kind: string; content: string; apparatus: string | null; durationMinutes: number }> };
    const joined = blocks.filter(({ content }) => content.startsWith("Unir: "));
    expect(joined).toHaveLength(2);
    expect(joined.every(({ apparatus, durationMinutes, content }) => apparatus && durationMinutes >= 10 && content.length <= 300)).toBe(true);
    expect(blocks.at(-1)!.kind).toBe("cooldown");
  });

  it("makes the class of an easy week shorter, and says why", () => {
    const date = dateOf(({ goals }, { load, first, back }) => load === 1 && goals.length && !first && !back);
    const day = classDay(answers, date, 120)!;
    expect(day.minutes).toBe(80);
    expect(day.builder!.said).toMatch(/Son 80 de los 120 minutos/);
  });

  it("has nothing to choose when they show it, rest or it is not a day of theirs", () => {
    expect(classDay(answers, "2027-01-19", 120)).toBeNull();
    expect(classDay(answers, dateOf((_, { stage }) => stage === "descanso"), 120)).toBeNull();
    const whole = classDay(answers, dateOf(({ rehearsal }) => rehearsal), 120)!;
    expect(whole.builder).toBeNull();
    expect(whole.one.routine).toHaveLength(4);
  });
});
