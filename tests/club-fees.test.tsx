// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/owner/payments" }));

import { amountText, parseAmount, splitPayment } from "@/components/club/fees/amounts";
import { ClubFees, reminderText, type ClubFeesProps } from "@/components/club/fees/ClubFees";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { FamilyPendingFees, PendingCharge } from "@/modules/owner-directory/application/pending-fees";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }]);
const charge = (id: string, athlete: string, cents: number, period: string, overdue = true, extra: Partial<PendingCharge> = {}): PendingCharge => ({
  chargeId: id, invoiceReference: `R-${id}`, athleteId: athlete, athleteName: `${athlete} Vidal`, groupIds: ["base"], locationId: "l", servicePeriodStart: period,
  dueAt: `${period.slice(0, 8)}05T10:00:00Z`, overdue, totalCents: cents, paidCents: 0, outstandingCents: cents, ...extra,
});
const VIDAL: FamilyPendingFees = {
  familyId: "vidal", payerName: "Pilar Vidal", athleteNames: ["Alma Vidal", "Noa Vidal"], currency: "EUR", outstandingCents: 13500, overdueCents: 9000, paidCents: 0,
  oldestDueAt: "2026-12-05T10:00:00Z",
  charges: [charge("c1", "Alma", 4500, "2026-12-01"), charge("c2", "Noa", 4500, "2026-12-01", true, { groupIds: ["mini"] }), charge("c3", "Alma", 4500, "2027-01-01", false)],
};
const ready = { can: true, why: null, last: null };
const props = (extra: Partial<ClubFeesProps> = {}): ClubFeesProps => ({
  organizationId: "org", locationId: null, sites: [], allSites: true, filters: { paid: false, pages: 1 },
  pending: { items: [VIDAL], total: 1, page: 1, pageSize: 100, totals: [{ currency: "EUR", families: 1, overdueFamilies: 1, outstandingCents: 13500, overdueCents: 9000 }] },
  paid: { items: [], total: 4, page: 1, pageSize: 1 },
  month: {
    month: "2026-12-01", ahead: null, totals: [{ currency: "EUR", billedCents: 27000, collectedCents: 18000 }],
    groups: [{ groupId: "base", currency: "EUR", outstandingCents: 0, charges: 4, paid: 4 }, { groupId: "mini", currency: "EUR", outstandingCents: 4500, charges: 2, paid: 1 }],
  },
  groups: [{ groupId: "base", name: "Base 3", look: looks.get("base")! }, { groupId: "mini", name: "Mini", look: looks.get("mini")! }],
  reminders: { more: false, of: { c1: ready, c2: ready, c3: { can: false, why: "not_overdue_yet", last: null } } }, today: "2026-12-23", timezone: "Europe/Madrid", ...extra,
});

let answer: (url: string, body: Record<string, unknown>) => unknown;
let asked: Array<{ url: string; body: Record<string, unknown>; key?: string }>;
const user = userEvent.setup();
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  asked = [];
  answer = () => ({});
  router.refresh.mockReset();
  router.push.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    asked.push({ url, body, key: (init?.headers as Record<string, string> | undefined)?.["idempotency-key"] });
    const result = answer(url, body);
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("amounts", () => {
  it("reads what people write, and nothing else", () => {
    expect(["45", "45,5", "45.50", "1.250", "1.250,75", "1,250.75", " 45 € ", "0"].map((text) => parseAmount(text))).toEqual([4500, 4550, 4550, 125000, 125075, 125075, 4500, 0]);
    expect(["", "abc", "-5", "45,", "4,5555", "12a"].map((text) => parseAmount(text))).toEqual([null, null, null, 4500, null, null]);
    // A finger too many: with euros a comma is for the cents, and 55 € are never 55.555 €.
    expect([parseAmount("55,555"), parseAmount("55,555", "EUR"), parseAmount("1,250", "MXN"), parseAmount("1.250", "EUR")]).toEqual([null, null, 125000, 125000]);
    expect([amountText(4500), amountText(4505)]).toEqual(["45", "45,05"]);
  });
  it("pays the oldest first and never more than each one owes", () => {
    const charges = [charge("new", "Alma", 4500, "2027-01-01"), charge("old", "Alma", 4500, "2026-12-01")];
    expect(splitPayment(6000, charges).map((part) => [part.charge.chargeId, part.cents])).toEqual([["old", 4500], ["new", 1500]]);
    expect(splitPayment(99900, charges).reduce((sum, { cents }) => sum + cents, 0)).toBe(9000);
  });
});

