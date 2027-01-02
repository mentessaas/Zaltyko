// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { TrialRulesForm } from "@/components/club/home/TrialRulesForm";
import { NO_RULES, SPORT_WORDS, type ClubRules, type ClubRulesView } from "@/modules/club-rules/domain/rules";

const view = (rules: Partial<ClubRules> = {}): ClubRulesView => ({
  seen: "s", rules: { ...NO_RULES, ...rules }, proposed: null, currency: "EUR", words: SPORT_WORDS,
  groups: [
    { id: "a", name: "Iniciación", known: "gaf", competes: false, ages: [5, 8] },
    { id: "b", name: "Conjunto", known: "gr", competes: true, ages: [9, 11] },
    { id: "c", name: "Nuevo", known: "gr", competes: false, ages: null },
    { id: "d", name: "Lunes", known: null, competes: false, ages: null },
  ],
});
let sent: Array<{ rules: ClubRules; seen: string }>;
beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (_: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return Response.json({ ok: true, data: { saved: true } }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const open = (one = view()) => { const saved = vi.fn(); render(<TrialRulesForm organizationId="org" view={one} onClose={() => {}} onSaved={saved} />); return saved; };
const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
const write = (label: string, value: string, at = 0) => fireEvent.change(screen.getAllByLabelText(label)[at]!, { target: { value } });

it("saves nothing when nothing is changed, and leaves the other rules as they were", async () => {
  const course = { start: 9, end: 6, ask: 4 };
  const saved = open(view({ course, off: ["amiga"] }));
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent).toEqual([{ organizationId: "org", seen: "s", rules: { course, off: ["amiga"], sports: {}, trials: {} } }]);
});
it("keeps only what is different, by group and for all", async () => {
  const saved = open();
  fireEvent.click(screen.getByLabelText("Conjunto"));
  write("Pruebas a la vez en Iniciación", "4");
  write("Lo que cuesta la prueba (EUR)", "7,50");
  fireEvent.click(screen.getByRole("button", { name: "24 horas" }));
  fireEvent.click(screen.getByLabelText("Confirmar sin preguntarme"));
  write("Qué tienen que traer", "Una goma del pelo.", 1);
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent[0]!.rules.trials).toEqual({ groups: { a: { most: 4 }, b: { on: true } }, bring: { gr: "Una goma del pelo." }, cents: 750, hold: 24, auto: false });
});
it("goes back to the proposal, and says what is wrong before sending", async () => {
  const saved = open(view({ trials: { groups: { a: { on: false } }, cents: 500, remind: false } }));
  expect((screen.getByLabelText("Iniciación") as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Volver a lo que propone Zaltyko" }));
  write("Pruebas a la vez en Iniciación", "0");
  save();
  expect(screen.getByRole("alert").textContent).toContain("En Iniciación, di cuántas personas");
  write("Pruebas a la vez en Iniciación", "2");
  write("Lo que cuesta la prueba (EUR)", "gratis");
  save();
  expect(screen.getByRole("alert").textContent).toContain("no es un precio");
  write("Lo que cuesta la prueba (EUR)", "");
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent[0]!.rules.trials).toEqual({});
});
it("asks there what a group is, proposes for that sport and can take it back", async () => {
  const course = { start: 9, end: 6, ask: 4 };
  const saved = open(view({ course, sports: { b: "gr" } }));
  const ask = () => within(screen.getByRole("group", { name: "De qué es Lunes" }));
  fireEvent.click(ask().getByRole("button", { name: /rítmica/i }));
  expect((screen.getByLabelText("Pruebas a la vez en Lunes") as HTMLInputElement).value).toBe("1");
  fireEvent.click(screen.getByRole("button", { name: /No es rítmica/ }));
  fireEvent.click(ask().getByRole("button", { name: /artística masculina/i }));
  expect(screen.queryByText(/De qué es/)).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(within(screen.getByRole("group", { name: "Edades de Lunes" })).getByLabelText("De")));
  expect((screen.getByLabelText("Pruebas a la vez en Lunes") as HTMLInputElement).value).toBe("2");
  const ages = within(screen.getByRole("group", { name: "Edades de Lunes" }));
  fireEvent.change(ages.getByLabelText("De"), { target: { value: "6" } });
  fireEvent.change(ages.getByLabelText("a"), { target: { value: "9" } });
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent[0]!.rules).toEqual({ course, off: [], sports: { b: "gr", d: "gam" }, trials: { groups: { d: { ages: [6, 9] } } } });
});
it("says what is missing in the groups that cannot be booked, and saves the rest all the same", async () => {
  const saved = open();
  expect(screen.getByText("Sin decirlo no se puede reservar.")).toBeTruthy();
  expect(screen.getByText(/Di las edades/)).toBeTruthy();
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent[0]!.rules.sports).toEqual({});
  expect(saved).toHaveBeenCalledWith(expect.stringContaining("falta la disciplina o las edades"));
});
