// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { FamilyFees } from "@/components/club/family/FamilyFees";
import { FamilyHome } from "@/components/club/family/FamilyHome";
import { FamilyNotices } from "@/components/club/family/FamilyNotices";
import { absenceDays, asked, feeName, headline, nextDays, noticeTitle } from "@/components/club/family/words";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { FamilyHome as Home } from "@/modules/family-portal/application/family-home";
import type { FamilyAthleteOverview, FamilyFee, FamilyUpcomingSession } from "@/modules/family-portal/application/family-portal-reads";

/** Wednesday 23 December 2026, 16:30 in Madrid. */
const NOW = new Date("2026-12-23T15:30:00Z");
/** Amounts are written with a space that does not break. */
const text = (element: Element) => element.textContent!.replace(/\u00a0/g, " ");
const session = (startsAt: string, extra: Partial<FamilyUpcomingSession> = {}): FamilyUpcomingSession => ({
  sessionId: startsAt, className: "Clase de Base", locationName: "Pabellón Norte", timezone: "Europe/Madrid", startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 5_400_000).toISOString(), status: "scheduled", ...extra,
});
const klass = (status: "trial" | "active" | "paused" = "active") => ({
  enrollmentId: "e", classTemplateId: "c", className: "Clase de Base", locationName: "Pabellón Norte", timezone: "Europe/Madrid", status, startsOn: "2026-09-01", endsOn: null,
  weekdays: [{ isoWeekday: 1, startsAtLocal: "17:00:00", endsAtLocal: "18:30:00" }, { isoWeekday: 3, startsAtLocal: "17:00:00", endsAtLocal: "18:30:00" }],
});
const mark = (sessionStartsAt: string, status: "present" | "absent" | "excused" | "late" = "present", byFamily = false) => ({
  recordId: sessionStartsAt, sessionId: sessionStartsAt, byFamily, className: "Clase de Base", locationName: "Pabellón Norte", timezone: "Europe/Madrid", sessionStartsAt, status,
});
const overview = (extra: Partial<FamilyAthleteOverview> = {}): FamilyAthleteOverview => ({
  organizationId: "org", organizationName: "Club Marea",
  athlete: { athleteId: "lucia", displayName: "Lucía Vega", visibleSince: "2026-09-01" } as FamilyAthleteOverview["athlete"],
  classes: [klass()], upcomingSessions: [], attendance: [], ...extra,
});
const fee = (extra: Partial<FamilyFee> = {}): FamilyFee => ({
  invoiceId: "i", reference: "ZA-12", status: "issued", currency: "EUR", totalCents: 4500, paidCents: 0, refundedCents: 0, pendingCents: 4500,
  dueAt: "2026-12-05T10:00:00Z", periodStart: "2026-12-01", periodEnd: "2026-12-31", ...extra,
});
const home = (extra: Partial<Home> = {}): Home => ({
  kids: [{ athleteId: "lucia", name: "Lucía Vega", academyName: "Club Marea" }], overview: overview(), groupName: "Base 3",
  look: resolveLeotards([{ id: "g" }]).get("g")!, fees: { organizationId: "org", organizationName: "Club Marea", timezone: "Europe/Madrid", fees: [fee()] },
  avatar: null, feeOwners: {}, notices: [], skills: null, canTell: false, timezone: "Europe/Madrid", missing: [], ...extra,
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("what a family reads first", () => {
  const say = (extra: Partial<FamilyAthleteOverview>) => Object.values(headline(overview(extra), "Base 3", NOW)).join(" | ");
  const NOON = "2026-12-23T15:00:00Z"; // 16:00, still going on
  const LATER = "2026-12-23T16:00:00Z"; // 17:00
  const MORNING = "2026-12-23T09:00:00Z"; // 10:00, over
  const MONDAY = session("2026-12-28T16:00:00Z");
  it.each([
    ["her list says she is in the class", { upcomingSessions: [session(NOON)], attendance: [mark(NOON)] }, "Lucía está entrenando | Base 3, en Pabellón Norte, hasta las 17:30."],
    // A coach may close the list before the class ends.
    ["the class is already closed", { upcomingSessions: [session(NOON, { status: "completed" as const })], attendance: [mark(NOON, "late")] }, "Lucía está entrenando | Base 3, en Pabellón Norte, hasta las 17:30."],
    ["nobody has taken the list yet", { upcomingSessions: [session(NOON)] }, "Es la hora de clase de Lucía | Base 3, en Pabellón Norte, hasta las 17:30."],
    ["she is missing from the class going on", { upcomingSessions: [session(NOON), MONDAY], attendance: [mark(NOON, "absent")] }, "Hoy Lucía no ha ido a clase | El club le ha puesto falta. Vuelve el lunes a las 17:00."],
    ["her family gave notice", { upcomingSessions: [session(NOON), MONDAY], attendance: [mark(NOON, "excused")] }, "Hoy Lucía no ha ido a clase | El club ya lo sabía. Vuelve el lunes a las 17:00."],
    ["she trains later today", { upcomingSessions: [session(LATER)] }, "Lucía entrena hoy a las 17:00 | Base 3, en Pabellón Norte, hasta las 18:30."],
    ["notice for later today", { upcomingSessions: [session(LATER), MONDAY], attendance: [mark(LATER, "excused")] }, "Hoy Lucía no va a clase | El club ya lo sabía. Vuelve el lunes a las 17:00."],
    ["the family itself gave notice", { upcomingSessions: [session(LATER), session("2026-12-24T16:00:00Z"), MONDAY], attendance: [mark(LATER, "excused", true), mark("2026-12-24T16:00:00Z", "excused", true)] }, "Hoy Lucía no va a clase | El club ya lo sabe. Vuelve el lunes a las 17:00."],
    ["today is cancelled", { upcomingSessions: [session(LATER, { status: "cancelled" as const }), session("2026-12-24T16:00:00Z")] }, "Hoy Lucía no tiene clase | Se ha cancelado la de las 17:00. Vuelve mañana a las 17:00."],
    ["she came this morning", { upcomingSessions: [session(MORNING, { status: "completed" as const }), MONDAY], attendance: [mark(MORNING)] }, "Lucía ya ha entrenado hoy | Vuelve el lunes a las 17:00."],
    ["she missed it this morning", { upcomingSessions: [session(MORNING), MONDAY], attendance: [mark(MORNING, "absent")] }, "Hoy Lucía no ha ido a clase | El club le ha puesto falta. Vuelve el lunes a las 17:00."],
    ["the class is over and nobody took the list", { upcomingSessions: [session(MORNING), MONDAY] }, "La clase de Lucía ha terminado | Vuelve el lunes a las 17:00."],
    ["one of her days without a class", { upcomingSessions: [session("2027-01-04T16:00:00Z")] }, "Hoy Lucía no tiene clase | Suele entrenar los miércoles, pero hoy no hay ninguna en el horario. Vuelve el lunes 4 de enero a las 17:00."],
    ["a day that is not hers", { classes: [{ ...klass(), weekdays: [klass().weekdays[0]!] }], upcomingSessions: [MONDAY] }, "Hoy Lucía descansa | Vuelve el lunes a las 17:00."],
    ["a long break", { classes: [{ ...klass(), weekdays: [] }] }, "Hoy Lucía descansa | No tiene clase en las próximas dos semanas."],
    ["she is paused", { classes: [klass("paused")] }, "Lucía está en pausa | Ahora no tiene clases. Habla con el club cuando quiera volver."],
    ["no classes", { classes: [] }, "Lucía | Todavía no está en ninguna clase."],
  ])("%s", (_name, extra, said) => expect(say(extra)).toBe(said));

  it("goes by the clock of the club, not by the one of the server", () => {
    // 23:30 in Mexico City is already tomorrow in Madrid.
    const late = new Date("2026-12-24T05:30:00Z");
    const next = session("2026-12-24T23:00:00Z", { timezone: "America/Mexico_City" });
    expect(headline(overview({ upcomingSessions: [next], classes: [{ ...klass(), weekdays: [] }] }), null, late).detail).toBe("Vuelve mañana a las 17:00.");
    expect(nextDays([next], "America/Mexico_City", late).map(({ number, sessions }) => [number, sessions.length]).slice(0, 2)).toEqual([["23", 0], ["24", 1]]);
  });

  it("keeps a compound name whole", () => {
    const athlete = { ...overview().athlete, displayName: "María José Gil" };
    expect(headline(overview({ athlete, classes: [] }), null, NOW).title).toBe("María José");
  });

  it("calls a fee by its month", () => {
    expect(feeName(fee(), NOW)).toBe("Cuota de diciembre");
    expect(feeName(fee({ periodStart: "2025-12-01", periodEnd: "2025-12-31" }), NOW)).toBe("Cuota de diciembre de 2025");
    expect(feeName(fee({ periodStart: null, periodEnd: null }), NOW)).toBe("Cuota ZA-12");
    expect(feeName(fee({ label: "Cuota de noviembre de 2026, devuelta por el banco" }), NOW)).toContain("devuelta por el banco");
  });
});

describe("the home of the family", () => {
  it("shows the week with what was cancelled, the attendance and what is left to pay", () => {
    render(<FamilyHome now={NOW} home={home({ overview: overview({
      upcomingSessions: [session("2026-12-23T16:00:00Z"), session("2026-12-28T16:00:00Z", { status: "cancelled" })],
      // The last one is a notice for a class still to come: it is not attendance.
      attendance: [mark("2026-12-25T16:00:00Z", "excused"), mark("2026-12-21T16:00:00Z"), mark("2026-12-16T16:00:00Z", "absent"), mark("2026-12-14T16:00:00Z", "late")],
    }) })} />);
    const days = within(screen.getByRole("region", { name: "Sus próximos días" }));
    expect(days.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Hoy2317:00", "jue24", "vie25", "sáb26", "dom27", "lun2817:00 cancelada", "mar29", "El lunes 28 de diciembre no hay clase de las 17:00",
    ]);
    expect(days.getByText("Su horario de siempre: lunes y miércoles a las 17:00.")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Asistencia" }).textContent).toContain("Ha venido a 2 de 3, una vez tarde");
    expect(text(screen.getByRole("region", { name: "Cuotas" }))).toContain("45 €Cuota de diciembre, venció el 5 de diciembre");
  });

  it("switches between sisters and never offers fees to who does not pay", () => {
    render(<FamilyHome now={NOW} home={home({ fees: null, kids: [{ athleteId: "lucia", name: "Lucía Vega", academyName: "Club Marea" }, { athleteId: "triana", name: "Triana Vega", academyName: "Club Marea" }] })} />);
    const kids = within(screen.getByRole("navigation", { name: "Tus gimnastas" })).getAllByRole("link");
    expect(kids.map((kid) => [kid.textContent, kid.getAttribute("href"), kid.getAttribute("aria-current")])).toEqual([
      ["Lucía", "/familia/gimnastas/lucia", "page"], ["Triana", "/familia/gimnastas/triana", null],
    ]);
    expect(screen.queryByText(/Cuota/)).toBeNull();
  });

  it("celebrates a level for two weeks and says what she already masters", () => {
    const level = (id: string, name: string, extra: object) => ({ id, position: 1, name, description: null, elements: [], completion: {}, passed: null, current: false, ...extra });
    const element = (name: string, status: string) => ({ id: name, name, apparatus: null, description: null, required: true, state: { status } });
    const pass = (passedOn: string) => ({ id: "pass", levelId: "one", levelName: "Iniciación", levelPosition: 1, passedOn, passedByName: null });
    const skills = (passedOn: string) => ({ athleteName: "Lucía", academyName: "Club Marea", templates: [{
      template: { id: "t", name: "Rítmica", discipline: "rhythmic", description: null, archived: false }, currentLevelId: "two", finished: false, readyToPass: false, overallPercent: 20, apparatus: [],
      levels: [level("one", "Iniciación", { passed: pass(passedOn) }), level("two", "Base 1", { current: true, elements: [element("Rueda", "achieved"), element("Pino", "in_progress"), element("Puente", "not_started")] })],
    }] }) as unknown as Home["skills"];
    const view = render(<FamilyHome now={NOW} home={home({ skills: skills("2026-12-20") })} />);
    expect(screen.getByRole("link", { name: "Ver su diploma" }).getAttribute("href")).toBe("/familia/gimnastas/lucia/diplomas/pass");
    const levels = screen.getByRole("region", { name: "Niveles" });
    expect(levels.textContent).toContain("Trabaja en Base 1. Ya domina 1 de 3.");
    expect(levels.textContent).toContain("Rueda: conseguidoPino: en progresoPuente: no iniciado");
    view.rerender(<FamilyHome now={NOW} home={home({ skills: skills("2026-11-20") })} />);
    expect(screen.queryByRole("region", { name: "Nivel superado" })).toBeNull();
    expect(screen.getByRole("link", { name: "Diploma de Iniciación" })).toBeTruthy();
  });

  it("names what could not be read instead of saying that there is none", () => {
    render(<FamilyHome now={NOW} home={home({ fees: null, missing: ["fees", "notices"] })} />);
    expect(screen.getByRole("alert").textContent).toContain("las cuotas y los avisos");
  });
});

describe("what comes first on a phone", () => {
  const order = () => screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"));
  const notice = (readAt: string | null) => ({ id: "n", kind: "manual" as const, title: "Puertas abiertas", body: "El jueves.", createdAt: "2026-12-22T10:00:00Z", readAt });
  const paid = { ...home().fees!, fees: [fee({ status: "paid", pendingCents: 0, paidCents: 4500 })] };
  it("puts what asks for something before what can wait", () => {
    const view = render(<FamilyHome now={NOW} home={home({ notices: [notice(null)] })} />);
    expect(order()).toEqual(["Sus próximos días", "Cuotas", "Avisos del club", "Asistencia"]);
    expect(screen.getByRole("region", { name: "Avisos del club" }).textContent).toContain("Puertas abiertasEl jueves.Nuevo. Ayer");
    view.rerender(<FamilyHome now={NOW} home={home({ fees: paid, notices: [notice("2026-12-22T12:00:00Z")] })} />);
    expect(order()).toEqual(["Sus próximos días", "Asistencia", "Cuotas", "Avisos del club"]);
  });

  it("lists the oldest fees and says whose they are", () => {
    const fees = [5, 4, 3, 2, 1].map((month) => fee({ invoiceId: `m${month}`, periodStart: `2027-0${month}-01`, periodEnd: `2027-0${month}-28`, dueAt: `2027-0${month}-05T10:00:00Z` }));
    render(<FamilyHome now={NOW} home={home({ fees: { ...home().fees!, fees }, feeOwners: { m1: ["Lucía Vega"], m2: ["Lucía Vega", "María José Vega"] } })} />);
    const items = within(screen.getByRole("region", { name: "Cuotas" })).getAllByRole("listitem").map(text);
    expect(items).toHaveLength(4);
    expect(items[0]).toBe("Cuota de enero de 2027 de Lucía, hasta el 5 de enero de 2027");
    expect(items[1]).toContain("de Lucía y María José, hasta");
  });
});

describe("the fees of the family", () => {
  const props = { owners: { dec: ["Lucía Vega"] }, automaticPayments: {}, automaticCollection: {}, automaticCollectionModes: { open: false, automaticFamilies: {} }, sepaCollectsAutomatically: false, receiptLinks: {}, now: NOW };
  const academy = (fees: FamilyFee[], organizationId = "org") => ({ organizationId, organizationName: `Club ${organizationId}`, timezone: "Europe/Madrid", fees });

  it("starts with what is left, the oldest first, and folds what is paid", () => {
    render(<FamilyFees {...props} academies={[academy([
      fee({ invoiceId: "jan", periodStart: "2027-01-01", periodEnd: "2027-01-31", dueAt: "2027-01-05T10:00:00Z" }),
      fee({ invoiceId: "dec", paidCents: 2000, pendingCents: 2500, status: "partially_paid" }),
      fee({ invoiceId: "nov", periodStart: "2026-11-01", periodEnd: "2026-11-30", status: "paid", paidCents: 4500, pendingCents: 0 }),
    ])]} />);
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe("Quedan 70 € por pagar");
    const items = screen.getAllByRole("listitem").map(text);
    expect(items[0]).toBe("Cuota de diciembre de LucíaVenció el 5 de diciembre. Ya hay pagados 20 € de 45 €25 €");
    expect(items[1]).toBe("Cuota de enero de 2027Hasta el 5 de enero de 202745 €");
    expect(screen.getByText("Las que ya están pagadas (1)").closest("details")!.open).toBe(false);
  });

  it("tells apart all paid, none yet and somebody who does not pay", () => {
    const view = render(<FamilyFees {...props} academies={[academy([fee({ status: "paid", pendingCents: 0, paidCents: 4500 })])]} />);
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe("Está todo pagado");
    view.rerender(<FamilyFees {...props} academies={[academy([])]} />);
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe("Todavía no hay cuotas");
    view.rerender(<FamilyFees {...props} academies={[]} />);
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe("Las cuotas");
    expect(screen.getByText(/Solo las ve quien las paga/)).toBeTruthy();
  });

  it("never adds euros and pesos", () => {
    render(<FamilyFees {...props} academies={[academy([fee()], "a"), academy([fee({ invoiceId: "mx", currency: "MXN", pendingCents: 90_000, totalCents: 90_000 })], "b")]} />);
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe("Quedan 45 € y $900 por pagar");
  });
});

describe("the notices of the family", () => {
  const user = userEvent.setup();
  let asked: Array<{ url: string; method: string; body: object }>;
  let reply: () => Response;
  beforeEach(() => {
    asked = [];
    reply = () => Response.json({ ok: true, data: {} });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      asked.push({ url, method: init.method!, body: JSON.parse(String(init.body)) });
      return reply();
    }));
  });
  const notices = [{ id: "n1", title: "Puertas abiertas", body: "El jueves.", when: "Ayer, 10:00", readAt: null }, { id: "n2", title: "Antes", body: "Ya leído.", when: "lunes 14 de diciembre, 9:00", readAt: "2026-12-14T10:00:00Z" }];
  const academy = { organizationId: "org", organizationName: "Club Marea", preferences: { emailSessionChanges: true, emailManualNotices: false }, notices };

  it("marks as read only what was new, once", async () => {
    const view = render(<FamilyNotices academies={[academy]} />);
    view.rerender(<FamilyNotices academies={[{ ...academy }]} />);
    await waitFor(() => expect(asked).toEqual([{ url: "/api/v1/family/notices/read", method: "POST", body: { noticeIds: ["n1"] } }]));
    expect(screen.getAllByRole("listitem")[0]!.textContent).toContain("Nuevo. Ayer");
  });

  it("saves the emails she wants when she says so, and keeps her choice if it fails", async () => {
    render(<FamilyNotices academies={[{ ...academy, notices: [] }]} />);
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
    await user.click(screen.getByLabelText("Cuando el club escribe un aviso"));
    expect(asked).toEqual([]);
    reply = () => Response.json({ message: "Ahora no" }, { status: 503 });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Ahora no");
    expect((screen.getByLabelText("Cuando el club escribe un aviso") as HTMLInputElement).checked).toBe(true);
    reply = () => Response.json({ ok: true, data: {} });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect((await screen.findByText("Guardado.")).getAttribute("role")).toBe("status");
    expect(asked.at(-1)).toEqual({ url: "/api/v1/family/notification-preferences", method: "PUT", body: { organizationId: "org", emailSessionChanges: true, emailManualNotices: true } });
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
  });
});

