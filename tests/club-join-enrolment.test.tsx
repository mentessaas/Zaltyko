// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/owner/athletes" }));

import { JoinedWithout } from "@/components/club/fees/JoinedWithout";
import { AddGymnast } from "@/components/club/gymnasts/AddGymnast";
import { JoinEnrolment, type JoinEnrolmentProps } from "@/components/club/gymnasts/JoinEnrolment";
import { resolveLeotards } from "@/lib/club-ui/design";
import { GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { JoinQuestion } from "@/modules/extra-charges/domain/extra-charge";

const question = (extra: Partial<JoinQuestion> = {}): JoinQuestion => ({ name: "Matrícula 2026-27", cents: 3000, currency: "EUR", today: "2026-12-28", payer: null, adults: [], families: [], ...extra });
const SISTERS = [{ familyId: "f-moreno", payer: "Raquel Díaz", gymnasts: ["Vega", "Martina"] }];
const charged = { chargeId: "c1", cents: 3000, currency: "EUR", payer: "Marta Lara", sees: false };
const problem = (status: number, type: string, detail: string, errors?: unknown) => Response.json({ type: `https://zaltyko.com/problems/${type}`, detail, errors }, { status });

type Asked = { method: string; url: string; body: Record<string, unknown>; key?: string };
let answer: (asked: Asked) => unknown;
let asked: Asked[];
const user = userEvent.setup();
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  asked = [];
  answer = () => charged;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const one = { method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(String(init.body)) : {}, key: (init?.headers as Record<string, string> | undefined)?.["idempotency-key"] };
    asked.push(one);
    const result = await answer(one);
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");
const page = () => plain(document.body.textContent);
// Money is written with a space that does not break.
const called = (name: string | RegExp) => (said: string) => (typeof name === "string" ? plain(said) === name : name.test(plain(said)));
const tap = (name: string | RegExp) => user.click(screen.getByRole("button", { name: called(name) }));
const posts = () => asked.filter(({ method }) => method === "POST");
const open = (extra: Partial<JoinEnrolmentProps> = {}, about: Partial<JoinQuestion> = {}) => {
  const spies = { onAnswered: vi.fn(), onAnother: vi.fn(), onClose: vi.fn() };
  render(<JoinEnrolment organizationId="org" locationId={null} girl={{ athleteId: "a1", givenName: "Noelia" }} question={question(about)} joined={{ title: "Noelia ya está en Base 3", text: "Sale en sus listas." }} {...spies} {...extra} />);
  return spies;
};

describe("«¿Le cobras la matrícula?»", () => {
  it("brings the last price and fifteen days, and writes who pays and what she owes with one tap", async () => {
    const { onAnswered } = open();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Noelia ya está en Base 3");
    expect((screen.getByLabelText("Matrícula 2026-27") as HTMLInputElement).value).toBe("30");
    expect(page()).toContain("Puede pagarla hasta el 12 de enero.");
    await user.type(screen.getByLabelText("Quién la paga"), " Marta Lara ");
    await user.type(screen.getByLabelText("Teléfono (opcional)"), "600 11 22 33");
    await tap("Sí, apuntar 30 €");
    expect(await screen.findByRole("heading", { name: "Matrícula apuntada" })).toBe(document.activeElement);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ method: "POST", url: "/api/v1/owner/extra-charges/joining", body: { organizationId: "org", locationId: null, athleteId: "a1", name: "Matrícula 2026-27", cents: 3000, dueDate: "2027-01-12", payer: { name: "Marta Lara", phone: "600 11 22 33" } } });
    expect(page()).toContain("Marta Lara debe 30 € por Noelia. Puede pagarlo hasta el 12 de enero.");
    expect(page()).not.toContain("Ya lo ve en su móvil");
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it("says what is missing where it is missing, before sending anything", async () => {
    open();
    await tap("Sí, apuntar 30 €");
    expect(screen.getByRole("alert").textContent).toBe("Escribe quién la paga.");
    const who = screen.getByLabelText("Quién la paga");
    await waitFor(() => expect(document.activeElement).toBe(who));
    expect(who.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    await user.type(who, "Marta");
    expect(screen.queryByRole("alert")).toBeNull();
    await tap("Sí, apuntar 30 €");
    expect(screen.getByRole("alert").textContent).toBe("Escribe también su apellido.");
    await user.type(who, " Lara");
    const price = screen.getByLabelText("Matrícula 2026-27");
    for (const [text, say] of [["55,555", "Eso no es un precio. Escríbelo así: 30 o 30,50."], ["0", "Eso no es un precio. Escríbelo así: 30 o 30,50."], [" ", "Escribe cuánto es."], ["9999", "Como mucho, 5000 €."]] as const) {
      await user.clear(price);
      await user.type(price, text);
      await tap("Sí, apuntar");
      expect(plain(screen.getByRole("alert").textContent)).toBe(say);
    }
    await user.clear(price);
    await user.type(price, "25,5");
    expect(plain(screen.getByRole("button", { name: /^Sí, apuntar/ }).textContent)).toBe("Sí, apuntar 25,50 €");
    await tap("Cambiar el día");
    const due = screen.getByLabelText("Puede pagarla hasta el");
    await user.clear(due);
    await user.type(due, "2026-12-01");
    await tap(/^Sí, apuntar/);
    expect(screen.getByRole("alert").textContent).toBe("Esa fecha ya ha pasado.");
    expect(asked).toHaveLength(0);
  });

  it("offers whoever pays for her sisters, never chosen, and says what it means", async () => {
    answer = () => ({ ...charged, payer: "Raquel Díaz", sees: true });
    open({}, { families: SISTERS });
    const hers = screen.getByRole("button", { name: /^Raquel Díaz/ });
    expect([hers.getAttribute("aria-pressed"), plain(hers.textContent)]).toEqual(["false", "Raquel DíazYa paga por Vega y Martina, con los mismos apellidos"]);
    expect(screen.queryByLabelText("Nombre y apellidos")).toBeNull();
    await tap("Sí, apuntar 30 €");
    expect(screen.getByRole("alert").textContent).toBe("Toca quién la paga.");
    await user.click(hers);
    expect(page()).toContain("Si te equivocas, se separan desde su ficha.");
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(asked[0]!.body.payer).toEqual({ familyId: "f-moreno" });
    expect(page()).toContain("Raquel Díaz debe 30 € por Noelia. Puede pagarlo hasta el 12 de enero. Ya lo ve en su móvil.");
  });

  it("another person instead of her sisters' has a name of her own", async () => {
    open({}, { families: SISTERS });
    await tap("Otra persona");
    await user.type(screen.getByLabelText("Nombre y apellidos"), "Marta Lara");
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(asked[0]!.body.payer).toEqual({ name: "Marta Lara", phone: null });
  });

  it("offers the adults of her own family when nobody was written down as who pays", async () => {
    open({}, { adults: [{ guardianId: "g1", name: "Lourdes Gil" }, { guardianId: "g2", name: "Pablo Prieto" }] });
    await tap("Sí, apuntar 30 €");
    expect(screen.getByRole("alert").textContent).toBe("Toca quién la paga.");
    await tap("Pablo Prieto");
    expect(page()).not.toContain("se separan desde su ficha");
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(asked[0]!.body.payer).toEqual({ guardianId: "g2" });
  });

  it("only says who pays when it is already written", async () => {
    open({ joined: undefined }, { payer: "Carmen Vidal" });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("La matrícula de Noelia");
    expect(page()).toContain("La paga Carmen Vidal.");
    expect(document.querySelectorAll("input")).toHaveLength(1);
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(asked[0]!.body.payer).toBeNull();
  });

  it("asks if it is the same family when that person already pays, and sends her answer", async () => {
    answer = ({ body }) => ("sameFamily" in (body.payer as object) ? charged : problem(409, "family-match", "x", { adult: "Marta Lara", families: [{ familyId: "f9", gymnasts: ["Eva Ríos"], payer: "Marta Lara" }] }));
    open();
    await user.type(screen.getByLabelText("Quién la paga"), "Marta Lara");
    await tap("Sí, apuntar 30 €");
    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe("Marta Lara ya está en el club, con Eva Ríos. ¿Es la misma familia?");
    await tap("Volver");
    expect((screen.getByLabelText("Quién la paga") as HTMLInputElement).value).toBe("Marta Lara");
    await tap("Sí, apuntar 30 €");
    await user.click(await screen.findByRole("button", { name: "No, es otra familia" }));
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(posts().map(({ body }) => (body.payer as { sameFamily?: unknown }).sameFamily)).toEqual([undefined, undefined, null]);
    expect(new Set(posts().map(({ key }) => key)).size).toBe(3);
  });

  it("without an answer locks what is written and sends the same again, with the same key", async () => {
    let down = true;
    answer = () => (down ? new TypeError("offline") : charged);
    const { onClose } = open();
    await user.type(screen.getByLabelText("Quién la paga"), "Marta Lara");
    await tap("Sí, apuntar 30 €");
    expect((await screen.findByRole("alert")).textContent).toContain("Al repetir no se apunta dos veces.");
    expect((screen.getByLabelText("Matrícula 2026-27") as HTMLInputElement).readOnly).toBe(true);
    // On a phone there is no other way out.
    await tap("Cerrar");
    expect(onClose).toHaveBeenCalledTimes(1);
    down = false;
    await tap("Volver a intentarlo");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(asked[1]).toEqual(asked[0]);
  });

  it("when somebody else got there first, shows what there is now, or that it is done", async () => {
    let now: JoinQuestion | null = question({ payer: "Carmen Vidal", cents: 3500 });
    answer = ({ method }) => (method === "GET" ? { question: now } : problem(409, "quote-stale", "Algo ha cambiado mientras lo preparabas. Míralo otra vez."));
    open();
    await user.type(screen.getByLabelText("Quién la paga"), "Marta Lara");
    await tap("Sí, apuntar 30 €");
    await waitFor(() => expect(page()).toContain("La paga Carmen Vidal."));
    expect(screen.getByRole("alert").textContent).toContain("Algo ha cambiado");
    now = null;
    await tap("Sí, apuntar 30 €");
    expect(await screen.findByRole("heading", { name: "Ya no hay nada que apuntar" })).toBeTruthy();
  });

  it("says a telephone is not complete without losing the choice", async () => {
    answer = () => problem(422, "invalid-relation", "Ese teléfono no está completo. Si es de otro país, escríbelo con su prefijo.");
    open({}, { families: SISTERS });
    await tap("Otra persona");
    await user.type(screen.getByLabelText("Nombre y apellidos"), "Marta Lara");
    await user.type(screen.getByLabelText("Teléfono (opcional)"), "12");
    await tap("Sí, apuntar 30 €");
    expect((await screen.findByRole("alert")).textContent).toContain("Ese teléfono no está completo");
    expect((screen.getByLabelText("Nombre y apellidos") as HTMLInputElement).value).toBe("Marta Lara");
    expect(asked).toHaveLength(1);
  });

  it("«Ahora no» sends nothing, and the second tap of a double one presses nothing", async () => {
    const { onAnother, onAnswered, onClose } = open();
    await tap("Ahora no");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Noelia queda sin matrícula");
    await tap("Añadir a alguien más");
    expect(onAnother).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 360));
    await tap("Añadir a alguien más");
    await tap("Cerrar");
    expect([onAnother, onAnswered, onClose].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1]);
    expect(asked).toHaveLength(0);
  });
});

