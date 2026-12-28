// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { Licences, type LicencesProps } from "@/components/club/licences/Licences";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { LicenceBook, LicenceGymnast } from "@/modules/licences/application/licences";
import type { Licence } from "@/modules/licences/domain/licence";

const looks = resolveLeotards([{ id: "b2" }, { id: "b4" }]);
const GROUPS = [{ groupId: "b2", name: "Base 2", look: looks.get("b2")! }, { groupId: "b4", name: "Base 4", look: looks.get("b4")! }];
const girl = (name: string, group: string, extra: Partial<LicenceGymnast> = {}): LicenceGymnast => ({ athleteId: `a-${name}`, name: `${name} Prueba`, groupIds: [group], familyId: `f-${name}`, payer: true, ...extra });
const GIRLS = [girl("Noa", "b2"), girl("Sara", "b2"), girl("Laura", "b4"), girl("Marta", "b4"), girl("Ainhoa", "b4")];
const line = (name: string, extra: Partial<Licence> = {}): Licence => ({
  id: `l-${name}`, holder: "athlete", athleteId: `a-${name}`, staffProfileId: null, name: `${name} Prueba`, givenName: name, groupIds: ["b4"], familyId: `f-${name}`, payer: `Madre de ${name}`, kind: "Autonómica",
  familyCents: 6500, federationCents: 6000, state: "missing", lacks: [], toldOn: null, chargedCents: 6500, owedCents: 0, chargeId: `c-${name}`, shared: false, twoHomes: false, ...extra,
});
const CLUB = line("El club", { id: "l-club", holder: "club", athleteId: null, name: "El club", groupIds: [], familyId: null, payer: null, kind: null, familyCents: 0, chargedCents: null, federationCents: 15000, chargeId: null });
const book = (extra: Partial<LicenceBook> = {}, start: Partial<LicenceBook["start"]> = {}): LicenceBook => ({
  year: 2027, years: [], today: "2026-12-28", currency: "EUR", licences: [], reach: {}, chargeName: "Licencia 2027", gymnasts: GIRLS, coaches: [{ staffProfileId: "s1", name: "Noelia Prueba" }], charged: [], ...extra,
  start: { kinds: [{ name: "Promoción", familyCents: 3500, federationCents: 3000 }, { name: "Autonómica", familyCents: 6500, federationCents: 6000 }], who: {}, clubCents: null, coachCents: null, club: false, coaches: [], from: null, ...start },
});
const LAST = { from: 2026, who: { "a-Noa": "Promoción", "a-Sara": "Promoción", "a-Laura": "Autonómica", "a-Marta": "autonómica" }, club: true, clubCents: 15000, coaches: ["s1"], coachCents: 8000 };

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
  vi.stubGlobal("scrollTo", vi.fn());
  localStorage.clear();
  router.refresh.mockReset();
  asked = [];
  answer = ({ body }) => ("athletes" in body ? { licences: (body.athletes as unknown[]).length, charged: (body.athletes as unknown[]).length } : { changed: 1 });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const one = { method: init.method!, url: url.replace("/api/v1/owner/", ""), body: JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)["idempotency-key"] };
    asked.push(one);
    const result = answer(one);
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
const called = (name: string | RegExp) => (said: string) => (typeof name === "string" ? plain(said) === name : name.test(plain(said)));
const button = (name: string | RegExp) => screen.getByRole("button", { name: called(name) });
const tap = (name: string | RegExp) => user.click(button(name));
const problem = (status: number, type: string, detail: string) => Response.json({ type: `https://zaltyko.com/problems/${type}`, detail }, { status });
const show = (value: LicenceBook, extra: Partial<LicencesProps> = {}) => render(<Licences organizationId="org" book={value} groups={GROUPS} canTell preparing={false} {...extra} />);
const h1 = () => plain(screen.getByRole("heading", { level: 1 }).textContent);
const inGroup = (group: string, name: string) => user.click(within(screen.getByRole("group", { name: `Licencia de ${group}` })).getByRole("button", { name }));