describe("what the club asks", () => {
  const user = userEvent.setup();
  const kid = (athleteId: string, name: string, answer: "yes" | "no" | null = null) => ({ athleteId, name, answer });
  const asks = (kids = [kid("lucia", "Lucía")], open = true) => ({ closesAt: "2026-12-28T22:59:00Z", timezone: "Europe/Madrid", open, kids });
  const notice = (extra: object = {}) => ({
    id: "n1", kind: "manual" as const, title: "Torneo de Reyes", body: "¿Viene?", createdAt: "2026-12-23T09:00:00Z", readAt: null, question: asks(), ...extra,
  });
  const sent = () => (vi.mocked(fetch).mock.calls as unknown as Array<[string, RequestInit]>).map(([url, init]) => [url, JSON.parse(String(init.body))]);
  const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  const option = (group: string, name: string) => within(screen.getByRole("group", { name: group })).getByRole("button", { name });

  it("is on top of the page, once, and each sister has her own answer", async () => {
    reply(200, { ok: true, data: {} });
    render(<FamilyHome home={home({ notices: [notice({ question: asks([kid("lucia", "Lucía"), kid("mj", "María José", "no")]) })] })} now={NOW} />);
    const pinned = screen.getByRole("region", { name: "El club te pregunta" });
    expect(screen.getAllByText("Torneo de Reyes")).toHaveLength(1);
    expect(pinned.textContent).toContain("Contesta antes de que acabe el lunes 28 de diciembre.");
    expect(option("Torneo de Reyes: María José", "No").getAttribute("aria-pressed")).toBe("true");
    await user.click(option("Torneo de Reyes: Lucía", "Sí"));
    expect(sent()).toEqual([["/api/v1/family/notices/answer", { noticeId: "n1", athleteId: "lucia", answer: "yes" }]]);
    expect(option("Torneo de Reyes: Lucía", "Sí").getAttribute("aria-pressed")).toBe("true");
    expect(within(pinned).getByRole("status").textContent).toBe("Contestado: Lucía, sí. El club ya lo ve.");
    expect(pinned.textContent).toContain("Puedes cambiarlo hasta el lunes 28 de diciembre.");
    await user.click(option("Torneo de Reyes: Lucía", "Sí"));
    expect(sent()).toHaveLength(1);
  });

  it("two sisters in a row: the second tap is not lost while the first one travels", async () => {
    const answers: Array<() => void> = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => answers.push(() => resolve(Response.json({ ok: true, data: {} }))))));
    render(<FamilyHome home={home({ notices: [notice({ question: asks([kid("lucia", "Lucía"), kid("vera", "Vera")]) })] })} now={NOW} />);
    await user.click(option("Torneo de Reyes: Lucía", "Sí"));
    await user.click(option("Torneo de Reyes: Lucía", "No"));
    await user.click(option("Torneo de Reyes: Vera", "No"));
    expect(sent().map(([, body]) => [body.athleteId, body.answer])).toEqual([["lucia", "yes"], ["vera", "no"]]);
    expect(option("Torneo de Reyes: Vera", "No").getAttribute("aria-pressed")).toBe("true");
    screen.getByText("Enviando…");
    answers.forEach((arrive) => arrive());
    await screen.findByText(/^Contestado: (Lucía|Vera)/);
  });

  it("keeps the last answer when the new one is refused", async () => {
    reply(409, { message: "Ya no se puede contestar desde aquí. Díselo a tu club." });
    render(<FamilyHome home={home({ notices: [notice({ question: asks([kid("lucia", "Lucía"), kid("vera", "Vera", "no")]) })] })} now={NOW} />);
    await user.click(option("Torneo de Reyes: Vera", "Sí"));
    expect((await screen.findByRole("alert")).textContent).toBe("No se ha guardado lo de Vera. Ya no se puede contestar desde aquí. Díselo a tu club.");
    expect(option("Torneo de Reyes: Vera", "No").getAttribute("aria-pressed")).toBe("true");
  });

  it("goes down with the other notices once it is answered or closed", () => {
    render(<FamilyHome home={home({ notices: [notice({ question: asks([kid("lucia", "Lucía", "yes")]) }), notice({ id: "n2", title: "Rifa", question: asks(undefined, false) })] })} now={NOW} />);
    expect(screen.queryByRole("region", { name: "El club te pregunta" })).toBeNull();
    // What was said stays in sight.
    expect(screen.getByText("Torneo de Reyes").closest("li")!.textContent).toContain("Contestado: Lucía, sí.");
    expect(screen.getByText("Rifa").closest("li")!.textContent).toContain("Se cerró sin respuesta.");
  });

  it("in the notices, a closed one says what was answered and cannot be changed", () => {
    reply(200, { ok: true, data: {} });
    const closed = { ...asks([kid("lucia", "Lucía", "yes"), kid("vera", "Vera")], false), until: "lunes 21 de diciembre" };
    render(<FamilyNotices academies={[{ organizationId: "org", organizationName: "Club Marea", preferences: { emailSessionChanges: true, emailManualNotices: true }, notices: [{ id: "n1", title: "Torneo", body: "¿Viene?", when: "Ayer, 10:00", readAt: "x", question: closed }] }]} />);
    expect(screen.getByRole("listitem").textContent).toContain("Se cerró el lunes 21 de diciembre. Lucía, sí. Vera, sin contestar.");
    expect(screen.queryByRole("button", { name: "Sí" })).toBeNull();
  });

  it("reads its last day with the calendar of the site that asks", () => {
    // 23:59 of the 28th in the Canary Islands is already the 29th in Madrid.
    const closes = { closesAt: "2026-12-28T23:59:00Z", open: true, kids: [] };
    expect(asked({ ...closes, timezone: "Atlantic/Canary" })!.until).toBe("lunes 28 de diciembre");
    expect(asked({ ...closes, timezone: "Europe/Madrid" })!.until).toBe("martes 29 de diciembre");
    expect(asked(null)).toBeNull();
  });

  it("a level passed starts with her name", () => {
    expect(noticeTitle({ kind: "level_passed", title: "Nivel superado: Base 3", names: ["María José"] })).toBe("María José, nivel superado: Base 3");
    expect(noticeTitle({ kind: "manual", title: "Puertas abiertas", names: ["Lucía"] })).toBe("Puertas abiertas");
  });
});

