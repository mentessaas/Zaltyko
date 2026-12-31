// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { courseText, RulesForm } from "@/components/club/home/RulesForm";
import { NO_RULES, SPORT_WORDS, type ClubRulesView } from "@/modules/club-rules/domain/rules";

const view = (more: Partial<ClubRulesView> = {}): ClubRulesView => ({
  seen: null, rules: NO_RULES, proposed: { start: 9, end: 6, ask: 5 },
  groups: [{ id: "a", name: "Iniciación", known: null, competes: false, ages: null }, { id: "b", name: "Alevín", known: "gr", competes: false, ages: null }], currency: "EUR", words: SPORT_WORDS, ...more,
});
let sent: unknown[];
beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (_: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return Response.json({ ok: true, data: { saved: true } }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const open = (one = view()) => { const saved = vi.fn(); render(<RulesForm organizationId="org" view={one} onClose={() => {}} onSaved={saved} />); return saved; };
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

it("keeps only what is different from the proposal", async () => {
  const saved = open();
  pick("Preguntar quién sigue en", "4");
  pick("Iniciación", "gam");
  fireEvent.click(screen.getByLabelText("Hacer una clase abierta"));
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent).toEqual([{ organizationId: "org", seen: null, rules: { course: { start: 9, end: 6, ask: 4 }, off: ["amiga"], sports: { a: "gam" } } }]);
});
it("goes back to the proposal with one press", async () => {
  const saved = open(view({ seen: "s", rules: { course: { start: 1, end: 11, ask: 10 }, off: ["cobrar"], sports: { a: "gaf", b: "gaf" } } }));
  fireEvent.click(screen.getByRole("button", { name: "Volver a lo que propone Zaltyko" }));
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent).toEqual([{ organizationId: "org", seen: "s", rules: NO_RULES }]);
});
it("asks for the course where it is not known, and does not insist", async () => {
  const saved = open(view({ proposed: null }));
  expect(screen.getByText(/No sabemos cuándo es el curso/)).toBeTruthy();
  pick("Empieza en", "2");
  save();
  expect(screen.getByRole("alert").textContent).toBe("Di los tres meses del curso.");
  pick("Acaba en", "2");
  pick("Preguntar quién sigue en", "10");
  save();
  expect(screen.getByRole("alert").textContent).toContain("mismo mes");
  pick("Empieza en", ""); pick("Acaba en", ""); pick("Preguntar quién sigue en", "");
  save();
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(sent).toEqual([{ organizationId: "org", seen: null, rules: NO_RULES }]);
});
it("says the course in one line", () => {
  expect([courseText(view()), courseText(view({ proposed: null }))]).toEqual(["De septiembre a junio", "Sin decir"]);
});