describe("«¿Te lo ha pagado ya?»", () => {
  const pay = async () => {
    open({}, { payer: "Marta Lara" });
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
  };
  it("asks how before saving, and pays exactly that charge once", async () => {
    await pay();
    expect(screen.queryByRole("button", { name: /^Guardar/ })).toBeNull();
    await tap("Efectivo");
    expect(page()).toContain("en Cobros puedes quitarlo");
    // While it is being saved nothing else can be pressed, also after the second tap of a double one.
    let saved: (value: unknown) => void = () => undefined;
    answer = () => new Promise((resolve) => { saved = resolve; });
    await user.dblClick(screen.getByRole("button", { name: called("Guardar 30 € en efectivo") }));
    expect((screen.getByRole("button", { name: "Cerrar" }) as HTMLButtonElement).disabled).toBe(true);
    saved({});
    expect(await screen.findByRole("heading", { name: "Matrícula pagada" })).toBeTruthy();
    expect(page()).toContain("30 € de Marta Lara por Noelia, en efectivo.");
    expect(screen.getAllByRole("button").map((one) => (one as HTMLButtonElement).disabled)).toEqual([false, false]);
    expect(posts()).toHaveLength(2);
    expect(posts()[1]).toMatchObject({ url: "/api/v1/owner/billing/manual-payments", body: { organizationId: "org", chargeId: "c1", amountCents: 3000, method: "cash", expectedOutstandingCents: 3000 } });
    expect(Math.abs(Date.parse(String(posts()[1]!.body.receivedAt)) - Date.now())).toBeLessThan(10_000);
  });
  it("without an answer repeats the same payment, with its way", async () => {
    await pay();
    let down = true;
    answer = () => (down ? new TypeError("offline") : {});
    await tap("Bizum u otro");
    await tap(/^Guardar/);
    await screen.findByRole("alert");
    expect((screen.getByRole("button", { name: "Efectivo" }) as HTMLButtonElement).disabled).toBe(true);
    down = false;
    await tap("Volver a intentarlo");
    await screen.findByRole("heading", { name: "Matrícula pagada" });
    expect(posts()[2]).toEqual(posts()[1]);
  });
});

