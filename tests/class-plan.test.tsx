// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
const policy = vi.hoisted(() => ({ current: { status: "ready", readOnly: false } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/owner-dashboard/owner-plan-usage-store", () => ({ useOwnerPlanPolicy: () => policy.current }));

import { ClassPlan, type ClassPlanProps } from "@/components/club/plan/ClassPlan";
import { ClassDetails } from "@/components/club/schedule/ClassDetails";
import { resolveLeotards } from "@/lib/club-ui/design";
import type { SessionPlanPageView, SessionPlanView } from "@/modules/session-plans/domain/session-plan";

/** The plan of a class of the club (ADR-0036 §6): a coach may start it from one of hers, and it is a copy. */
const look = resolveLeotards([{ id: "g" }]).get("g")!;
const HERE = "/owner/attendance/plan?organizationId=org&locationId=site&sessionId=s1";

const block = (id: string, change: Partial<SessionPlanView["blocks"][number]> = {}) => ({
  id, position: 1, kind: "technique" as const, discipline: "gaf" as const, apparatus: "beam" as const, content: `Parte ${id}`,
  durationMinutes: 20, done: false, doneAt: null, catalogLink: null, ...change,
});
const saved: SessionPlanView = {
  id: "p1", revision: 3, focus: "Salidas", note: null, fromTemplateRevision: null, updatedAt: "2026-12-25T09:00:00Z",
  blocks: [block("b1"), block("b2", { done: true, catalogLink: { id: "e1", name: "Rondada", status: "current", replacementId: null } })],
  objectives: [{ objectiveId: "o1", athleteId: "a1", athleteName: "Lúa Pérez", title: "Rueda", status: "in_progress" }],
};
const page = (change: Partial<SessionPlanPageView> = {}): SessionPlanPageView => ({
  session: { id: "s1", classTemplateId: "c1", startsAt: "2026-12-25T09:00:00Z", started: true, cancelled: false, canMarkBlocks: true },
  plan: null, template: { exists: false, revision: null }, canManageTemplate: false, objectiveOptions: [], libraryAvailable: false, ...change,
});
const mine = Array.from({ length: 8 }, (_, at) => ({
  id: `m${at}`, title: `Plan ${at}`, focus: null, apparatus: ["hoop"], blocks: 2, minutes: 40, updatedAt: "2026-12-24T00:00:00Z",
}));
const copied = {
  title: "Martes de aro", focus: "Martes de aro", note: null, keptNote: true,
  blocks: [{ kind: "technique" as const, discipline: "gr" as const, apparatus: "hoop" as const, content: "Rodar", durationMinutes: 30, catalogLink: null }],
};
const props = (view: SessionPlanPageView, change: Partial<ClassPlanProps> = {}): ClassPlanProps => ({
  organizationId: "org", locationId: "site", name: "Base 3", look, when: "Hoy, 17:00 a 18:30", view, disciplines: ["gr"], library: [],
  animations: false, mine: [], copied: null, here: HERE, back: "/owner?x", ...change,
});
const show = (...input: Parameters<typeof props>) => render(<ClassPlan {...props(...input)} />);

let sent: { url: string; body: Record<string, unknown> & { blocks: Record<string, unknown>[] } }[] = [];
let answer: (url: string) => Response | Promise<Response>;
const ok = () => new Response(JSON.stringify({ data: { id: "x", revision: 4, replayed: false } }), { status: 201 });
const no = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status });

beforeEach(() => {
  sent = [];
  answer = ok;
  policy.current = { status: "ready", readOnly: false };
  router.refresh.mockClear();
  router.replace.mockClear();
  window.scrollTo = vi.fn() as never;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body ?? "{}")) });
    return answer(url);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("a class without a plan", () => {
  it("offers her plans, a few first, each one by its own address", () => {
    show(page(), { mine });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("¿Qué toca en Base 3?");
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
    expect(screen.getByRole("link", { name: /Plan 0/ }).getAttribute("href")).toBe(`${HERE}&mio=m0`);
    fireEvent.click(screen.getByRole("button", { name: "Ver los 8" }));
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(8);
  });

  it("says nothing about plans of her own to who has none", () => {
    show(page());
    expect(screen.queryByText("Uno de tus planes")).toBeNull();
    expect(screen.queryByRole("button", { name: "El de siempre en esta clase" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Escribirlo de cero" }));
    expect(screen.getByText("4 partes, 90 minutos")).toBeTruthy();
  });

  it("copies the usual one of the class, with the same key if it has to repeat", async () => {
    answer = () => no(500, "x");
    show(page({ template: { exists: true, revision: 2 } }));
    const usual = () => fireEvent.click(screen.getByRole("button", { name: "El de siempre en esta clase" }));
    usual();
    await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(""));
    answer = ok;
    usual();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent[1]!.body).toEqual({ organizationId: "org", locationId: "site", clientRequestId: sent[0]!.body.clientRequestId, expectedRevision: null, source: "template" });
  });

  it("has nothing to press in a cancelled class or in a club over its limits", () => {
    show(page({ session: { ...page().session, cancelled: true, canMarkBlocks: false } }), { mine, copied });
    expect(screen.getByText("Esta clase está cancelada.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Uno de tus planes")).toBeNull();
    cleanup();
    policy.current = { status: "ready", readOnly: true };
    show(page({ template: { exists: true, revision: 1 } }), { mine });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Base 3 no tiene plan");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("a copy of one of hers", () => {
  it("is not saved until she says so, and tells her what stays in hers", async () => {
    show(page(), { copied });
    expect(screen.getByText(/Es una copia de «Martes de aro».*Tus notas se quedan en el tuyo/).textContent).toMatch(/^Todavía no está guardado/);
    expect(screen.getByText("Lo lee el equipo del club. Las familias no lo ven.")).toBeTruthy();
    expect((screen.getByLabelText("Notas para el equipo") as HTMLTextAreaElement).value).toBe("");
    expect(sent).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(HERE));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("/api/v1/owner/sessions/s1/plan");
    // An ordinary plan of the class: nothing in it says whose it was.
    expect(sent[0]!.body).toEqual({
      organizationId: "org", locationId: "site", clientRequestId: expect.any(String), expectedRevision: null, source: "manual",
      focus: "Martes de aro", note: "", objectiveIds: [],
      blocks: [{ kind: "technique", discipline: "gr", apparatus: "hoop", content: "Rodar", durationMinutes: 30 }],
    });
  });

  it("goes back to choose, and never covers a plan that the class already has", () => {
    show(page(), { copied });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(router.replace).toHaveBeenCalledWith(HERE);
    cleanup();
    show(page({ plan: saved }), { copied });
    expect(screen.queryByText(/Es una copia/)).toBeNull();
    expect(screen.getByText("Salidas")).toBeTruthy();
  });

  it("does not carry the goals of a plan she gave up", async () => {
    show(page({ objectiveOptions: saved.objectives }));
    const start = () => fireEvent.click(screen.getByRole("button", { name: "Escribirlo de cero" }));
    start();
    fireEvent.click(screen.getByRole("button", { name: /Lúa Pérez: Rueda/, hidden: true }));
    expect(screen.getByText("1 para esta clase")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    start();
    expect(screen.queryByText("1 para esta clase")).toBeNull();
  });
});

describe("the plan of a class", () => {
  it("marks a part at once, one tap after the other, and takes it back if it was not saved", async () => {
    let free = () => {};
    const wait = new Promise<void>((done) => { free = done; });
    answer = async () => { await wait; return ok(); };
    show(page({ plan: saved }));
    expect(screen.getByText(/Hechas 1 de 2/)).toBeTruthy();
    const first = screen.getByRole("button", { name: /Hecho: Técnica, barra de equilibrio, Parte b1/ });
    fireEvent.click(first);
    expect(screen.getByText(/Todo hecho/)).toBeTruthy();
    fireEvent.click(first);
    await waitFor(() => expect(sent).toHaveLength(1));
    free();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map(({ body }) => body.done)).toEqual([true, false]);
    expect(sent[0]!.url).toBe("/api/v1/owner/sessions/s1/plan/blocks/b1");

    answer = () => no(409, "Podrás marcarlo cuando empiece la clase.");
    fireEvent.click(first);
    await waitFor(() => expect(screen.getByText(/^No se ha podido marcar «Técnica». Podrás marcarlo cuando empiece/)).toBeTruthy());
    expect(first.getAttribute("aria-pressed")).toBe("false");
  });

  it("never says that a part is done if the server did not say it", async () => {
    const { rerender } = show(page({ plan: saved }));
    const first = () => screen.getByRole("button", { name: /Hecho: .*Parte b1/ });
    const done = () => first().getAttribute("aria-pressed");
    // Without signal: done, and not done. Neither got there.
    answer = () => Promise.reject(new TypeError("offline"));
    fireEvent.click(first());
    fireEvent.click(first());
    await waitFor(() => expect(screen.getByText(/^No se ha podido marcar/)).toBeTruthy());
    expect(done()).toBe("false");
    // Without signal the page is not read again: that would take her to the page without connection.
    expect(router.refresh).not.toHaveBeenCalled();
    // The first of three is lost: what stays is what the last one saved.
    let calls = 0;
    answer = () => { calls += 1; return calls === 1 ? Promise.reject(new TypeError("offline")) : ok(); };
    for (let tap = 0; tap < 3; tap += 1) fireEvent.click(first());
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(sent.slice(-3).map(({ body }) => body.done)).toEqual([true, false, true]);
    expect(done()).toBe("true");
    // Saved, and then one that fails: back to the saved one, not to the opposite of the tap.
    answer = () => Promise.reject(new TypeError("offline"));
    fireEvent.click(first());
    expect(done()).toBe("false");
    await waitFor(() => expect(done()).toBe("true"));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    // With signal again, it is.
    fireEvent(window, new Event("online"));
    expect(router.refresh).toHaveBeenCalledTimes(2);
    // The page has been read again: it is the one that knows.
    rerender(<ClassPlan {...props(page({ plan: { ...saved, blocks: [block("b1"), block("b2")] } }))} />);
    expect(done()).toBe("false");
  });

  it("can be marked as soon as the class begins, also with the page open from before", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-25T08:59:00Z") });
    try {
      show(page({ plan: saved, session: { ...page().session, started: false, canMarkBlocks: false } }));
      expect(screen.queryByRole("button", { name: /^Hecho/ })).toBeNull();
      act(() => { vi.advanceTimersByTime(61_000); });
      expect(screen.getAllByRole("button", { name: /^Hecho/ })).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not close the form nor cover the change when somebody else saves meanwhile", async () => {
    const { rerender } = show(page({ plan: saved }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    fireEvent.change(screen.getByLabelText("Qué buscas hoy"), { target: { value: "Lo mío" } });
    rerender(<ClassPlan {...props(page({ plan: { ...saved, revision: 4, focus: "Lo suyo" } }))} />);
    expect((screen.getByLabelText("Qué buscas hoy") as HTMLInputElement).value).toBe("Lo mío");
    answer = () => no(409, "Alguien ha cambiado el plan de esta clase mientras lo escribías.");
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Alguien ha cambiado/));
    expect(sent[0]!.body.expectedRevision).toBe(3);
  });

  it("closes the form also if the page had the new plan before the answer came", async () => {
    let free = () => {};
    const wait = new Promise<void>((done) => { free = done; });
    answer = async () => { await wait; return ok(); };
    const { rerender } = show(page({ plan: saved }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    rerender(<ClassPlan {...props(page({ plan: { ...saved, revision: 4 } }))} />);
    expect(screen.getByRole("button", { name: "Guardando…" })).toBeTruthy();
    free();
    expect(await screen.findByText("Plan guardado.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cambiarlo" })).toBeTruthy();
  });

  it("asks before a link takes her away from what is not saved", () => {
    show(page({ plan: saved }));
    const outside = (href: string) => {
      const link = document.body.appendChild(Object.assign(document.createElement("a"), { href }));
      link.addEventListener("click", (event) => event.preventDefault());
      return link;
    };
    const link = outside("/owner");
    const mail = outside("mailto:hola@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    const dialog = () => screen.queryByRole("heading", { name: "¿Salir sin guardar el plan?" });
    fireEvent.click(link);
    expect(dialog()).toBeNull();
    fireEvent.change(screen.getByLabelText("Notas para el equipo"), { target: { value: "x" } });
    fireEvent.click(mail);
    expect(dialog()).toBeNull();
    fireEvent.click(link);
    expect(dialog()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Seguir con el plan" }));
    expect(dialog()).toBeNull();
    expect((screen.getByLabelText("Notas para el equipo") as HTMLTextAreaElement).value).toBe("x");
    link.remove();
    mail.remove();
  });

  it("before the class it is only read, and what was done is written", () => {
    show(page({ plan: saved, session: { ...page().session, canMarkBlocks: false } }));
    expect(screen.queryByRole("button", { name: /Hecho/ })).toBeNull();
    expect(screen.getByText("Hecho")).toBeTruthy();
    expect(screen.getByText("Lúa Pérez")).toBeTruthy();
  });

  it("is changed in its place: each part keeps its mark and each gymnast her goal", async () => {
    const options = [...saved.objectives, { ...saved.objectives[0]!, objectiveId: "o2", title: "Puente" }];
    const { rerender } = show(page({ plan: saved, objectiveOptions: options, libraryAvailable: true }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    // Artistic is not what this club said it trains, but the plan already has it.
    fireEvent.click(screen.getByRole("button", { name: /minutos.*Parte b1/ }));
    expect(screen.getByRole("group", { name: "Aparato, artística femenina" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Aparato, artística masculina" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bajar la parte 1" }));
    fireEvent.click(screen.getByRole("button", { name: /Lúa Pérez: Puente/, hidden: true }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent[0]!.body).toMatchObject({ expectedRevision: 3, source: "manual", focus: "Salidas", objectiveIds: ["o1", "o2"] });
    expect(sent[0]!.body.blocks).toMatchObject([{ id: "b2", catalogElementId: "e1" }, { id: "b1", catalogElementId: null }]);
    // Until the page has it, she still sees that it is being saved.
    expect(screen.getByRole("button", { name: "Guardando…" })).toBeTruthy();
    rerender(<ClassPlan {...props(page({ plan: { ...saved, revision: 4, focus: "Otra cosa" } }))} />);
    expect(screen.getByText("Otra cosa")).toBeTruthy();
    expect(screen.getByText("Plan guardado.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })));
  });

  it("without the library a link stays with its apparatus, and is not named", async () => {
    show(page({ plan: saved }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    fireEvent.click(screen.getByRole("button", { name: /minutos.*Parte b2/ }));
    expect(screen.getByText("De la biblioteca: Rondada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quitarlo" })).toBeNull();
    expect(screen.queryByRole("group", { name: /^Aparato/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    for (const one of sent[0]!.body.blocks) expect(one).not.toHaveProperty("catalogElementId");
  });

  it("looks for an element in the library of the club, from her site", async () => {
    const element = { id: "e9", elementKey: "x", apparatus: "beam", group: "1", valueLetter: "A", valuePoints: null, figReference: null, name: "Un elemento de prueba", shortName: "Elemento" };
    answer = (url) => new Response(JSON.stringify({ data: url.includes("library?") ? { edition: null, elements: [element], truncated: false }
      : { ...element, discipline: "artistic_female", description: null, localVocabulary: null, edition: { code: "x" }, attribution: "Fuente" } }));
    show(page({ plan: saved, libraryAvailable: true }), { library: ["artistic_female"] });
    fireEvent.click(screen.getByRole("button", { name: "Cambiarlo" }));
    fireEvent.click(screen.getByRole("button", { name: /minutos.*Parte b1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir de la biblioteca" }));
    fireEvent.click(await within(screen.getByRole("dialog", { name: "Elegir de la biblioteca" })).findByRole("button", { name: /Elemento/ }));
    await screen.findByText("Fuente");
    expect(sent.map(({ url }) => url.split("&discipline")[0])).toEqual([
      "/api/v1/owner/element-library?organizationId=org&locationId=site", "/api/v1/owner/element-library/e9?organizationId=org&locationId=site",
    ]);
    // Her own account is never asked for from the club.
    expect(sent.some(({ url }) => url.includes("/coach/"))).toBe(false);
  });

  it("only the direction makes it the usual one", async () => {
    show(page({ plan: saved }));
    expect(screen.queryByRole("button", { name: /de siempre/ })).toBeNull();
    cleanup();
    show(page({ plan: saved, canManageTemplate: true, libraryAvailable: true, template: { exists: true, revision: 5 } }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiar el plan de siempre por este" }));
    // There is one to lose: it asks first.
    expect(sent).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Sí, cambiarlo" }));
    await waitFor(() => expect(screen.getByText(/podrán empezar con este plan/)).toBeTruthy());
    expect(sent[0]).toMatchObject({ url: "/api/v1/owner/classes/c1/plan-template", body: { expectedRevision: 5, focus: "Salidas" } });
    expect(sent[0]!.body.blocks[1]).toEqual({ kind: "technique", discipline: "gaf", apparatus: "beam", content: "Parte b2", durationMinutes: 20, catalogElementId: "e1" });
  });
});

describe("where it is reached from", () => {
  it("a class of any day in the timetable, unless it is cancelled", () => {
    const item = {
      id: "s1", name: "Base 3", look, startsAt: "2027-01-08T16:00:00Z", endsAt: "2027-01-08T17:00:00Z", timezone: "Europe/Madrid", locationId: "site",
      locationName: "Centro", coachNames: null, gymnasts: 8, recorded: 0, cancelled: false, weekly: true,
    } as never as Parameters<typeof ClassDetails>[0]["item"];
    const details = (change: object) =>
      render(
        <ClassDetails
          item={{ ...item, ...change }} organizationId="org" coach now={new Date("2027-01-05T10:00:00Z")} canChange={false} tellsFamilies={false}
          hasCoaches={false} hasPlan onClose={vi.fn()} onLeave={{ current: null }} onLeaveAndRead={vi.fn()} onChanged={vi.fn()}
        />
      );
    details({});
    expect(within(document.body).getByRole("link", { name: "Plan de la clase" }).getAttribute("href")).toBe(HERE);
    cleanup();
    details({ cancelled: true });
    expect(screen.queryByRole("link", { name: "Plan de la clase" })).toBeNull();
  });
});
