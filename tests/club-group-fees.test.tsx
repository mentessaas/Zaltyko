// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { feeEffects, firstMonth, GroupFees, type GroupFeesProps } from "@/components/club/fees/GroupFees";
import { keepListFees } from "@/lib/club-ui/list-fees";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { MonthlyFeePreview } from "@/modules/groups/domain/group-monthly-fee";
import type { GroupFeeLine } from "@/modules/owner-directory/application/group-fees";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }, { id: "nuevo" }]);
const group = (groupId: string, name: string, extra: Partial<GroupFeeLine> = {}): GroupFeeLine => ({
  groupId, name, locationId: "l", look: looks.get(groupId)!, gymnasts: 3, hasClasses: true, fee: null, needsReview: false, ...extra,
});
const props = (extra: Partial<GroupFeesProps> = {}): GroupFeesProps => ({
  organizationId: "org", locationId: null, siteNames: { l: "Norte" },
  fees: { currency: "EUR", groups: [group("base", "Base 3", { fee: { amountCents: 4000, currency: "EUR" } }), group("mini", "Mini"), group("nuevo", "Nuevo", { hasClasses: false, gymnasts: 1 })] },
  ...extra,
});
const PREVIEW: MonthlyFeePreview = {
  groupId: "mini", amountCents: 4500, currency: "EUR", currentAmountCents: null,
  members: [
    { athleteId: "a", athleteName: "Alma Vidal", classesWithoutFee: 0, change: "starts", from: "2026-12-01" },
    { athleteId: "b", athleteName: "Bea León", classesWithoutFee: 0, change: "starts", from: "2026-12-01" },
    { athleteId: "c", athleteName: "Carla Ruiz", classesWithoutFee: 0, change: "starts", from: "2026-12-10" },
    { athleteId: "d", athleteName: "Dana Gil", classesWithoutFee: 0, change: "changes", from: "2027-01-01", currentAmountCents: 4000, alreadySet: null },
    { athleteId: "e", athleteName: "Eva Mas", classesWithoutFee: 0, change: "none", reason: "other_fee", currentAmountCents: 3000 },
    { athleteId: "f", athleteName: "Fani Sol", classesWithoutFee: 0, change: "none", reason: "other_fee", currentAmountCents: null },
    { athleteId: "g", athleteName: "Gala Rey", classesWithoutFee: 0, change: "none", reason: "not_in_classes", currentAmountCents: null },
  ],
};

let answer: (method: string, url: string) => unknown;
let asked: Array<{ method: string; url: string; body?: unknown; key?: string }>;
const user = userEvent.setup();
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  asked = [];
  localStorage.clear();
  router.refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    asked.push({ method, url, body: init?.body && JSON.parse(String(init.body)), key: (init?.headers as Record<string, string> | undefined)?.["idempotency-key"] });
    const result = answer(method, url);
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const saves = () => asked.filter(({ method }) => method === "PUT");
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
const typeFee = async (name: string, amount: string) => {
  await user.click(screen.getByRole("button", { name }));
  await user.clear(screen.getByLabelText(/^Cada mes/));
  await user.type(screen.getByLabelText(/^Cada mes/), amount);
  await user.click(screen.getByRole("button", { name: "Ver a quién le cambia" }));
};