describe("adding a gymnast in a club that charges an enrolment", () => {
  const groups = [{ groupId: "base", name: "Base 3", look: resolveLeotards([{ id: "base" }]).get("base")!, memberCount: 1 }];
  const add = async (reply: (one: Asked) => unknown, seesMoney = true) => {
    answer = (one) => (/athletes\?/.test(one.url) ? { items: [], total: 0, page: 1, pageSize: 1, groups, withoutGroup: 0 } : /memberships/.test(one.url) ? { athleteId: "new", enrollments: [{}] } : reply(one));
    render(<AddGymnast organizationId="org" locationId="l" importHref={null} seesMoney={seesMoney} />);
    await tap("Añadir gimnasta");
    await user.type(screen.getByLabelText("Nombre"), "Noelia");
    await user.type(screen.getByLabelText("Apellidos"), "Prieto Lara");
    await user.click(await screen.findByRole("button", { name: "Base 3" }));
    await tap("Añadir al grupo");
  };
  it("asks after her record exists, and begins again for the next one", async () => {
    await add(({ method }) => (method === "GET" ? { question: question({ payer: "Marta Lara" }) } : charged));
    expect((await screen.findByRole("heading", { name: "Noelia ya está en Base 3" }, { timeout: 5000 }))).toBeTruthy();
    expect(page()).toContain("Sale en sus listas.");
    expect(asked.find(({ url }) => url.includes("joining"))!.url).toBe("/api/v1/owner/extra-charges/joining?organizationId=org&athleteId=new&locationId=l");
    const box = screen.getByRole("dialog");
    // A tap outside does not take away what is being written; once answered, it closes as always.
    await user.click(box);
    expect(screen.getByRole("heading", { name: "Noelia ya está en Base 3" })).toBeTruthy();
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    await tap("Añadir a alguien más");
    expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("");
  });
  it.each([["there is nothing to ask", () => ({ question: null })], ["it cannot be read", () => problem(503, "x", "No")]])("says she is in as always when %s", async (_why, reply) => {
    await add(reply);
    expect(await screen.findByText("Noelia ya está en Base 3 y sale en sus listas.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ficha creada" })).toBeTruthy();
  });
  it("does not even ask for who does not see the money", async () => {
    await add(() => ({ question: question() }), false);
    await screen.findByRole("heading", { name: "Ficha creada" });
    expect(asked.some(({ url }) => url.includes("joining"))).toBe(false);
  });
});

