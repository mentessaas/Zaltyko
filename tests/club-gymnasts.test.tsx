// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// As Next does: `useSearchParams` follows `window.history`.
vi.mock("next/navigation", () => ({
  usePathname: () => "/owner/athletes",
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        (listener) => {
          window.addEventListener("test:address", listener);
          window.addEventListener("popstate", listener);
          return () => {
            window.removeEventListener("test:address", listener);
            window.removeEventListener("popstate", listener);
          };
        },
        () => window.location.search
      )
    ),
}));

import { ClubSearch } from "@/components/club/ClubSearch";
import { AddGymnast } from "@/components/club/gymnasts/AddGymnast";
import { ClubGymnasts, type ClubGymnastsProps } from "@/components/club/gymnasts/ClubGymnasts";
import { ageOf, feeText, money, scheduleText, whatsappHref } from "@/components/club/gymnasts/facts";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { AthleteList, AthleteListItem } from "@/modules/owner-directory/application/list-athletes";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }]);
const none = { color: null, cut: null };
const GROUPS: AthleteList["groups"] = [
  { groupId: "base", name: "Base 3", locationId: "l", memberCount: 2, leotard: none, look: looks.get("base")! },
  { groupId: "mini", name: "Mini", locationId: "l", memberCount: 1, leotard: none, look: looks.get("mini")! },
];
const girl = (id: string, name: string, extra: Partial<AthleteListItem> = {}): AthleteListItem => ({
  athleteId: id, name, givenName: name.split(" ")[0]!, familyName: name.split(" ")[1]!, isActive: true, classCount: 1, recentAttendance: [],
  groups: [{ groupId: "base", name: "Base 3", locationId: "l", status: "active", leotard: none }], ...extra,
});
const list = (items: AthleteListItem[], extra: Partial<AthleteList> = {}): AthleteList => ({
  items, total: items.length, page: 1, pageSize: 100, groups: GROUPS, withoutGroup: 0, ...extra,
});
const VERA = girl("vera", "Vera Molina", { adults: "Rosa Molina", overdue: [{ currency: "EUR", cents: 4500 }] });
const NOA = girl("noa", "Noa Campos");
const record = (item: AthleteListItem, extra: Partial<AthleteRecord> = {}): AthleteRecord => ({
  athlete: { athleteId: item.athleteId, name: item.name, givenName: item.givenName, familyName: item.familyName, isActive: true, dateOfBirth: null },
  groups: item.groups.map((group) => ({ ...group, membershipId: `m-${item.athleteId}`, startsOn: "2026-09-01", look: looks.get(group.groupId)! })),
  classes: [], attendance: { days: 90, counts: { present: 0, late: 0, absent: 0, excused: 0 }, recent: [] }, levels: null, ...extra,
});

let answers: Array<[RegExp, (url: URL, init?: RequestInit) => unknown]>;
let asked: Array<{ url: string; init?: RequestInit }>;
const calls = (pattern: RegExp) => asked.filter(({ url }) => pattern.test(url));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  asked = [];
  answers = [];
  window.history.replaceState(null, "", "/owner/athletes?organizationId=org");
  for (const name of ["pushState", "replaceState"] as const) {
    const real = window.history[name].bind(window.history);
    vi.spyOn(window.history, name).mockImplementation((...args) => {
      real(...args);
      act(() => void window.dispatchEvent(new Event("test:address")));
    });
  }
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    const found = answers.find(([pattern]) => pattern.test(url));
    const body = await found?.[1](new URL(url, "https://zaltyko.test"), init);
    return body instanceof Response ? body : Response.json({ ok: true, data: body });
  }));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const props = (extra: Partial<ClubGymnastsProps> = {}): ClubGymnastsProps => ({
  scope: { organizationId: "org", locationId: null, coach: false, canPlace: true, timezones: { l: "Europe/Madrid" } }, initial: list([NOA, VERA]), sites: [], ...extra,
});
const user = userEvent.setup();
const address = () => new URL(window.location.href).searchParams;