describe("Hoy no va", () => {
  const TODAY = "2026-12-23T16:00:00Z";
  const TOMORROW = "2026-12-24T16:00:00Z";
  const MONDAY = "2026-12-28T16:00:00Z";
  const sent = () => (vi.mocked(fetch).mock.calls as unknown as Array<[string, RequestInit]>).map(([url, init]) => [url, JSON.parse(String(init.body))]);
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  beforeEach(() => router.refresh.mockClear());

  it("offers the classes still to come, and only what the family can change", () => {
    const days = absenceDays(
      overview({
        upcomingSessions: [session("2026-12-23T09:00:00Z"), session("2026-12-23T15:00:00Z"), session(TODAY), session(TOMORROW, { status: "cancelled" }), session(MONDAY), session("2026-12-30T16:00:00Z"), session("2026-12-30T18:00:00Z")],
        attendance: [mark(MONDAY, "excused"), mark("2026-12-30T16:00:00Z", "excused", true)],
      }),
      NOW
    );
    expect(days.map(({ day, told, byClub }) => [day, told, byClub])).toEqual([
      ["hoy", false, false],
      ["el lunes", true, true],
      ["el miércoles 30 de diciembre a las 17:00", true, false],
      ["el miércoles 30 de diciembre a las 19:00", false, false],
    ]);
    // Already on the list as here or as missing: nothing to give notice of.
    expect(absenceDays(overview({ upcomingSessions: [session(TODAY)], attendance: [mark(TODAY, "present")] }), NOW)).toEqual([]);
  });

  it("is one tap, asks for no reason and reads the page again", async () => {
    answer(200, { ok: true, data: { absent: true } });
    render(<FamilyHome now={NOW} home={home({ canTell: true, overview: overview({ upcomingSessions: [session(TODAY), session(MONDAY)] }) })} />);
    await userEvent.click(screen.getByRole("button", { name: "Hoy no va" }));
    expect(sent()).toEqual([["/api/v1/family/absences", { sessionId: TODAY, athleteId: "lucia", absent: true }]]);
    expect((await screen.findByText("Avisado: Lucía no va hoy a las 17:00.")).getAttribute("role")).toBe("status");
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("can be taken back, also for another day", async () => {
    answer(200, { ok: true, data: { absent: false } });
    render(
      <FamilyHome
        now={NOW}
        home={home({ canTell: true, overview: overview({ upcomingSessions: [session(TODAY), session(MONDAY)], attendance: [mark(TODAY, "excused", true), mark(MONDAY, "excused", true)] }) })}
      />
    );
    expect(screen.getByText("El club sabe que hoy a las 17:00 no va.")).toBeTruthy();
    await userEvent.click(screen.getByText("Avisar de otro día"));
    await userEvent.click(screen.getByRole("button", { name: "Al final sí va el lunes a las 17:00" }));
    expect(sent()).toEqual([["/api/v1/family/absences", { sessionId: MONDAY, athleteId: "lucia", absent: false }]]);
  });

  it("says why it could not be, and what the club wrote is not hers to change", async () => {
    answer(409, { ok: false, message: "Su entrenadora ya la ha apuntado en la lista. Si hay un error, díselo al club." });
    render(<FamilyHome now={NOW} home={home({ canTell: true, overview: overview({ upcomingSessions: [session(TODAY), session(MONDAY)], attendance: [mark(MONDAY, "excused")] }) })} />);
    await userEvent.click(screen.getByRole("button", { name: "Hoy no va" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Su entrenadora ya la ha apuntado");
    expect(screen.queryByRole("button", { name: /Al final sí va el lunes/ })).toBeNull();
  });

  it("is not there while it is off", () => {
    render(<FamilyHome now={NOW} home={home({ overview: overview({ upcomingSessions: [session(TODAY)] }) })} />);
    expect(screen.queryByRole("button", { name: /no va/ })).toBeNull();
  });
});
