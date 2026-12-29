// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { ClubSchedule, type ClubScheduleProps } from "@/components/club/schedule/ClubSchedule";
import { endAfter, everyWeekday, hoursOf, lengthOf, placeDay, weekSpan, weekTitle, whoGives } from "@/components/club/schedule/week";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { InvoiceOutlook } from "@/modules/billing/domain/invoice-outlook";
import type { WeekClass, WeekGroup } from "@/modules/scheduling/application/club-week";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }]);
/** Madrid is one hour ahead of UTC in January. */
const lesson = (id: string, date: string, start: string, end: string, extra: Partial<WeekClass> = {}): WeekClass => ({
  id, classTemplateId: `t-${id}`, name: "Base 3", look: looks.get("base")!, cancelled: false,
  startsAt: `${date}T${start}:00Z`, endsAt: `${date}T${end}:00Z`, timezone: "Europe/Madrid", locationId: "l", locationName: "Pabellón Norte",
  coachNames: ["Marta Gil"], gymnasts: 12, recorded: 0, slots: 2, weekly: true, ...extra,
});
const GROUPS: WeekGroup[] = [
  { groupId: "base", name: "Base 3", locationId: "l", capacity: 14, memberCount: 12, look: looks.get("base")! },
  { groupId: "mini", name: "Mini", locationId: "l", capacity: null, memberCount: 0, look: looks.get("mini")! },
];
const MARTA = { staffProfileId: "marta", name: "Marta Gil" };
const ANA = { staffProfileId: "ana", name: "Ana Ros" };
/** Wednesday 13 January 2027, at noon. */
const props = (extra: Partial<ClubScheduleProps> = {}): ClubScheduleProps => ({
  organizationId: "org", coach: false, locationId: null, from: "2027-01-11", today: "2027-01-13", readAt: "2027-01-13T11:00:00Z",
  classes: [
    lesson("mon", "2027-01-11", "16:00", "17:00", { recorded: 12 }), lesson("tue", "2027-01-12", "16:00", "17:00"),
    lesson("fri", "2027-01-15", "16:00", "17:30"), lesson("sat", "2027-01-16", "09:00", "10:00", { name: "Mini", look: looks.get("mini")!, slots: 1 }),
  ],
  sites: [{ id: "l", name: "Pabellón Norte", timezone: "Europe/Madrid" }],
  choices: { groups: GROUPS, coaches: { l: [ANA, MARTA] } }, canCreate: true, tellsFamilies: true, ...extra,
});

