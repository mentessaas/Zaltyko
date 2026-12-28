// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { MonthFees, type MonthFeesProps } from "@/components/club/fees/MonthFees";
import { monthAway, monthKey, type MonthQuote, sortMonth, usualDueDate } from "@/components/club/fees/month";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";

type Family = MonthQuote["families"][number];
type Enrollment = Family["enrollments"][number];
const enrollment = (name: string, extra: Partial<Enrollment> = {}): Enrollment => ({
  enrollmentId: `e-${name}`, athleteId: `a-${name}`, athleteName: name, status: "active", billable: true, blockingReasons: [], assignedPrice: null, ...extra,
});
/** A family of one gymnast who can be invoiced, unless said otherwise. */
function family(name: string, extra: Partial<Family> = {}): Family {
  return {
    familyId: `f-${name}`, athleteNames: [name], payers: [{ familyPayerId: `p-${name}`, displayName: `Madre de ${name}`, isPrimary: true }],
    enrollments: [enrollment(name)],
    lines: [{ athleteId: `a-${name}`, athleteName: name, pricePlanId: "plan", pricePlanName: "Cuota", amountCents: 4500, currency: "EUR", coveredEnrollments: [] }],
    conflicts: [], totalAmountCents: 4500, currency: "EUR", blockingReasons: [], canIssue: true, quoteHash: "a".repeat(64),
    existingInvoiceId: null, existingInvoiceVoided: false, ...extra,
  };
}
const held = (name: string, reasons: string[], extra: Partial<Family> = {}) =>
  family(name, { canIssue: false, lines: [], totalAmountCents: 0, currency: null, blockingReasons: reasons, enrollments: [enrollment(name, { blockingReasons: reasons })], ...extra });
const quote = (families: Family[], alone: MonthQuote["unassignedEnrollments"] = []) =>
  ({ families, unassignedEnrollments: alone }) as unknown as MonthQuote;
const props = (families: Family[], extra: Partial<MonthFeesProps> = {}): MonthFeesProps => ({
  organizationId: "org", locationId: "norte", sites: [], period: "2026-12", today: "2026-12-01", month: sortMonth(quote(families)), looks: {}, groupFees: true, ...extra,
});

let answer: (body: { familyId: string }) => Response | Promise<Response>;
let asked: Array<{ key: string; body: Record<string, string> }>;
const ok = () => Response.json({ ok: true, data: { invoiceId: "i" } }, { status: 201 });
const no = () => Response.json({ detail: "La cotización cambió." }, { status: 409 });
const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2026-12-01T10:00:00Z") });
  asked = [];
  answer = ok;
  localStorage.clear();
  router.refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    asked.push({ key: (init.headers as Record<string, string>)["idempotency-key"]!, body });
    return answer(body);
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
const families = () => asked.map(({ body }) => body.familyId);

