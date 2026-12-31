// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { FamilyFees } from "@/components/club/family/FamilyFees";
import { GroupFees } from "@/components/club/fees/GroupFees";
import { MonthFees, type MonthFeesProps } from "@/components/club/fees/MonthFees";
import { billsOf, type SeasonGroup } from "@/components/club/fees/SeasonRows";
import { SPANISH_COURSE } from "@/modules/club-rules/domain/course";
import type { SeasonFee } from "@/modules/season-fees/domain/season-fee";

const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
let asked: Array<{ url: string; method: string; key: string | undefined; body: Record<string, unknown> }>;
let answer: () => Response;
beforeEach(() => {
  asked = [];
  answer = () => Response.json({ ok: true, data: { saved: true } });
  router.refresh.mockReset();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    asked.push({ url, method: init.method!, key: (init.headers as Record<string, string>)["idempotency-key"], body: JSON.parse(String(init.body)) });
    return answer();
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const FEE: SeasonFee = {
  season: "2026-27", from: "2026-09", to: "2027-08", currency: "EUR", onceCents: 70_000, joining: "left",
  instalments: [{ dueOn: "2026-10-15", cents: 24_300 }, { dueOn: "2027-01-20", cents: 24_100 }, { dueOn: "2027-04-15", cents: 24_100 }],
};
const look = { color: "turquesa", cut: "liso" } as never;
const line = (groupId: string, name: string, cents: number | null) => ({ groupId, name, locationId: "norte", look, gymnasts: 7, hasClasses: true, fee: cents ? { amountCents: cents, currency: "EUR" } : null, needsReview: false });
const groups = (kept: Record<string, { seen: string; fee: SeasonFee | null }> = {}, offered = true) => (
  <GroupFees organizationId="org" locationId={null} siteNames={{ norte: "Norte" }} fees={{ currency: "EUR", groups: [line("b4", "Base 4", 7_500), line("b2", "Base 2", 6_000)] }} season={offered ? { course: SPANISH_COURSE, today: "2026-09-02", kept } : undefined} />
);

describe("how a group pays its course", () => {
  it("says nothing of instalments where they are not offered", async () => {
    render(groups({}, false));
    await userEvent.click(screen.getByRole("button", { name: "Cambiar: Base 4" }));
    expect(screen.queryByText(/plazos/)).toBeNull();
    expect(screen.getByLabelText(/Cada mes/)).toBeTruthy();
  });

  it("proposes the days, splits what is written and sends what is on the screen", async () => {
    render(groups());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar: Base 4" }));
    await userEvent.click(screen.getByRole("button", { name: "El curso, a plazos" }));
    const form = screen.getByRole("form", { name: "El curso de Base 4, a plazos" });
    expect(plain(form.textContent)).toContain("Con 75 € al mes, el curso son 750 €.");
    await userEvent.type(within(form).getByLabelText(/El curso entero/, { selector: "input" }), "725");
    expect(plain(form.textContent)).toMatch(/243 €.*241 €.*241 €/);
    fireEvent.change(within(form).getByLabelText(/Segundo plazo/), { target: { value: "2027-01-20" } });
    await userEvent.type(within(form).getByLabelText(/Si lo pagan de una vez/), "700");
    await userEvent.click(within(form).getByRole("button", { name: "Guardar los plazos" }));
    expect(asked).toMatchObject([{ url: "/api/v1/owner/groups/b4/season-fee", method: "PUT", body: { organizationId: "org", seen: null, fee: FEE } }]);
    expect(await screen.findByText(/Base 4: 725\s€ el curso, en tres plazos\./)).toBeTruthy();
  });

  it("does not send what cannot be: no price, or days in another order", async () => {
    render(groups());
    await userEvent.click(screen.getByRole("button", { name: "Cambiar: Base 4" }));
    await userEvent.click(screen.getByRole("button", { name: "El curso, a plazos" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar los plazos" }));
    expect(screen.getByRole("alert").textContent).toBe("Escribe cuánto cuesta el curso entero.");
    await userEvent.type(screen.getByLabelText(/El curso entero/, { selector: "input" }), "725");
    fireEvent.change(screen.getByLabelText(/Segundo plazo/), { target: { value: "2026-10-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Guardar los plazos" }));
    expect(screen.getByRole("alert").textContent).toBe("Cada plazo tiene que ir después del anterior.");
    expect(asked).toEqual([]);
  });

  it("shows what is agreed, and can go back to the month", async () => {
    render(groups({ b4: { seen: "line", fee: FEE } }));
    const row = plain(screen.getByText("Base 4").closest("li")!.textContent);
    expect(row).toContain("725 €en tres plazos");
    expect(row).toContain("Plazos: 15 de octubre, 20 de enero y 15 de abril.");
    await userEvent.click(screen.getByRole("button", { name: "Cambiar: Base 4" }));
    await userEvent.click(screen.getByRole("button", { name: "Al mes" }));
    await userEvent.click(screen.getByRole("button", { name: "Volver a pagar por meses" }));
    expect(asked[0]!.body).toEqual({ organizationId: "org", seen: "line", fee: null });
  });
});

const GROUP: SeasonGroup = {
  groupId: "b4", name: "Base 4", currency: "EUR", onceCents: 70_000, falls: true, next: "2027-01", names: { a: "Ana Gil", b: "Bea Rey", c: "Carla Paz" }, once: ["a", "b", "c"], held: [{ name: "Lola Mar", familyId: "f-lola" }],
  due: [{ at: 0, name: "Curso 2026-27, plazo 1 de 3", cents: 24_300, dueOn: "2026-10-15", athleteIds: ["a", "b", "c"] }],
};
const month = (extra: Partial<MonthFeesProps> = {}) => <MonthFees organizationId="org" locationId="norte" sites={[]} period="2026-10" today="2026-10-01" month={{ ready: [], held: [], done: [], later: [] }} looks={{}} groupFees season={[GROUP]} {...extra} />;

describe("the instalments among the fees of the month", () => {
  it("prepares them with the button of every month, and says until when", async () => {
    render(month());
    expect(plain(screen.getByRole("heading", { level: 2, name: /729/ }).textContent)).toBe("729 €");
    expect(plain(document.body.textContent)).toContain("Primer plazo, 3 × 243 €. Hasta el 15 de octubre.");
    expect(plain(document.body.textContent)).toContain("Falta decir quién paga. Lola Mar tiene un plazo del curso");
    await userEvent.click(screen.getByRole("button", { name: "Preparar 3 cuotas" }));
    expect(asked).toMatchObject([{ url: "/api/v1/owner/season-fees", method: "POST", body: { groupId: "b4", period: "2026-10", at: 0, athleteIds: ["a", "b", "c"], cents: 24_300, dueOn: "2026-10-15" } }]);
    expect(await screen.findByText(/3 plazos del curso preparados: 729\s€\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Preparar/ })).toBeNull();
  });

  it("whoever pays at once pays that and no instalment", async () => {
    render(month());
    await userEvent.click(screen.getByText(/¿Alguna lo paga de una vez\?/));
    await userEvent.click(screen.getByRole("button", { name: "Bea Rey" }));
    expect(plain(document.body.textContent)).toContain("De una vez, 1 × 700 €. Hasta el 15 de octubre.");
    await userEvent.click(screen.getByRole("button", { name: "Preparar 3 cuotas" }));
    expect(asked.map(({ body }) => [body.at, body.athleteIds, body.cents])).toEqual([[0, ["a", "c"], 24_300], [null, ["b"], 70_000]]);
    expect(new Set(asked.map(({ key }) => key)).size).toBe(2);
    expect(asked.every(({ key }) => key!.length <= 120)).toBe(true);
  });

  it("leaves a group out, and says what the server says", async () => {
    render(month());
    await userEvent.click(screen.getByRole("button", { name: /Base 4/ }));
    expect(screen.getByRole("button", { name: "Preparar" }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: /Base 4/ }));
    answer = () => Response.json({ detail: "Algo ha cambiado mientras lo preparabas. Míralo otra vez." }, { status: 409 });
    await userEvent.click(screen.getByRole("button", { name: "Preparar 3 cuotas" }));
    expect((await screen.findByRole("alert")).textContent).toBe("No ha salido la de Base 4, primer plazo. Algo ha cambiado mientras lo preparabas. Míralo otra vez.");
  });

  it("says that a month is done, or that nothing falls in it, and when the next one is", () => {
    const nothing = { ...GROUP, due: [], once: [], held: [] };
    const { unmount } = render(month({ season: [nothing] }));
    expect(plain(document.body.textContent)).toContain("Las cuotas de octubre están preparadas");
    expect(plain(document.body.textContent)).toContain("El siguiente plazo del curso es en enero.");
    expect(screen.queryByRole("link", { name: /cuánto paga/ })).toBeNull();
    unmount();
    render(month({ season: [{ ...nothing, falls: false, next: null }] }));
    expect(plain(document.body.textContent)).toContain("En octubre no toca ningún plazo");
    expect(plain(document.body.textContent)).toContain("Este curso no quedan más plazos.");
  });

  it("asks who pays on the same screen, also when the whole club pays by the course", async () => {
    const waiting = { ...GROUP, due: [], once: [] };
    render(month({ season: [waiting], adults: { "f-lola": [{ guardianId: "g1", name: "Paz Mar" }] } }));
    expect(screen.queryByText(/Ir a Gimnastas/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Sí, paga Paz Mar" }));
    expect(asked[0]).toMatchObject({ url: "/api/v1/owner/families/payers", body: { period: "2026-10", payers: [{ familyId: "f-lola", guardianId: "g1" }] } });
  });

  it("goes in parts when a group is very big", () => {
    const many = Array.from({ length: 130 }, (_, at) => `g${at}`);
    const bills = billsOf([{ ...GROUP, once: [], due: [{ ...GROUP.due[0]!, athleteIds: many }] }], new Set());
    expect(bills.map(({ athleteIds }) => athleteIds.length)).toEqual([60, 60, 10]);
  });
});

describe("what the family sees of its course", () => {
  const screenOf = (coming: Parameters<typeof FamilyFees>[0]["coming"]) =>
    render(
      <FamilyFees
        academies={[{ organizationId: "o", organizationName: "Club Prueba", timezone: "Europe/Madrid", fees: [{ invoiceId: "i", reference: "r", status: "issued", currency: "EUR", totalCents: 24_300, paidCents: 0, refundedCents: 0, pendingCents: 24_300, dueAt: "2026-10-15T21:59:00Z", periodStart: null, periodEnd: null, label: "Curso 2026-27, plazo 1 de 3" }] } as never]}
        owners={{}} automaticPayments={{}} automaticCollection={{}} automaticCollectionModes={{ open: false } as never} sepaCollectsAutomatically={false} receiptLinks={{}} coming={coming} now={new Date("2026-10-02T10:00:00Z")}
      />
    );

  it("lists what is to come with its day, and never adds it to what is owed", () => {
    screenOf({ o: [{ athleteId: "a", name: "Alma Ruiz", season: "2026-27", currency: "EUR", coming: [{ at: 1, of: 3, dueOn: "2027-01-20", cents: 24_100 }, { at: 2, of: 3, dueOn: "2027-04-15", cents: 24_100 }] }] });
    const text = plain(document.body.textContent);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Quedan 243\s€ por pagar$/);
    expect(text).toContain("Los próximos plazos de Alma");
    expect(text).toContain("Del curso 2026-27. Todavía no hay que pagarlos.");
    expect(text).toMatch(/El 20 de enero de 2027Plazo 2 de 3241 €El 15 de abril de 2027Plazo 3 de 3241 €/);
  });

  it("says nothing where nobody pays by the course", () => {
    screenOf({});
    expect(document.body.textContent).not.toMatch(/próximo/);
  });
});
