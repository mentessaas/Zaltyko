// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// One router for the whole life of the page, as in Next.
const router = vi.hoisted(() => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/owner" }));
vi.mock("next/dynamic", async () => {
  const { ProgressDialog } = await import("@/components/club/progress/ProgressDialog");
  return { default: () => ProgressDialog };
});
vi.mock("@/components/attendance/TodaySnapshotSaver", () => ({ TodaySnapshotSaver: () => null }));
vi.mock("@/components/owner-dashboard/OwnerSignOutButton", () => ({ OwnerSignOutButton: () => <button>Salir</button> }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

import { AccountMenu } from "@/components/club/AccountMenu";
import { ANSWERS } from "@/components/club/help/answers";
import { ProgressDialog, type ProgressTarget } from "@/components/club/progress/ProgressDialog";
import { oldClubMail } from "@/components/club/setup/OldClub";
import { ClubToday } from "@/components/club/today/ClubToday";
import { NextStep } from "@/components/club/today/NextStep";
import { resolveLeotards } from "@/lib/club-ui/design";
import { buildTemplateProgress, type AthleteSkillsView, type ElementStatus } from "@/modules/skill-levels/domain/skill-levels";

const user = userEvent.setup();
const look = resolveLeotards([{ id: "g" }]).get("g")!;
const HREFS = { equipo: "/equipo", cuotas: "/cuotas", familias: "/familias" };

beforeEach(() => {
  window.localStorage.clear();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the next step of the club", () => {
  const next = (steps: Array<keyof typeof HREFS>) =>
    render(<NextStep organizationId="org" steps={steps} hrefs={HREFS}><p>otra cosa</p></NextStep>);

  it("offers one at a time, and a no is a complete answer for a month", async () => {
    next(["equipo", "familias"]);
    expect(screen.getByRole("link", { name: "Invitarla" }).getAttribute("href")).toBe("/equipo");
    expect(screen.queryByText("Invita a las familias")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ahora no" }));
    // Not another question in its place.
    expect(screen.getByRole("status").textContent).toMatch(/^De acuerdo/);
    expect(screen.queryByRole("link")).toBeNull();

    cleanup();
    next(["equipo", "familias"]);
    expect(screen.getByRole("link", { name: "Invitarlas" })).toBeTruthy();

    cleanup();
    vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000 });
    next(["equipo", "familias"]);
    expect(screen.getByRole("link", { name: "Invitarla" })).toBeTruthy();
  });

  it("offers the fee of each group between the team and the families", () => {
    next(["cuotas", "familias"]);
    expect(screen.getByRole("heading", { name: "Pon lo que paga cada grupo" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Poner las cuotas" }).getAttribute("href")).toBe("/cuotas");
  });

  it("leaves its place when there is nothing to offer, and survives a broken memory", () => {
    next([]);
    expect(screen.getByText("otra cosa")).toBeTruthy();
    cleanup();
    window.localStorage.setItem("zaltyko:next-step:org", "{oops");
    next(["familias"]);
    expect(screen.getByRole("link", { name: "Invitarlas" })).toBeTruthy();
  });
});

const target: ProgressTarget = {
  athleteId: "alma", name: "Alma Vidal", look, organizationId: "org", locationId: "site", session: { id: "ses", enrollmentId: "enr" },
};
/** Two levels: the first with one thing to go. */
function skills(statuses: Record<string, ElementStatus>, passed = false): AthleteSkillsView {
  const element = (id: string, name: string) => ({ id, name, apparatus: "floor" as const, description: null, required: true });
  const level = (position: number, elements: ReturnType<typeof element>[]) => ({ id: `l${position}`, position, name: `Nivel ${position}`, description: null, elements });
  return {
    athlete: { id: "alma", name: "Alma Vidal", archived: false }, canWrite: true, readOnly: false, availableTemplates: [],
    templates: [buildTemplateProgress({
      template: { id: "t", name: "Base", discipline: "artistic_female", description: null, archived: false },
      levels: [level(1, [element("a", "Rueda lateral"), element("b", "Pino")]), level(2, [element("c", "Rondada")])],
      progress: new Map(Object.entries(statuses).map(([id, status]) => [id, { status, achievedOn: null, evaluatedByName: null, evaluatedAt: null }])),
      passes: passed ? [{ id: "p", levelId: "l1", levelName: "Nivel 1", levelPosition: 1, passedOn: "2026-12-23", passedByName: null }] : [],
    })],
  };
}

/** The server: what it was asked, and what it says to each thing. */
function server(answers: Record<string, () => unknown>) {
  const asked: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split("?")[0]!;
    if (init?.method === "POST") asked.push({ method: "POST", path, body: JSON.parse(String(init.body)) });
    const answer = await answers[`${init?.method ?? "GET"} ${path}`]?.();
    return answer instanceof Response ? answer : Response.json({ ok: true, data: answer ?? { observations: [], objectives: [], canWrite: true } });
  }));
  return asked;
}
const no = (detail: string) => Response.json({ detail }, { status: 409 });

describe("what a coach writes down after the list", () => {
  const show = (onClose = vi.fn()) => { render(<ProgressDialog target={target} tools={{ notes: true, levels: true }} onClose={onClose} />); return onClose; };
  const SKILLS = "GET /api/v1/owner/athletes/alma/skills";

  it("marks with one tap, takes it back if it was not saved, and says why", async () => {
    let refuse = false;
    const asked = server({ [SKILLS]: () => skills({ a: "in_progress" }), "POST /api/v1/owner/skill-evaluations": () => (refuse ? no("La ficha está archivada") : { changed: 1 }) });
    show();
    const wheel = await screen.findByRole("button", { name: /Rueda lateral/ });
    await user.click(wheel);
    expect(wheel.getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.body).toMatchObject({ organizationId: "org", locationId: "site", templateId: "t", athleteIds: ["alma"], elementIds: ["a"], status: "achieved" });
    // Taken back: it is again what it was, not "nothing".
    await user.click(wheel);
    await waitFor(() => expect(asked[1]!.body.status).toBe("in_progress"));

    refuse = true;
    const handstand = screen.getByRole("button", { name: /Pino/ });
    await user.click(handstand);
    expect((await screen.findByRole("alert")).textContent).toBe("La ficha está archivada");
    expect(handstand.getAttribute("aria-pressed")).toBe("false");
  });

  it("does not close over taps the server has not answered, and stays if one fails", async () => {
    let answer!: (response: Response) => void;
    server({ [SKILLS]: () => skills({}), "POST /api/v1/owner/skill-evaluations": () => new Promise<Response>((resolve) => { answer = resolve; }) });
    const onClose = show();
    await user.click(await screen.findByRole("button", { name: /Rueda lateral/ }));
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Guardando lo que has marcado…")).toBeTruthy();
    answer(no("La ficha está archivada"));
    expect((await screen.findByRole("alert")).textContent).toBe("La ficha está archivada");
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Rueda lateral/ }));
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    answer(Response.json({ ok: true, data: { changed: 1 } }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("asks before taking away what she had from another day", async () => {
    const asked = server({ [SKILLS]: () => skills({ a: "achieved" }) });
    show();
    const wheel = await screen.findByRole("button", { name: "Rueda lateral" });
    await user.click(wheel);
    expect(asked).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Dejarlo" }));
    expect(wheel.getAttribute("aria-pressed")).toBe("true");
    await user.click(wheel);
    await user.click(screen.getByRole("button", { name: "Sí, quitarlo" }));
    await waitFor(() => expect(asked[0]!.body.status).toBe("not_started"));
  });

  it("passes the level only when all of it is there and she says yes", async () => {
    let passed = false;
    const asked = server({ [SKILLS]: () => skills({ a: "achieved", ...(passed ? { b: "achieved" as const } : {}) }, passed), "POST /api/v1/owner/athletes/alma/skills/level-passes": () => { passed = true; return { id: "p" }; } });
    show();
    await screen.findByText("Nivel 1");
    expect(screen.queryByRole("button", { name: "Ya puede pasar de nivel" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Pino/ }));
    await user.click(await screen.findByRole("button", { name: "Ya puede pasar de nivel" }));
    expect(asked.some(({ path }) => path.endsWith("level-passes"))).toBe(false);
    await user.click(screen.getByRole("button", { name: "Sí, superado" }));
    expect(await screen.findByText("Alma ha superado Nivel 1.")).toBeTruthy();
    expect(await screen.findByText("Nivel 2")).toBeTruthy();
    // After what she had just marked: the server has to know it first.
    expect(asked.map(({ path }) => path.split("/").at(-1))).toEqual(["skill-evaluations", "level-passes"]);
  });

  it("keeps a note until it is saved, and asks once more with the same key after a lost answer", async () => {
    let lost = true;
    const asked = server({ [SKILLS]: () => skills({}), "POST /api/v1/owner/sessions/ses/observations": () => { if (lost) { lost = false; throw new TypeError("network"); } return { id: "n" }; } });
    const onClose = show();
    await user.type(await screen.findByRole("textbox"), "Le cuesta la barra");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Tienes una nota sin guardar.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a la nota" }));
    await user.click(screen.getByRole("button", { name: "Guardar nota" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^No hay conexión/);
    await user.click(screen.getByRole("button", { name: "Guardar nota" }));
    expect(await screen.findByText("Nota guardada.")).toBeTruthy();
    expect(asked).toHaveLength(2);
    expect(asked[1]!.body).toEqual(asked[0]!.body);
    // The team only: the families' screens do not show notes.
    expect(asked[0]!.body).toMatchObject({ enrollmentId: "enr", body: "Le cuesta la barra", visibility: "team" });
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("sends a note changed after a lost answer as another one: the server refuses one key with two texts", async () => {
    let lost = true;
    const asked = server({ [SKILLS]: () => skills({}), "POST /api/v1/owner/sessions/ses/observations": () => { if (lost) { lost = false; throw new TypeError("network"); } return { id: "n" }; } });
    show();
    const box = await screen.findByRole("textbox");
    await user.type(box, "Le cuesta");
    await user.click(screen.getByRole("button", { name: "Guardar nota" }));
    await screen.findByRole("alert");
    await user.type(box, " la barra");
    await user.click(screen.getByRole("button", { name: "Guardar nota" }));
    expect(await screen.findByText("Nota guardada.")).toBeTruthy();
    expect(asked[1]!.body.body).toBe("Le cuesta la barra");
    expect(asked[1]!.body.clientRequestId).not.toBe(asked[0]!.body.clientRequestId);
  });

  it("is one tap away from the saved list, and not before the class", () => {
    const START = Date.now();
    const at = (minutes: number) => new Date(START + minutes * 60_000).toISOString();
    const lesson = (from: number) => ({
      id: "ses", today: true, cancelled: false, name: "Base", look, startsAt: at(from), endsAt: at(from + 60), timezone: "Europe/Madrid", locationId: "site", place: "Pista 1", coachNames: [],
      gymnasts: [{ id: "enr", athleteId: "alma", name: "Alma Vidal", trial: false, mark: "present" as const, recordedAt: at(0) }],
    });
    const today = (from: number) => render(<ClubToday organizationId="org" classes={[lesson(from)]} tools={{ notes: true, levels: true, plan: true }} readAt={at(0)} timezone="Europe/Madrid" pending={null} links={{ schedule: "/h", requests: "/s", fees: "/c" }} />);
    today(-20);
    expect(screen.getByRole("button", { name: "Apuntar algo de Alma Vidal" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Plan de la clase" }).getAttribute("href")).toContain("/owner/attendance/plan?");
    cleanup();
    today(120);
    expect(screen.queryByRole("button", { name: /^Apuntar/ })).toBeNull();
  });
});

describe("the help", () => {
  it("opens from the account with the questions of each person, and a person at the end", async () => {
    render(<AccountMenu help="entrenadora" />);
    await user.click(screen.getByRole("button", { name: "Ayuda" }));
    const box = screen.getByRole("dialog", { name: "Ayuda" });
    for (const { ask } of ANSWERS.entrenadora) expect(within(box).getByText(ask)).toBeTruthy();
    expect(within(box).queryByText("¿Cómo apunto que una familia ha pagado?")).toBeNull();
    expect(within(box).getByRole("link", { name: "Escribir un correo" }).getAttribute("href")).toMatch(/^mailto:hola@zaltyko\.com\?subject=/);
    await user.click(within(box).getByRole("button", { name: "Cerrar la ayuda" }));
    expect(screen.queryByRole("dialog", { name: "Ayuda" })).toBeNull();
  });

  it("is not where nobody asked for it", () => {
    render(<AccountMenu />);
    expect(screen.queryByRole("button", { name: "Ayuda" })).toBeNull();
  });

  it("names the buttons as they are on the screens", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const read = (dir: string): string => readdirSync(dir, { withFileTypes: true }).map((item) => (item.isDirectory() ? (item.name === "help" ? "" : read(`${dir}/${item.name}`)) : readFileSync(`${dir}/${item.name}`, "utf8"))).join("\n");
    const screens = read("src/components/club").replace(/\s+/g, " ");
    for (const { say } of Object.values(ANSWERS).flat()) {
      for (const [, button] of say.matchAll(/«([^»]+)»/g)) if (button !== "+") expect(screens, button).toContain(button);
    }
  });
});

it("writes for the owner of an old academy an email that says who she is", () => {
  const body = decodeURIComponent(oldClubMail("ana@example.invalid"));
  expect(body).toContain("Entro con ana@example.invalid.");
  expect(decodeURIComponent(oldClubMail(null))).not.toContain("Entro con");
});