describe("«Han entrado sin matrícula»", () => {
  const look = resolveLeotards([{ id: "base" }]).get("base")!;
  const girl = (n: number) => ({ athleteId: `a${n}`, name: `Niña ${n} Roca`, givenName: `Niña ${n}`, groupIds: ["base"] });
  const props = (count: number, onChanged = vi.fn()) => ({ organizationId: "org", locationId: null, girls: Array.from({ length: count }, (_, n) => girl(n + 1)), groups: [{ groupId: "base", name: "Base 3", look }], allHref: "/todas", hidden: false, onChanged });

  it("charges her from there, and the window stays for the payment though she leaves the list", async () => {
    answer = ({ method }) => (method === "GET" ? { question: question({ payer: "Marta Lara" }) } : charged);
    const onChanged = vi.fn();
    const { rerender } = render(<JoinedWithout {...props(1, onChanged)} />);
    window.addEventListener(GYMNASTS_CHANGED, () => rerender(<JoinedWithout {...props(0, onChanged)} />), { once: true });
    expect(screen.getByRole("heading", { name: "Ha entrado sin matrícula" })).toBeTruthy();
    await tap("Cobrar la matrícula de Niña 1 Roca");
    await screen.findByRole("heading", { name: "La matrícula de Niña 1" });
    await tap("Sí, apuntar 30 €");
    await screen.findByRole("heading", { name: "Matrícula apuntada" });
    expect(screen.queryByText("Ha entrado sin matrícula")).toBeNull();
    expect(screen.queryByRole("button", { name: "Añadir a alguien más" })).toBeNull();
    await tap("Cerrar");
    expect(document.querySelector("dialog")!.textContent).toBe("");
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
  it("shows a few and leads to the whole list; hidden while she looks at something else", () => {
    const { rerender } = render(<JoinedWithout {...props(6)} />);
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Ver las 6" }).getAttribute("href")).toBe("/todas");
    rerender(<JoinedWithout {...props(6)} hidden />);
    expect(screen.queryByRole("list")).toBeNull();
  });
  it("says so when it cannot be opened, and reads the page again when it was already done", async () => {
    const onChanged = vi.fn();
    answer = () => new TypeError("offline");
    render(<JoinedWithout {...props(1, onChanged)} />);
    await tap(/^Cobrar la matrícula/);
    expect((await screen.findByRole("alert")).textContent).toContain("No hay conexión");
    answer = () => ({ question: null });
    await tap(/^Cobrar la matrícula/);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
