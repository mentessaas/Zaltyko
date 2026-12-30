// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/owner-dashboard/OwnerSignOutButton", () => ({ OwnerSignOutButton: () => <button type="button">Cerrar sesión</button> }));

import { ClubStep } from "@/components/club/setup/ClubStep";
import { groupName, groupNames, guessProgram, plain, readList, toTable, type ReadLine } from "@/components/club/setup/list";
import { ListStep } from "@/components/club/setup/ListStep";
import { WeekStep } from "@/components/club/setup/WeekStep";
import { resolveLeotards } from "@/lib/club-ui/design";

import { readListFees } from "@/lib/club-ui/list-fees";

const ORG = "a0000000-0000-4000-8000-000000000001";
const receipt = { organizationId: ORG, locationId: "a0000000-0000-4000-8000-000000000002", memberId: "a0000000-0000-4000-8000-000000000003" };
const line = (row: number, givenName: string, familyName: string, group: string | null, extra: Partial<ReadLine> = {}): ReadLine => ({
  row, status: "error", issues: group ? [{ severity: "error", code: "GROUP_NOT_FOUND", message: `No existe ${group}` }] : [],
  values: { givenName, familyName, dateOfBirth: null, group, guardianGivenName: null, guardianFamilyName: null, guardianRelationship: null, guardianEmail: null, guardianPhone: null }, ...extra,
});

type Asked = { method: string; url: string; body: unknown; headers: Record<string, string> };
let asked: Asked[];
let answer: (call: Asked) => unknown;
const user = userEvent.setup();
const readForm = (body: BodyInit | null | undefined) => {
  if (!(body instanceof FormData)) return body ? JSON.parse(String(body)) : undefined;
  const out: Record<string, string> = {};
  body.forEach((value, key) => (out[key] = typeof value === "string" ? value : (value as File).name));
  return out;
};
beforeEach(() => {
  asked = [];
  answer = () => ({});
  Object.values(router).forEach((mock) => mock.mockReset());
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url, body: readForm(init?.body), headers: (init?.headers ?? {}) as Record<string, string> };
    asked.push(call);
    const result = answer(call);
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the list while it is corrected", () => {
  it("takes a group that does not exist yet as a group to create, and leaves out what cannot be read", () => {
    const { rows, left } = readList([
      line(1, "Ana", "García", "Base 1"),
      line(2, "Luz", "Mar", "  BASE  1 "),
      line(3, "Eva", "Sanz", null, { status: "create" }),
      line(4, "Noa", "Campos", "Mini", { status: "duplicate", issues: [{ severity: "warning", code: "DUPLICATE", message: "Ya está en el club." }] }),
      line(5, "Pía", "Ros", "Mini", { issues: [{ severity: "error", code: "DATE", message: "La fecha no existe." }, { severity: "error", code: "GROUP_NOT_FOUND", message: "x" }] }),
      line(6, "", "", null, { issues: [] }),
    ]);
    expect(rows.map(({ givenName, group }) => [givenName, group])).toEqual([["Ana", "Base 1"], ["Luz", "Base 1"], ["Eva", ""]]);
    expect(left.map(({ name, why }) => [name, why])).toEqual([["Noa Campos", "Ya está en el club."], ["Pía Ros", "La fecha no existe."], ["Línea 6", "No se ha podido leer."]]);
    expect(groupNames([rows[2]!, rows[0]!])).toEqual(["Base 1", ""]);
  });

  it("writes a table that a name with quotes or semicolons cannot break", () => {
    const { rows } = readList([line(1, 'Ana "Nani"', "García; López", "Base 1")]);
    expect(toTable(rows).split("\r\n")[1]).toBe('"Ana ""Nani""";"García; López";"";"Base 1";"";"";"";"";""');
  });

  it("takes two spellings of a group as the server does, and never sends a tutor's name to be split again", () => {
    const { rows, notes } = readList([
      line(1, "Ana", "García", "Alevín A"), line(2, "Luz", "Mar", "alevin-a."), line(3, "Eva", "Sanz", "B"), line(4, "Noa", "Campos", "Grupo B"),
      line(5, "Mía", "Paz", "B", { issues: [{ severity: "warning", code: "CONTACT_NOT_IMPORTED", message: "El teléfono no lleva nombre." }, { severity: "warning", code: "NAME_SPLIT", message: "x" }] }),
      line(7, "Ona", "Rius", "B", { issues: [{ severity: "warning", code: "PHONE_NOT_READ", message: "El teléfono «61» no está completo." }] }),
      line(6, "Sol", "Gil", "B", { values: { ...line(6, "Sol", "Gil", "B").values, guardianGivenName: "María José", guardianFamilyName: "López", guardianRelationship: "legal_guardian" } }),
    ]);
    expect(groupNames(rows)).toEqual(["Alevín A", "Grupo B"]);
    expect([groupName(" b "), plain("Base-1") === plain("base 1")]).toEqual(["Grupo b", true]);
    // A split name is seen on the rack; a phone that is lost is not.
    expect(notes).toEqual([{ row: 5, name: "Mía Paz", why: "El teléfono no lleva nombre." }, { row: 7, name: "Ona Rius", why: "El teléfono «61» no está completo." }]);
    expect(toTable(rows).split("\r\n").at(-1)).toBe('"Sol";"Gil";"";"Grupo B";"María José";"López";"tutor legal";"";""');
  });

  it("keeps who does not fit in the plan: the screen offers how to go on with the whole list", () => {
    const { rows, left } = readList([line(1, "Ana", "García", "Base"), line(2, "Luz", "Mar", "", { status: "error", issues: [{ severity: "error", code: "PLAN_LIMIT", message: "No cabe." }] })]);
    expect([rows.map(({ givenName }) => givenName), left]).toEqual([["Ana", "Luz"], []]);
  });

  it("guesses the sport by the name of the group and otherwise takes the first", () => {
    const programs = [{ id: "a", name: "Gimnasia artística" }, { id: "r", name: "Gimnasia rítmica" }];
    expect(["Ritmica mini", "Base 1", "Gimnasia infantil"].map((name) => guessProgram(name, programs))).toEqual(["r", "a", "a"]);
  });
});