describe("who owes", () => {
  it("answers in the title, and says since when", () => {
    render(<ClubFees {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Faltan 135\s€ por cobrar$/);
    expect(screen.getByText(/^De las cuotas de diciembre, 180\s€ cobrados de 270\s€$/)).toBeTruthy();
    const row = screen.getByText("Pilar Vidal").closest("li")!;
    expect(within(row).getByText("Alma Vidal y Noa Vidal")).toBeTruthy();
    expect(within(row).getByText(/^90\s€$/)).toBeTruthy();
    // Under the name on a phone, under the amount on a computer.
    expect(within(row).getAllByText(/Desde el 5 de diciembre, y 45\s€ más por vencer/)).toHaveLength(2);
    // The group that owes comes first; the other one has nothing left.
    expect(within(screen.getByRole("group", { name: "Filtrar por grupo" })).getAllByRole("button").map((item) => item.textContent!.replace(/\s/g, " "))).toEqual(["MiniFaltan 45 €", "Base 3Completo"]);
  });

  it("tells a paid month from a month without fees", () => {
    const nothing = { items: [], total: 0, page: 1, pageSize: 100, totals: [] };
    const view = render(<ClubFees {...props({ pending: nothing })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Diciembre está cobrado");
    view.rerender(<ClubFees {...props({ pending: nothing, month: { month: "2026-12-01", totals: [], groups: [], ahead: null } })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Todavía no hay cuotas de diciembre");
    expect(screen.getByRole("link", { name: "Preparar las cuotas de diciembre" }).getAttribute("href")).toBe("/owner/monthly-invoices?organizationId=org");
    expect(screen.queryByText("Nadie debe nada.")).toBeNull();
  });

  it("does not ask for a month that nobody pays when the next one is already there", () => {
    const nothing = { items: [], total: 0, page: 1, pageSize: 100, totals: [] };
    const month = { month: "2026-12-01", totals: [], groups: [], ahead: "2027-01-01" };
    const view = render(<ClubFees {...props({ month })} />);
    expect(screen.getByText("Ya están preparadas las cuotas de enero.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Preparar las cuotas de diciembre/ })).toBeNull();
    view.rerender(<ClubFees {...props({ month, pending: nothing, paid: { ...nothing, total: 1 } })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Enero está cobrado");
    expect(screen.getByRole("button", { name: "Pagadas (1)" })).toBeTruthy();
  });

  it("keeps the filter in the address", async () => {
    render(<ClubFees {...props()} />);
    await user.click(screen.getByRole("button", { name: /^Mini/ }));
    await user.click(screen.getByRole("button", { name: "Pagadas (4)" }));
    expect(router.push.mock.calls.map(([to]) => to)).toEqual(["/owner/payments?organizationId=org&groupId=mini", "/owner/payments?organizationId=org&ver=pagadas"]);
  });

  it("shows each thing apart, and the way to take one back beside its tile, not at the end of the list", async () => {
    const licence = { kind: "licence" as const, name: "Licencia 2027", currency: "EUR", families: 3, paidFamilies: 1, billedCents: 9000, outstandingCents: 4500, federationCents: null };
    const { rerender } = render(<ClubFees {...props({ things: [licence] })} />);
    expect(screen.getByRole("link", { name: "Cobrar otra cosa" }).getAttribute("href")).toContain("vista=cobrar");
    const tiles = screen.getByRole("group", { name: "Ver solo una cosa" });
    // What is owed of the months is everything but the things.
    expect(within(tiles).getByRole("button", { name: /Cuotas mensuales/ }).textContent).toContain("90");
    expect(screen.queryByRole("button", { name: /Me he equivocado/ })).toBeNull();
    await user.click(within(tiles).getByRole("button", { name: /Licencia 2027/ }));
    expect(new URL(router.push.mock.lastCall![0], "https://z.test").searchParams.get("cosa")).toBe("licence.Licencia 2027");
    rerender(<ClubFees {...props({ things: [licence], filters: { paid: false, pages: 1, thing: { kind: "licence", name: "Licencia 2027" } } })} />);
    const undo = screen.getByRole("button", { name: "Me he equivocado con Licencia 2027" });
    expect(undo.compareDocumentPosition(screen.getByText("Pilar Vidal")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Where it is not offered there is nothing of it.
    rerender(<ClubFees {...props({ things: null })} />);
    expect(screen.queryByRole("link", { name: "Cobrar otra cosa" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Ver solo una cosa" })).toBeNull();
  });

  it("writes nothing while the club is read-only", () => {
    publishOwnerPlanUsage("full", { readOnly: true, planCode: "free" });
    render(<ClubFees {...props({ organizationId: "full" })} />);
    expect(screen.queryByRole("button", { name: /Ya ha pagado|Recordar/ })).toBeNull();
  });
});

describe("saving a payment", () => {
  const start = async (amount?: string, how = "Transferencia") => {
    render(<ClubFees {...props()} />);
    await user.click(screen.getByRole("button", { name: "Ya ha pagado Pilar Vidal" }));
    if (how) await user.click(screen.getByRole("button", { name: how }));
    if (amount) {
      await user.clear(screen.getByLabelText(/^Importe/));
      await user.type(screen.getByLabelText(/^Importe/), amount);
    }
  };
  const paid = () => asked.filter(({ url }) => url.endsWith("/manual-payments"));

  it("comes filled in with what is late, says what it pays and sends one payment for each fee", async () => {
    await start();
    expect(within(screen.getByRole("list", { name: "Qué cuotas paga" })).getAllByRole("listitem").map((item) => item.textContent!.replace(/\s/g, " "))).toEqual(["Alma Vidal, diciembre: 45 €", "Noa Vidal, diciembre: 45 €"]);
    await user.click(screen.getByRole("button", { name: "Efectivo" }));
    expect(screen.getByText("Si te equivocas, luego puedes quitarlo.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /^Guardar 90\s€ en efectivo$/ }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^Pago de Pilar Vidal guardado: 90\s€\. Quedan 45\s€\.$/));
    expect(paid().map(({ body }) => [body.chargeId, body.amountCents, body.method, body.expectedOutstandingCents])).toEqual([["c1", 4500, "cash", 4500], ["c2", 4500, "cash", 4500]]);
    expect(new Set(paid().map(({ key }) => key)).size).toBe(2);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("never guesses how it was paid: that cannot be put right later", async () => {
    await start("20", "");
    await user.click(screen.getByRole("button", { name: /^Guardar 20\s€$/ }));
    expect(screen.getByRole("alert").textContent).toBe("Di cómo ha pagado.");
    expect(paid()).toHaveLength(0);
  });

  it("does not take more than is owed", async () => {
    await start("200");
    await user.click(screen.getByRole("button", { name: "Guardar pago" }));
    expect(screen.getByRole("alert").textContent).toMatch(/^Debe 135\s€: no se puede apuntar más\.$/);
    expect(paid()).toHaveLength(0);
  });

  it("goes on from the one that failed, with the same key and the same words", async () => {
    let down = true;
    answer = (_url, body) => (down && body.chargeId === "c2" ? new TypeError("network") : {});
    await start();
    await user.click(screen.getByRole("button", { name: /^Guardar \d/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Se han apuntado 45\s€\. Falta el resto\. No hay conexión.*Al repetir no se apunta dos veces\./);
    // While it is not known, another amount cannot be written.
    expect(screen.getByLabelText(/^Importe/).closest("fieldset")!.disabled).toBe(true);
    down = false;
    await user.click(screen.getByRole("button", { name: "Volver a intentarlo" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/guardado: 90\s€\. Quedan 45\s€/));
    const second = paid().filter(({ body }) => body.chargeId === "c2");
    expect(paid().filter(({ body }) => body.chargeId === "c1")).toHaveLength(1);
    expect(second).toHaveLength(2);
    expect(second[0]).toEqual(second[1]);
  });

  it("keeps the same request after a lost answer, whatever comes next", async () => {
    const turns = [new Response("<html>", { status: 200 }), Response.json({}, { status: 401 }), Response.json({}, { status: 429 })];
    answer = () => turns.shift() ?? {};
    await start("20");
    await user.click(screen.getByRole("button", { name: /^Guardar \d/ }));
    for (let time = 0; time < 3; time += 1) {
      const again = await screen.findByRole("button", { name: "Volver a intentarlo" });
      expect(screen.getByLabelText(/^Importe/).closest("fieldset")!.disabled).toBe(true);
      await user.click(again);
    }
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/guardado: 20\s€/));
    expect(paid()).toHaveLength(4);
    expect(new Set(paid().map(({ key }) => key)).size).toBe(1);
  });

  it("cannot be left halfway while it saves", async () => {
    let free: (value: unknown) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => (free = resolve))));
    await start("20");
    await user.click(screen.getByRole("button", { name: /^Guardar \d/ }));
    for (const name of ["Cancelar", "Ya ha pagado Pilar Vidal", "Recordar a Pilar Vidal"]) expect(screen.getByRole("button", { name })).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("button", { name: "Pagadas (4)" }));
    expect(router.push).not.toHaveBeenCalled();
    free(Response.json({ ok: true, data: {} }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/guardado/));
  });

  it("lets her correct what the server refuses before saving anything", async () => {
    answer = () => Response.json({ detail: "La fecha del pago no puede estar en el futuro" }, { status: 422 });
    await start("45");
    await user.click(screen.getByRole("button", { name: /^Guardar \d/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("La fecha del pago no puede estar en el futuro");
    expect(screen.getByLabelText(/^Importe/).closest("fieldset")!.disabled).toBe(false);
    // Somebody else may have changed it: the list is read again.
    expect(router.refresh).toHaveBeenCalled();
  });
});

describe("reminding", () => {
  it("shows the message before sending it, only for what is late", async () => {
    answer = (url) => (url.endsWith("/preview") ? { samples: [{ recipient: "p***@example.invalid", chargeCount: 2, subject: "Cuota pendiente", text: "Hola, Pilar" }] } : { sent: 2, failed: 0 });
    render(<ClubFees {...props()} />);
    await user.click(screen.getByRole("button", { name: "Recordar a Pilar Vidal" }));
    expect(await screen.findByText("Hola, Pilar")).toBeTruthy();
    expect(screen.getByText("Correo para Pilar Vidal, p***@example.invalid")).toBeTruthy();
    expect(asked).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Enviar por correo" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Recordatorio enviado a Pilar Vidal."));
    expect(asked[1]!.body.selection).toEqual({ kind: "charges", chargeIds: ["c1", "c2"] });
  });

  it("says why somebody cannot be reminded instead of offering it", () => {
    const recent = { can: false, why: "recently_reminded" as const, last: "2026-12-20T10:00:00Z" };
    const view = render(<ClubFees {...props({ reminders: { more: false, of: { c1: recent, c2: recent } } })} />);
    expect(screen.getByText("Recordado el 20 de diciembre")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Recordar/ })).toBeNull();
    // What can be put right leads to where it is.
    const without = { can: false, why: "no_email" as const, last: null };
    view.rerender(<ClubFees {...props({ reminders: { more: false, of: { c1: without, c2: without } } })} />);
    expect(screen.getByRole("link", { name: "Falta su teléfono o su correo para recordarle" }).getAttribute("href")).toBe("/owner/athletes?organizationId=org&athleteId=Alma");
    view.rerender(<ClubFees {...props({ reminders: null })} />);
    expect(screen.queryByRole("button", { name: /Recordar/ })).toBeNull();
    // In a big club not everything is read: the message itself will say.
    view.rerender(<ClubFees {...props({ reminders: { more: true, of: {} } })} />);
    expect(screen.getByRole("button", { name: "Recordar a Pilar Vidal" })).toBeTruthy();
  });
});

describe("reminding by WhatsApp", () => {
  const phones = { vidal: "+34 600 000 000" };
  const link = () => screen.getByRole("link", { name: "Abrirlo en WhatsApp" }).getAttribute("href")!;

  it("has the message ready for who has no e-mail, with what is late and nothing else, and sends nothing itself", async () => {
    const without = { can: false, why: "no_email" as const, last: null };
    render(<ClubFees {...props({ phones, clubName: "Club Marea", reminders: { more: false, of: { c1: without, c2: without, c3: without } } })} />);
    expect(screen.queryByText(/para recordarle/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Recordar a Pilar Vidal" }));
    const url = new URL(link());
    expect(url.origin + url.pathname).toBe("https://wa.me/34600000000");
    expect(url.searchParams.get("text")!.replace(/\s/g, " ")).toBe(
      "Hola, Pilar. Te escribimos de Club Marea. Queda pendiente la cuota de diciembre de Alma Vidal y Noa Vidal: 90 €. Se podía pagar hasta el 5 de diciembre. Si ya lo has pagado, no hagas caso de este mensaje. ¡Gracias!"
    );
    expect(screen.queryByRole("button", { name: "Enviar por correo" })).toBeNull();
    expect(asked).toEqual([]);
  });

  it("goes beside the e-mail when there are both", async () => {
    answer = () => ({ samples: [{ recipient: "p***@example.invalid", chargeCount: 2, subject: "Cuota pendiente", text: "Hola, Pilar" }] });
    render(<ClubFees {...props({ phones })} />);
    await user.click(screen.getByRole("button", { name: "Recordar a Pilar Vidal" }));
    expect(await screen.findByRole("button", { name: "Enviar por correo" })).toBeTruthy();
    expect(link()).toContain("wa.me/34600000000");
  });

  it("is not for who pays with an automatic charge, nor for a telephone without its country", () => {
    const itself = { can: false, why: "automatic_collection" as const, last: null };
    const view = render(<ClubFees {...props({ phones, reminders: { more: false, of: { c1: itself, c2: itself, c3: itself } } })} />);
    expect(screen.queryByRole("button", { name: /Recordar/ })).toBeNull();
    view.rerender(<ClubFees {...props({ phones: { vidal: "600000000" }, reminders: null })} />);
    expect(screen.queryByRole("button", { name: /Recordar/ })).toBeNull();
    // Not known if it is charged by itself: it is not offered.
    view.rerender(<ClubFees {...props({ phones, reminders: { more: true, of: {} } })} />);
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
  });

  it("says the last day as it is at the club, not in Madrid", () => {
    const family = { ...VIDAL, charges: [charge("m", "Alma", 4500, "2027-01-01", false, { dueAt: "2027-01-06T05:59:59Z" })] };
    expect(reminderText(family, { timezone: "America/Mexico_City" })).toContain("hasta el 5 de enero");
  });
});

describe("a payment written by mistake", () => {
  const PAID = { familyId: "ros", payerName: "Ana Ros", athletes: [{ athleteId: "Eva", name: "Eva Ros", groupIds: ["base"] }], currency: "EUR", paidCents: 4500, lastPaidAt: "2026-12-03T10:00:00Z" };
  const written = { paymentId: "p1", cents: 4500, currency: "EUR", method: "cash", receivedAt: "2026-12-03T10:00:00Z", of: [{ athleteName: "Eva Ros", name: null, month: "2026-12-01" }] };
  const open = () => render(<ClubFees {...props({ canUndo: true, filters: { paid: true, pages: 1 }, paid: { items: [PAID], total: 1, page: 1, pageSize: 100 } })} />);

  it("is taken back after a second press, and says what is owed again", async () => {
    answer = (url) => (url.includes("?") ? { payments: [written] } : { cents: 4500, currency: "EUR", replayed: false });
    open();
    await user.click(screen.getByRole("button", { name: "Ver los pagos de Ana Ros" }));
    expect((await screen.findByRole("list", { name: "Pagos apuntados" })).textContent!.replace(/\s/g, " ")).toContain("45 € en efectivo, 3 de diciembreCuota de diciembre, Eva Ros");
    await user.click(screen.getByRole("button", { name: /Me he equivocado con el pago/ }));
    expect(screen.getByText(/La familia vuelve a deber 45/)).toBeTruthy();
    expect(asked).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Sí, quitarlo" }));
    await screen.findByText(/^Pago de 45\s€ quitado\. Vuelve a salir como pendiente\.$/);
    expect(asked[1]!.body).toEqual({ organizationId: "org", paymentId: "p1" });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("without an answer lets her try the same again and nothing else", async () => {
    answer = (url) => (url.includes("?") ? { payments: [written] } : new Error("offline"));
    open();
    await user.click(screen.getByRole("button", { name: "Ver los pagos de Ana Ros" }));
    await user.click(await screen.findByRole("button", { name: /Me he equivocado con el pago/ }));
    await user.click(screen.getByRole("button", { name: "Sí, quitarlo" }));
    expect(await screen.findByRole("button", { name: "Volver a intentarlo" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "No, dejarlo" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("is also reached from who still owes something else", async () => {
    // Two sisters, one paid by mistake: what is settled is not in what she owes.
    answer = () => ({ payments: [written] });
    render(<ClubFees {...props({ canUndo: true })} />);
    await user.click(screen.getByRole("button", { name: "Ver los pagos de Pilar Vidal" }));
    expect(await screen.findByRole("button", { name: /Me he equivocado con el pago/ })).toBeTruthy();
  });

  it("is not in the demo", () => {
    render(<ClubFees {...props({ filters: { paid: true, pages: 1 }, paid: { items: [PAID], total: 1, page: 1, pageSize: 100 } })} />);
    expect(screen.queryByRole("button", { name: /Ver los pagos/ })).toBeNull();
  });
});