describe("the list of gymnasts", () => {
  it("paints what came with the page without asking again", () => {
    render(<ClubGymnasts {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("2 gimnastas");
    expect(screen.getByRole("button", { name: /Vera Molina.*Debe 45\s€/ })).toBeTruthy();
    expect(asked).toHaveLength(0);
  });

  it("filters by group and by name, and keeps both in the address", async () => {
    answers = [[/athletes\?/, (url) => list(url.searchParams.get("q") ? [VERA] : [NOA])]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /^Mini/ }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("1 gimnasta en Mini"));
    expect(address().get("groupId")).toBe("mini");
    await user.type(screen.getByRole("searchbox"), "ver");
    await screen.findByRole("button", { name: /Vera Molina/ });
    expect(address().get("q")).toBe("ver");
    // One question for the whole word, not one for each letter.
    expect(calls(/q=/)).toHaveLength(1);
    expect(calls(/q=ver/)[0]!.url).toContain("groupId=mini");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("1 gimnasta en Mini con «ver»");
  });

  it("says that nobody matches and offers the whole list back", async () => {
    answers = [[/q=zzz/, () => list([])], [/athletes\?/, () => list([NOA, VERA])]];
    render(<ClubGymnasts {...props()} />);
    await user.type(screen.getByRole("searchbox"), "zzz");
    expect(await screen.findByRole("heading", { level: 1, name: "Nadie con «zzz»" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Quitar el filtro" }));
    await screen.findByRole("button", { name: /Noa Campos/ });
    expect(screen.getByRole("searchbox")).toHaveProperty("value", "");
  });

  it("brings the next ones without repeating anybody", async () => {
    answers = [[/page=2/, () => list([VERA, girl("sara", "Sara León")], { total: 3, page: 2 })]];
    render(<ClubGymnasts {...props({ initial: list([NOA, VERA], { total: 3 }) })} />);
    await user.click(screen.getByRole("button", { name: "Ver más (quedan 1)" }));
    await screen.findByRole("button", { name: /Sara León/ });
    expect(screen.getAllByRole("button", { name: /Vera Molina/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Ver más/ })).toBeNull();
  });

  it("never passes the old names for the answer of a filter that failed", async () => {
    let down = true;
    answers = [[/groupId=mini/, () => (down ? Response.json({ detail: "x" }, { status: 503 }) : list([VERA]))]];
    render(<ClubGymnasts {...props({ initial: list([NOA, VERA], { total: 150 }) })} />);
    await user.click(screen.getByRole("button", { name: /^Mini/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se ha podido completar");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Gimnastas");
    expect(screen.queryByRole("button", { name: /Noa Campos/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver más/ })).toBeNull();
    down = false;
    await user.click(screen.getByRole("button", { name: "Volver a intentarlo" }));
    await screen.findByRole("button", { name: /Vera Molina/ });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reads again every page that was open after somebody is added", async () => {
    const sara = girl("sara", "Sara León");
    answers = [[/page=2/, () => list([sara], { total: 3, page: 2 })], [/athletes\?/, () => list([NOA, VERA], { total: 3 })]];
    render(<ClubGymnasts {...props({ initial: list([NOA, VERA], { total: 3 }) })} />);
    await user.click(screen.getByRole("button", { name: /Ver más/ }));
    await screen.findByRole("button", { name: /Sara León/ });
    asked = [];
    act(() => void window.dispatchEvent(new Event("zaltyko:gymnasts-changed")));
    await waitFor(() => expect(calls(/athletes\?/)).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole("button", { name: /Sara León/ })).toBeTruthy());
  });
});

describe("the filter by group", () => {
  const many = Array.from({ length: 12 }, (_, at) => ({ ...GROUPS[1]!, groupId: `g${at}`, name: `Grupo ${at}` }));

  it("is one button and a choice when the club has many groups", async () => {
    answers = [[/groupId=g7/, () => list([NOA], { groups: many })]];
    render(<ClubGymnasts {...props({ initial: list([NOA, VERA], { groups: many, withoutGroup: 3 }) })} />);
    const filter = screen.getByRole("group", { name: "Filtrar por grupo" });
    expect(within(filter).getAllByRole("button").map((item) => item.textContent)).toEqual(["Todos", "Elegir grupo", "Sin grupo3"]);
    await user.click(within(filter).getByRole("button", { name: "Elegir grupo" }));
    await user.click(within(screen.getByRole("group", { name: "Elige un grupo" })).getByRole("button", { name: "Grupo 7" }));
    expect(address().get("groupId")).toBe("g7");
    await screen.findByRole("heading", { level: 1, name: "1 gimnasta en Grupo 7" });
    expect(within(filter).getByRole("button", { name: /^Grupo 7/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("group", { name: "Elige un grupo" })).toBeNull();
  });

  it("dresses her in the group being looked at", () => {
    const both = girl("both", "Alma Vidal", { groups: GROUPS.map(({ groupId, name }) => ({ groupId, name, locationId: "l", status: "active" as const, leotard: none })) });
    const colour = () => screen.getByRole("button", { name: /Alma Vidal/ }).querySelector("path.club-leotard-edge")!.getAttribute("fill");
    const view = render(<ClubGymnasts {...props({ initial: list([both]) })} />);
    expect(colour()).toBe(looks.get("base")!.color.base);
    view.unmount();
    window.history.replaceState(null, "", "/owner/athletes?organizationId=org&groupId=mini");
    render(<ClubGymnasts {...props({ initial: list([both]) })} />);
    expect(colour()).toBe(looks.get("mini")!.color.base);
  });

  it("gives an empty club something to press", () => {
    render(<ClubGymnasts {...props({ initial: list([], { groups: [] }) })} />);
    expect(screen.getByRole("button", { name: "Añadir gimnasta" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Traer la lista de Excel" }).getAttribute("href")).toBe("/owner/athletes/import?organizationId=org");
  });
});

describe("her record", () => {
  const charge = (athleteId: string, athleteName: string, outstandingCents: number, dueAt: string, overdue: boolean) => ({
    chargeId: `${athleteId}-${dueAt}`, invoiceReference: "R-1", athleteId, athleteName, locationId: "l", servicePeriodStart: "2026-12-01",
    dueAt, overdue, totalCents: outstandingCents, paidCents: 0, outstandingCents,
  });
  const family = [{ familyId: "f", guardians: [
    { guardianId: "a", name: "Rosa Molina", relationship: "mother", isPayer: true, email: null, phone: "+34 600 11 22 33" },
    { guardianId: "b", name: "Luis Molina", relationship: "father", isPayer: false, email: "luis@example.invalid", phone: null },
  ] }];
  const fees = { totals: [], items: [{ familyId: "f", payerName: "Rosa", athleteNames: ["Vera Molina", "Sol Molina"], currency: "EUR", outstandingCents: 14000, overdueCents: 9500, paidCents: 0, oldestDueAt: "2026-12-01T10:00:00Z", charges: [
    charge("vera", "Vera Molina", 4500, "2026-12-05T10:00:00Z", true), charge("vera", "Vera Molina", 4500, "2027-01-05T10:00:00Z", false),
    charge("sol", "Sol Molina", 5000, "2026-12-01T10:00:00Z", true),
  ] }] };

  it("opens beside the list, goes to the next one and closes where it was", async () => {
    answers = [[/noa\/record/, () => record(NOA)], [/vera\/record/, () => record(VERA, { family, fees })]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    const pane = await screen.findByRole("dialog", { name: "Ficha de gimnasta" });
    expect(within(pane).getByText("1 de 2")).toBeTruthy();
    expect(within(pane).getByRole("button", { name: "Gimnasta anterior" })).toHaveProperty("disabled", true);
    expect(await within(pane).findByText(/No está en ninguna clase/)).toBeTruthy();

    await user.click(within(pane).getByRole("button", { name: "Gimnasta siguiente" }));
    expect(await within(pane).findByText("Debe 45 €")).toBeTruthy();
    expect(within(pane).getByText("Desde el 5 de diciembre")).toBeTruthy();
    expect(within(pane).getByText("La familia debe además 50 € por Sol Molina")).toBeTruthy();
    expect(within(pane).getByRole("link", { name: "Llamar a Rosa Molina" }).getAttribute("href")).toBe("tel:+34600112233");
    expect(within(pane).getByRole("link", { name: "Escribir a Rosa Molina por WhatsApp" }).getAttribute("href")).toBe("https://wa.me/34600112233");
    expect(within(pane).queryByRole("link", { name: /Luis Molina/ })).toBeNull();
    expect(address().get("athleteId")).toBe("vera");

    await user.click(within(pane).getByRole("button", { name: "Cerrar la ficha" }));
    expect(screen.queryByRole("dialog", { name: "Ficha de gimnasta" })).toBeNull();
    await waitFor(() => expect(document.activeElement?.id).toBe("gymnast-vera"));
  });

  it("adds her mother without leaving the record, and says who pays", async () => {
    let saved = false;
    answers = [[/adults/, () => { saved = true; return { familyId: "f", joined: true }; }], [/record/, () => record(NOA, { family: saved ? family : [{ familyId: "f", guardians: [] }] })]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Añadir a su madre o su padre" }));
    await user.type(screen.getByLabelText("Nombre y apellidos"), "Rosa Molina");
    await user.type(screen.getByLabelText("Teléfono (opcional)"), "600 11 22 33");
    await user.dblClick(screen.getByRole("button", { name: "Guardar" }));
    const [call, ...more] = calls(/adults/);
    expect([call!.init!.method, call!.url, JSON.parse(String(call!.init!.body)), more]).toEqual(["POST", "/api/v1/owner/athletes/noa/adults", { organizationId: "org", name: "Rosa Molina", phone: "600 11 22 33", email: null }, []]);
    expect(await screen.findByText("Rosa Molina ya estaba en el club: ahora son la misma familia.")).toBeTruthy();
    expect(screen.getByText("Paga las cuotas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Añadir a otra persona" })).toBeTruthy();
  });

  it("asks before two families become one, saying who pays, and sends her answer", async () => {
    const match = { type: "https://zaltyko.com/problems/family-match", detail: "x", errors: { adult: "Rosa Molina", families: [{ familyId: "fam", gymnasts: ["Vera Molina"], payer: "Luis Molina" }] } };
    answers = [[/adults/, (_url, init) => {
      if (JSON.parse(String(init!.body)).sameFamily === undefined) return new Response(JSON.stringify(match), { status: 409 });
      return { familyId: "f", joined: false };
    }], [/record/, () => record(NOA, { family: [] })]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Añadir a su madre o su padre" }));
    await user.type(screen.getByLabelText("Nombre y apellidos"), "Rosa Molina");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const question = await screen.findByText("Rosa Molina ya está en el club, con Vera Molina. ¿Es la misma familia?");
    await waitFor(() => expect(document.activeElement).toBe(question));
    expect(screen.getByText(/sus cuotas irán juntas, las paga Luis Molina y quien ya entra en Zaltyko por esa familia verá también a Noa\./)).toBeTruthy();
    // Going back keeps what she wrote.
    await user.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByLabelText("Nombre y apellidos")).toHaveValue("Rosa Molina");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await user.click(await screen.findByRole("button", { name: "No, es otra familia" }));
    expect(await screen.findByText("Rosa Molina ya está en su ficha.")).toBeTruthy();
    expect(calls(/adults/).map(({ init }) => JSON.parse(String(init!.body)).sameFamily)).toEqual([undefined, undefined, null]);
  });

  it("does not offer it to who sees only one site", async () => {
    answers = [[/record/, () => record(NOA, { family: [] })]];
    render(<ClubGymnasts {...props({ scope: { ...props().scope, canPlace: false } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    expect(await screen.findByText("Todavía no hay nadie apuntado.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Añadir a su madre/ })).toBeNull();
  });

  it("shows the gymnast she made only while her family shows it to the club", async () => {
    const avatar = { hair: "afro", hairColor: "negro", skin: "t7", glasses: "no", bow: "si" } as const;
    answers = [[/athletes\/noa\/record/, () => record(NOA)], [/athletes\/vera\/record/, () => record(VERA, { avatar })]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByText("Entrena");
    expect(screen.queryByRole("button", { name: /La gimnasta de/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Gimnasta siguiente" }));
    expect(await screen.findByRole("button", { name: /La gimnasta de Vera Molina/ })).toBeTruthy();
  });

  it("never charges her with the fee of her sister", async () => {
    const [mine] = fees.items;
    const sisters = { ...fees, items: [{ ...mine!, charges: mine!.charges.filter(({ athleteId }) => athleteId === "sol") }] };
    answers = [[/record/, () => record(VERA, { family, fees: sisters })]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Vera Molina/ }));
    const pane = screen.getByRole("dialog", { name: "Ficha de gimnasta" });
    expect(await within(pane).findByText("La familia debe 50 € por Sol Molina")).toBeTruthy();
    expect(within(pane).queryByText(/^Debe/)).toBeNull();
  });

  it("closes with the back button, and closing it leaves no empty steps behind", async () => {
    answers = [[/record/, () => record(NOA)]];
    const back = vi.spyOn(window.history, "back");
    const added = () => vi.mocked(window.history.pushState).mock.calls.length;
    render(<ClubGymnasts {...props()} />);
    const pane = () => screen.queryByRole("dialog", { name: "Ficha de gimnasta" });
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    expect(added()).toBe(1);
    act(() => window.history.back());
    await waitFor(() => expect(pane()).toBeNull());
    for (let time = 0; time < 3; time += 1) {
      await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
      await user.click(screen.getByRole("button", { name: "Cerrar la ficha" }));
      await waitFor(() => expect(pane()).toBeNull());
    }
    // Every step this screen added has been undone.
    expect(back).toHaveBeenCalledTimes(added());
    expect(address().has("athleteId")).toBe(false);
  });

  it("takes the whole screen on a phone and gives the scroll back", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    answers = [[/record/, () => record(NOA)]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    expect(showModal).toHaveBeenCalled();
    expect(document.documentElement.style.overflow).toBe("hidden");
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Noa Campos"));
    await user.click(screen.getByRole("button", { name: "Cerrar la ficha" }));
    await waitFor(() => expect(document.documentElement.style.overflow).toBe(""));
  });

  it("says so when the address names somebody she may not see", async () => {
    window.history.replaceState(null, "", "/owner/athletes?organizationId=org&athleteId=../../x");
    answers = [[/record/, () => Response.json({ detail: "Gimnasta no encontrada" }, { status: 404 })]];
    render(<ClubGymnasts {...props()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Gimnasta no encontrada");
    expect(calls(/record/)[0]!.url).toContain("/athletes/..%2F..%2Fx/record?");
  });

  it("shows a coach nothing she was not sent, and no way to change it", async () => {
    answers = [[/record/, () => record(NOA)]];
    render(<ClubGymnasts {...props({ scope: { organizationId: "org", locationId: "l", coach: true, canPlace: false, timezones: { l: "Europe/Madrid" } } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByText("Entrena");
    for (const title of ["Cuotas", "Familia"]) expect(screen.queryByText(title)).toBeNull();
    expect(screen.queryByRole("button", { name: /grupo/ })).toBeNull();
    expect(screen.queryByText("Ver fichas archivadas")).toBeNull();
    expect(calls(/record/)[0]!.url).toContain("locationId=l");
  });

  it("puts her in another group once, and says what is still missing", async () => {
    answers = [[/record/, () => record(NOA)], [/memberships/, () => ({ athleteId: "noa" })], [/athletes\?/, () => list([NOA, VERA])]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Añadir a otro grupo" }));
    const choice = screen.getByRole("group", { name: "Toca el grupo" });
    expect(within(choice).queryByRole("button", { name: "Base 3" })).toBeNull();
    await user.dblClick(within(choice).getByRole("button", { name: "Mini" }));
    expect(await screen.findByText(/Noa ya está en Mini\. Para que salga en la lista, falta apuntar su clase/)).toBeTruthy();
    expect(calls(/groups\/mini\/memberships/)).toHaveLength(1);
    expect(JSON.parse(String(calls(/memberships/)[0]!.init!.body))).toMatchObject({ organizationId: "org", athleteId: "noa", status: "active" });
  });

  it("asks for a first group by its own way, only where the person may", async () => {
    const lone = girl("lone", "Alma Vidal", { groups: [], classCount: 0 });
    answers = [[/record/, () => record(lone)], [/assign/, () => ({ athleteId: "lone", enrollments: [{}] })], [/athletes\?/, () => list([lone])]];
    const view = render(<ClubGymnasts {...props({ initial: list([lone]) })} />);
    await user.click(screen.getByRole("button", { name: /Alma Vidal/ }));
    await user.click(await screen.findByRole("button", { name: "Poner en un grupo" }));
    await user.click(screen.getByRole("group", { name: "Toca el grupo" }).querySelector("button")!);
    await screen.findByText("Alma ya está en Base 3 y sale en sus listas.");
    expect(calls(/memberships/)).toHaveLength(0);
    expect(JSON.parse(String(calls(/athlete-intake\/lone\/assign/)[0]!.init!.body))).toEqual({
      organizationId: "org", groupId: "base", startsOn: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date()),
    });
    view.unmount();
    render(<ClubGymnasts {...props({ initial: list([lone]), scope: { ...props().scope, canPlace: false } })} />);
    await screen.findByText(/No está en ninguna clase/);
    expect(screen.queryByRole("button", { name: "Poner en un grupo" })).toBeNull();
  });

  it("offers only the groups of the sites where she already trains", async () => {
    const far = { ...GROUPS[1]!, groupId: "far", name: "Sur", locationId: "south" };
    answers = [[/record/, () => record(NOA)]];
    render(<ClubGymnasts {...props({ initial: list([NOA], { groups: [...GROUPS, far] }) })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Añadir a otro grupo" }));
    expect(within(screen.getByRole("group", { name: "Toca el grupo" })).getAllByRole("button").map((item) => item.textContent)).toEqual(["Mini"]);
  });

  it("keeps the same key when a failed join is repeated", async () => {
    let fail = true;
    answers = [[/record/, () => record(NOA)], [/memberships/, () => (fail ? Response.json({}, { status: 503 }) : { athleteId: "noa", enrollments: [{}] })], [/athletes\?/, () => list([NOA])]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Añadir a otro grupo" }));
    await user.click(screen.getByRole("group", { name: "Toca el grupo" }).querySelector("button")!);
    await screen.findByRole("alert");
    fail = false;
    await user.click(screen.getByRole("group", { name: "Toca el grupo" }).querySelector("button")!);
    expect(await screen.findByText("Noa ya está en Mini y sale en sus listas.")).toBeTruthy();
    const keys = calls(/memberships/).map(({ init }) => (init!.headers as Record<string, string>)["idempotency-key"]);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });
});

describe("moving her to another group", () => {
  const MOVE = {
    athleteId: "noa", athleteName: "Noa Campos", fromGroupId: "base", toGroupId: "mini", movesOn: "2026-12-23",
    leaves: [{ classTemplateId: "t1", name: "Base tarde" }], keeps: [], joins: [{ classTemplateId: "t2", name: "Mini tarde", startsOn: "2026-12-23", full: false }],
    leftWithoutClass: false, fee: { athleteId: "noa", source: "group", pricePlanId: "p", amountCents: 3500, currency: "EUR", classesWithoutFee: 0 }, feeFrom: "2027-01", currentAmountCents: 4500,
    invoices: [
      { month: "2026-12", before: { state: "goes_out", amountCents: 4500 }, after: { state: "goes_out", amountCents: 4500 } },
      { month: "2027-01", before: { state: "goes_out", amountCents: 4500 }, after: { state: "goes_out", amountCents: 3500 } },
    ],
    canMove: true, groupFull: false,
  };
  const open = async (extra: Partial<AthleteRecord> = {}, more: Partial<ClubGymnastsProps> = {}) => {
    answers.push([/record/, () => record(NOA, extra)], [/athletes\?/, () => list([NOA, VERA])]);
    render(<ClubGymnasts {...props({ scope: { ...props().scope, canMove: true }, ...more })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await user.click(await screen.findByRole("button", { name: "Cambiar o dejar el grupo" }));
  };
  const pick = (group: string) => user.click(within(screen.getByRole("group", { name: /¿A cuál pasa\?/ })).getByRole("button", { name: group }));

  it("says what happens, with the fee, before doing it once", async () => {
    answers = [[/moves/, (_url, init) => (init?.method === "POST" ? { ...MOVE, membershipId: "m", replayed: false } : MOVE)]];
    await open();
    await pick("Mini");
    const summary = await screen.findByRole("region", { name: "De Base 3 a Mini" });
    expect(within(summary).getByText("Desde hoy ya no está en la lista de Base tarde.")).toBeTruthy();
    expect(within(summary).getByText("Desde hoy está en la lista de Mini tarde.")).toBeTruthy();
    expect(within(summary).getByText(/^Pasa de 45\s€ a 35\s€ al mes desde enero\.$/)).toBeTruthy();
    expect(within(summary).getByText("La de diciembre sale como siempre.")).toBeTruthy();
    expect(asked.filter(({ init }) => init?.method === "POST")).toHaveLength(0);
    await user.dblClick(within(summary).getByRole("button", { name: "Pasar a Mini" }));
    expect(await screen.findByText(/^Noa ya está en Mini\. Pasa de 45\s€ a 35\s€ al mes desde enero\.$/)).toBeTruthy();
    const posts = asked.filter(({ init }) => init?.method === "POST");
    expect(posts.map(({ url }) => url)).toEqual(["/api/v1/owner/groups/mini/moves"]);
    expect(JSON.parse(String(posts[0]!.init!.body))).toEqual({ organizationId: "org", athleteId: "noa", fromGroupId: "base" });
  });

  it("says nothing of money to who does not see it", async () => {
    answers = [[/moves/, () => ({ ...MOVE, fee: undefined, feeFrom: undefined, currentAmountCents: undefined, invoices: undefined })]];
    await open();
    await pick("Mini");
    const summary = await screen.findByRole("region", { name: "De Base 3 a Mini" });
    expect(summary.textContent).not.toMatch(/€|cuota/);
  });

  it("says what the move takes from this month, and how to save it first", async () => {
    const lost = { month: "2026-12", before: { state: "goes_out", amountCents: 4500 }, after: { state: "not_on_it", amountCents: null } };
    const stuck = { month: "2027-01", before: { state: "goes_out", amountCents: 4500 }, after: { state: "waits", amountCents: null } };
    answers = [[/moves/, () => ({ ...MOVE, invoices: [lost, stuck] })]];
    await open();
    await pick("Mini");
    expect((await screen.findByText("Se queda sin cuota de diciembre")).parentElement!.textContent).toContain("Prepárala antes");
    expect(screen.getByRole("link", { name: "Preparar las cuotas de diciembre" }).getAttribute("href")).toBe("/owner/monthly-invoices?organizationId=org&locationId=l&servicePeriod=2026-12");
    expect(screen.getByText("Su cuota de enero se queda parada").parentElement!.textContent).toContain("hasta que revises su cuota");
    expect(screen.queryByText(/sale como siempre/)).toBeNull();
  });

  it("does not offer to move her where there is no room", async () => {
    answers = [[/moves/, () => ({ ...MOVE, canMove: false, joins: [{ ...MOVE.joins[0], full: true }] })]];
    await open();
    await pick("Mini");
    expect(await screen.findByText("No queda sitio en la clase Mini tarde.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Pasar/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Elegir otro grupo" }));
    expect(screen.getByRole("group", { name: /¿A cuál pasa\?/ })).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/¿A cuál pasa\?$/));
  });

  it("looks again after a refusal, and repeats the same request after a lost answer", async () => {
    let reply: () => unknown = () => Response.json({}, { status: 503 });
    answers = [[/moves/, (_url, init) => (init?.method === "POST" ? reply() : MOVE)]];
    await open();
    await pick("Mini");
    await user.click(await screen.findByRole("button", { name: "Pasar a Mini" }));
    await screen.findByRole("alert");
    reply = () => Response.json({ detail: "Mini ya está completo." }, { status: 409 });
    await user.click(screen.getByRole("button", { name: "Pasar a Mini" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Mini ya está completo.");
    expect(screen.queryByRole("button", { name: "Pasar a Mini" })).toBeNull();
    const keys = asked.filter(({ init }) => init?.method === "POST").map(({ init }) => (init!.headers as Record<string, string>)["idempotency-key"]);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("keeps the record open while she is being moved", async () => {
    let finish: (() => void) | undefined;
    answers = [[/moves/, (_url, init) => (init?.method === "POST" ? new Promise((done) => (finish = () => done({ ...MOVE, membershipId: "m", replayed: false }))) : MOVE)]];
    await open();
    await pick("Mini");
    await user.click(await screen.findByRole("button", { name: "Pasar a Mini" }));
    const close = screen.getByRole("button", { name: "Cerrar la ficha" });
    await waitFor(() => expect(close).toHaveProperty("disabled", true));
    finish!();
    await screen.findByText(/^Noa ya está en Mini/);
    expect(close).toHaveProperty("disabled", false);
  });

  it("asks which one she leaves when she is in two", async () => {
    const third = { ...GROUPS[1]!, groupId: "alto", name: "Nivel 7" };
    const two = record(NOA).groups[0]!;
    answers = [[/groups\/alto\/moves/, () => ({ ...MOVE, fromGroupId: "mini", toGroupId: "alto" })]];
    await open({ groups: [two, { ...two, groupId: "mini", name: "Mini", membershipId: "m2" }] }, { initial: list([NOA, VERA], { groups: [...GROUPS, third] }) });
    await user.click(within(screen.getByRole("group", { name: "¿Qué grupo deja?" })).getByRole("button", { name: "Mini" }));
    await pick("Nivel 7");
    await screen.findByRole("region", { name: "De Mini a Nivel 7" });
    expect(calls(/moves/)[0]!.url).toContain("fromGroupId=mini");
  });

  it("lets her just leave the group, with the classes and the fee said first", async () => {
    const leave = { ...MOVE, toGroupId: null, joins: [], leftWithoutClass: true, fee: null, feeFrom: null, invoices: [{ month: "2026-12", before: { state: "goes_out", amountCents: 4500 }, after: { state: "not_on_it", amountCents: null } }] };
    answers = [[/leave/, (_url, init) => (init?.method === "POST" ? { athleteId: "noa", fromGroupId: "base", movesOn: "2026-12-23", replayed: false } : leave)]];
    await open();
    await user.click(screen.getByRole("button", { name: "A ninguno, solo lo deja" }));
    const summary = await screen.findByRole("region", { name: "Deja Base 3" });
    expect(summary.textContent).toContain("Noa no estará en ninguna lista ni tendrá cuota.");
    expect(summary.textContent).toContain("Prepárala antes de que lo deje");
    await user.dblClick(within(summary).getByRole("button", { name: "Sí, lo deja" }));
    expect(await screen.findByText("Noa ya no está en Base 3.")).toBeTruthy();
    const posts = asked.filter(({ init }) => init?.method === "POST");
    expect(posts.map(({ url }) => url)).toEqual(["/api/v1/owner/groups/base/leave"]);
    expect(JSON.parse(String(posts[0]!.init!.body))).toEqual({ organizationId: "org", athleteId: "noa" });
  });

  it("is not there while groups and classes are apart", async () => {
    answers = [[/record/, () => record(NOA)]];
    render(<ClubGymnasts {...props()} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByRole("button", { name: "Añadir a otro grupo" });
    expect(screen.queryByRole("button", { name: "Cambiar o dejar el grupo" })).toBeNull();
  });
});

describe("what is said of her fee", () => {
  const given = { athleteId: "noa", source: "hers" as const, pricePlanId: "p", amountCents: 3500, currency: "EUR", classesWithoutFee: 0 };
  const text = (...args: Parameters<typeof feeText>) => feeText(...args).replace(/\s/g, " ");
  it("never leaves out what holds back the invoice", () => {
    expect(text(given, "Mini", "2027-01")).toBe("Sigue pagando lo suyo, 35 € al mes.");
    expect(text({ ...given, classesWithoutFee: 1 }, "Mini")).toBe("Sigue pagando lo suyo, 35 € al mes. Pero tiene otra clase sin cuota: hasta ponérsela, no saldrá la de su familia.");
    expect(text({ ...given, source: "group" }, "Mini", "2027-01")).toBe("Pagará 35 € al mes desde enero.");
    expect(text({ ...given, source: "group" }, "Mini", "2027-01", 4500)).toBe("Pasa de 45 € a 35 € al mes desde enero.");
    expect(text({ ...given, source: "group" }, "Mini", "2027-01", 3500)).toBe("Sigue pagando lo suyo, 35 € al mes.");
    expect(text({ athleteId: "noa", source: null, reason: "group_without_fee" }, "Mini")).toBe("Mini no tiene cuota puesta: falta ponerle la suya.");
    expect(text({ athleteId: "noa", source: null, reason: "different_fees" }, "Mini")).toBe("Su cuota no está clara: falta revisarla.");
  });
});

describe("adding a gymnast", () => {
  const fill = async (given: string, family: string) => {
    await user.click(screen.getByRole("button", { name: "Añadir gimnasta" }));
    await user.type(screen.getByLabelText("Nombre"), given);
    await user.type(screen.getByLabelText("Apellidos"), family);
    await user.click(await screen.findByRole("button", { name: "Base 3" }));
    await user.click(screen.getByRole("button", { name: "Añadir al grupo" }));
  };

  it("needs a name and a group, and nothing else", async () => {
    answers = [[/athletes\?/, () => list([])], [/memberships/, () => ({ athleteId: "new", enrollments: [{}] })]];
    render(<AddGymnast organizationId="org" importHref={null} />);
    await fill("Carla", "Mendoza");
    expect(await screen.findByText("Carla ya está en Base 3 y sale en sus listas.")).toBeTruthy();
    expect(JSON.parse(String(calls(/groups\/base\/memberships/)[0]!.init!.body))).toEqual({ organizationId: "org", newAthlete: { givenName: "Carla", familyName: "Mendoza" } });
    expect(screen.getByRole("link", { name: "Ver su ficha" }).getAttribute("href")).toContain("athleteId=new");
  });

  it("asks once before creating a second person with the same name", async () => {
    answers = [[/athletes\?/, () => list([VERA])], [/memberships/, () => ({ athleteId: "new", enrollments: [] })]];
    render(<AddGymnast organizationId="org" importHref={null} />);
    await fill("vera", "molina");
    expect((await screen.findByRole("alert")).textContent).toContain("Ya hay una ficha de Vera Molina en Base 3");
    expect(calls(/memberships/)).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Sí, ver su ficha" }).getAttribute("href")).toBe("/owner/athletes?organizationId=org&athleteId=vera");
    await user.click(screen.getByRole("button", { name: "No, añadir" }));
    expect(await screen.findByText(/Ese grupo todavía no tiene clases/)).toBeTruthy();
    expect(calls(/memberships/)).toHaveLength(1);
  });
});

it("can ask again for the groups when they did not come", async () => {
  let down = true;
  answers = [[/athletes\?/, () => (down ? Response.json({ detail: "x" }, { status: 503 }) : list([]))]];
  render(<AddGymnast organizationId="org" importHref={null} />);
  await user.click(screen.getByRole("button", { name: "Añadir gimnasta" }));
  await screen.findByRole("alert");
  down = false;
  await user.click(screen.getByRole("button", { name: "Volver a intentarlo" }));
  expect(await screen.findByRole("button", { name: "Base 3" })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("says that a read-only club cannot add before anybody types", async () => {
  publishOwnerPlanUsage("full", { readOnly: true, planCode: "free" });
  answers = [[/athletes\?/, () => list([])]];
  render(<AddGymnast organizationId="full" importHref={null} />);
  await user.click(screen.getByRole("button", { name: "Añadir gimnasta" }));
  expect(screen.getByRole("heading", { name: "Ahora no se puede añadir" })).toBeTruthy();
  expect(screen.queryByLabelText("Nombre")).toBeNull();
});

describe("somebody who was here before", () => {
  it("finds her record among the archived ones, also by her full name", async () => {
    const back = girl("back", "Vicky López", { isActive: false, givenName: "Victoria", familyName: "López" });
    answers = [[/status=archived/, () => list([back])], [/athletes\?/, () => list([])]];
    render(<AddGymnast organizationId="org" importHref={null} />);
    await user.click(screen.getByRole("button", { name: "Añadir gimnasta" }));
    await user.type(screen.getByLabelText("Nombre"), "Victoria");
    await user.type(screen.getByLabelText("Apellidos"), "Lopez");
    await user.click(await screen.findByRole("button", { name: "Base 3" }));
    await user.click(screen.getByRole("button", { name: "Añadir al grupo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ya hay una ficha de Victoria López, archivada.");
    expect(screen.getByRole("link", { name: "Sí, ver su ficha" }).getAttribute("href")).toContain("status=archived&athleteId=back");
    expect(calls(/memberships/)).toHaveLength(0);
  });
});

describe("the general search", () => {
  it("opens with the keyboard, asks once and leads to each thing", async () => {
    answers = [[/search/, () => ({ items: [
      { type: "athlete", id: "vera", title: "Vera Molina", detail: "Base 3", look: looks.get("base") },
      { type: "guardian", id: "a", title: "Rosa Molina", detail: "Vera Molina" },
      { type: "guardian", id: "b", title: "Luis Molina", detail: "Vera Molina", athleteId: "vera" },
      { type: "group", id: "mini", title: "Mini", detail: "Norte", look: looks.get("mini") },
    ] })]];
    render(<ClubSearch organizationId="org" coach={false} />);
    await user.keyboard("{Meta>}k{/Meta}");
    await user.type(screen.getByRole("searchbox"), "mol");
    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/owner/athletes?organizationId=org&athleteId=vera",
      "/owner/athletes?organizationId=org&q=Rosa+Molina",
      "/owner/athletes?organizationId=org&athleteId=vera",
      "/owner/athletes?organizationId=org&groupId=mini",
    ]);
    expect(calls(/search/)).toHaveLength(1);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(links[1]);
  });

  it("says when there is nothing, and does not ask for one letter", async () => {
    answers = [[/search/, () => ({ items: [] })]];
    render(<ClubSearch organizationId="org" coach />);
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await user.type(screen.getByRole("searchbox"), "z");
    expect(screen.getByText("Escribe al menos dos letras.")).toBeTruthy();
    expect(asked).toHaveLength(0);
    await user.type(screen.getByRole("searchbox"), "z");
    expect(await screen.findByText("Nada con «zz».")).toBeTruthy();
  });
});

describe("facts", () => {
  it("writes money as each country does", () => {
    expect(money(125000, "MXN")).toBe("$1,250");
    expect(money(4550, "EUR")).toMatch(/^45,50\s€$/);
  });
  it("joins the days that share an hour", () => {
    const slot = (weekday: number, startsAt: string) => ({ weekday, startsAt, endsAt: "20:00" });
    expect(scheduleText([slot(1, "17:00"), slot(3, "17:00"), slot(5, "18:30")])).toBe("Lunes y miércoles a las 17:00, viernes a las 18:30");
    expect(scheduleText([])).toBeNull();
  });
  it("counts whole years", () => {
    const now = new Date(2026, 11, 23);
    expect(ageOf("2016-12-24", now)).toBe("9 años");
    expect(ageOf("2016-12-23", now)).toBe("10 años");
    expect(ageOf(null, now)).toBeNull();
  });
  it("never guesses the country of a phone", () => {
    expect(whatsappHref("0034 600 11 22 33")).toBe("https://wa.me/34600112233");
    expect(whatsappHref("600 11 22 33")).toBeNull();
  });
});

describe("leaving the club and coming back", () => {
  const open = async (extra: Partial<AthleteRecord> = {}, scope = {}) => {
    answers.push([/record/, () => record(NOA, extra)], [/athletes\?/, () => list([NOA])]);
    render(<ClubGymnasts {...props({ scope: { ...props().scope, canPlace: true, edit: { country: "ES" }, ...scope } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByRole("heading", { name: "Entrena" });
  };
  const gone = { athlete: { ...record(NOA).athlete, isActive: false }, groups: [], classes: [] };

  it("says what it means and does it only once she says yes", async () => {
    answers = [[/archive/, () => ({ athleteId: "noa", isActive: false })]];
    await open();
    await user.click(screen.getByRole("button", { name: "Deja el club" }));
    expect(screen.getByText("¿Noa deja el club?")).toBe(document.activeElement);
    expect(asked.filter(({ url }) => url.includes("archive"))).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "No, sigue" }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Deja el club"));
    await user.click(screen.getByRole("button", { name: "Deja el club" }));
    await user.dblClick(screen.getByRole("button", { name: "Sí, deja el club" }));
    await waitFor(() => expect(asked.filter(({ url }) => url.includes("archive")).map(({ init }) => init!.method)).toEqual(["POST"]));
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Noa ya no está en el club."));
    expect(screen.queryByRole("button", { name: "Deja el club" })).toBeNull();
  });

  it("brings her back from her record", async () => {
    answers = [[/archive/, () => ({ athleteId: "noa", isActive: true })]];
    await open(gone);
    await user.click(screen.getByRole("button", { name: "Vuelve al club" }));
    await waitFor(() => expect(asked.filter(({ url }) => url.includes("archive")).map(({ init }) => init!.method)).toEqual(["DELETE"]));
  });

  it("is not offered to who does not have every site", async () => {
    await open({}, { canPlace: false });
    expect(screen.queryByRole("button", { name: "Deja el club" })).toBeNull();
  });
});

describe("two families joined by mistake", () => {
  const adult = (guardianId: string, name: string, isPayer = false) => ({ guardianId, name, relationship: "parent", isPayer, email: null, phone: null });
  const shared = { familyId: "f1", sisters: [{ athleteId: "vera", name: "Vera Ruiz" }], guardians: [adult("pilar", "Pilar Vidal", true), adult("marta", "Marta Campos")] };
  const open = async (family: AthleteRecord["family"]) => {
    answers = [[/family$/, () => ({ familyId: "f2", replayed: false })], [/record/, () => record(NOA, { family })], [/athletes\?/, () => list([NOA])]];
    render(<ClubGymnasts {...props({ scope: { ...props().scope, canPlace: true, edit: { country: "ES" } } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByRole("heading", { name: "Familia" });
  };
  const sent = () => asked.filter(({ url }) => url.endsWith("/family"));

  it("says who goes with her and what changes, and somebody stays with the others", async () => {
    await open([shared]);
    await user.click(screen.getByRole("button", { name: "No son familia: separar" }));
    expect(screen.getByText("¿Noa no es de la familia de Vera Ruiz?")).toBe(document.activeElement);
    expect(screen.getByText(/ahora no tiene a nadie apuntado/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Marta Campos" }));
    expect(screen.getByText(/van aparte, a nombre de Marta Campos/)).toBeTruthy();
    expect(screen.getByText("Pilar Vidal ya no verá a Noa en Zaltyko.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Pilar Vidal" }));
    expect(screen.getByText(/^Tendrás que decir quién paga las de Vera Ruiz\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Separar las familias" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Alguien tiene que quedarse con Vera Ruiz.");
    expect(sent()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Pilar Vidal" }));
    await user.dblClick(screen.getByRole("button", { name: "Separar las familias" }));
    expect(await screen.findByText("Noa ya tiene su propia familia.")).toBeTruthy();
    expect(sent().map(({ init }) => [init!.method, JSON.parse(String(init!.body))])).toEqual([["DELETE", { organizationId: "org", familyId: "f1", sisters: ["vera"], adults: ["marta"] }]]);
  });

  it("is not there for who shares it with nobody", async () => {
    await open([{ ...shared, sisters: [] }]);
    expect(screen.queryByRole("button", { name: /separar/ })).toBeNull();
  });
});

describe("some weeks without coming", () => {
  const months = (state: string, amountCents: number | null = null) => ({ state, amountCents });
  const open = async (extra: Partial<AthleteRecord> = {}, preview: object = {}) => {
    answers = [[/pause/, (_url, init) => (init?.method === "POST" ? { athleteId: "noa", replayed: false } : preview)], [/record/, () => record(NOA, extra)], [/athletes\?/, () => list([NOA])]];
    render(<ClubGymnasts {...props({ scope: { ...props().scope, edit: { country: "ES" } } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByRole("heading", { name: "Entrena" });
  };
  const posts = () => asked.filter(({ url, init }) => url.includes("/pause") && init?.method === "POST").map(({ init }) => JSON.parse(String(init!.body)));

  it("says what stops, with the fee, and does it once", async () => {
    await open({}, { athleteId: "noa", to: "pause", groups: ["Base 3"], classes: ["Base tarde"], invoices: [{ locationId: "l", months: [
      { month: "2026-12", before: months("goes_out", 4500), after: months("not_on_it") }, { month: "2027-01", before: months("goes_out", 4500), after: months("not_on_it") },
    ] }] });
    await user.click(screen.getByRole("button", { name: "No viene unas semanas" }));
    expect(await screen.findByText("¿Noa deja de venir unas semanas?")).toBe(document.activeElement);
    expect(screen.getByText("Desde hoy no sale en las listas de Base 3 y Base tarde. Se le guarda el sitio.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "prepárala antes" }).getAttribute("href")).toContain("servicePeriod=2026-12");
    expect(screen.getByText("No se le prepara la cuota de enero si sigue en pausa.")).toBeTruthy();
    expect(posts()).toEqual([]);
    await user.dblClick(screen.getByRole("button", { name: "Sí, en pausa" }));
    expect(await screen.findByText("Noa está en pausa.")).toBeTruthy();
    expect(posts()).toEqual([{ organizationId: "org", to: "pause" }]);
  });

  it("with one class paused and another going on, offers both and says which", async () => {
    const one = (name: string, status: "paused" | "active") => ({ enrollmentId: name, classTemplateId: name, name, locationId: "l", status, startsOn: "2026-09-01", schedule: [] });
    await open({ classes: [one("Viernes", "paused"), one("Lunes", "active")] as AthleteRecord["classes"] }, { athleteId: "noa", to: "pause", groups: [], classes: ["Lunes"], stays: [{ name: "Ballet", startsOn: null }, { name: "Sábado", startsOn: "2027-01-08" }] });
    expect(screen.getByText("En pausa en Viernes.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Vuelve a entrenar" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "No viene unas semanas" }));
    expect((await screen.findByText(/^Ballet no se pausa/)).textContent).toBe("Ballet no se pausa: está de prueba.");
    expect(screen.getByText(/^Sábado no se pausa/).textContent).toBe("Sábado no se pausa: empieza el 8 de enero.");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "No viene unas semanas" })).toBe(document.activeElement));
  });

  it("offers coming back to who is paused, and says that the month is whole", async () => {
    const paused = <T extends { status: string }>(all: T[]) => all.map((item) => ({ ...item, status: "paused" }));
    const now = record(NOA);
    await open({ groups: paused(now.groups) as AthleteRecord["groups"], classes: [{ enrollmentId: "e", classTemplateId: "c", name: "Base tarde", locationId: "l", status: "paused", startsOn: "2026-09-01", schedule: [], fee: { name: "Cuota", amountCents: 4500, currency: "EUR" } }] }, { athleteId: "noa", to: "back", groups: ["Base 3"], classes: [], invoices: [{ locationId: "l", months: [{ month: "2026-12", before: months("not_on_it"), after: months("goes_out", 4500) }] }] });
    expect(screen.getByText(/en pausa: guarda su sitio/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Vuelve a entrenar" }));
    expect((await screen.findByText(/^Su cuota de diciembre sale entera/)).textContent!.replace(/\s/g, " ")).toBe("Su cuota de diciembre sale entera, 45 €.");
    await user.click(screen.getByRole("button", { name: "Sí, vuelve" }));
    await waitFor(() => expect(posts()).toEqual([{ organizationId: "org", to: "back" }]));
  });
});

describe("somebody of her family signs in", () => {
  const access = (extra: object = {}) => ({ status: "not_invited", athletes: ["Noa Campos", "Vera Ruiz"], sees: true, invitation: null, ...extra });
  const open = async (hers: object, adult: object = {}, answer: unknown = { action: "invite", replayed: false, link: "https://zaltyko.test/familia/aceptar#token=abc", emailSent: true, invitationId: "i" }) => {
    answers = [[/family-access/, () => answer], [/record/, () => record(NOA, { family: [{ familyId: "f", guardians: [{ guardianId: "g", name: "Marta Campos", relationship: "guardian", isPayer: true, email: "marta@example.invalid", phone: "+34600111222", access: access(hers), ...adult }] }] } as Partial<AthleteRecord>)], [/athletes\?/, () => list([NOA])]];
    render(<ClubGymnasts {...props({ scope: { ...props().scope, club: "Club Alameda", edit: { country: "ES" } } })} />);
    await user.click(screen.getByRole("button", { name: /Noa Campos/ }));
    await screen.findByRole("heading", { name: "Familia" });
  };
  const sent = () => asked.filter(({ url }) => url.includes("family-access")).map(({ init }) => JSON.parse(String(init!.body)));

  it("gives it once, saying first what she will see, and shows the link this once", async () => {
    await open({});
    await user.click(screen.getByRole("button", { name: "Darle acceso: Marta Campos" }));
    expect(screen.getByText("¿Darle acceso a Marta?")).toBe(document.activeElement);
    expect(screen.getByText("Verá el horario, la asistencia y los avisos de Noa y Vera, y las cuotas.")).toBeTruthy();
    expect(sent()).toEqual([]);
    await user.dblClick(screen.getByRole("button", { name: "Sí, darle acceso" }));
    expect(await screen.findByText("Le hemos mandado a Marta un correo con su enlace.")).toBeTruthy();
    expect(sent()).toEqual([{ organizationId: "org", locationId: "l", action: "invite", guardianId: "g", grantViewAthletes: true }]);
    const href = decodeURIComponent(screen.getByRole("link", { name: "Pasarlo por WhatsApp" }).getAttribute("href")!);
    expect(href).toContain("seguir a Noa y Vera en Club Alameda: https://zaltyko.test/familia/aceptar#token=abc");
    await user.click(screen.getByRole("button", { name: "Hecho" }));
    expect(screen.queryByLabelText("Enlace de Marta Campos")).toBeNull();
  });

  it("says when the e-mail did not leave", async () => {
    await open({}, { phone: null }, { action: "invite", replayed: false, link: "https://zaltyko.test/x", emailSent: false, invitationId: "i" });
    await user.click(screen.getByRole("button", { name: "Darle acceso: Marta Campos" }));
    await user.click(screen.getByRole("button", { name: "Sí, darle acceso" }));
    expect(await screen.findByText("El correo a Marta no ha salido. Pásale tú el enlace.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Pasarlo por WhatsApp" })).toBeNull();
  });

  it("sends another link or cancels it while she has not signed in, keeping what the club chose", async () => {
    await open({ status: "pending", sees: false, invitation: { id: "i", revision: 3, sentAt: "2026-12-28T10:00:00Z", otherEmail: false } });
    expect(screen.getByText("Invitación mandada el 28 de diciembre: todavía no ha entrado.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Mandarle otro enlace: Marta Campos" }));
    expect(screen.getByText("Entrará sin ver a las gimnastas, como lo tenías puesto. Las cuotas sí las verá.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Anular la invitación: Marta Campos" }));
    await user.click(screen.getByRole("button", { name: "Sí, anularla" }));
    await waitFor(() => expect(sent()).toEqual([{ organizationId: "org", locationId: "l", action: "revoke", invitationId: "i", revision: 3 }]));
  });

  it("lets her go on when the club has to wait before sending another", async () => {
    await open({ status: "pending", invitation: { id: "i", revision: 3, sentAt: null, otherEmail: false } }, {}, new Response(JSON.stringify({ ok: false, message: "Espera 10 minutos antes de enviar otra." }), { status: 409, headers: { "content-type": "application/json" } }));
    expect(screen.getByText("Tiene su enlace: todavía no ha entrado.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Mandarle otro enlace: Marta Campos" }));
    await user.click(screen.getByRole("button", { name: "Sí, mandarlo" }));
    expect((await screen.findByText("Espera 10 minutos antes de enviar otra.")).getAttribute("role")).toBe("alert");
    expect(screen.getByRole("button", { name: "Mandarle otro enlace: Marta Campos" })).toBeTruthy();
  });

  it("says that the link no longer works after another e-mail is written", async () => {
    await open({ status: "pending", invitation: { id: "i", revision: 3, sentAt: null, otherEmail: true } });
    expect(screen.getByText("Su correo ha cambiado y el enlace de antes ya no le sirve: mándale otro.")).toBeTruthy();
  });

  it("asks for her e-mail first, and lets nobody be invited without it", async () => {
    await open({}, { email: null });
    expect(screen.getByText("No tiene acceso. Para dárselo hace falta su correo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Darle acceso/ })).toBeNull();
  });
});
