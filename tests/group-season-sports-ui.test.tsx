// @vitest-environment jsdom
import { startingAsks } from "@/modules/group-season/domain/macro/own";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/owner-dashboard/owner-plan-usage-store", () => ({ useOwnerPlanPolicy: () => ({ status: "ready", readOnly: false }) }));

import { GroupSeason, type GroupSeasonProps } from "@/components/club/season/GroupSeason";
import { resolveLeotards } from "@/lib/club-ui/design";
import { firstAnswers, seasonAnswersSchema } from "@/modules/group-season/domain/answers";
import type { Sport } from "@/modules/group-season/domain/macro/programme";

const TODAY = "2027-01-20";
/** Looking for buttons by their name in a whole form takes a while when the machine is busy. */
const SLOW = 20_000;
const known = { today: TODAY, country: "ES", days: [1, 2, 4, 5], minutes: 120, girls: 8, youngest: 10 };
const compete = (who: string, change: object = {}) =>
  seasonAnswersSchema.parse({
    who, programme: "rfeg-2027", from: "2026-09-14", to: "2027-07-31", main: "2027-07-15", name: "Nacional Base", meets: [], off: [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }],
    days: [1, 2, 4, 5], minutes: 120, girls: 8, youngest: 10, picks: {}, controls: [], past: [], ...change,
  });
