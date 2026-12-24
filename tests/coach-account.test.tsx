// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  limited: false,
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
  listCoachPlans: mocks.list,
  saveCoachPlan: mocks.save,
}));

import { GET, POST } from "@/app/api/v1/coach/plans/route";
import { PlanEditor } from "@/components/club/coach/PlanEditor";
import { coachAccountSchema, COACH_TERMS_VERSION, planMinutes, saveCoachPlanSchema } from "@/modules/coach-account/domain/coach-account";

const URL_ = "https://zaltyko.com/api/v1/coach/plans";
const post = (origin = "https://zaltyko.com") =>
  new Request(URL_, { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" });

beforeEach(() => {
  vi.stubEnv("ZALTYKO_COACH_ACCOUNT_ENABLED", "true");
  mocks.user = { id: "11111111-1111-4111-8111-111111111111" };
  mocks.limited = false;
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
  it("does not exist with the switch off, and says nothing else", async () => {
    vi.stubEnv("ZALTYKO_COACH_ACCOUNT_ENABLED", "false");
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
    for (const bad of [{ displayName: " " }, { disciplines: [] }, { disciplines: ["gaf", "gaf"] }, { countryCode: "XX" }, { athletes: [] }]) {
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
  const open = (onSaved = vi.fn()) => {
    render(<PlanEditor plan={null} disciplines={["gaf"]} library={["artistic_female"]} animations={false} onSaved={onSaved} />);
    return onSaved;
  };

  it("starts with the parts of a class, says how long it is and does not invent what is done", () => {
    open();
    expect(screen.getByText("4 partes, 90 minutos")).toBeTruthy();
    for (const box of screen.getAllByLabelText("Qué se hace")) expect((box as HTMLTextAreaElement).value).toBe("");
    // She coaches one discipline: there is nothing to choose.
    expect(screen.queryByLabelText("Disciplina")).toBeNull();
    expect(screen.getByText(/No pongas nombres de gimnastas/)).toBeTruthy();
  });

  it("does not save a part without words, and says which one", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    open();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Martes" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Escribe qué se hace/);
    expect(document.activeElement).toBe(screen.getAllByLabelText("Qué se hace")[0]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("saves in order, with the same key if it has to repeat", async () => {
    const sent: { clientRequestId: string; blocks: { kind: string; content: string }[] }[] = [];
    let answer: () => Response = () => new Response(JSON.stringify({ message: "x" }), { status: 503 });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return answer();
    }));
    const saved = open();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Martes" } });
    fireEvent.click(screen.getByRole("button", { name: "Quitar la parte 4" }));
    fireEvent.click(screen.getByRole("button", { name: "Quitar la parte 3" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir la parte 2" }));
    screen.getAllByLabelText("Qué se hace").forEach((box, index) => fireEvent.change(box, { target: { value: `Parte ${index}` } }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(""));
    answer = () => new Response(JSON.stringify({ data: { id: "plan-1", revision: 1 } }), { status: 201 });
    fireEvent.click(screen.getByRole("button", { name: "Guardar el plan" }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith("plan-1"));
    expect(sent[0]!.clientRequestId).toBe(sent[1]!.clientRequestId);
    expect(sent[1]!.blocks.map(({ kind, content }) => [kind, content])).toEqual([["technique", "Parte 0"], ["warmup", "Parte 1"]]);
  });

  it("puts an element of the library in a part of that apparatus", async () => {
    const element = { id: "e1", elementKey: "x", apparatus: "beam", group: "1", valueLetter: "A", valuePoints: null, figReference: null, name: "Un elemento de prueba", shortName: "Elemento" };
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      new Response(JSON.stringify({ data: String(url).includes("library?") ? { edition: null, elements: [element], truncated: false }
        : { ...element, discipline: "artistic_female", description: null, localVocabulary: null, edition: { code: "x" }, attribution: "Fuente" } }))
    ));
    open();
    expect(screen.queryByRole("button", { name: "Elegir de la biblioteca" })).toBeNull();
    fireEvent.change(screen.getAllByLabelText("Aparato")[1]!, { target: { value: "beam" } });
    fireEvent.click(screen.getByRole("button", { name: "Elegir de la biblioteca" }));
    const dialog = screen.getByRole("dialog", { name: "Elegir de la biblioteca" });
    fireEvent.click(await within(dialog).findByRole("button", { name: /Elemento/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ponerlo en el plan" }));
    expect(screen.getByText("De la biblioteca: Elemento")).toBeTruthy();
    expect((screen.getAllByLabelText("Qué se hace")[1] as HTMLTextAreaElement).value).toBe("Elemento");
  });
});