describe("before there is any licence of the year", () => {
  it("says which ones end, or asks who needs one the first time", () => {
    const { rerender } = show(book({ years: [2026] }, LAST));
    expect(h1()).toBe("4 licencias caducan el 31 de diciembre");
    expect(screen.getByRole("link", { name: "Preparar las de 2027" }).getAttribute("href")).toBe("/owner/licencias?organizationId=org&ano=2027&preparar=1");
    rerender(<Licences organizationId="org" book={book({ years: [2026], today: "2027-01-10" }, LAST)} groups={GROUPS} canTell preparing={false} />);
    expect(h1()).toBe("Las licencias de 2026 han caducado");
    rerender(<Licences organizationId="org" book={book()} groups={GROUPS} canTell preparing={false} />);
    expect(h1()).toBe("¿Quién necesita licencia en 2027?");
  });
});

describe("preparing the licences of a year", () => {
  it("with last year's, one tap is enough", async () => {
    show(book({ years: [2026] }, LAST), { preparing: true });
    expect(screen.queryByText("Tipos de licencia")).toBeNull();
    expect(plain(document.querySelector("form")!.textContent)).toContain("De las familias 200 €");
    expect(plain(document.querySelector("form")!.textContent)).toContain("A la federación 410 €");
    await tap("Preparar 6 licencias");
    expect(await screen.findByRole("heading", { level: 1, name: "4 licencias preparadas" })).toBeTruthy();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      method: "POST", url: "licences",
      body: {
        organizationId: "org", year: 2027, chargeName: "Licencia 2027", dueDate: "2027-01-12", clubCents: 15000, coaches: { federationCents: 8000, staffProfileIds: ["s1"] },
        kinds: [{ name: "Promoción", familyCents: 3500, federationCents: 3000 }, { name: "Autonómica", familyCents: 6500, federationCents: 6000 }],
        athletes: [{ athleteId: "a-Noa", kind: "Promoción" }, { athleteId: "a-Sara", kind: "Promoción" }, { athleteId: "a-Laura", kind: "Autonómica" }, { athleteId: "a-Marta", kind: "Autonómica" }],
      },
    });
    expect(page()).toContain("puede pagarlo hasta el 12 de enero");
  });

  it("the first time names the kinds, chooses by group and one by one, and asks for the prices", async () => {
    show(book({}, { kinds: [{ name: "Autonómica", familyCents: null, federationCents: null }, { name: "Nacional", familyCents: null, federationCents: null }] }), { preparing: true });
    await tap("Preparar licencias");
    expect(screen.getByRole("alert").textContent).toBe("Elige quién la necesita.");
    await user.clear(screen.getByLabelText("Tipo 1"));
    await user.type(screen.getByLabelText("Tipo 1"), "Preferente");
    await inGroup("Base 4", "Preferente");
    await user.click(screen.getAllByRole("button", { name: "Elegir una a una" })[1]!);
    await user.selectOptions(screen.getByLabelText("Ainhoa Prueba"), "Nacional");
    await user.selectOptions(screen.getByLabelText("Marta Prueba"), "");
    expect(page()).toContain("1 Preferente, 1 Nacional y 1 no");
    await tap("Preparar 2 licencias");
    expect(screen.getByRole("alert").textContent).toBe("Escribe cuánto es. Si no cuesta nada, pon 0.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Preferente: cobras a la familia")));
    for (const [label, text] of [["Preferente: cobras a la familia", "75,555"], ["Preferente: te cobra la federación", "75"], ["Nacional: cobras a la familia", "0"], ["Nacional: te cobra la federación", "110,5"]] as const) await user.type(screen.getByLabelText(label), text);
    await tap("Preparar 2 licencias");
    expect(screen.getByRole("alert").textContent).toBe("Eso no es un precio. Escríbelo así: 30 o 30,50.");
    await user.clear(screen.getByLabelText("Preferente: cobras a la familia"));
    await user.type(screen.getByLabelText("Preferente: cobras a la familia"), "80");
    await tap("Preparar 2 licencias");
    await screen.findByRole("heading", { level: 1, name: "2 licencias preparadas" });
    expect(asked[0]!.body).toMatchObject({ kinds: [{ name: "Preferente", familyCents: 8000, federationCents: 7500 }, { name: "Nacional", familyCents: 0, federationCents: 11050 }], athletes: [{ athleteId: "a-Laura", kind: "Preferente" }, { athleteId: "a-Ainhoa", kind: "Nacional" }], clubCents: null, coaches: null });
  });

  it("refuses two kinds with the same name, and says who is left without a charge", async () => {
    show(book({ charged: ["a-Laura"], gymnasts: [...GIRLS, girl("Sola", "b4", { payer: false, familyId: null })] }), { preparing: true });
    await inGroup("Base 4", "Autonómica");
    expect(page()).toContain("1 ya la tiene cobrada: no se le cobra otra vez.");
    expect(page()).toContain("Sola Prueba: falta decir quién paga. Se apunta su licencia, pero no lo que debe.");
    // Laura is charged already and Sola cannot be: only two owe it from now on.
    expect(page()).toContain("De las familias 130 €");
    await inGroup("Base 2", "Promoción");
    await user.clear(screen.getByLabelText("Tipo 1"));
    await user.type(screen.getByLabelText("Tipo 1"), "autonómica");
    await tap(/^Preparar 6/);
    expect(screen.getByRole("alert").textContent).toBe("Hay dos tipos que se llaman igual.");
    expect(asked).toHaveLength(0);
  });

  it("a big club goes in parts, sisters together, and after a cut only what is missing is sent again", async () => {
    const many = Array.from({ length: 45 }, (_, index) => girl(`G${index}`, "b4", { familyId: `f${Math.floor(index / 2)}` }));
    let cut = true;
    answer = ({ body }) => (cut && asked.length === 2 ? new TypeError("offline") : { licences: (body.athletes as unknown[]).length, charged: 0 });
    show(book({ gymnasts: many }, { club: true, clubCents: 15000 }), { preparing: true });
    await inGroup("Base 4", "Autonómica");
    await tap("Preparar 46 licencias");
    expect((await screen.findByRole("alert")).textContent).toContain("Al repetir no se apunta dos veces.");
    expect((screen.getByLabelText("Autonómica: cobras a la familia") as HTMLInputElement).readOnly).toBe(true);
    cut = false;
    await tap("Volver a intentarlo");
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(h1()).toBe("45 licencias preparadas"));
    expect(asked.map(({ body }) => (body.athletes as unknown[]).length)).toEqual([30, 15, 15]);
    expect(asked[2]).toEqual(asked[1]);
    expect(asked.map(({ body }) => body.clubCents)).toEqual([15000, null, null]);
  });

  it("when a part is refused, says why and keeps what was chosen, without what is already written", async () => {
    const many = Array.from({ length: 40 }, (_, index) => girl(`G${index}`, "b4"));
    let no = true;
    answer = ({ body }) => (no && asked.length === 2 ? problem(409, "quote-stale", "Algo ha cambiado mientras lo preparabas. Míralo otra vez.") : { licences: (body.athletes as unknown[]).length, charged: 0 });
    const { rerender } = show(book({ gymnasts: many }, { club: true, clubCents: 15000 }), { preparing: true });
    await inGroup("Base 4", "Autonómica");
    await tap("Preparar 41 licencias");
    expect((await screen.findByRole("alert")).textContent).toContain("Algo ha cambiado");
    // The page is read again and brings the first ones.
    rerender(<Licences organizationId="org" book={book({ gymnasts: many, licences: many.slice(0, 30).map(({ athleteId }) => line(athleteId.slice(2), { athleteId })) }, { club: true, clubCents: 15000 })} groups={GROUPS} canTell preparing />);
    expect(screen.getByRole("alert").textContent).toContain("Algo ha cambiado");
    no = false;
    await tap("Preparar 10 licencias");
    await waitFor(() => expect(h1()).toBe("40 licencias preparadas"));
    expect(asked[2]!.body).toMatchObject({ clubCents: null });
    expect((asked[2]!.body.athletes as unknown[]).length).toBe(10);
  });

  it("later in the year offers only who has none", () => {
    show(book({ licences: [CLUB, line("Laura"), line("Marta")], years: [2027] }), { preparing: true });
    expect(h1()).toBe("Añadir licencias");
    expect(screen.queryByRole("group", { name: "Licencia del club" })).toBeNull();
    expect(page()).toContain("Base 41 gimnasta");
  });
});