describe("the club", () => {
  const start = (consent: { policyVersion: string; requiresAcceptance: boolean } | null = { policyVersion: "v1", requiresAcceptance: true }) =>
    render(<ClubStep consent={consent} ownerUserId="u1" />);
  const fill = async () => {
    await user.type(screen.getByLabelText("Cómo se llama tu club"), "Club Marea");
    await user.click(screen.getByRole("button", { name: "Rítmica" }));
    await user.click(screen.getByRole("button", { name: "Artística" }));
    await user.click(screen.getByRole("button", { name: "Baile" }));
  };

  it("asks for a name, what they train and the terms, and goes on to the list", async () => {
    answer = () => Response.json(receipt, { status: 201 });
    start();
    await fill();
    await user.click(screen.getByRole("button", { name: "Seguir" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Acepta las condiciones");
    expect(asked).toEqual([]);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Seguir" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/owner/setup?organizationId=${ORG}&paso=lista`));
    // The first one touched is the main one.
    expect(asked[0]!.body).toEqual({
      organizationName: "Club Marea", locationName: "Sede principal", primaryDiscipline: "rhythmic", additionalDisciplines: ["artistic"],
      complementaryActivities: ["dance"], countryCode: "ES", contractualAcceptance: { accepted: true, policyVersion: "v1" },
    });
  });

  it("repeats a lost attempt exactly as it was, also after reloading", async () => {
    answer = () => new TypeError("network");
    const view = start({ policyVersion: "v1", requiresAcceptance: false });
    await fill();
    await user.click(screen.getByRole("button", { name: "Seguir" }));
    await screen.findByRole("alert");
    view.unmount();
    start({ policyVersion: "v1", requiresAcceptance: false });
    expect((screen.getByLabelText("Cómo se llama tu club") as HTMLInputElement).value).toBe("Club Marea");
    expect((screen.getByLabelText("Cómo se llama tu club") as HTMLInputElement).disabled).toBe(true);
    answer = () => Response.json(receipt, { status: 201 });
    await user.click(screen.getByRole("button", { name: "Probar otra vez" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(asked[1]!.headers["idempotency-key"]).toBe(asked[0]!.headers["idempotency-key"]);
    expect(asked[1]!.body).toEqual(asked[0]!.body);
  });

  it("asks a club of another country for what its country does not say, and says what it does not have yet", async () => {
    start({ policyVersion: "v1", requiresAcceptance: false });
    await fill();
    fireEvent.change(screen.getByLabelText("País"), { target: { value: "AR" } });
    expect(screen.getByText(/plan de pago y las funciones propias de tu país todavía no/)).toBeTruthy();
    expect((screen.getByLabelText("Moneda de las cuotas") as HTMLSelectElement).value).toBe("ARS");
    await user.click(screen.getByRole("button", { name: "Seguir" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/zona horaria/);
    expect(asked).toEqual([]);
  });

  it("creates nothing when the terms could not be checked", () => {
    start(null);
    expect((screen.getByRole("button", { name: "Seguir" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("Recarga la página");
  });
});

describe("the gymnasts", () => {
  const LINES = [line(1, "Ana", "García", "Base 1"), line(2, "Luz", "Mar", "Base 1"), line(3, "Vera", "Santos", "Rítmica mini")];
  const SITE = { id: "site", name: "Pabellón" };
  let plan: { current: number; limit: number | null };
  let pasted: ReadLine[];
  let groups: string[];
  let skipped: Array<{ row: number; message: string }>;
  const start = (extra: object = {}) =>
    render(<ListStep organizationId={ORG} clubName="Club Marea" sites={[SITE]} programs={[{ id: "a", name: "Artística" }, { id: "r", name: "Rítmica" }]} hasGroups={false} already={0} canDress={false} {...extra} />);
  beforeEach(() => {
    plan = { current: 0, limit: null };
    [pasted, groups, skipped] = [LINES, [], []];
    answer = ({ method, url, body }) => {
      if (url.includes("/preview")) {
        const first = "text" in (body as object);
        return { rows: first ? pasted : pasted.map((item) => ({ ...item, status: "create", issues: [] })), mapping: { givenName: 0 }, previewToken: "t".repeat(64), canConfirm: !first, plan };
      }
      if (url.includes("/confirm")) return { created: pasted.slice(skipped.length), skipped };
      if (method === "GET") return { groups: groups.map((name) => ({ name })) };
      groups.push((body as { name: string }).name);
      return { id: `g${groups.length}` };
    };
  });
  const paste = async (seen: RegExp = /Si alguna no está en su sitio/) => {
    fireEvent.change(screen.getByLabelText(/Las gimnastas de Club Marea/), { target: { value: "Ana García, Base 1" } });
    await user.click(screen.getByRole("button", { name: "Ver a mis gimnastas" }));
    await screen.findByText(seen);
  };
  const accept = async () => {
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Son estas" }));
  };
  const saved = () => waitFor(() => expect(router.push).toHaveBeenCalledWith(`/owner/setup?organizationId=${ORG}&paso=horario`));
  const urls = () => asked.map(({ method, url }) => `${method} ${url.split("?")[0]!.replace("/api/v1/owner/", "")}`);
  const created = () => asked.filter(({ method, url }) => method === "POST" && url.endsWith("/groups")).map(({ body }) => body);

  it("offers the free month to a club that does not fit, goes on with the same list and asks for no card", async () => {
    plan = { current: 0, limit: 2 };
    const before = answer;
    answer = (call) => (call.url.includes("/saas/trial/start") ? Response.json({ ok: true, data: { trialId: "t", endsAt: "2027-03-03T10:00:00.000Z" } }, { status: 201 }) : before(call));
    start();
    await paste();
    expect(screen.getByText(/Son 3 y tu plan llega a 2/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Son estas" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Probar Club 30 días" }));
    await screen.findByRole("button", { name: "Son estas" });
    const [trial] = asked.filter(({ url }) => url.includes("trial"));
    expect([trial!.method, trial!.body]).toEqual(["POST", { organizationId: ORG }]);
    expect(trial!.headers["idempotency-key"]).toBeTruthy();
    expect(screen.getByText(/Tienes Club gratis hasta el 3 de marzo de 2027/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Ana García/ })).toBeTruthy();
  });

  it("offers its six months to one of the first clubs, also when all of them fit", async () => {
    const before = answer;
    answer = (call) => (call.url.includes("/saas/trial/start") ? Response.json({ ok: true, data: { trialId: "w", endsAt: "2027-08-01T10:00:00.000Z" } }, { status: 201 }) : before(call));
    start({ firstClub: true });
    expect(screen.getByText(/Tienes el plan Club gratis 6 meses/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Empezar mis 6 meses" }));
    expect(await screen.findByText(/Tienes Club gratis hasta el 1 de agosto de 2027/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Empezar mis 6 meses" })).toBeNull();
    expect(asked.filter(({ url }) => url.includes("trial"))).toHaveLength(1);
  });

  it("says six months, and never thirty days, when one of the first clubs does not fit", async () => {
    plan = { current: 0, limit: 2 };
    start({ firstClub: true });
    await paste();
    expect(screen.getAllByRole("button", { name: "Empezar mis 6 meses" })).toHaveLength(1);
    expect(document.body.textContent).not.toContain("30 días");
  });

  it("says why when the free month is not for this club, and she can still take some out", async () => {
    plan = { current: 0, limit: 2 };
    const before = answer;
    answer = (call) => (call.url.includes("/saas/trial/start") ? Response.json({ code: "TRIAL_NOT_ELIGIBLE", detail: "Ya usaste la prueba este año." }, { status: 409 }) : before(call));
    start();
    await paste();
    await user.click(screen.getByRole("button", { name: "Probar Club 30 días" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ya usaste la prueba este año.");
    await user.click(screen.getByRole("button", { name: /Vera Santos/ }));
    await user.click(screen.getByRole("button", { name: "Quitar de la lista" }));
    expect(screen.getByRole("button", { name: "Son estas" })).toBeTruthy();
  });

  it("names the columns of her list that are not used, and where what they pay goes", async () => {
    const before = answer;
    answer = (call) => {
      const data = before(call);
      return call.url.includes("/preview") ? { ...(data as object), headers: ["Nombre", "Cuota", "Talla", ""], mapping: { givenName: 0, familyName: null } } : data;
    };
    start();
    await paste();
    expect(screen.getByText(/No usamos las columnas «Cuota» y «Talla»/).textContent).toContain("Lo que paga cada grupo lo pones después, en Cobros.");
  });

  it("keeps what her list says that each one pays, to propose it in Cobros, and nothing else of anybody", async () => {
    localStorage.clear();
    const before = answer;
    answer = (call) => {
      const data = before(call);
      return call.url.includes("/preview") ? { ...(data as object), headers: ["Nombre", "Cuota", "Talla"], mapping: { givenName: 0 }, fees: { header: 1, byRow: { 1: "45 €", 2: "45", 3: "30,50" } } } : data;
    };
    start();
    await paste();
    expect(screen.getByText(/Te las propondremos en Cobros/)).toBeTruthy();
    expect(screen.getByText(/No usamos la columna «Talla»/).textContent).not.toContain("Cobros");
    await accept();
    await saved();
    expect(readListFees(ORG)).toEqual({ "base 1": ["45 €", "45"], "ritmica mini": ["30,50"] });
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Ana|García/);
  });

  it("shows them by group, creates the groups and only then saves them", async () => {
    start();
    await paste();
    expect(screen.getByRole("region", { name: "Base 1" }).textContent).toContain("Ana García");
    await user.click(screen.getByRole("button", { name: "Son estas" }));
    expect((await screen.findByRole("alert")).textContent).toContain("has informado a las familias");
    await accept();
    await saved();
    expect(urls()).toEqual(["POST athlete-import/preview", "GET groups", "POST groups", "POST groups", "POST athlete-import/preview", "POST athlete-import/confirm"]);
    expect(created()).toEqual([
      { organizationId: ORG, locationId: "site", programId: "a", name: "Base 1", capacity: null },
      { organizationId: ORG, locationId: "site", programId: "r", name: "Rítmica mini", capacity: null },
    ]);
    expect(asked.at(-1)!.body).toMatchObject({ previewToken: "t".repeat(64), legalBasisConfirmed: "true", mapping: '{"givenName":0}', file: "lista.csv" });
  });

  it("moves one to another group and takes one out before saving", async () => {
    start();
    await paste();
    await user.click(screen.getByRole("button", { name: /Luz Mar/ }));
    await user.click(within(screen.getByRole("group", { name: "Su grupo" })).getByRole("button", { name: /Rítmica mini/ }));
    await user.click(screen.getByRole("button", { name: "Hecho" }));
    expect(screen.getByRole("region", { name: "Rítmica mini" }).textContent).toContain("Luz Mar");
    await user.click(screen.getByRole("button", { name: /Ana García/ }));
    await user.click(screen.getByRole("button", { name: "Quitar de la lista" }));
    await accept();
    await saved();
    // Base 1 has nobody left: it is not created.
    expect(created()).toHaveLength(1);
  });

  it("asks for a group when the list has none: without groups there is no timetable", async () => {
    pasted = [line(1, "Ana", "García", null, { status: "create" }), line(2, "Luz", "Mar", null, { status: "create" })];
    start();
    await paste();
    await user.click(screen.getByRole("button", { name: "Son estas" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ponles un grupo");
    await user.type(screen.getByLabelText("En qué grupo están"), "a");
    await user.click(screen.getByRole("button", { name: "Poner" }));
    expect(screen.getByRole("region", { name: "Grupo a" }).textContent).toContain("Luz Mar");
    await accept();
    await saved();
    expect(created()).toMatchObject([{ name: "Grupo a" }]);
  });

  it("goes on after a failure without creating a group twice, and repeats a lost confirmation as it was", async () => {
    const works = answer;
    start();
    await paste();
    answer = (call) => (call.url.includes("/confirm") ? new TypeError("network") : works(call));
    await accept();
    await screen.findByRole("alert");
    answer = works;
    await user.click(screen.getByRole("button", { name: "Son estas" }));
    await saved();
    expect(created()).toHaveLength(2);
    const [lost, again] = asked.filter(({ url }) => url.includes("/confirm"));
    expect(again!.headers["idempotency-key"]).toBe(lost!.headers["idempotency-key"]);
    // It was not read again: they would all look repeated.
    expect(urls().slice(-2)).toEqual(["POST athlete-import/confirm", "POST athlete-import/confirm"]);
  });

  it("does not create the groups the club already has, however they are written", async () => {
    groups = ["BASE-1"];
    start();
    await paste();
    await accept();
    await saved();
    expect(created()).toMatchObject([{ name: "Rítmica mini" }]);
  });

  it("says who was refused at the last moment before going on", async () => {
    skipped = [{ row: 3, message: "El grupo está lleno." }];
    start();
    await paste();
    await accept();
    expect(await screen.findByRole("heading", { name: "Guardadas 2 gimnastas" })).toBeTruthy();
    // Line 3 of the table is the second gymnast: the first line is its titles.
    expect(screen.getByRole("main").textContent).toContain("Luz Mar: El grupo está lleno.");
    expect(router.push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Seguir con el horario" }));
    await saved();
  });

  it("says why when they are all in the club already, and offers the timetable", async () => {
    pasted = LINES.map((item) => ({ ...item, status: "duplicate", issues: [{ severity: "warning", code: "DUPLICATE", message: "Ya está en el club." }] }));
    start({ hasGroups: true });
    await paste(/Aquí no hay ninguna gimnasta nueva/);
    expect(screen.getByText("3 líneas que no se guardarán")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Poner el horario" }));
    await saved();
  });

  it("stops before saving more gymnasts than the plan takes", async () => {
    plan.limit = 2;
    start();
    await paste();
    expect(screen.getByText(/Son 3 y tu plan llega a 2/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Son estas" })).toBeNull();
  });

  it("joins what she pastes later to what she had already corrected, and asks for the declaration again", async () => {
    start();
    await paste();
    await user.click(screen.getByRole("button", { name: /Luz Mar/ }));
    await user.type(screen.getByLabelText("Otro grupo"), "Mayores");
    // Written and not confirmed anywhere else: "Hecho" is enough.
    await user.click(screen.getByRole("button", { name: "Hecho" }));
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Pegar más gimnastas" }));
    pasted = [line(1, "Sol", "Gil", "base-1"), line(2, "Ana", "García", "Base 1")];
    fireEvent.change(screen.getByLabelText("Las que faltan"), { target: { value: "Sol Gil, base-1" } });
    await user.click(screen.getByRole("button", { name: "Añadirlas" }));
    await screen.findByText("1 línea que no se guardará");
    expect(screen.getByRole("region", { name: "Mayores" }).textContent).toContain("Luz Mar");
    expect(screen.getByRole("region", { name: "Base 1" }).textContent).toMatch(/Ana García.*Sol Gil/);
    expect(screen.getByText(/Ya la tienes en la lista/)).toBeTruthy();
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });

  it("tells who comes back how many she has already", () => {
    start({ already: 12, hasGroups: true });
    expect(screen.getByText("Ya tienes 12 gimnastas guardadas. Pega solo las que falten.")).toBeTruthy();
  });

  it("asks where they train only when there are several places, and never stops for a leotard", async () => {
    const works = answer;
    answer = (call) => (call.method === "PATCH" ? Response.json({ detail: "No existe" }, { status: 404 }) : works(call));
    start({ canDress: true, sites: [SITE, { id: "south", name: "Sur" }] });
    await paste();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Son estas" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Elige dónde entrenan.");
    await user.click(screen.getByRole("button", { name: "Sur" }));
    await user.click(screen.getByRole("button", { name: "Son estas" }));
    await saved();
    expect(created()).toMatchObject([{ locationId: "south" }, { locationId: "south" }]);
  });
});

describe("the timetable", () => {
  const look = resolveLeotards([{ id: "x" }]).get("x")!;
  const group = (groupId: string, name: string, extra: object = {}) => ({ groupId, name, locationId: "site", memberCount: 14, look, today: "2026-12-23", classIds: [] as string[], waiting: 14, ...extra });
  const start = () => render(<WeekStep organizationId={ORG} groups={[group("g1", "Base 1"), group("g2", "Mini"), group("g3", "Viejo", { classIds: ["old"], waiting: 0 })]} />);
  const days = (name: RegExp) => within(screen.getByRole("group", { name }));

  it("creates a class for each group with days and puts everybody in it", async () => {
    let first = true;
    answer = ({ method, url }) =>
      url.endsWith("/classes") ? { id: `c-${asked.length}` }
        : method === "GET" ? { truncated: false, enrollments: first ? ((first = false), [{ athleteId: "a1", classTemplateId: "c-1", needsFee: true }]) : [] } : {};
    start();
    expect(screen.getByText("Ya tiene su horario.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Guardar el horario" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(days(/Base 1/).getByRole("button", { name: "Miércoles" }));
    await user.click(days(/Base 1/).getByRole("button", { name: "Lunes" }));
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/owner/setup?organizationId=${ORG}&paso=listo`));
    expect(asked[0]!.body).toMatchObject({
      // Room for the ones who come later.
      groupId: "g1", name: "Base 1", capacity: 20, effectiveFrom: "2026-12-23",
      schedule: [{ isoWeekday: 1, startsAtLocal: "17:00", endsAtLocal: "18:30" }, { isoWeekday: 3, startsAtLocal: "17:00", endsAtLocal: "18:30" }],
    });
    // Mini was left for later: nothing was asked for it.
    expect(asked.map(({ method, url }) => `${method} ${url.split("?")[0]!.split("/owner/")[1]}`)).toEqual(["POST classes", "GET groups/g1/class-enrollments", "POST groups/g1/class-enrollments"]);
  });

  it("says which group failed and does not create its class again", async () => {
    answer = ({ url }) => (url.endsWith("/classes") ? { id: "c1" } : Response.json({ detail: "Sin plazas" }, { status: 409 }));
    start();
    await user.click(days(/Base 1/).getByRole("button", { name: "Lunes" }));
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sin plazas");
    answer = () => ({ truncated: false, enrollments: [] });
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(asked.filter(({ url }) => url.endsWith("/classes"))).toHaveLength(1);
  });

  it("repeats the same class after a lost answer, and lets her change it after a refusal", async () => {
    answer = () => new TypeError("network");
    start();
    await user.click(days(/Base 1/).getByRole("button", { name: "Lunes" }));
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await screen.findByRole("alert");
    // It may exist already: another day now would be a second class.
    expect((days(/Base 1/).getByRole("button", { name: "Martes" }).closest("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
    answer = () => Response.json({ detail: "Esa hora no vale." }, { status: 422 });
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Esa hora no vale."));
    expect(asked[1]!.headers["idempotency-key"]).toBe(asked[0]!.headers["idempotency-key"]);
    await user.click(days(/Base 1/).getByRole("button", { name: "Martes" }));
    answer = ({ url }) => (url.endsWith("/classes") ? { id: "c1" } : { truncated: false, enrollments: [] });
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect((asked[2]!.body as { schedule: unknown[] }).schedule).toHaveLength(2);
  });

  it("finishes a group that was left with a class and nobody in its list", async () => {
    answer = ({ method }) => (method === "GET" ? { truncated: false, enrollments: [{ athleteId: "a1", classTemplateId: "old", needsFee: true }] } : {});
    render(<WeekStep organizationId={ORG} groups={[group("g3", "Viejo", { classIds: ["old"], waiting: 14 })]} />);
    expect(screen.getByText(/Falta poner a sus gimnastas en la lista/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(asked.map(({ method, url }) => `${method} ${url.split("?")[0]!.split("/owner/")[1]}`)).toEqual(["GET groups/g3/class-enrollments", "POST groups/g3/class-enrollments"]);
  });

  it("does not send a class that ends before it starts", async () => {
    start();
    await user.click(days(/Mini/).getByRole("button", { name: "Martes" }));
    fireEvent.change(within(screen.getByRole("group", { name: /Mini/ }).closest("li")!).getByLabelText("Hasta"), { target: { value: "16:00" } });
    await user.click(screen.getByRole("button", { name: "Guardar el horario" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Tiene que terminar después de empezar");
    expect(asked).toEqual([]);
  });
});