describe("what each group pays", () => {
  it("only counts whole months: a first day after the 1st is invoiced from the next one", () => {
    expect(["2026-12-01", "2026-12-10", "2027-01-31"].map(firstMonth)).toEqual(["2026-12-01", "2027-01-01", "2027-02-01"]);
  });

  it("says the same thing once, with everybody it happens to", () => {
    expect(feeEffects(PREVIEW).map(({ what, count, who }) => [plain(what), count, plain(who)])).toEqual([
      ["45 € desde diciembre", 2, "Alma Vidal y Bea León"],
      ["45 € desde enero", 1, "Carla Ruiz"],
      ["De 40 € a 45 € desde enero", 1, "Dana Gil"],
      ["No cambia: ya tienen otra cuota", 2, "Eva Mas (30 €) y Fani Sol"],
      ["Sin cuota todavía: no están en ninguna clase", 1, "Gala Rey"],
    ]);
  });

  it("tells a change that was already set, and whose fee is held back by another class", () => {
    const members: MonthlyFeePreview["members"] = [
      { athleteId: "d", athleteName: "Dana Gil", classesWithoutFee: 0, change: "changes", from: "2027-02-01", currentAmountCents: 4000, alreadySet: { from: "2027-01-01", amountCents: 4200 } },
      { athleteId: "a", athleteName: "Alma Vidal", classesWithoutFee: 1, change: "starts", from: "2026-12-01" },
    ];
    expect(feeEffects({ ...PREVIEW, members }).map(({ what, who }) => [plain(what), plain(who)])).toEqual([
      ["De 42 € a 45 € desde febrero, porque enero ya estaba cambiado", "Dana Gil"],
      ["45 € desde diciembre", "Alma Vidal"],
      ["Su cuota no saldrá todavía: tienen otra clase sin cuota", "Alma Vidal"],
    ]);
  });

  it("does not say that who left her classes with a fee has none", () => {
    const members: MonthlyFeePreview["members"] = [
      { athleteId: "a", athleteName: "Alma Vidal", classesWithoutFee: 0, change: "none", reason: "not_in_classes", currentAmountCents: 5400 },
    ];
    expect(feeEffects({ ...PREVIEW, members }).map(({ what, who }) => [what, plain(who)])).toEqual([
      ["No cambia: no están en sus clases y siguen con la suya", "Alma Vidal (54 €)"],
    ]);
  });

  it("says when a mistyped fee is put right at once", () => {
    const members: MonthlyFeePreview["members"] = [
      { athleteId: "a", athleteName: "Alma Vidal", classesWithoutFee: 0, change: "corrected", from: "2026-12-01", currentAmountCents: 5400 },
    ];
    expect(feeEffects({ ...PREVIEW, members }).map(({ what }) => plain(what))).toEqual(["Corregida: 45 € desde diciembre, y no 54 €"]);
  });

  it("shows the amount of each group, and sends one without classes to the timetable", () => {
    render(<GroupFees {...props()} />);
    const rows = screen.getAllByRole("listitem");
    expect(plain(rows[0]!.textContent)).toContain("40 €al mes");
    expect(within(rows[1]!).getByRole("button", { name: "Poner cuota: Mini" })).toBeTruthy();
    expect(within(rows[2]!).queryByRole("button")).toBeNull();
    expect(within(rows[2]!).getByRole("link", { name: "crea antes su clase: Nuevo" }).getAttribute("href")).toBe("/owner/calendar?organizationId=org");
  });

  it("proposes what her list said, and she still sees who it changes for", async () => {
    keepListFees("org", [{ group: "mini", fee: "45 €" }, { group: "mini", fee: "45" }, { group: "base 3", fee: "99" }]);
    answer = () => PREVIEW;
    render(<GroupFees {...props()} />);
    expect(plain((await screen.findByText(/^En tu lista:/)).textContent)).toBe("En tu lista: 45 €");
    await user.click(screen.getByRole("button", { name: "Poner cuota: Mini" }));
    expect(screen.getByLabelText(/^Cada mes/)).toHaveProperty("value", "45");
    expect(asked).toEqual([]);
  });

  it("does not choose for her when her list has two prices for a group", async () => {
    keepListFees("org", [{ group: "mini", fee: "45" }, { group: "mini", fee: "30" }, { group: "mini", fee: "consultar" }]);
    render(<GroupFees {...props()} />);
    expect(plain((await screen.findByText(/^En tu lista:/)).textContent)).toBe("En tu lista: 30 € y 45 €");
    await user.click(screen.getByRole("button", { name: "Poner cuota: Mini" }));
    expect(screen.getByLabelText(/^Cada mes/)).toHaveProperty("value", "");
  });

  it("does not save until she has seen who it changes for", async () => {
    answer = (method) => (method === "PUT" ? { ...PREVIEW, pricePlanId: "p", replayed: false } : PREVIEW);
    render(<GroupFees {...props()} />);
    await typeFee("Poner cuota: Mini", "45");
    expect(await screen.findByText("Dana Gil")).toBeTruthy();
    expect(asked).toEqual([{ method: "GET", url: "/api/v1/owner/groups/mini/monthly-fee?organizationId=org&amountCents=4500", body: undefined, key: undefined }]);

    // Another amount is another question.
    await user.type(screen.getByLabelText(/^Cada mes/), "0");
    expect(screen.queryByText("Dana Gil")).toBeNull();
    await user.type(screen.getByLabelText(/^Cada mes/), "{Backspace}{Enter}");
    await user.dblClick(await screen.findByRole("button", { name: /^Guardar 45\s€ al mes$/ }));
    expect(plain((await screen.findByText(/^Mini:/)).textContent)).toBe("Mini: 45 € al mes. Cambia para 4 gimnastas.");
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toMatchObject({ url: "/api/v1/owner/groups/mini/monthly-fee", body: { organizationId: "org", amountCents: 4500 } });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("asks for an amount, and never sends one that is not", async () => {
    render(<GroupFees {...props()} />);
    for (const wrong of ["abc", "0", "55,555"]) {
      await typeFee("Poner cuota: Mini", wrong);
      expect(screen.getByRole("alert").textContent).toBe("Eso no es un precio. Escríbelo así: 55 o 55,50.");
      await user.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Poner cuota: Mini");
    }
    expect(asked).toHaveLength(0);
  });

  it("repeats the same request after a lost answer, and looks again after a refusal", async () => {
    let reply = () => Response.json({}, { status: 503 });
    answer = (method) => (method === "PUT" ? reply() : PREVIEW);
    render(<GroupFees {...props()} />);
    await typeFee("Poner cuota: Mini", "45");
    const save = { name: /^Guardar 45/ };
    await user.click(await screen.findByRole("button", save));
    await screen.findByRole("alert");
    reply = () => Response.json({ detail: "El grupo ha cambiado." }, { status: 409 });
    await user.click(screen.getByRole("button", save));
    expect(await screen.findByText("El grupo ha cambiado.")).toBeTruthy();
    expect(screen.queryByRole("button", save)).toBeNull();
    expect(new Set(saves().map(({ key }) => key)).size).toBe(1);
    // What she looks at again is another request.
    await user.click(screen.getByRole("button", { name: "Ver a quién le cambia" }));
    await user.click(await screen.findByRole("button", save));
    expect(new Set(saves().map(({ key }) => key)).size).toBe(2);
  });

  it("reads the amounts again when she leaves after a lost answer: it may be saved", async () => {
    answer = (method) => (method === "PUT" ? Response.json({}, { status: 503 }) : PREVIEW);
    render(<GroupFees {...props()} />);
    await typeFee("Poner cuota: Mini", "45");
    await user.click(await screen.findByRole("button", { name: /^Guardar 45/ }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says when a class was added since, and writes nothing in a read-only club", () => {
    publishOwnerPlanUsage("full", { readOnly: true, planCode: "free" });
    const fees = { currency: "EUR", groups: [group("base", "Base 3", { fee: { amountCents: 4000, currency: "EUR" }, needsReview: true })] };
    render(<GroupFees {...props({ organizationId: "full", fees })} />);
    expect(screen.getByText("Quien entre ahora no tendrá cuota. Vuelve a guardarla.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /cuota/ })).toBeNull();
  });
});