let answers: Array<[RegExp, (body: Record<string, never>, url: string) => unknown]>;
let asked: Array<{ method: string; url: string; body?: Record<string, never>; key?: string }>;
const calls = (method: string, pattern: RegExp) => asked.filter((call) => call.method === method && pattern.test(call.url));
const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-13T11:00:00Z"), toFake: ["Date"] });
  asked = [];
  answers = [];
  refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    asked.push({ method: init?.method ?? "GET", url, body, key: (init?.headers as Record<string, string> | undefined)?.["idempotency-key"] });
    const answer = await answers.find(([pattern]) => pattern.test(`${init?.method ?? "GET"} ${url}`))?.[1](body, url);
    return answer instanceof Response ? answer : Response.json({ ok: true, data: answer ?? {} });
  }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the week on paper", () => {
  it("names the week and its days", () => {
    expect(weekTitle("2027-01-11", "2027-01-13")).toBe("Esta semana");
    expect(weekTitle("2027-01-18", "2027-01-13")).toBe("La semana que viene");
    expect(weekTitle("2027-02-01", "2027-01-13")).toBe("Semana del 1 de febrero");
    expect(weekSpan("2027-01-11")).toBe("Del 11 al 17 de enero");
    expect(weekSpan("2026-12-28")).toBe("Del 28 de diciembre al 3 de enero");
    expect([everyWeekday(1), everyWeekday(6)]).toEqual(["los lunes", "los sábados"]);
  });

  it("puts classes at the same hour side by side, and only those", () => {
    const day = placeDay([
      lesson("a", "2027-01-11", "16:00", "17:30"), lesson("b", "2027-01-11", "16:30", "17:00"), lesson("c", "2027-01-11", "17:00", "18:00"),
      lesson("d", "2027-01-11", "18:00", "19:00"), lesson("other", "2027-01-12", "16:00", "17:00"),
    ], "2027-01-11");
    expect(day.map(({ item, lane, lanes }) => [item.id, lane, lanes])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 1, 2], ["d", 0, 1]]);
    expect(hoursOf([day])).toEqual({ from: 17, to: 20 });
    expect(hoursOf([[]])).toEqual({ from: 16, to: 21 });
  });

  it("says a hole in the week out loud, but not what it does not know", () => {
    expect([["Marta Gil", "Ana Ros"], [], null].map((coachNames) => whoGives(lesson("a", "2027-01-11", "16:00", "17:00", { coachNames })))).toEqual(["Marta y Ana", "Sin nadie", ""]);
  });

  it("keeps the length of a class when its start moves", () => {
    expect([lengthOf("17:00", "18:30"), lengthOf("", "18:30"), lengthOf("18:00", "17:00")]).toEqual([90, null, null]);
    expect([endAfter("18:00", 90), endAfter("", 90), endAfter("23:00", 90), endAfter("18:00", null)]).toEqual(["19:30", null, null, null]);
  });

  it("puts a late class on the day of its site", () => {
    expect(placeDay([lesson("late", "2027-01-11", "23:30", "23:50")], "2027-01-12")).toHaveLength(1);
  });
});

describe("the week on screen", () => {
  it("says what week it is and what happened with each list", () => {
    render(<ClubSchedule {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Esta semana");
    expect(screen.getByText("Del 11 al 17 de enero, 4 clases")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Base 3, martes 12 de enero de 17:00 a 18:00. Lista sin pasar. Marta" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Semana siguiente" }).getAttribute("href")).toBe("/owner/calendar?organizationId=org&fecha=2027-01-18");
    expect(screen.queryByRole("link", { name: "Ir a esta semana" })).toBeNull();
  });

  it("shows a phone the day of today and lets her go to another", async () => {
    render(<ClubSchedule {...props()} />);
    const strip = screen.getByRole("group", { name: "Día" });
    expect(within(strip).getByRole("button", { pressed: true }).getAttribute("aria-label")).toBe("Miércoles 13 de enero, sin clases");
    expect(screen.getByText("Este día no hay clases.")).toBeTruthy();
    await user.click(within(strip).getByRole("button", { name: /^Viernes 15/ }));
    expect(screen.queryByText("Este día no hay clases.")).toBeNull();
    expect(screen.getByRole("button", { name: "Crear una clase el viernes" })).toBeTruthy();
  });

  it("says where each class is while all the sites are together", () => {
    const sites = [{ id: "l", name: "Pabellón Norte", timezone: "Europe/Madrid" }, { id: "s", name: "Sur", timezone: "Europe/Madrid" }];
    const view = render(<ClubSchedule {...props({ sites })} />);
    expect(screen.getAllByRole("button", { name: /viernes 15 de enero.*Marta\. Pabellón Norte$/ }).length).toBeGreaterThan(0);
    view.rerender(<ClubSchedule {...props({ sites, locationId: "l" })} />);
    expect(screen.queryAllByRole("button", { name: /Pabellón Norte$/ })).toHaveLength(0);
  });

  it("lets a coach look and open her list, and nothing else", async () => {
    render(<ClubSchedule {...props({ coach: true, choices: null, canCreate: false, tellsFamilies: false, locationId: "l" })} />);
    expect(screen.queryByRole("button", { name: /Crear/ })).toBeNull();
    await user.click(screen.getAllByRole("button", { name: /martes 12 de enero/ })[0]!);
    const card = screen.getByRole("dialog", { name: "Clase de Base 3" });
    expect(within(card).getByRole("link", { name: "Pasar lista" }).getAttribute("href")).toBe("/owner/attendance?organizationId=org&locationId=l&sessionId=tue");
    expect(within(card).queryByRole("button", { name: "Cambiar la clase" })).toBeNull();
  });

  it("offers no change while the club is read-only", async () => {
    publishOwnerPlanUsage("full", { readOnly: true, planCode: "free" });
    render(<ClubSchedule {...props({ organizationId: "full" })} />);
    expect(screen.queryByRole("button", { name: /Crear/ })).toBeNull();
    await user.click(screen.getAllByRole("button", { name: /viernes 15 de enero/ })[0]!);
    expect(screen.queryByRole("button", { name: "Cambiar la clase" })).toBeNull();
  });
});

