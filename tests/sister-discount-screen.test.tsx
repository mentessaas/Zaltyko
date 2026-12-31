// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { FamilyFees } from "@/components/club/family/FamilyFees";
import { type DiscountHome, SisterDiscount, type SisterDiscountProps } from "@/components/club/fees/SisterDiscount";
import { TO_BEGIN } from "@/modules/sister-discount/domain/sister-discount";

const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const girl = (name: string, cents: number, course = 0) => ({ athleteId: name, name, group: "Base 4", cents: course ? course / 10 : cents, pays: course || cents, course: course > 0 });
const HOMES: DiscountHome[] = [
  { familyId: id(1), payer: "Raquel Moreno", sisters: [girl("Bea", 6_000), girl("Ana", 7_500), girl("Carla", 5_050)] },
  { familyId: id(2), payer: null, sisters: [girl("Sol", 6_000), girl("Luz", 0, 42_000)] },
];
const props = (extra: Partial<SisterDiscountProps> = {}): SisterDiscountProps => ({ organizationId: id(9), currency: "EUR", kept: { seen: null, rule: null }, homes: HOMES, from: "febrero", enrolment: true, readOnly: false, onSaved: vi.fn(), ...extra });

let asked: Array<{ url: string; method: string; body: Record<string, unknown> }>;
let answer: () => Response;
beforeEach(() => {
  asked = [];
  answer = () => Response.json({ ok: true, data: { saved: true } });
  // jsdom has no dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    asked.push({ url, method: init.method!, body: JSON.parse(String(init.body)) });
    return answer();
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const open = async (name = "Poner un descuento") => {
  await userEvent.click(screen.getByRole("button", { name }));
  return within(screen.getByRole("dialog"));
};

describe("less for the sisters, on the screen of the club", () => {
  it("shows every home before and after, and what the club stops charging", async () => {
    render(<SisterDiscount {...props()} />);
    expect(plain(document.body.textContent)).toContain("Tienes 2 familias con hermanas.");
    const form = await open();
    const text = () => plain(screen.getByRole("dialog").textContent);
    // Ana whole, Bea 60 → 54, Carla 50,50 → 40,40; Luz pays 420 € for her course → 378 €.
    for (const said of ["Raquel Moreno", "Familia de Sol", "75 €", "Antes 60 €54 €", "Antes 50,50 €40,40 €", "Antes 420 €378 €"]) expect(text()).toContain(said);
    expect(plain(form.getByRole("status").textContent)).toBe("Dejas de cobrar 16,10 € al mes y 42 € en el curso. Empieza con las cuotas de febrero. Las que ya están preparadas no cambian.");
    await userEvent.click(form.getByRole("button", { name: "No ponérselo a esta familia: Familia de Sol" }));
    expect(plain(form.getByRole("status").textContent)).toContain("Dejas de cobrar 16,10 € al mes.");
    await userEvent.click(form.getByRole("button", { name: "Para todas las hermanas" }));
    // Three: 20 % each. 15 + 12 + 10,10.
    expect(plain(form.getByRole("status").textContent)).toContain("37,10 € al mes");
    expect(form.getByLabelText(/Si son dos/)).toBeTruthy();
  });

  it("lists the sisters in the order in which they pay less, also with the same fee", async () => {
    render(<SisterDiscount {...props({ homes: [{ familyId: id(3), payer: "Raquel", sisters: [girl("Vega", 3_500), girl("Abril", 3_500), girl("Martina", 4_200)] }] })} />);
    await open();
    expect(plain(screen.getByRole("dialog").textContent)).toMatch(/Martina.*42 €.*Abril.*10 % por hermana.*31,50 €.*Vega.*20 % por hermana.*28 €/);
  });

  it("saves once what is on the screen", async () => {
    const onSaved = vi.fn();
    render(<SisterDiscount {...props({ onSaved })} />);
    const form = await open();
    await userEvent.clear(form.getByLabelText(/La segunda/));
    await userEvent.type(form.getByLabelText(/La segunda/), "7,5");
    await userEvent.click(form.getByRole("button", { name: "Sí" }));
    await userEvent.click(form.getByRole("button", { name: "No ponérselo a esta familia: Raquel Moreno" }));
    await userEvent.dblClick(form.getByRole("button", { name: "Guardar" }));
    expect(asked).toEqual([{ url: "/api/v1/owner/sister-discount", method: "PUT", body: { organizationId: id(9), seen: null, rule: { who: "next", second: 7.5, third: 20, enrolment: true, except: [id(1)] } } }]);
    expect(onSaved).toHaveBeenCalledWith("Descuento guardado. Saldrá solo en las cuotas de febrero.");
  });

  it("says what is wrong with a percentage, and what the server says", async () => {
    render(<SisterDiscount {...props()} />);
    const form = await open();
    const second = form.getByLabelText(/La segunda/);
    await userEvent.clear(second);
    expect(form.getByRole("status").textContent).toContain("Escribe los porcentajes para ver cuánto es.");
    await userEvent.click(form.getByRole("button", { name: "Guardar" }));
    expect(form.getByRole("alert").textContent).toContain("entre 1 y 99");
    expect(document.activeElement).toBe(second);
    expect(asked).toEqual([]);
    await userEvent.type(second, "10");
    answer = () => Response.json({ detail: "Alguien del club ha cambiado esto mientras lo mirabas." }, { status: 409 });
    await userEvent.click(form.getByRole("button", { name: "Guardar" }));
    expect((await form.findByRole("alert")).textContent).toContain("Alguien del club ha cambiado esto");
  });

  it("says what there is, lets it be taken away, and only reads for who cannot change it", async () => {
    const kept = { seen: id(5), rule: { ...TO_BEGIN, except: [id(2)] } };
    const { rerender } = render(<SisterDiscount {...props({ kept })} />);
    expect(plain(document.body.textContent)).toContain("La segunda paga un 10 % menos, y desde la tercera, un 20 %.");
    expect(plain(document.body.textContent)).toContain("Es para 1 familia. Dejas de cobrar 16,10 € al mes.");
    const form = await open("Cambiar el descuento");
    await userEvent.click(form.getByRole("button", { name: "Quitar el descuento" }));
    expect(asked[0]!.body).toEqual({ organizationId: id(9), seen: id(5), rule: null });
    rerender(<SisterDiscount {...props({ kept, readOnly: true })} />);
    expect(screen.queryByRole("button", { name: "Cambiar el descuento" })).toBeNull();
    rerender(<SisterDiscount {...props({ readOnly: true })} />);
    expect(screen.queryByRole("heading", { name: "Descuento por hermanas" })).toBeNull();
  });

  it("works for a club without sisters yet", async () => {
    render(<SisterDiscount {...props({ homes: [], enrolment: false })} />);
    expect(document.body.textContent).toContain("Todavía no hay familias con dos hermanas que paguen cuota.");
    const form = await open();
    expect(form.getByRole("heading", { name: "Todavía no hay hermanas con cuota" })).toBeTruthy();
    expect(form.queryByText("¿También en la matrícula?")).toBeNull();
    await userEvent.click(form.getByRole("button", { name: "Guardar" }));
    expect(asked).toHaveLength(1);
  });
});

describe("less for the sisters, for the family", () => {
  const seen = (from: string | null) => {
    render(<FamilyFees academies={[{ organizationId: "o", organizationName: "Club Prueba", timezone: "Europe/Madrid", fees: [] }] as never} owners={{}} automaticPayments={{}} automaticCollection={{}} automaticCollectionModes={{ open: false } as never} sepaCollectsAutomatically={false} receiptLinks={{}} coming={{}}
      discounts={{ o: [{ name: "Martina Moreno", percentOff: 10, from }, { name: "Lola Moreno", percentOff: 20, from }] }} now={new Date("2026-12-31T10:00:00Z")} />);
    return plain(document.body.textContent);
  };
  it("says who pays less, and from when if it is not yet", () => {
    expect(seen(null)).toContain("Descuento por hermanas: Martina paga un 10 % menos y Lola paga un 20 % menos. Ya está quitado de su cuota.");
    cleanup();
    expect(seen("2027-01")).toContain("Martina paga un 10 % menos y Lola paga un 20 % menos desde enero.");
  });
});
