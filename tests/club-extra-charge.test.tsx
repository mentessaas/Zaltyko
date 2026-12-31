// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ExtraCharge, type ExtraChargeProps } from "@/components/club/fees/ExtraCharge";
import { ThingTiles, UndoThing } from "@/components/club/fees/ExtraThings";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { ExtraThing } from "@/modules/extra-charges/application/extra-charges";
import type { ExtraGymnast, ExtraKind } from "@/modules/extra-charges/domain/extra-charge";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }]);
const girl = (name: string, group: string, extra: Partial<ExtraGymnast> = {}): ExtraGymnast => ({
  athleteId: `a-${name}`, name, groupIds: [group], locationId: "l", familyId: `f-${name}`, payerName: `Madre de ${name}`, familyPayerId: `p-${name}`, twoFamilies: false, since: "2026-09-01", ...extra,
});
const GIRLS = [girl("Alma", "base", { since: "2025-09-01", familyId: "f-Vidal" }), girl("Noa", "base", { familyId: "f-Vidal" }), girl("Leo", "mini")];
const props = (kind: ExtraKind | null, extra: Partial<ExtraChargeProps> = {}, options: Partial<ExtraChargeProps["options"]> = {}): ExtraChargeProps => ({
  organizationId: "org", locationId: null, kind, today: "2026-12-28",
  options: { gymnasts: GIRLS, has: [], last: {}, currency: "EUR", course: { start: 9, end: 6, ask: 5 }, ...options },
  groups: [{ groupId: "base", name: "Base 3", look: looks.get("base")! }, { groupId: "mini", name: "Mini", look: looks.get("mini")! }],
  ...extra,
});

let answer: (body: Record<string, unknown>) => unknown;
let asked: Array<{ method: string; body: Record<string, unknown>; key?: string }>;
const user = userEvent.setup();
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("scrollTo", vi.fn());
  localStorage.clear();
  asked = [];
  answer = (body) => ({ gymnasts: (body.athleteIds as string[]).length, families: 2, totalCents: body.expectedCents });
  router.refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    asked.push({ method: init.method!, body, key: (init.headers as Record<string, string>)["idempotency-key"] });
    const result = answer(body);
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
const send = () => user.click(screen.getByRole("button", { name: /^(Preparar|Volver a intentarlo)/ }));
const form = () => plain(document.querySelector("form")!.textContent);