describe("creating a class", () => {
  const start = async () => {
    await user.click(screen.getByRole("button", { name: "Crear una clase" }));
    const form = screen.getByRole("dialog", { name: "Crear una clase" });
    await user.click(within(form).getByRole("button", { name: "Base 3" }));
    await user.click(within(form).getByRole("button", { name: "Viernes" }));
    return form;
  };
  const pair = (athleteId: string, classTemplateId = "new", needsFee = false) => ({ athleteId, classTemplateId, needsFee });

  it("asks for the group, the days and the hour, and puts everybody in the list", async () => {
    answers = [
      [/^POST .*\/owner\/classes$/, () => ({ id: "new" })], [/^GET .*\/coaches/, () => ({ titulars: [] })],
      [/^GET .*class-enrollments/, () => ({ enrollments: [pair("a"), pair("b", "new", true), pair("c", "another")] })],
    ];
    render(<ClubSchedule {...props()} />);
    const form = await start();
    await user.click(within(form).getByRole("button", { name: "Marta Gil" }));
    // Everything that will happen is said before pressing.
    expect(within(form).getByText("Base 3 entrena los miércoles y los viernes de 17:00 a 18:00. Entran sus 12 gimnastas.")).toBeTruthy();
    await user.click(within(form).getByRole("button", { name: "Crear la clase" }));
    expect((await screen.findByRole("status")).textContent).toBe(
      "Base 3 entrena los miércoles y los viernes de 17:00 a 18:00. En su lista: 2 gimnastas. A 1 gimnasta hay que poner la cuota de esta clase: en Club, «Inscripciones, una a una»."
    );
    expect(calls("POST", /classes$/)[0]!.body).toEqual({
      organizationId: "org", locationId: "l", programId: null, groupId: "base", name: "Base 3", capacity: 14, effectiveFrom: "2027-01-13", effectiveTo: null,
      schedule: [{ isoWeekday: 3, startsAtLocal: "17:00", endsAtLocal: "18:00" }, { isoWeekday: 5, startsAtLocal: "17:00", endsAtLocal: "18:00" }],
    });
    expect(calls("PUT", /classes\/new\/coaches/)[0]!.body).toMatchObject({ staffProfileIds: ["marta"], expectedStaffProfileIds: [] });
    expect(calls("POST", /class-enrollments/)[0]!.body).toMatchObject({ enrollments: [{ athleteId: "a", classTemplateId: "new" }, { athleteId: "b", classTemplateId: "new" }] });
    expect(refresh).toHaveBeenCalled();
  });

  it("goes on from what failed without creating the class twice", async () => {
    let down = true;
    answers = [
      [/^POST .*\/owner\/classes$/, () => ({ id: "new" })],
      [/^GET .*class-enrollments/, () => (down ? Response.json({}, { status: 503 }) : { enrollments: [pair("a")] })],
    ];
    render(<ClubSchedule {...props()} />);
    const form = await start();
    await user.click(within(form).getByRole("button", { name: "Crear la clase" }));
    expect((await within(form).findByRole("alert")).textContent).toContain("La clase ya está creada, pero falta terminar.");
    down = false;
    await user.click(within(form).getByRole("button", { name: "Terminar" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("En su lista: 1 gimnasta."));
    expect(calls("POST", /classes$/)).toHaveLength(1);
  });

  it("never hides a class that exists: closing halfway tells it and reads the week again", async () => {
    answers = [[/^POST .*\/owner\/classes$/, () => ({ id: "new" })], [/^GET .*class-enrollments/, () => Response.json({}, { status: 503 })]];
    render(<ClubSchedule {...props()} />);
    const form = await start();
    await user.click(within(form).getByRole("button", { name: "Crear la clase" }));
    await within(form).findByRole("alert");
    form.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect((await screen.findByText(/Falta terminar/)).textContent).toContain("Base 3 entrena los miércoles y los viernes");
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Crear una clase" })).toBeNull();
  });

  it("does not create what cannot be", async () => {
    render(<ClubSchedule {...props()} />);
    const form = await start();
    const places = within(form).getByLabelText("Plazas");
    await user.clear(places);
    await user.type(places, "8");
    await user.click(within(form).getByRole("button", { name: "Crear la clase" }));
    expect(within(form).getByRole("alert").textContent).toBe("En el grupo hay 12 gimnastas: pon al menos 12 plazas.");
    expect(calls("POST", /./)).toHaveLength(0);
  });
});

describe("changing a class", () => {
  const change = async (name: RegExp) => {
    await user.click(screen.getAllByRole("button", { name })[0]!);
    const card = screen.getByRole("dialog", { name: /^Clase de/ });
    await user.click(within(card).getByRole("button", { name: "Cambiar la clase" }));
    return card;
  };
  const staff = { coaches: [MARTA], titulars: [MARTA], eligible: [ANA, MARTA] };
  const reads: typeof answers = [[/^GET .*sessions\/\w+\/coaches/, () => staff]];
  const hour = async (card: HTMLElement, label: string, value: string) => {
    const field = within(card).getByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
  };

  it("moves every week and says so, without telling the families", async () => {
    answers = [...reads, [/^PUT .*slot/, () => ({ sessions: 5, firstOn: "2027-01-14", keptOn: "2027-01-13" })]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    await user.click(within(card).getByRole("button", { name: "Jueves" }));
    await hour(card, "Hasta", "19:00");
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    expect((await screen.findByRole("status")).textContent).toBe("Base 3 entrena los jueves de 17:00 a 19:00, desde el 14 de enero. La del 13 de enero se queda a su hora de antes.");
    expect(calls("PUT", /./).map(({ url, body }) => [url, body])).toEqual([[
      "/api/v1/owner/classes/t-fri/slot",
      { organizationId: "org", slot: { isoWeekday: 5, startsAtLocal: "17:00" }, next: { isoWeekday: 4, startsAtLocal: "17:00", endsAtLocal: "19:00" } },
    ]]);
  });

  it("changes one day, tells the families and puts somebody else on it", async () => {
    answers = [...reads, [/^POST .*change/, () => ({ sessionId: "moved", recipients: 9 })]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    await user.click(within(card).getByRole("button", { name: "Solo el 15" }));
    await hour(card, "Desde", "18:00");
    await user.click(await within(card).findByRole("button", { name: "Marta Gil" }));
    await user.click(within(card).getByRole("button", { name: "Ana Ros" }));
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    expect((await screen.findByRole("status")).textContent).toBe("Base 3, el 15 de enero de 18:00 a 19:30. Se ha avisado a 9 familias. La da Ana Ros.");
    expect(calls("POST", /sessions\/fri\/change/)[0]!.body).toMatchObject({ action: "reschedule", startsAt: "2027-01-15T17:00:00.000Z", endsAt: "2027-01-15T18:30:00.000Z" });
    expect(calls("PUT", /sessions\/moved\/coaches/)[0]!.body).toMatchObject({ staffProfileIds: ["ana"], expectedStaffProfileIds: ["marta"] });
  });

  it("asks before cancelling a day or taking it off the week", async () => {
    answers = [...reads, [/^POST .*change/, () => ({ sessionId: "fri", recipients: 1 })]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    await user.click(within(card).getByRole("button", { name: "Quitar los viernes" }));
    expect(within(card).getByRole("heading", { name: "¿Quitar los viernes del horario?" })).toBeTruthy();
    // The question and its two answers, and nothing else to press.
    expect(within(card).queryByRole("button", { name: /^Cambiar/ })).toBeNull();
    expect(calls("PUT", /./)).toHaveLength(0);
    await user.click(within(card).getByRole("button", { name: "No, dejarla" }));
    await user.click(within(card).getByRole("button", { name: "Solo el 15" }));
    await user.click(within(card).getByRole("button", { name: "Cancelar este día" }));
    await user.click(within(card).getByRole("button", { name: "Sí, cancelar la clase" }));
    expect((await screen.findByRole("status")).textContent).toBe("Base 3 no entrena el 15 de enero. Se ha avisado a 1 familia.");
    expect(calls("POST", /change/)[0]!.body).toMatchObject({ action: "cancel", reason: null });
  });

  it("keeps the past as it was: only the weeks to come can change, and never the only day", async () => {
    answers = reads;
    render(<ClubSchedule {...props({ classes: [lesson("tue", "2027-01-12", "16:00", "17:00", { slots: 1 })] })} />);
    const card = await change(/martes 12 de enero/);
    expect(within(card).queryByRole("button", { name: "Solo el 15" })).toBeNull();
    expect(within(card).queryByRole("button", { name: /^Quitar/ })).toBeNull();
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    expect(within(card).getByRole("alert").textContent).toBe("No has cambiado nada.");
  });

  it("says what is saved when the coach could not be changed, and does not move the class again", async () => {
    let fail = true;
    answers = [...reads, [/^PUT .*slot/, () => ({ sessions: 5, firstOn: "2027-01-15", keptOn: null })], [/^PUT .*classes\/t-fri\/coaches/, () => (fail ? Response.json({}, { status: 503 }) : {})]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    await hour(card, "Hasta", "19:00");
    await user.click(await within(card).findByRole("button", { name: "Ana Ros" }));
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    expect((await within(card).findByRole("alert")).textContent).toContain("La hora ya está cambiada, pero falta quién da la clase.");
    expect(within(card).getByLabelText("Hasta").closest("fieldset")!.disabled).toBe(true);
    fail = false;
    await user.click(within(card).getByRole("button", { name: "Volver a intentarlo" }));
    expect((await screen.findByText(/^Base 3 entrena los viernes/)).textContent).toBe("Base 3 entrena los viernes de 17:00 a 19:00, desde el 15 de enero. La dan Ana Ros y Marta Gil.");
    expect(calls("PUT", /slot/)).toHaveLength(1);
  });

  it("offers every week only from a class at its weekly hour", async () => {
    answers = reads;
    render(<ClubSchedule {...props({ classes: [lesson("fri", "2027-01-15", "18:00", "19:00", { weekly: false }), lesson("tue", "2027-01-12", "15:00", "16:00", { weekly: false })] })} />);
    const card = await change(/viernes 15 de enero/);
    expect(within(card).queryByRole("button", { name: "Todos los viernes" })).toBeNull();
    expect(within(card).getByRole("button", { name: "Cancelar este día" })).toBeTruthy();
    await user.click(within(card).getByRole("button", { name: "Cerrar" }));
    await user.click(screen.getAllByRole("button", { name: /martes 12 de enero/ })[0]!);
    expect(screen.queryByRole("button", { name: "Cambiar la clase" })).toBeNull();
  });

  it("warns that a coach is for every day of the class, and when she has two at once", async () => {
    const at = (id: string, className: string) => ({ sessionId: id, className, locationName: "Norte", startsAt: "2027-01-15T16:00:00Z", endsAt: "2027-01-15T17:30:00Z", timezone: "Europe/Madrid" });
    answers = [...reads, [/^PUT .*coaches/, () => ({ warnings: [{ kind: "coach_overlap", subjectId: "ana", subjectName: "Ana Ros", first: at("fri", "Base 3"), second: at("x", "Mini") }] })]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    expect(await within(card).findByText("Vale para todos los días de esta clase, no solo los viernes.")).toBeTruthy();
    await user.click(within(card).getByRole("button", { name: "Ana Ros" }));
    await user.click(within(card).getByRole("button", { name: /^Cambiar todos/ }));
    expect((await screen.findByRole("status")).textContent).toMatch(/La dan Ana Ros y Marta Gil\. Ojo: Ana Ros tiene dos clases a la vez el viernes 15 de enero: Base 3 y Mini\.$/);
  });

  it("shows why it could not, and repeats the same request", async () => {
    let fail = true;
    answers = [...reads, [/^PUT .*slot/, () => (fail ? Response.json({ detail: "El horario de esta clase ha cambiado." }, { status: 409 }) : {})]];
    render(<ClubSchedule {...props()} />);
    const card = await change(/viernes 15 de enero/);
    await hour(card, "Hasta", "20:00");
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    expect((await within(card).findByRole("alert")).textContent).toBe("El horario de esta clase ha cambiado.");
    fail = false;
    await user.click(within(card).getByRole("button", { name: /^Cambiar (todos|solo) / }));
    await screen.findByText(/entrena los viernes de 17:00 a 20:00/);
    const [one, two] = calls("PUT", /slot/);
    expect(one!.key).toBe(two!.key);
  });
});

describe("closing a class for good", () => {
  type State = InvoiceOutlook["state"];
  /** Her family's invoices of these months, before and after. */
  const invoices = (...months: Array<[month: string, before: State, after: State]>) =>
    months.map(([month, before, after]) => ({ month, before: { state: before, amountCents: null }, after: { state: after, amountCents: null } }));
  const CLOSING = {
    classTemplateId: "t-fri", className: "Base tarde", lastDay: "2027-01-13", sessionsRemoved: 9, listsNotTaken: ["2027-01-11T16:00:00Z", "2027-01-12T16:00:00Z"],
    gymnasts: [
      { athleteId: "alma", athleteName: "Alma Vidal", leftWithoutClass: true, invoices: invoices(["2027-01", "goes_out", "not_on_it"], ["2027-02", "goes_out", "not_on_it"]) },
      { athleteId: "noa", athleteName: "Noa Campos", leftWithoutClass: false, invoices: invoices(["2027-01", "goes_out", "goes_out"], ["2027-02", "goes_out", "goes_out"]) },
      { athleteId: "vera", athleteName: "Vera Molina", leftWithoutClass: false, invoices: invoices(["2027-01", "goes_out", "waits"], ["2027-02", "goes_out", "waits"]) },
      { athleteId: "eva", athleteName: "Eva Mas", leftWithoutClass: false, invoices: invoices(["2027-01", "issued", "issued"], ["2027-02", "waits", "waits"]) },
    ],
  };
  const END = { name: "Cerrar la clase para siempre" };
  const YES = { name: "Sí, cerrar la clase" };
  const change = async (extra: Partial<ClubScheduleProps> = {}) => {
    render(<ClubSchedule {...props({ canEnd: true, choices: { groups: GROUPS, coaches: null }, ...extra })} />);
    await user.click(screen.getAllByRole("button", { name: /viernes 15 de enero/ })[0]!);
    await user.click(screen.getByRole("button", { name: "Cambiar la clase" }));
  };
  const open = async (extra: Partial<ClubScheduleProps> = {}) => {
    await change(extra);
    await user.click(screen.getByRole("button", END));
  };
  /** The paragraph that says a loss, with who it happens to. */
  const loss = async (title: string | RegExp) => (await screen.findByText(title)).parentElement!.textContent;

  it("says who drops out of the invoice, who is left alone and what lists are missing, and closes once", async () => {
    answers = [[/^POST .*close/, () => ({ ...CLOSING, replayed: false })], [/^GET .*close/, () => CLOSING]];
    await open();
    expect(document.activeElement?.textContent).toBe("¿Cerrar la clase Base 3 para siempre?");
    expect(await loss("1 gimnasta se queda sin cuota de enero")).toContain("Alma Vidal. Todavía no está preparada.");
    expect(await loss("La cuota de enero de 1 gimnasta se queda parada")).toContain("Vera Molina. No saldrá, ni la de su familia, hasta que revises su cuota.");
    expect(await loss("Quedan 2 listas sin pasar")).toContain("Las del 11 y 12 de enero.");
    // Who is left with no class is who is left with no fee: her name once.
    expect(await loss("Sin ninguna clase, y sin cuota desde febrero, hasta que entren en otra:")).toMatch(/: Alma Vidal\.$/);
    expect(screen.queryByText("Sin ninguna clase desde entonces:")).toBeNull();
    // Next month cannot be prepared yet: it is only said. Eva already waited, so closing takes nothing from her.
    expect(await loss("La cuota de febrero de 1 gimnasta se queda parada")).toContain("Vera Molina.");
    expect(screen.getAllByRole("link", { name: /^Preparar/ })).toHaveLength(1);
    expect(screen.getByText("Las cuotas de enero que ya están preparadas no cambian.")).toBeTruthy();
    // The month is the one of the last day, not today's.
    expect(screen.getByRole("link", { name: "Preparar las cuotas de enero" }).getAttribute("href")).toBe("/owner/monthly-invoices?organizationId=org&locationId=l&servicePeriod=2027-01");
    await user.dblClick(screen.getByRole("button", YES));
    expect(await screen.findByText(/^La clase Base 3 está cerrada\. Su último día es hoy\. Sus 4 gimnastas ya no salen en su lista\.$/)).toBeTruthy();
    const [post, ...more] = calls("POST", /close/);
    expect(more).toHaveLength(0);
    expect(post).toMatchObject({ url: "/api/v1/owner/classes/t-fri/close", body: { organizationId: "org", lastDay: "2027-01-13" } });
    expect(refresh).toHaveBeenCalled();
  });

  it("sends who does not see the money to who prepares it", async () => {
    answers = [[/close/, () => ({ ...CLOSING, gymnasts: CLOSING.gymnasts.map((girl) => ({ ...girl, invoices: undefined })) })]];
    await open();
    expect(await screen.findByText("Antes de cerrarla, avisa a quien prepara las cuotas del club.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Preparar/ })).toBeNull();
    expect(screen.queryByText(/[Ss]in cuota|parada|preparadas/)).toBeNull();
  });

  it("does not promise that a fee that already waited can just be prepared", async () => {
    const [alma, noa] = CLOSING.gymnasts;
    const both = [alma, { ...noa, invoices: invoices(["2027-01", "waits", "not_on_it"], ["2027-02", "goes_out", "goes_out"]) }];
    answers = [[/close/, () => ({ ...CLOSING, gymnasts: both })]];
    await open();
    expect(await loss("2 gimnastas se quedan sin cuota de enero")).toContain("Alma Vidal y Noa Campos. Todavía no está preparada. La de Noa Campos ya estaba parada: antes hay que revisarla.");
  });

  it("prepares the month of the last day, even when it is not this one", async () => {
    const [alma] = CLOSING.gymnasts;
    const late = { ...alma, invoices: invoices(["2026-12", "goes_out", "not_on_it"], ["2027-01", "issued", "issued"], ["2027-02", "goes_out", "not_on_it"]) };
    answers = [[/close/, () => ({ ...CLOSING, gymnasts: [late] })]];
    await open();
    expect(await loss("1 gimnasta se queda sin cuota de diciembre")).toContain("Alma Vidal");
    expect(screen.getByRole("link", { name: "Preparar las cuotas de diciembre" }).getAttribute("href")).toContain("servicePeriod=2026-12");
  });

  it("cannot be closed on a day the server refuses, and says why", async () => {
    answers = [[/lastDay=2027-01-13/, () => CLOSING], [/lastDay=2027-01-05/, () => Response.json({ detail: "Hay una lista pasada el 11 de enero." }, { status: 409 })]];
    await open();
    await screen.findByRole("button", YES);
    const day = screen.getByLabelText(/^Último día/);
    expect(day.getAttribute("max")).toBe("2027-01-13");
    fireEvent.change(day, { target: { value: "2027-01-05" } });
    expect((await screen.findByRole("alert")).textContent).toBe("Hay una lista pasada el 11 de enero.");
    expect(screen.queryByRole("button", YES)).toBeNull();
    await user.click(screen.getByRole("button", { name: "No, dejarla" }));
    expect(screen.getByRole("heading", { name: "Cambiar la clase" })).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks once for a date that is being typed", async () => {
    answers = [[/close/, () => CLOSING]];
    await open();
    await screen.findByRole("button", YES);
    const day = screen.getByLabelText(/^Último día/);
    for (const value of ["2027-01-01", "2027-01-10", "2027-01-11"]) fireEvent.change(day, { target: { value } });
    // What was seen was of another day.
    expect(screen.queryByRole("button", YES)).toBeNull();
    await screen.findByRole("button", YES);
    expect(calls("GET", /close/).map(({ url }) => url.slice(-10))).toEqual(["2027-01-13", "2027-01-11"]);
  });

  it("can look again when there was no signal", async () => {
    let down = true;
    answers = [[/close/, () => (down ? Response.json({}, { status: 503 }) : CLOSING)]];
    await open();
    const again = await screen.findByRole("button", { name: "Volver a intentarlo" });
    down = false;
    await user.click(again);
    expect(await screen.findByRole("button", YES)).toBeTruthy();
  });

  it("repeats the same request after a lost answer, and reads the week again if she leaves it there", async () => {
    answers = [[/^POST .*close/, () => Response.json({}, { status: 503 })], [/^GET .*close/, () => CLOSING]];
    await open();
    await user.click(await screen.findByRole("button", YES));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", YES));
    await waitFor(() => expect(calls("POST", /close/)).toHaveLength(2));
    expect(new Set(calls("POST", /close/).map(({ key }) => key)).size).toBe(1);
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "No, dejarla" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("does not let her confirm what was refused until it is read again", async () => {
    let hold: (() => void) | undefined;
    let reads = 0;
    answers = [
      [/^POST .*close/, () => Response.json({ detail: "La clase ha cambiado." }, { status: 409 })],
      [/^GET .*close/, () => (++reads === 1 ? CLOSING : new Promise((done) => (hold = () => done(CLOSING))))],
    ];
    await open();
    await user.click(await screen.findByRole("button", YES));
    expect(await screen.findByText("La clase ha cambiado.")).toBeTruthy();
    await waitFor(() => expect(hold).toBeTruthy());
    expect(screen.queryByRole("button", YES)).toBeNull();
    hold!();
    await user.click(await screen.findByRole("button", YES));
    await waitFor(() => expect(calls("POST", /close/)).toHaveLength(2));
    expect(new Set(calls("POST", /close/).map(({ key }) => key)).size).toBe(2);
  });

  it("is for every week and not for one day, and only where a class can be ended", async () => {
    await change();
    await user.click(screen.getByRole("button", { name: "Solo el 15" }));
    expect(screen.queryByRole("button", END)).toBeNull();
    cleanup();
    await change({ canEnd: false });
    expect(screen.queryByRole("button", END)).toBeNull();
  });
});