const props = (sports: readonly Sport[], change: Partial<GroupSeasonProps> = {}): GroupSeasonProps => ({
  organizationId: "o", locationId: "l", group: { id: "g", name: "Tarde" }, look: resolveLeotards([{ id: "g" }]).get("g")!, today: TODAY, saved: null, start: firstAnswers({ ...known, sports }),
  country: "ES", sports, sessions: [], back: { href: "/owner/club", label: "Volver a Club" }, pages: { year: "/season", routines: "/season?ver=ejercicios" }, ...change,
});
const calls = () => vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(String(init!.body)));
const openForm = () => {
  fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
  return within(screen.getByRole("dialog", { name: "La temporada de Tarde" }));
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, data: { revision: 5 } })));
  vi.stubGlobal("scrollTo", vi.fn());
  HTMLDialogElement.prototype.showModal = function open() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("each group sees what its sport can prepare", () => {
  it("offers men's and women's to an artistic group that has not said which", () => {
    render(<GroupSeason {...props(["gaf", "gam"])} />);
    const form = openForm();
    expect(form.getByRole("button", { name: /^Iniciación/ }).getAttribute("aria-pressed")).toBe("true");
    expect(within(form.getByRole("group", { name: "Compiten en femenina, nivel Base de la RFEG" })).getAllByRole("button")).toHaveLength(10);
    const men = within(form.getByRole("group", { name: "Compiten en masculina, nivel Base de la RFEG" }));
    expect(men.getAllByRole("button")).toHaveLength(5);
    fireEvent.click(men.getByRole("button", { name: "Base 2 masculina" }));
    expect(form.getByRole("group", { name: /^Años del más pequeño/ })).toBeTruthy();
    expect(form.getByText(/El Nacional Base masculino de 2027 es del 15 al 19 de julio/)).toBeTruthy();
    expect(form.queryByText("¿Qué ejercicios preparan?")).toBeNull();
  });

  it("starts a men's group in the level of its age, with nothing of who does not compete", () => {
    render(<GroupSeason {...props(["gam"])} />);
    const form = openForm();
    expect(form.getByRole("button", { name: "Base 2 masculina" }).getAttribute("aria-pressed")).toBe("true");
    expect(form.queryByRole("button", { name: /^Peques/ })).toBeNull();
    expect(form.queryByRole("group", { name: /femenina/ })).toBeNull();
  });

  it("asks rhythmic which category and which routines", () => {
    render(<GroupSeason {...props(["gr"])} />);
    const form = openForm();
    expect(form.getByRole("button", { name: "Alevín Base" }).getAttribute("aria-pressed")).toBe("true");
    const routines = () => within(form.getByRole("group", { name: "¿Qué ejercicios preparan?" })).getAllByRole("button").filter((one) => one.getAttribute("aria-pressed") === "true").map(({ textContent }) => textContent);
    expect(routines()).toEqual(["Aro"]);
    expect(form.getByText(/Aro en el Nacional Base y mazas en la Copa Base\. Dura de 1:10 a 1:20/)).toBeTruthy();
    // Four at most, which are the ones of the all-around, and never none.
    fireEvent.click(form.getByRole("button", { name: "Aro" }));
    expect(routines()).toEqual(["Aro"]);
    fireEvent.click(form.getByRole("button", { name: "Mazas" }));
    fireEvent.click(form.getByRole("button", { name: "Pelota" }));
    fireEvent.click(form.getByRole("button", { name: "Cuerda" }));
    expect(routines()).toEqual(["Cuerda", "Aro", "Pelota", "Mazas"]);
    expect(form.getByRole("button", { name: "Cinta" }).hasAttribute("disabled")).toBe(true);
  }, SLOW);

  it("keeps the routines she chose, and another category does not take them", async () => {
    render(<GroupSeason {...props(["gr"])} />);
    const form = openForm();
    fireEvent.click(form.getByRole("button", { name: "Mazas" }));
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-04-13" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ who: "gri3", exercises: ["aro", "mazas"], main: "2027-04-13" });
    // Another category has its own: hers do not go with it.
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Plan gráfico" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const again = within(screen.getByRole("dialog"));
    fireEvent.click(again.getByRole("button", { name: "Infantil Base, conjunto" }));
    const five = within(again.getByRole("group", { name: "¿Con qué compiten?" }));
    expect(five.getByRole("button", { name: "Cuerda" }).getAttribute("aria-pressed")).toBe("true");
    // Five with the same thing.
    fireEvent.click(five.getByRole("button", { name: "Pelota" }));
    expect(five.getAllByRole("button").filter((one) => one.getAttribute("aria-pressed") === "true")).toHaveLength(1);
  }, SLOW);

  it("has the classes of Mexico in Mexico, and only there", async () => {
    render(<GroupSeason {...props(["gr"], { country: "MX" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog"));
    expect(form.queryByRole("button", { name: "Alevín Base" })).toBeNull();
    fireEvent.click(form.getByRole("button", { name: "Clase IV" }));
    const routines = within(form.getByRole("group", { name: "¿Qué ejercicios preparan?" }));
    const on = () => routines.getAllByRole("button").filter((one) => one.getAttribute("aria-pressed") === "true").map((one) => one.textContent);
    expect(on()).toEqual(["Manos libres", "Cuerda"]);
    expect(form.getByText(/de 8 y 9 años en el grupo A, de 10 a 12 en el B/)).toBeTruthy();
    expect(form.getByText(/La final de la Olimpiada Nacional CONADE 2027 es entre abril y junio/)).toBeTruthy();
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-05-15" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ who: "mxi2", exercises: ["libres", "cuerda"], main: "2027-05-15" });
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Clase IV/));
    expect(screen.getByText(/Programa competitivo nacional de rítmica 2025–2028, de la Federación Mexicana, página 1/)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "En todas las clases" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Documentos oficiales de tu federación" }).getAttribute("href")).toMatch(/^\/owner\/documentos\?organizationId=/);
    expect(document.body.textContent).not.toMatch(/RFEG|undefined|NaN/);
  }, SLOW);

  it("lets the club write its level where the programme cannot be copied", async () => {
    render(<GroupSeason {...props(["gam"], { country: "MX" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog"));
    fireEvent.click(within(form.getByRole("group", { name: "Compiten en varonil, por niveles" })).getByRole("button", { name: "Nivel 4" }));
    expect(form.getByText("Desde 7 años.")).toBeTruthy();
    expect(form.getByText(/no tiene publicado su programa varonil/)).toBeTruthy();
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-05-15" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ who: "own-gam", own: { name: "Nivel 4", stage: 1, five: false } });
    await waitFor(() => expect(screen.getByText(/Con la lista de Zaltyko, sin cambiar todavía/)).toBeTruthy());
    // The apparatus, as its federation writes them: in the list and in every class.
    for (const name of ["Manos libres", "Caballo con arzones", "Anillos", "Salto de caballo", "Barras paralelas", "Barra fija"]) expect(screen.getByRole("heading", { level: 3, name })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Caballo con arcos|^Anillas$|^Suelo$/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/RFEG|undefined|NaN/);
  }, SLOW);
});

describe("the list of a level", () => {
  const own = { name: "Nivel 7", stage: 5, five: false };
  const hers = [...startingAsks("gaf", 5), "gaf:BB:3.201"];
  const levels = (form: ReturnType<typeof within>) => within(form.getByRole("group", { name: "Compiten en femenina, por niveles" }));

  it("is another one in another level, and hers again when she comes back", async () => {
    render(<GroupSeason {...props(["gaf"], { country: "US", saved: { answers: compete("own-gaf" as never, { own, asks: hers }), revision: 4 } })} />);
    expect(screen.getByText("Con la lista de vuestro club.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog"));
    expect(form.getByText(/La lista es la que este grupo ya tiene/)).toBeTruthy();
    fireEvent.click(levels(form).getByRole("button", { name: "Nivel 8" }));
    expect(form.getByText(/La lista de cada aparato ya viene puesta/)).toBeTruthy();
    fireEvent.click(form.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ own: { name: "Nivel 8", stage: 6 }, asks: startingAsks("gaf", 6) });
  }, SLOW);

  it("goes back to hers without saving", async () => {
    render(<GroupSeason {...props(["gaf"], { country: "US", saved: { answers: compete("own-gaf" as never, { own, asks: hers }), revision: 4 } })} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const form = within(screen.getByRole("dialog"));
    for (const name of ["Nivel 8", "Nivel 7"]) fireEvent.click(levels(form).getByRole("button", { name }));
    fireEvent.click(form.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ own, asks: hers });
  }, SLOW);

  it("is the one that another group of the club has already made", async () => {
    render(<GroupSeason {...props(["gaf"], { country: "US", written: [{ group: "Nivel 7 tarde", sport: "gaf", own, asks: hers }] })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog"));
    fireEvent.click(levels(form).getByRole("button", { name: "Nivel 7" }));
    expect(form.getByText(/La lista es la de Nivel 7 tarde, que ya tenéis hecha para este nivel/)).toBeTruthy();
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-05-15" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ who: "own-gaf", own, asks: hers });
  }, SLOW);

  it("comes too when she types the name of that level, and goes with it", async () => {
    const league = { name: "Liga X", stage: 2, five: false };
    render(<GroupSeason {...props(["gaf"], { country: "US", written: [{ group: "Las de la tarde", sport: "gaf", own: league, asks: hers }] })} />);
    fireEvent.click(screen.getByRole("button", { name: "Preparar la temporada" }));
    const form = within(screen.getByRole("dialog"));
    fireEvent.click(within(form.getByRole("group", { name: "Otro nivel" })).getByRole("button", { name: "En femenina" }));
    const type = (value: string) => fireEvent.change(form.getByLabelText("Cómo se llama"), { target: { value } });
    type("Liga X");
    expect(form.getByText(/La lista es la de Las de la tarde/)).toBeTruthy();
    type("Liga XY");
    expect(form.getByText(/La lista de cada aparato ya viene puesta/)).toBeTruthy();
    fireEvent.change(form.getByLabelText("Cuánto llevan compitiendo"), { target: { value: "6" } });
    fireEvent.change(form.getByLabelText("Día que compiten"), { target: { value: "2027-05-15" } });
    fireEvent.click(form.getByRole("button", { name: "Guardar y ver el año" }));
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(calls()[0].answers).toMatchObject({ own: { name: "Liga XY", stage: 6 }, asks: startingAsks("gaf", 6) });
  }, SLOW);
});

describe("the macrocycle of each sport", () => {
  it("of a women's level that the club writes: it has no competition routines, and their address opens the year", () => {
    const answers = compete("own-gaf" as never, { own: { name: "Nivel 7", stage: 5, five: false }, asks: startingAsks("gaf", 5) });
    render(<GroupSeason {...props(["gaf"], { country: "US", saved: { answers, revision: 4 }, showing: "routines" })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Nivel 7.*vuestra lista/);
    expect(screen.queryByRole("link", { name: "Los ejercicios" })).toBeNull();
    expect(screen.getByText("elementos, en los cuatro aparatos")).toBeTruthy();
    expect(screen.queryByText("Nota D que se prepara")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Lo que pide su nivel" })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/undefined|NaN|\[object|RFEG/);
  });

  it("of men's: six apparatus, no dance, and no competition routines", () => {
    render(<GroupSeason {...props(["gam"], { saved: { answers: compete("gam2"), revision: 4 }, showing: "routines" })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Base 2 masculina, con sus 21 requisitos a tiempo");
    expect(screen.getByText(/Programa técnico de artística masculina de la RFEG 2027, página 10/)).toBeTruthy();
    // Its address of the routines opens the year.
    expect(screen.queryByRole("link", { name: "Los ejercicios" })).toBeNull();
    for (const name of ["Suelo", "Caballo con arcos", "Anillas", "Salto", "Paralelas", "Barra fija"]) expect(screen.getByRole("heading", { level: 3, name })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "En los cinco niveles Base" })).toBeTruthy();
    expect(screen.queryByText(/Preparación artística/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/undefined|NaN|\[object/);
  });

  it("of rhythmic: the barre, the body, the apparatus and the routine", () => {
    const saved = { answers: compete("gri3", { main: "2027-04-13", to: "2027-05-08", exercises: ["aro"] }), revision: 4 };
    render(<GroupSeason {...props(["gr"], { saved })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Alevín Base, con sus \d+ requisitos a tiempo$/);
    expect(screen.getByText(/Exigencias técnicas de rítmica de la RFEG 2027, página 4/)).toBeTruthy();
    for (const name of ["Dificultades corporales", "Aparato: aro", "Ejercicio"]) expect(screen.getByRole("heading", { level: 3, name })).toBeTruthy();
    const [monday] = within(screen.getByRole("list", { name: "Sesiones" })).getAllByRole("listitem");
    const parts = [...monday!.querySelectorAll("ol > li")].map(({ textContent }) => textContent!);
    expect(parts[0]).toContain("Calentamiento");
    expect(parts[1]).toMatch(/^\d+′Barra corta y centro.*Barra corta: pliés, tendus y relevés8 de cada/);
    expect(parts.some((text) => text.includes("Ejercicio de aro"))).toBe(true);
    // She changes a jump for another one of the Code, of the value that her category admits.
    const pick = screen.getByRole("combobox", { name: "Elemento para Segundo salto" }) as HTMLSelectElement;
    expect([...pick.options].every(({ text }) => Number(text.split(", ").at(-1)!.replace(",", ".")) <= 0.6)).toBe(true);
    fireEvent.change(pick, { target: { value: "1.2702" } });
    expect(screen.getByRole("status").textContent).toMatch(/^Corza, en su sitio\./);
    expect(document.body.textContent).not.toMatch(/undefined|NaN|\[object/);
  });

  it("made in the middle of the year, says that what already comes out can be marked, and does not say the same twice", () => {
    const answers = compete("gri2", { from: TODAY, main: "2027-04-13", to: "2027-05-08", days: [2, 4], minutes: 60, youngest: 8, name: "Competición principal", exercises: ["libres"] });
    render(<GroupSeason {...props(["gr"], { saved: { answers, revision: 1 } })} />);
    expect(screen.getByText(/No llegan a 3 sobre 4: .* Si alguno ya les sale, márcalo más abajo/)).toBeTruthy();
    expect(screen.getAllByText("Competición principal", { selector: "dt" })).toHaveLength(1);
    expect(screen.getByText("martes")).toBeTruthy();
    // With free hands they handle rope and ball, and it is said that nobody judges it.
    expect(screen.getByRole("heading", { level: 3, name: "Aparato: cuerda y pelota" })).toBeTruthy();
    expect(screen.getByText(/No se juzga: se compite a manos libres/)).toBeTruthy();
  });

  it("says the physical preparation of the year, general and special, and how the FIG measures it", () => {
    render(<GroupSeason {...props(["gam"], { saved: { answers: compete("gam2"), revision: 4 } })} />);
    const section = within(screen.getByRole("heading", { level: 2, name: "Preparación física del año" }).closest("section")!);
    expect(section.getAllByRole("rowheader").map(({ textContent }) => textContent!.replace(/ semana.*/, ""))).toEqual(["Vuelta a entrenar", "Preparatorio general", "Preparatorio especial", "Competitivo", "Transición"]);
    expect(section.getAllByRole("img").map((one) => one.getAttribute("aria-label"))[1]).toBe("55 % general y 45 % especial");
    expect(section.getByText("Molinos seguidos")).toBeTruthy();
    expect(section.getByText(/se para y se consulta al médico/)).toBeTruthy();
    // And what is prepared besides it, in the period of that week.
    const period = within(screen.getByText("Qué se prepara en este período").closest("details")!);
    expect(period.getAllByRole("term").map(({ textContent }) => textContent)).toEqual(["Física", "Técnica", "Táctica", "Psicológica", "Teórica", "Prevención"]);
  });
});