describe("«Cobrar otra cosa»", () => {
  it("begins by asking what, each with its own address", () => {
    render(<ExtraCharge {...props(null)} />);
    expect(screen.getAllByRole("listitem").map((one) => within(one).getByRole("link").getAttribute("href"))).toEqual(
      ["enrolment", "licence", "competition", "kit", "other"].map((kind) => `/owner/payments?organizationId=org&vista=cobrar&que=${kind}`)
    );
    expect(document.querySelectorAll("input, form")).toHaveLength(0);
  });

  it("prepares the enrolment of the whole club with a price and a tap", async () => {
    render(<ExtraCharge {...props("enrolment")} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Matrícula 2026-27");
    expect(screen.queryByLabelText("Cómo se llama")).toBeNull();
    await user.type(screen.getByLabelText(/Cuánto paga cada una/), "30,50");
    expect(form()).toContain("3 gimnastas, 2 familias");
    expect(form()).toContain("91,50 €");
    await user.click(screen.getByRole("button", { name: "Preparar 3 matrículas" }));
    expect(await screen.findByRole("heading", { name: "3 matrículas preparadas" })).toBeTruthy();
    expect(asked).toHaveLength(1);
    expect(asked[0]!.body).toEqual({ organizationId: "org", locationId: null, kind: "enrolment", name: "Matrícula 2026-27", cents: 3050, returningCents: null, federationCents: null, dueDate: "2027-01-12", athleteIds: ["a-Alma", "a-Noa", "a-Leo"], expectedCents: 9150 });
    expect(plain(document.body.textContent)).toContain("No se ha cobrado a nadie");
  });

  it("begins with the name the club has already given it this season", () => {
    render(<ExtraCharge {...props("enrolment", {}, { enrolmentName: "Inscripción del curso", has: [{ kind: "enrolment", name: "inscripción del curso", athleteIds: ["a-Alma", "a-Noa", "a-Leo"] }] })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Inscripción del curso");
    expect(form()).toContain("Todas la tienen ya");
  });

  it("asks less of whoever was already here", async () => {
    render(<ExtraCharge {...props("enrolment")} />);
    await user.type(screen.getByLabelText(/Cuánto paga cada una/), "30");
    await user.click(screen.getByRole("button", { name: "Otro precio a quien ya estaba" }));
    await user.clear(screen.getByLabelText(/Quien ya estaba/));
    await user.type(screen.getByLabelText(/Quien ya estaba/), "20");
    expect(form()).toContain("80 €");
    await send();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.body).toMatchObject({ cents: 3000, returningCents: 2000, expectedCents: 8000 });
  });

  it("says one thing that is missing, in its place, and asks nothing of the server", async () => {
    render(<ExtraCharge {...props("competition")} />);
    const missing = async (said: string) => {
      await send();
      expect(screen.getAllByRole("alert").map((one) => one.textContent)).toEqual([said]);
    };
    await missing("Escribe cuál es.");
    await user.type(screen.getByLabelText(/Qué competición/), "Trofeo de Reyes");
    await missing("Escribe cuánto es.");
    for (const wrong of ["0", "-5", "abc", "1,234"]) {
      await user.clear(screen.getByLabelText(/Cuánto paga/));
      await user.type(screen.getByLabelText(/Cuánto paga/), wrong);
      await missing("Eso no es un precio. Escríbelo así: 30 o 30,50.");
    }
    await user.clear(screen.getByLabelText(/Cuánto paga/));
    await user.type(screen.getByLabelText(/Cuánto paga/), "50000");
    await send();
    expect(plain(screen.getByRole("alert").textContent)).toBe("Como mucho, 5000 €.");
    await user.clear(screen.getByLabelText(/Cuánto paga/));
    await user.type(screen.getByLabelText(/Cuánto paga/), "15");
    // Nobody is chosen for her: only whoever goes pays a competition.
    await missing("Toca los grupos que lo pagan.");
    await user.click(screen.getByRole("button", { name: /Mini/ }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(asked).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Preparar 1 inscripción" }));
    expect(await screen.findByRole("heading", { name: "1 inscripción preparada" })).toBeTruthy();
  });

  it("begins the licence with the last price and says what goes to the federation", async () => {
    render(<ExtraCharge {...props("licence", {}, { last: { licence: { cents: 6000, federationCents: 5000 } } })} />);
    await user.click(screen.getByRole("button", { name: /Base 3/ }));
    expect(form()).toContain("Lo de la última vez");
    expect(form()).toContain("A la federación le pagas 100 €");
    await send();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.body).toMatchObject({ name: "Licencia 2027", cents: 6000, federationCents: 5000, expectedCents: 12000 });
  });

  it("does not charge again whoever has it, and lets one out", async () => {
    render(<ExtraCharge {...props("enrolment", {}, { has: [{ kind: "enrolment", name: "matrícula 2026-27", athleteIds: ["a-Alma"] }] })} />);
    expect(form()).toContain("Una ya la tiene: no se cobra otra vez.");
    await user.type(screen.getByLabelText(/Cuánto paga/), "30");
    await user.click(screen.getByRole("button", { name: "Quitar a alguna" }));
    expect(screen.queryByRole("button", { name: "Alma" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Noa" }));
    await send();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.body).toMatchObject({ athleteIds: ["a-Leo"], expectedCents: 3000 });
  });

  it("says at once that everybody has it, before anything is touched", () => {
    render(<ExtraCharge {...props("enrolment", {}, { has: [{ kind: "enrolment", name: "Matrícula 2026-27", athleteIds: GIRLS.map(({ athleteId }) => athleteId) }] })} />);
    // In the bar, which is always in sight.
    expect(plain(document.querySelector("[data-bar]")!.textContent)).toContain("Todas la tienen ya.");
    expect(form()).not.toContain("Quitar a alguna");
  });

  it("leaves out, and says so, whoever has nobody to pay for her", async () => {
    render(<ExtraCharge {...props("enrolment", {}, { gymnasts: [...GIRLS, girl("Zoe", "mini", { familyId: null, familyPayerId: null, payerName: null })] })} />);
    expect(form()).toContain("3 gimnastas, 2 familias");
    const out = screen.getByRole("region", { name: "Falta quién paga" });
    expect(within(out).getByRole("link", { name: "Zoe" }).getAttribute("href")).toBe("/owner/athletes?organizationId=org&athleteId=a-Zoe");
  });

  it("sends the same again when there was no answer, and asks afresh when the server says no", async () => {
    render(<ExtraCharge {...props("enrolment")} />);
    await user.type(screen.getByLabelText(/Cuánto paga/), "30");
    answer = () => new TypeError("Failed to fetch");
    await send();
    await screen.findByRole("button", { name: "Volver a intentarlo" });
    answer = () => Response.json({ detail: "Algo ha cambiado mientras lo preparabas. Míralo otra vez." }, { status: 409 });
    await send();
    expect((await screen.findByRole("alert")).textContent).toBe("Algo ha cambiado mientras lo preparabas. Míralo otra vez.");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    answer = (body) => ({ gymnasts: 3, families: 2, totalCents: body.expectedCents });
    await send();
    await screen.findByRole("heading", { name: "3 matrículas preparadas" });
    expect(asked.map(({ key }) => key)).toEqual([asked[0]!.key, asked[0]!.key, expect.not.stringContaining(asked[0]!.key!)]);
  });

  it("goes on from the part that failed in a big club, without repeating the ones that are written", async () => {
    const many = Array.from({ length: 130 }, (_, index) => girl(`G${index}`, "base"));
    render(<ExtraCharge {...props("enrolment", {}, { gymnasts: many })} />);
    await user.type(screen.getByLabelText(/Cuánto paga/), "10");
    let calls = 0;
    answer = (body) => (++calls === 2 ? new TypeError("Failed to fetch") : { gymnasts: (body.athleteIds as string[]).length, families: (body.athleteIds as string[]).length, totalCents: body.expectedCents });
    await send();
    await screen.findByRole("button", { name: "Volver a intentarlo" });
    // Sixty are written: with another name they would be charged twice, so nothing can be changed until there is an answer.
    expect(plain(screen.getByRole("alert").textContent)).toContain("Ya hay 60 preparadas: no se repiten.");
    expect(screen.queryByRole("button", { name: "Cambiar el nombre" })).toBeNull();
    expect((screen.getByLabelText(/Cuánto paga/) as HTMLInputElement).readOnly).toBe(true);
    expect((screen.getByRole("button", { name: /Base 3/ }) as HTMLButtonElement).disabled).toBe(true);
    await send();
    expect(await screen.findByRole("heading", { name: "130 matrículas preparadas" })).toBeTruthy();
    expect(asked.map(({ body }) => (body.athleteIds as string[]).length)).toEqual([60, 60, 60, 10]);
    expect(asked[1]!.key).toBe(asked[2]!.key);
    expect(new Set(asked.map(({ key }) => key)).size).toBe(3);
    expect(plain(document.body.textContent)).toContain("1300 € de 130 familias");
  });
});

it("keeps the name, and counts them all, when the server refuses a later part", async () => {
  const many = Array.from({ length: 100 }, (_, index) => girl(`G${index}`, "base"));
  const { rerender } = render(<ExtraCharge {...props("other", {}, { gymnasts: many })} />);
  await user.type(screen.getByLabelText(/Qué es/), "Campus");
  await user.type(screen.getByLabelText(/Cuánto paga/), "10");
  await user.click(screen.getByRole("button", { name: /Base 3/ }));
  let calls = 0;
  answer = (body) => (++calls === 2 ? Response.json({ detail: "Algo ha cambiado." }, { status: 409 }) : { gymnasts: (body.athleteIds as string[]).length, families: 1, totalCents: body.expectedCents });
  await send();
  expect(plain((await screen.findByRole("alert")).textContent)).toBe("Algo ha cambiado. Ya hay 60 preparados: no se repiten.");
  rerender(<ExtraCharge {...props("other", {}, { gymnasts: many, has: [{ kind: "other", name: "campus", athleteIds: many.slice(0, 60).map(({ athleteId }) => athleteId) }] })} />);
  expect((screen.getByLabelText(/Qué es/) as HTMLInputElement).readOnly).toBe(true);
  await user.click(screen.getByRole("button", { name: "Preparar 40 cobros" }));
  expect(await screen.findByRole("heading", { name: "100 cobros preparados" })).toBeTruthy();
});

it("sends the same again even if the page changed underneath while there was no answer", async () => {
  const many = Array.from({ length: 100 }, (_, index) => girl(`G${index}`, "base"));
  const lost = girl("Zoe", "base", { familyId: "f-Zoe", familyPayerId: null, payerName: null });
  const { rerender } = render(<ExtraCharge {...props("enrolment", {}, { gymnasts: [...many, lost] })} />);
  await user.type(screen.getByLabelText(/Cuánto paga/), "10");
  let calls = 0;
  answer = (body) => (++calls === 2 ? new TypeError("Failed to fetch") : { gymnasts: (body.athleteIds as string[]).length, families: 1, totalCents: body.expectedCents });
  await send();
  await screen.findByRole("button", { name: "Volver a intentarlo" });
  // Meanwhile somebody says who pays for Zoe, and the first sixty come back as charged.
  rerender(<ExtraCharge {...props("enrolment", {}, { gymnasts: [...many, { ...lost, familyPayerId: "p-Zoe" }], has: [{ kind: "enrolment", name: "matrícula 2026-27", athleteIds: many.slice(0, 60).map(({ athleteId }) => athleteId) }] })} />);
  await send();
  expect(await screen.findByRole("heading", { name: "100 matrículas preparadas" })).toBeTruthy();
  expect(asked.map(({ body }) => (body.athleteIds as string[]).length)).toEqual([60, 40, 40]);
  expect(asked[1]).toEqual(asked[2]);
});

it("does not choose between two homes, and says so", () => {
  render(<ExtraCharge {...props("enrolment", {}, { gymnasts: [...GIRLS, girl("Iris", "mini", { familyId: null, familyPayerId: null, payerName: null, twoFamilies: true })] })} />);
  expect(form()).toContain("Iris se queda fuera: está en dos familias.");
  expect(plain(screen.getByRole("region", { name: "En dos familias" }).textContent)).toContain("Iris está en dos familias a la vez. Zaltyko no elige a cuál cobrárselo");
  expect(screen.queryByRole("region", { name: "Falta quién paga" })).toBeNull();
});

const thing = (extra: Partial<ExtraThing> = {}): ExtraThing => ({ kind: "licence", name: "Licencia 2027", currency: "EUR", families: 3, paidFamilies: 1, billedCents: 18000, outstandingCents: 12000, federationCents: 15000, ...extra });

describe("each thing apart in Cobros", () => {
  it("says what is missing of each one and filters by it", async () => {
    const onFilter = vi.fn();
    const { rerender } = render(<ThingTiles things={[thing(), thing({ kind: "enrolment", name: "Matrícula", outstandingCents: 0, paidFamilies: 3, federationCents: null })]} month="112 €" filter={null} onFilter={onFilter} />);
    expect(screen.getAllByRole("button").map((one) => plain(one.textContent))).toEqual([
      "Cuotas mensuales112 €", "Licencia 2027120 €Ha pagado 1 de 3 familias. A la federación, 150 €", "MatrículaCobradoHan pagado 3 de 3 familias",
    ]);
    await user.click(screen.getByRole("button", { name: /Licencia/ }));
    expect(onFilter).toHaveBeenLastCalledWith({ kind: "licence", name: "Licencia 2027" });
    rerender(<ThingTiles things={[thing()]} month="Cobradas" filter={{ kind: "licence", name: "licencia  2027" }} onFilter={onFilter} />);
    expect(screen.getByRole("button", { name: /Licencia/ }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: /Licencia/ }));
    expect(onFilter).toHaveBeenLastCalledWith(null);
  });

  it("does not say that the months are paid when there has been none", () => {
    render(<ThingTiles things={[thing()]} month={null} filter={null} onFilter={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Cuotas mensuales/ })).toBeNull();
    cleanup();
    // Chosen at another site: it stays, to be able to leave it, and does not say «Cobradas».
    render(<ThingTiles things={[thing()]} month={null} filter="month" onFilter={vi.fn()} />);
    expect(plain(screen.getByRole("button", { name: /Cuotas mensuales/ }).textContent)).toBe("Cuotas mensualesNinguna");
  });

  it("takes a mistake back only after asking, once, and says what stays", async () => {
    const onDone = vi.fn();
    answer = () => ({ undone: 2, kept: 1 });
    render(<UndoThing organizationId="org" locationId="south" thing={thing()} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Me he equivocado con Licencia 2027" }));
    expect(asked).toEqual([]);
    expect(plain(document.body.textContent)).toContain("Lo deben 2 familias: 120 €.");
    await user.dblClick(screen.getByRole("button", { name: "Sí, quitarlo" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(asked).toEqual([{ method: "DELETE", key: undefined, body: { organizationId: "org", locationId: "south", kind: "licence", name: "Licencia 2027" } }]);
    expect(onDone).toHaveBeenCalledWith("Licencia 2027: quitados 2 cobros. Queda 1, que ya tiene algo pagado.");
  });
});

it("lets a club that can only look prepare nothing", () => {
  publishOwnerPlanUsage("org-full", { readOnly: true } as never);
  render(<ExtraCharge {...props("enrolment", { organizationId: "org-full" })} />);
  expect((screen.getByRole("button", { name: /^Preparar/ }) as HTMLButtonElement).disabled).toBe(true);
});