describe("the register", () => {
  const LINES = [CLUB, line("Laura"), line("Marta", { owedCents: 6500 }), line("Blanca", { lacks: ["photo", "consent"] }), line("Ana", { state: "requested" }), line("Ainhoa", { state: "held", federationCents: 11000 })];

  it("says how many are missing, what to do now and where the money is", async () => {
    show(book({ licences: LINES }));
    expect(h1()).toBe("Faltan 4 licencias");
    expect(page()).toContain("2 están listas para pedirSe piden en la web de tu federación. Te cobrará 210 €.");
    expect(screen.getAllByRole("listitem").map((one) => plain(one.textContent))).toEqual([
      "CEl clubLicencia de clubLista para pedir", expect.stringContaining("Laura PruebaBase 4, AutonómicaLista para pedir"), expect.stringContaining("No ha pagado"), expect.stringContaining("Falta la foto y que la familia acepte el correo de la federación"),
    ]);
    expect(page()).toContain("Cobrado a las familias260 €de 325 €");
    expect(page()).toContain("Pedido a la federación170 €de 500 €");
    await tap("La tienen (1)");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(document.querySelectorAll("button.bg-club-go")).toHaveLength(1);
  });

  it("writes down which ones were asked for: the ready ones marked, and any other can go", async () => {
    show(book({ licences: LINES }));
    await tap("Ya las he pedido");
    expect(screen.getByRole("heading", { level: 1 })).toBe(document.activeElement);
    const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map(({ checked }) => checked)).toEqual([true, true, false, false]);
    await user.click(boxes[1]!);
    await user.click(boxes[2]!);
    expect(page()).toContain("2 licencias 210 €");
    await tap("Apuntar 2 pedidas");
    await waitFor(() => expect(h1()).toBe("Faltan 2 licencias"));
    expect(asked[0]).toMatchObject({ method: "PATCH", url: "licences", body: { organizationId: "org", ids: ["l-club", "l-Marta"], change: { from: "missing", to: "requested" } } });
    expect(button("Pedidas (3)").getAttribute("aria-pressed")).toBe("true");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("opens a licence, says what is missing at once, and takes the next step", async () => {
    show(book({ licences: LINES }));
    await tap(/^LPLaura|Laura Prueba/);
    const box = within(screen.getByRole("dialog"));
    await user.click(box.getByRole("button", { name: "DNI en vigor" }));
    expect(asked[0]!.body).toEqual({ organizationId: "org", ids: ["l-Laura"], change: { lacks: ["identity"] } });
    await waitFor(() => expect(box.getByRole("button", { name: "DNI en vigor" }).getAttribute("aria-pressed")).toBe("true"));
    await user.click(box.getByRole("button", { name: "DNI en vigor" }));
    expect(asked[1]!.body).toMatchObject({ change: { lacks: [] } });
    await user.click(box.getByRole("button", { name: "Ya la he pedido" }));
    await waitFor(() => expect(h1()).toBe("Faltan 3 licencias"));
    expect(asked[2]!.body).toMatchObject({ change: { from: "missing", to: "requested" } });
    await tap("Pedidas (2)");
    await tap(/Laura Prueba/);
    await tap("Me he equivocado: no está pedida");
    await waitFor(() => expect(h1()).toBe("Faltan 4 licencias"));
  });

  it("pays what is owed from there, saying how", async () => {
    show(book({ licences: LINES }));
    await tap(/Marta Prueba/);
    expect(page()).toContain("Madre de Marta debe 65 €");
    await tap("Ya ha pagado");
    await tap("Bizum u otro");
    await tap("Guardar 65 € por Bizum u otro");
    await waitFor(() => expect(page()).toContain("Pagada: 65 €"));
    // It was the form that said it was busy, and it is gone.
    expect((button("Cerrar") as HTMLButtonElement).disabled).toBe(false);
    expect(asked[0]).toMatchObject({ url: "billing/manual-payments", body: { chargeId: "c-Marta", amountCents: 6500, method: "other", expectedOutstandingCents: 6500 } });
  });

  it("asks before taking one out, saying what happens to the money", async () => {
    answer = () => ({ debt: "voided" });
    show(book({ licences: LINES }));
    await tap(/Marta Prueba/);
    await tap("No la necesita este año");
    expect(page()).toContain("Madre de Marta deja de deber 65 €.");
    await tap("Sí, quitarla");
    await waitFor(() => expect(h1()).toBe("Faltan 3 licencias"));
    expect(asked[0]).toMatchObject({ method: "DELETE", body: { organizationId: "org", id: "l-Marta" } });
    await tap(/Laura Prueba/);
    await tap("No la necesita este año");
    expect(page()).toContain("Ya ha pagado 65 €: lo cobrado se queda en Cobros, y devolverlo es cosa del club.");
  });

  it("after a lost answer does again what was lost, not what the button said before", async () => {
    let down = true;
    answer = () => (down ? new TypeError("offline") : { changed: 1 });
    show(book({ licences: LINES }));
    await tap(/Laura Prueba/);
    await tap("Foto de carnet");
    await screen.findByRole("alert");
    down = false;
    await tap("Volver a intentarlo");
    await waitFor(() => expect(button("Foto de carnet").getAttribute("aria-pressed")).toBe("true"));
    expect(asked[1]).toEqual(asked[0]);
    expect(h1()).toBe("Faltan 4 licencias");
  });

  it("never promises what does not happen to the money: with her sister's, in two homes or not charged", async () => {
    show(book({ licences: [line("Laura", { owedCents: 3000, chargedCents: 3000, shared: true }), line("Iris", { owedCents: null, chargedCents: null, chargeId: null, payer: null, twoHomes: true }), line("Mia", { owedCents: null, chargedCents: null, chargeId: null })] }));
    await tap(/Laura Prueba/);
    await tap("No la necesita este año");
    expect(page()).toContain("Madre de Laura seguirá debiendo 30 €: está en el mismo recibo que lo de su hermana, y se quita en Cobros.");
    await tap("No, dejarla");
    await tap("Cerrar");
    await tap(/Iris Prueba/);
    expect(page()).toContain("Tiene dos familias");
    expect(within(screen.getByRole("dialog")).queryByRole("link")).toBeNull();
    await tap("Cerrar");
    await tap(/Mia Prueba/);
    expect(screen.getByRole("link", { name: "Cobrarla en Cobros" }).getAttribute("href")).toBe("/owner/payments?organizationId=org&vista=cobrar&que=licence");
  });

  it("closes and reads again when somebody else changed it", async () => {
    answer = () => problem(409, "quote-stale", "Algo ha cambiado mientras lo preparabas. Míralo otra vez.");
    show(book({ licences: LINES }));
    await tap(/Laura Prueba/);
    await tap("Ya la he pedido");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(document.querySelector("dialog")!.textContent).toBe("");
    expect(page()).toContain("Algo ha cambiado");
  });

  it("without anything ready, the families with something missing go first, and then what was asked for", async () => {
    const reach = { "a-Blanca": { portal: true, phone: null }, "a-Iris": { portal: false, phone: "+34600555101" }, "a-Mia": { portal: false, phone: null } };
    let reached: string[] = [];
    answer = () => ({ told: reached.length, ids: reached });
    show(book({ licences: [line("Blanca", { lacks: ["photo"] }), line("Iris", { lacks: ["identity"] }), line("Mia", { lacks: ["photo"] }), line("Ana", { state: "requested" })], reach }));
    await tap("Avisar a las 3 familias");
    const items = within(screen.getByRole("dialog")).getAllByRole("listitem");
    expect(items.map((item) => plain(item.textContent))).toEqual([
      "Madre de BlancaPara pedir la licencia 2027 de Blanca falta una foto de carnet. Sin la licencia no puede competir.Lo recibe en Zaltyko",
      expect.stringContaining("Enviar por WhatsApp"), expect.stringContaining("Falta su teléfono: ponerlo en su ficha"),
    ]);
    const whatsapp = within(items[1]!).getByRole("link");
    expect(decodeURIComponent(whatsapp.getAttribute("href")!)).toBe("https://wa.me/34600555101?text=Hola. Para pedir la licencia 2027 de Iris falta su DNI en vigor. Sin la licencia no puede competir.");
    await tap("Enviar 1 aviso");
    expect((await screen.findByRole("alert")).textContent).toContain("No le ha llegado a nadie por Zaltyko");
    expect(screen.queryByText("Avisada hoy")).toBeNull();
    reached = ["l-Blanca"];
    asked = [];
    await tap("Enviar 1 aviso");
    await waitFor(() => expect(within(screen.getByRole("dialog")).getAllByText("Avisada hoy")).toHaveLength(1));
    // Who has been told counts no more.
    const heading = () => within(screen.getByRole("dialog")).getByRole("heading", { level: 2 }).textContent;
    expect(heading()).toBe("Un aviso a 2 familias");
    expect(asked[0]).toMatchObject({ url: "licences/tell", body: { organizationId: "org", year: 2027 } });
    whatsapp.addEventListener("click", (event) => event.preventDefault());
    await user.click(whatsapp);
    await waitFor(() => expect(asked[1]).toMatchObject({ method: "PATCH", body: { ids: ["l-Iris"], change: { told: true } } }));
    expect(heading()).toBe("Un aviso a 1 familia");
  });

  it("asks if they have arrived once nothing else can be done, and then it is all in order", async () => {
    show(book({ licences: [line("Laura", { state: "requested" }), line("Marta", { state: "requested" })] }));
    expect(h1()).toBe("Están todas pedidas");
    // It opens where there is something to see.
    expect(screen.getByRole("button", { name: "Pedidas (2)" }).getAttribute("aria-pressed")).toBe("true");
    await tap("Sí, ya las tenemos");
    await waitFor(() => expect(h1()).toBe("Todas la tienen"));
    expect(asked[0]!.body).toMatchObject({ ids: ["l-Laura", "l-Marta"], change: { from: "requested", to: "held" } });
    expect(screen.queryByRole("region", { name: "Lo siguiente" })).toBeNull();
  });

  it("opens on the ones they have when nothing is left to do", () => {
    show(book({ licences: [line("Laura", { state: "held" })] }));
    expect(screen.getByRole("button", { name: "La tienen (1)" }).getAttribute("aria-pressed")).toBe("true");
    expect(page()).toContain("Laura Prueba");
  });

  it("a repeated notice whose first answer was lost says that they already know", async () => {
    answer = () => ({ told: 0, ids: ["l-Blanca"] });
    show(book({ licences: [line("Blanca", { lacks: ["photo"] })], reach: { "a-Blanca": { portal: true, phone: null } } }));
    await tap("Avisar a la familia");
    await tap("Enviar 1 aviso");
    await waitFor(() => expect(page()).toContain("Ya estaban avisadas hoy."));
    expect(page()).not.toContain("No le ha llegado a nadie");
  });

  it("a year that is over is there to look at", async () => {
    show(book({ licences: [line("Laura", { state: "held" }), line("Marta")], year: 2026, years: [2027, 2026], today: "2027-02-01" }));
    expect(h1()).toBe("Licencias 2026");
    expect(page()).toContain("Valió hasta el 31 de diciembre");
    expect(screen.queryByRole("link", { name: "Añadir más licencias" })).toBeNull();
    await tap(/Laura Prueba/);
    expect(within(screen.getByRole("dialog")).getAllByRole("button").map((one) => one.textContent)).toEqual(["Cerrar"]);
  });

  it("goes from one year to another, and a club over its plan can only read", async () => {
    show(book({ licences: LINES, years: [2027, 2026] }));
    expect(within(screen.getByRole("navigation", { name: "Año" })).getAllByRole("link").map((one) => [one.textContent, one.getAttribute("aria-current")])).toEqual([["2027", "page"], ["2026", null]]);
    cleanup();
    publishOwnerPlanUsage("org", { readOnly: true, planCode: "free" });
    show(book({ licences: LINES }));
    expect(screen.queryByRole("link", { name: "Añadir más licencias" })).toBeNull();
    expect(screen.queryByText(/listas para pedir/)).toBeNull();
    await tap(/Laura Prueba/);
    expect(within(screen.getByRole("dialog")).getAllByRole("button").filter((one) => !(one as HTMLButtonElement).disabled).map((one) => one.textContent)).toEqual(["Cerrar"]);
  });
});