describe("the fees of a month", () => {
  it("prepares every family with one tap, each once and with its own request", async () => {
    render(<MonthFees {...props([family("Alma"), family("Noa", { totalAmountCents: 9000 })])} />);
    expect(plain(screen.getByRole("heading", { level: 2 }).textContent)).toBe("135 €");
    await user.dblClick(screen.getByRole("button", { name: "Preparar 2 cuotas" }));
    expect(plain(await screen.findByText(/cuotas preparadas:/).then((item) => item.textContent))).toBe("2 cuotas preparadas: 135 €, hasta el 5 de diciembre.");
    expect(families()).toEqual(["f-Alma", "f-Noa"]);
    expect(asked[0]!.body).toEqual({ organizationId: "org", locationId: "norte", familyId: "f-Alma", familyPayerId: "p-Alma", servicePeriod: "2026-12", dueDate: "2026-12-05", quoteHash: "a".repeat(64) });
    expect(new Set(asked.map(({ key }) => key)).size).toBe(2);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves out who is tapped, and takes her back", async () => {
    render(<MonthFees {...props([family("Alma"), family("Noa")])} />);
    const noa = screen.getByRole("button", { name: /Noa/ });
    await user.click(noa);
    expect(noa.getAttribute("aria-pressed")).toBe("false");
    expect(noa.textContent).toContain("No se prepara");
    await user.click(screen.getByRole("button", { name: "Preparar 1 cuota" }));
    await screen.findByText(/1 cuota preparada/);
    expect(families()).toEqual(["f-Alma"]);
    // She is off the list at once, before the page comes back.
    expect(screen.queryByRole("button", { name: /Alma/ })).toBeNull();
    await user.click(noa);
    expect(screen.getByRole("button", { name: "Preparar 1 cuota" })).toBeTruthy();
  });

  it("remembers who was left out when she goes to put something right and comes back", async () => {
    const { unmount } = render(<MonthFees {...props([family("Alma"), family("Noa")])} />);
    await user.click(screen.getByRole("button", { name: /Noa/ }));
    unmount();
    render(<MonthFees {...props([family("Alma"), family("Noa")])} />);
    expect(screen.getByRole("button", { name: /Noa/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Preparar 1 cuota" })).toBeTruthy();
    cleanup();
    render(<MonthFees {...props([family("Alma"), family("Noa")], { period: "2027-01" })} />);
    expect(screen.getByRole("button", { name: "Preparar 2 cuotas" })).toBeTruthy();
  });

  it("does not write down a debt that is late from the start, nor one for another year", async () => {
    render(<MonthFees {...props([family("Alma")])} />);
    for (const day of ["2026-11-30", "2036-12-05", ""]) {
      fireEvent.change(screen.getByLabelText("Se puede pagar hasta el"), { target: { value: day } });
      await user.click(screen.getByRole("button", { name: "Preparar 1 cuota" }));
      expect(screen.getByRole("alert").textContent).toBe("Elige hasta qué día se puede pagar, entre hoy y el 28 de febrero.");
    }
    expect(asked).toEqual([]);
  });

  it("chooses nobody in a month that is over", async () => {
    render(<MonthFees {...props([family("Alma"), family("Noa")], { period: "2026-11" })} />);
    expect(screen.getByText("Ese mes ya pasó. Toca a quien todavía te deba su cuota.")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /^(Ver|Adelantar)/ }).map(({ textContent }) => textContent)).toEqual(["Ver octubre", "Ver diciembre"]);
    await user.click(screen.getByRole("button", { name: "Preparar" }));
    expect(asked).toEqual([]);
    await user.click(screen.getByRole("button", { name: /Noa/ }));
    expect(screen.getByRole("button", { name: "Preparar 1 cuota" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Elegirlas todas" }));
    expect(screen.getByRole("button", { name: "Preparar 2 cuotas" })).toBeTruthy();
  });

  it("repeats the same request when the answer is lost, and never a different one", async () => {
    let lost = 1;
    answer = () => (lost-- > 0 ? Promise.reject(new TypeError("offline")) : ok());
    render(<MonthFees {...props([family("Alma")])} />);
    await user.click(screen.getByRole("button", { name: "Preparar 1 cuota" }));
    expect(screen.getByText(/seguimos solos/)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await screen.findByText(/1 cuota preparada/);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toEqual(asked[0]);
  });

  it("stops where it was when there is no way to go on, and says none goes out twice", async () => {
    answer = ({ familyId }) => (familyId === "f-Noa" ? Promise.reject(new TypeError("offline")) : ok());
    render(<MonthFees {...props([family("Alma"), family("Noa"), family("Zoe")])} />);
    await user.click(screen.getByRole("button", { name: "Preparar 3 cuotas" }));
    await act(() => vi.advanceTimersByTimeAsync(70_000));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Se ha parado en la de Noa\. No hay conexión.*sigue donde estaba: ninguna sale dos veces/);
    expect(screen.getByText(/^1 cuota preparada/)).toBeTruthy();
    expect(families()).toEqual(["f-Alma", "f-Noa", "f-Noa", "f-Noa", "f-Noa"]);
  });

  it("goes on with the rest when one is refused, and names her", async () => {
    answer = ({ familyId }) => (familyId === "f-Alma" ? no() : ok());
    render(<MonthFees {...props([family("Alma"), family("Noa")])} />);
    await user.click(screen.getByRole("button", { name: "Preparar 2 cuotas" }));
    expect((await screen.findByRole("alert")).textContent).toBe("No ha salido la de Alma. Algo ha cambiado: repásala y vuelve a preparar.");
    expect(families()).toEqual(["f-Alma", "f-Noa"]);
  });

  it("gives the reason of the server when it has another, and does not wait when her session is over", async () => {
    answer = () => Response.json({ detail: "Noa ya tiene su cuota de este mes con otra familia." }, { status: 409 });
    render(<MonthFees {...props([family("Noa")])} />);
    await user.click(screen.getByRole("button", { name: "Preparar 1 cuota" }));
    expect((await screen.findByRole("alert")).textContent).toBe("No ha salido la de Noa. Noa ya tiene su cuota de este mes con otra familia.");
    answer = () => Response.json({}, { status: 401 });
    await user.click(screen.getByRole("button", { name: "Preparar 1 cuota" }));
    expect((await screen.findByText(/Tu sesión ha caducado/)).textContent).toContain("Se ha parado en la de Noa.");
    expect(asked).toHaveLength(2);
  });

  it("does not say the month is done while somebody waits", () => {
    const done = family("Alma", { canIssue: false, existingInvoiceId: "i", blockingReasons: ["PERIOD_ALREADY_INVOICED"] });
    const { rerender } = render(<MonthFees {...props([done, held("Zoe", ["FAMILY_PAYER_REQUIRED"], { payers: [] })])} />);
    expect(screen.getByRole("heading", { name: "Las demás cuotas de diciembre ya están preparadas" })).toBeTruthy();
    rerender(<MonthFees {...props([done])} />);
    expect(screen.getByRole("heading", { name: "Las cuotas de diciembre están preparadas" })).toBeTruthy();
  });

  it("says before what a class that does not count yet and a change of class mean", () => {
    render(<MonthFees {...props([family("Alma", {
      countingFromNextMonth: [{ enrollmentId: "x", athleteId: "a-Alma", athleteName: "Alma", className: "Acrobacia", startsOn: "2026-12-10", countsFrom: "2027-01-01" }],
      changedClass: [{ athleteId: "a-Alma", athleteName: "Alma", leftClasses: [{ enrollmentId: "y", className: "Alevín B", leftOn: "2026-12-12" }], newClassNames: ["Base 3"], amountCents: 4500, currency: "EUR" }],
    })])} />);
    expect(screen.getByText("Alma empieza a pagar Acrobacia en enero.")).toBeTruthy();
    expect(screen.getByText("Alma ha cambiado de clase: este mes paga lo de Alevín B.")).toBeTruthy();
  });

  it("says the fee that is missing once, however many they are, and where the rest is put right", () => {
    render(<MonthFees {...props([held("Alma", ["PRICE_ASSIGNMENT_REQUIRED", "NO_ACTIVE_ENROLLMENTS"]), held("Noa", ["PRICE_ASSIGNMENT_REQUIRED"]), held("Zoe", ["FAMILY_PAYER_REQUIRED"], { payers: [] })])} />);
    const section = within(screen.getByRole("region", { name: "A 3 les falta algo" }));
    expect(section.getByText("Falta la de Alma y Noa.")).toBeTruthy();
    expect(section.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/owner/payments?organizationId=org&locationId=norte&vista=cuotas",
      // Not her record: there it would start today, and the month needs it from day 1.
      "/owner/monthly-invoices?organizationId=org&locationId=norte&servicePeriod=2026-12&vista=detalle",
    ]);
  });

  it("takes a club that starts at the end of a month to the one that is due, not back to its prices", () => {
    const later = (name: string) => held(name, ["COUNTING_FROM_NEXT_MONTH"], { countingFromNextMonth: [{ enrollmentId: `e-${name}`, athleteId: "a", athleteName: name, className: "Base", startsOn: "2026-12-10", countsFrom: "2027-01-01" }] });
    const { rerender } = render(<MonthFees {...props([later("Alma")])} />);
    expect(screen.getByRole("heading", { name: "Las cuotas empiezan en enero" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a las cuotas de enero" }).getAttribute("href")).toBe("/owner/monthly-invoices?organizationId=org&locationId=norte&servicePeriod=2027-01");
    expect(screen.queryByRole("link", { name: /Poner cuánto paga/ })).toBeNull();
    // With somebody whose price is missing, that comes first.
    rerender(<MonthFees key="2" {...props([later("Alma"), held("Noa", ["PRICE_ASSIGNMENT_REQUIRED"])])} />);
    expect(screen.queryByRole("heading", { name: /empiezan en enero/ })).toBeNull();
  });

  describe("when nobody is written down as who pays", () => {
    const noPayer = (name: string) => held(name, ["FAMILY_PAYER_REQUIRED"], { payers: [] });
    const adult = (id: string, name: string) => ({ guardianId: id, name });

    it("asks once for all the families with one adult, with their names, and then the month is there", async () => {
      answer = () => Response.json({ ok: true, data: { set: 2 } });
      render(<MonthFees {...props([noPayer("Alma"), noPayer("Zoe")], { adults: { "f-Alma": [adult("g1", "Javier Ruiz")], "f-Zoe": [adult("g2", "Sergio Martín")] } })} />);
      expect(screen.getByRole("heading", { name: "¿Quién paga?" })).toBeTruthy();
      expect(screen.queryByText(/Poner cuánto paga/)).toBeNull();
      expect(screen.queryByRole("heading", { name: /les falta algo/ })).toBeNull();
      expect(plain(screen.getByText("Ver quién paga en cada una").closest("details")!.textContent)).toContain("Javier Ruizpor Alma");
      await user.dblClick(screen.getByRole("button", { name: "Sí, en las 2 familias" }));
      expect(asked).toHaveLength(1);
      expect(asked[0]!.body).toEqual({ organizationId: "org", period: "2026-12", payers: [{ familyId: "f-Alma", guardianId: "g1" }, { familyId: "f-Zoe", guardianId: "g2" }] });
      expect(router.refresh).toHaveBeenCalledTimes(1);
    });

    it("lets her choose where there are two adults, and sends her to the record where there is none", async () => {
      answer = () => Response.json({ ok: true, data: { set: 1 } });
      render(<MonthFees {...props([family("Ona"), noPayer("Alma"), noPayer("Zoe")], { adults: { "f-Alma": [adult("g1", "Javier Ruiz"), adult("g3", "Ana Peña")], "f-Zoe": [] } })} />);
      // The month goes on for the others.
      expect(screen.getByRole("button", { name: "Preparar 1 cuota" })).toBeTruthy();
      await user.click(within(screen.getByRole("group", { name: "Quién paga por Alma" })).getByRole("button", { name: "Ana Peña" }));
      expect(asked[0]!.body).toMatchObject({ payers: [{ familyId: "f-Alma", guardianId: "g3" }] });
      const waiting = within(screen.getByRole("region", { name: "A una le falta algo" }));
      expect(waiting.getByText("Falta su madre, su padre o quien pague")).toBeTruthy();
      expect(waiting.getByRole("link").getAttribute("href")).toBe("/owner/athletes?organizationId=org&athleteId=a-Zoe");
    });

    it("says why when it could not be saved, and keeps the button", async () => {
      answer = () => Response.json({ detail: "Una de esas personas ya no está en su familia. Recarga la página." }, { status: 409 });
      render(<MonthFees {...props([noPayer("Alma")], { adults: { "f-Alma": [adult("g1", "Javier Ruiz")] } })} />);
      await user.click(screen.getByRole("button", { name: "Sí, paga Javier Ruiz" }));
      expect((await screen.findByRole("alert")).textContent).toContain("ya no está en su familia");
      expect(router.refresh).not.toHaveBeenCalled();
    });
  });

  it("does not let a club on a plan that is full prepare anything", () => {
    publishOwnerPlanUsage("lleno", { readOnly: true } as never);
    render(<MonthFees {...props([family("Alma")], { organizationId: "lleno" })} />);
    expect(screen.queryByRole("button", { name: /Preparar/ })).toBeNull();
  });
});

describe("where each family goes", () => {
  it("never chooses who pays, and leaves out who owes nothing", () => {
    const two = [{ familyPayerId: "1", displayName: "Ana", isPrimary: false }, { familyPayerId: "2", displayName: "Luis", isPrimary: false }];
    const month = sortMonth(quote([
      family("Alma", { payers: two }),
      family("Bea", { payers: [two[0]!, { ...two[1]!, isPrimary: true }] }),
      held("Carla", ["NO_ACTIVE_ENROLLMENTS"], { enrollments: [enrollment("Carla", { status: "pending", blockingReasons: ["ENROLLMENT_PENDING"] })] }),
      held("Dana", ["COUNTING_FROM_NEXT_MONTH"], { countingFromNextMonth: [{ enrollmentId: "e-Dana", athleteId: "a", athleteName: "Dana", className: "Base", startsOn: "2026-12-10", countsFrom: "2027-01-01" }] }),
      family("Eva", { canIssue: false, existingInvoiceId: "i", blockingReasons: ["PERIOD_ALREADY_INVOICED"] }),
      family("Fani", { canIssue: false, existingInvoiceId: "i", existingInvoiceVoided: true, blockingReasons: ["INVOICE_VOIDED"] }),
    ], [{ enrollmentId: "s", athleteId: "a-Sol", athleteName: "Sol", status: "active", blockingReasons: ["FAMILY_REQUIRED"] }] as never));
    expect(month.ready.map(({ payerName }) => payerName)).toEqual(["Luis"]);
    expect(month.done).toEqual(["Eva"]);
    expect(month.later).toEqual(["Dana"]);
    expect(month.held.map(({ who, what, where }) => [who, what, where])).toEqual([
      ["Alma", "Hay que elegir quién paga", "detail"],
      ["Fani", "Su cuota de este mes está anulada", "detail"],
      ["Sol", "Falta su familia", "detail"],
    ]);
  });

  it("names the sister without a fee, not the whole family", () => {
    const reasons = ["PRICE_ASSIGNMENT_REQUIRED"];
    const [alma] = sortMonth(quote([family("Noa", { canIssue: false, athleteNames: ["Noa", "Alma"], blockingReasons: reasons, enrollments: [enrollment("Noa"), enrollment("Alma", { blockingReasons: reasons })] })])).held;
    expect(alma).toMatchObject({ who: "Alma", what: "Falta su cuota, y hasta ponérsela no sale la de su familia", where: "fee" });
  });

  it("asks for the 5th, or a week from today when it has gone by", () => {
    expect(usualDueDate("2027-01", "2026-12-23")).toBe("2027-01-05");
    expect(usualDueDate("2026-12", "2026-12-05")).toBe("2026-12-05");
    expect(usualDueDate("2026-12", "2026-12-28")).toBe("2027-01-04");
    expect([monthAway("2026-12", 1), monthAway("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });

  it("is another request when the amount, the date or who pays change, and fits what the server takes", () => {
    const id = crypto.randomUUID();
    const ready = { ...sortMonth(quote([family("Alma")])).ready[0]!, familyId: id, payerId: id };
    const key = monthKey("2026-12", ready, "2026-12-05");
    expect(key.length).toBeLessThanOrEqual(180);
    expect(new Set([key, monthKey("2026-12", { ...ready, hash: "b".repeat(64) }, "2026-12-05"), monthKey("2026-12", ready, "2026-12-06"), monthKey("2026-12", { ...ready, payerId: "x" }, "2026-12-05")]).size).toBe(4);
  });
});
