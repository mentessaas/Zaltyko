// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  limited: false,
  available: true,
  keys: [] as string[],
  list: vi.fn(),
  save: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async () => mocks.user }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async ({ identifier }: { identifier: string }) => {
    mocks.keys.push(identifier);
    return { success: !mocks.limited, limit: 1, remaining: 0, reset: 0 };
  },
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/coach-account/application/coach-account", () => ({
  isCoachAccountAvailable: async () => mocks.available,
  listCoachPlans: mocks.list,
  saveCoachPlan: mocks.save,
}));

import { GET, POST } from "@/app/api/v1/coach/plans/route";
import { CoachLibrary } from "@/components/club/coach/CoachLibrary";
import { CoachLibraryScreen } from "@/components/club/coach/CoachLibraryScreen";
import { PlanEditor } from "@/components/club/coach/PlanEditor";
import { coachAccountSchema, COACH_TERMS_VERSION, isCoachAccountFlagOn, planMinutes, saveCoachPlanSchema } from "@/modules/coach-account/domain/coach-account";

const URL_ = "https://zaltyko.com/api/v1/coach/plans";
const post = (origin = "https://zaltyko.com") =>
  new Request(URL_, { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" });

beforeEach(() => {
  mocks.user = { id: "11111111-1111-4111-8111-111111111111" };
  mocks.limited = false;
  mocks.available = true;
  mocks.keys = [];
  mocks.list.mockReset().mockResolvedValue([]);
  mocks.save.mockReset().mockResolvedValue({ id: "a", revision: 1, replayed: false });
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the only door of the routes of a coach", () => {
  it("is used by every handler, and none of them reads the session or a person by itself", () => {
    const root = "src/app/api/v1/coach";
    const routes = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"));
    expect(routes.length).toBeGreaterThanOrEqual(6);
    for (const file of routes) {
      const source = readFileSync(`${root}/${file}`, "utf8");
      const handlers = source.match(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g) ?? [];
      expect(source.match(/return withCoach\(request, "(library|read|write)"/g)?.length, file).toBe(handlers.length);
      expect(source, file).not.toMatch(/getCurrentUser|organizationId|@\/db"/);
      // Whatever changes something asks for our own web.
      for (const [, method, bucket] of source.matchAll(/function (\w+)\([^)]*\)[^{]*\{\s*return withCoach\(request, "(\w+)"/g)) {
        expect(bucket === "write", `${file} ${method}`).toBe(method !== "GET");
      }
    }
  });

  it("needs its own switch and the redesign, which is where its pages are", () => {
    const on = { ZALTYKO_COACH_ACCOUNT_ENABLED: "true", ZALTYKO_NEW_UI_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    expect(isCoachAccountFlagOn(on)).toBe(true);
    for (const off of Object.keys(on)) expect(isCoachAccountFlagOn({ ...on, [off]: "false" })).toBe(false);
  });

  it("does not exist without the feature, and says nothing else", async () => {
    mocks.available = false;
    expect((await GET(new Request(URL_))).status).toBe(404);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("asks for a session, for our own web in a write, and has a limit per person", async () => {
    mocks.user = null;
    expect((await GET(new Request(URL_))).status).toBe(401);
    mocks.user = { id: "11111111-1111-4111-8111-111111111111" };
    expect((await POST(post("https://otra.example"))).status).toBe(403);
    mocks.limited = true;
    expect((await GET(new Request(URL_))).status).toBe(429);
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    // The person, not the address nor the thing she asks for.
    expect(mocks.keys.at(-1)).toBe("coach:read:60:11111111-1111-4111-8111-111111111111");
  });

  it("uses the user of the session, whatever the request says, and keeps nothing in a cache", async () => {
    const response = await GET(new Request(`${URL_}?userId=22222222-2222-4222-8222-222222222222`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.list).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
  });

  it("never sends the text of a plan to the logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.save.mockRejectedValue(new Error("duplicate key (Lucía de Base 3)"));
    expect((await POST(post())).status).toBe(503);
    expect(JSON.stringify(log.mock.calls)).not.toContain("Lucía");
  });
});

describe("what she writes", () => {
  it("accepts the terms that are published today", () => {
    const [year, month, day] = COACH_TERMS_VERSION.split("-").map(Number);
    const published = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(Date.UTC(year!, month! - 1, day!)));
    expect(readFileSync("src/app/terminos/page.tsx", "utf8")).toContain(`"${published}"`);
  });

  it("asks for a name, a discipline and a country, and nothing about gymnasts", () => {
    const good = { displayName: "  Marta   Ruiz ", disciplines: ["gr", "gaf"], countryCode: "ES", zone: "", expectedRevision: null };
    expect(coachAccountSchema.parse(good)).toMatchObject({ displayName: "Marta Ruiz", disciplines: ["gaf", "gr"], zone: null });
    for (const bad of [{ displayName: " " }, { disciplines: [] }, { disciplines: ["gaf", "gaf"] }, { countryCode: "XX" }, { athletes: [] },
      { zone: "Confirmada por el club" }, { displayName: "Marta, confirmada por su club" }]) {
      expect(coachAccountSchema.safeParse({ ...good, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
    expect(saveCoachPlanSchema.safeParse({ clientRequestId: crypto.randomUUID(), expectedRevision: null, title: "A", athleteId: "x" }).success).toBe(false);
  });

  it("adds up the minutes only of the parts that say them", () => {
    expect(planMinutes([{ durationMinutes: 15 }, { durationMinutes: null }, { durationMinutes: 30 }])).toBe(45);
    expect(planMinutes([{ durationMinutes: null }])).toBeNull();
  });
});

describe("the plan editor", () => {
  const start = (onSaved = vi.fn(), disciplines: ("gaf" | "gr")[] = ["gaf"]) => {
    render(<PlanEditor plan={null} disciplines={disciplines} library={["artistic_female"]} animations={false} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Martes" } });
    return onSaved;
  };
  // A closed part begins with its minutes; the chips of the open one do not.
  const openPart = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`minutos.*${name.source}`) }));
  const write = (text: string) => fireEvent.change(screen.getByLabelText("Qué se hace"), { target: { value: text } });
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));

  it("starts with the parts of a class, says how long it is and does not invent what is done", () => {
    start();
    expect(screen.getByText("4 partes, 90 minutos")).toBeTruthy();
    expect(screen.getAllByText("Toca para escribir qué se hace")).toHaveLength(4);
    // Closed, there is no form to fill in.
    expect(screen.queryByLabelText("Qué se hace")).toBeNull();
    expect(screen.getByText(/No pongas nombres de gimnastas/)).toBeTruthy();
  });

  it("does not save a part without words, and opens it", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    start();
    save();
    expect(screen.getByRole("alert").textContent).toMatch(/Escribe qué se hace/);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Qué se hace")));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("changes the minutes in steps, also down to none", () => {
    start();
    openPart(/Calentamiento/);
    fireEvent.click(screen.getByRole("button", { name: "Poner 5 minutos más" }));
    expect(screen.getByText("4 partes, 95 minutos")).toBeTruthy();
    for (let tap = 0; tap < 5; tap += 1) fireEvent.click(screen.getByRole("button", { name: "Quitar 5 minutos" }));
    const minutes = screen.getByLabelText("Minutos") as HTMLInputElement;
    expect(minutes.value).toBe("");
    expect(screen.getByText("4 partes, 75 minutos")).toBeTruthy();
    for (const [typed, kept] of [["12,5", "12"], ["12.5", "12"], ["999", "240"], ["veinte", ""], ["20", "20"]] as const) {
      fireEvent.change(minutes, { target: { value: typed } });
      expect(minutes.value, typed).toBe(kept);
    }
  });

  it("saves in order, with the same key if it has to repeat", async () => {
    const sent: { clientRequestId: string; blocks: Record<string, unknown>[] }[] = [];
    let answer: () => Response = () => new Response(JSON.stringify({ message: "x" }), { status: 503 });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return answer();
    }));
    const saved = start();
    openPart(/Vuelta a la calma/);
    fireEvent.click(screen.getByRole("button", { name: "Quitar la parte 4" }));
    openPart(/Preparación física/);
    fireEvent.click(screen.getByRole("button", { name: "Quitar la parte 3" }));
    openPart(/Calentamiento/);
    write("Movilidad");
    openPart(/Técnica/);
    write("Salidas");
    fireEvent.click(within(screen.getByRole("group", { name: "Aparato" })).getByRole("button", { name: "Barra de equilibrio" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir la parte 2" }));
    save();
    await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(""));
    answer = () => new Response(JSON.stringify({ data: { id: "plan-1", revision: 1 } }), { status: 201 });
    save();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("plan-1"));
    expect(sent[0]!.clientRequestId).toBe(sent[1]!.clientRequestId);
    expect(sent[1]!.blocks).toMatchObject([
      { kind: "technique", content: "Salidas", discipline: "gaf", apparatus: "beam", durationMinutes: 45 },
      { kind: "warmup", content: "Movilidad", discipline: null, apparatus: null, durationMinutes: 15 },
    ]);
  });

  it("with two disciplines the apparatus says which one, and a second tap takes it away", () => {
    start(vi.fn(), ["gaf", "gr"]);
    openPart(/Técnica/);
    const hoop = within(screen.getByRole("group", { name: "Aparato, rítmica" })).getByRole("button", { name: "Aro" });
    fireEvent.click(hoop);
    expect(hoop.getAttribute("aria-pressed")).toBe("true");
    // Where the library has no rhythmic edition, nothing is offered that is not there.
    expect(screen.queryByRole("button", { name: "Elegir de la biblioteca" })).toBeNull();
    fireEvent.click(hoop);
    expect(hoop.getAttribute("aria-pressed")).toBe("false");
  });

  it("a jump of the body goes in a part of any rhythmic apparatus, which stays as it was", async () => {
    const jump = { id: "j1", elementKey: "rgj_split", apparatus: "body", group: "1", valueLetter: null, valuePoints: 0.3, figReference: "1.2103", name: "Zancada simple", shortName: "Zancada" };
    const asked: string[] = [];
    const documentUrl = "https://www.gymnastics.sport/publicdir/rules/files/rg.pdf";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ data: String(url).includes("library?") ? { edition: null, elements: [jump], truncated: false }
        : { ...jump, discipline: "rhythmic", description: null, localVocabulary: null, edition: { code: "x", documentUrl },
          attribution: `Manda el documento oficial: ${documentUrl}. Fin.` } }));
    }));
    render(<PlanEditor plan={null} disciplines={["gr"]} library={["rhythmic"]} animations={false} onSaved={vi.fn()} />);
    openPart(/Técnica/);
    fireEvent.click(screen.getByRole("button", { name: "Cinta" }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir de la biblioteca" }));
    const dialog = screen.getByRole("dialog", { name: "Elegir de la biblioteca" });
    expect(within(dialog).getByRole("heading", { name: "Dificultades corporales" })).toBeTruthy();
    const card = await within(dialog).findByRole("button", { name: /Zancada/ });
    // Its family says more than «Grupo 1», and its value is in points.
    expect(card.textContent).toBe("ZancadaSaltos0,30");
    // The symbol a judge writes stands before the name, and the plan keeps it.
    expect(card.querySelector("[data-symbol=rgj_split]")).toBeTruthy();
    expect(asked[0]).toContain("discipline=rhythmic&apparatus=body");
    fireEvent.click(card);
    // The document is a link with its name, not four lines of address.
    const source = await screen.findByRole("link", { name: /^documento oficial/ });
    expect(source.getAttribute("href")).toBe(documentUrl);
    expect(source.closest("p")?.textContent).not.toContain("https://");
    // She can look for it by its number, so its card says it. A jump has no note about its value.
    expect(screen.getByText("Nº 1.2103 del Código")).toBeTruthy();
    expect(screen.queryByText(/Es su valor/)).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Ponerlo en el plan" }));
    expect(screen.getByText("De la biblioteca: Zancada").parentElement?.querySelector("[data-symbol=rgj_split]")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cinta" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("tells who coaches only rhythmic that there is no library only where there is none", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: { edition: null, elements: [], truncated: false } }))));
    const { rerender } = render(<CoachLibraryScreen disciplines={["artistic_female"]} animations={false} onlyRhythmic />);
    expect(screen.getByRole("heading", { name: "La de rítmica aún no está" })).toBeTruthy();
    rerender(<CoachLibraryScreen disciplines={["rhythmic", "artistic_female"]} animations={false} onlyRhythmic />);
    expect(screen.getByRole("heading", { name: "Dificultades corporales" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No hay ninguno/));
  });

  it("chooses between jumps and balances, and says where the ones she looks for are", async () => {
    const one = (id: string, group: string, shortName: string) => ({ id, elementKey: id, apparatus: "body", group, valueLetter: null, valuePoints: 0.3, figReference: null, name: shortName, shortName });
    const all = [one("a", "1", "Zancada"), one("b", "2", "Arabesque")];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const q = new URL(String(url), "https://x.test").searchParams.get("q")?.toLowerCase() ?? "";
      return new Response(JSON.stringify({ data: { edition: null, elements: all.filter(({ name }) => name.toLowerCase().includes(q)), truncated: false } }));
    }));
    render(<CoachLibrary disciplines={["rhythmic"]} animations={false} />);
    const families = await screen.findByRole("group", { name: "Familia" });
    expect(within(families).getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["Todas", "Saltos", "Equilibrios"]);
    fireEvent.click(within(families).getByRole("button", { name: "Equilibrios" }));
    expect(screen.queryByRole("button", { name: /Zancada/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Arabesque/ })).toBeTruthy();
    // She looks for a jump while she is in the balances: the families stay, and she is told where to look.
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zancada" } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Ninguno con ese nombre en equilibrios. Mira en «Todas»."));
    fireEvent.click(screen.getByRole("button", { name: "Todas" }));
    expect(screen.getByRole("button", { name: /Zancada/ })).toBeTruthy();
  });

  it("has one list in rhythmic: there is no apparatus to choose", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: { edition: null, elements: [], truncated: false } }))));
    render(<CoachLibrary disciplines={["rhythmic", "artistic_female"]} animations={false} />);
    expect(screen.queryByRole("group", { name: "Aparato" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Femenina" }));
    expect(within(screen.getByRole("group", { name: "Aparato" })).getAllByRole("button")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Rítmica" }));
    expect(screen.getByRole("heading", { name: "Dificultades corporales" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No hay ninguno/));
  });

  it("puts an element of the library in a part of that apparatus", async () => {
    const element = { id: "e1", elementKey: "x", apparatus: "beam", group: "1", valueLetter: "A", valuePoints: null, figReference: null, name: "Un elemento de prueba", shortName: "Elemento" };
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      new Response(JSON.stringify({ data: String(url).includes("library?") ? { edition: null, elements: [element], truncated: false }
        : { ...element, discipline: "artistic_female", description: null, localVocabulary: null, edition: { code: "x" }, attribution: "Fuente" } }))
    ));
    start();
    openPart(/Técnica/);
    expect(screen.queryByRole("button", { name: "Elegir de la biblioteca" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Barra de equilibrio" }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir de la biblioteca" }));
    const dialog = screen.getByRole("dialog", { name: "Elegir de la biblioteca" });
    fireEvent.click(await within(dialog).findByRole("button", { name: /Elemento/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ponerlo en el plan" }));
    expect(screen.getByText("De la biblioteca: Elemento")).toBeTruthy();
    expect((screen.getByLabelText("Qué se hace") as HTMLTextAreaElement).value).toBe("Elemento");
  });
});
