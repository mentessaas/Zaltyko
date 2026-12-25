// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER = "11111111-1111-4111-8111-111111111111";
const CLUB = "33333333-3333-4333-8333-333333333333";
const ENTRY = "44444444-4444-4444-8444-444444444444";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  limited: false,
  available: true,
  answer: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async () => mocks.user }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ success: !mocks.limited, limit: 1, remaining: 0, reset: 0 }),
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/coach-account/application/coach-profile", () => ({
  isCoachProfileAvailable: async () => mocks.available,
  answerJobQuestion: mocks.answer,
}));

import { POST } from "@/app/api/v1/owner/club/job-questions/[entryId]/route";
import { Curriculum } from "@/components/club/coach/Curriculum";
import { ProfileScreen } from "@/components/club/coach/ProfileScreen";
import { JobQuestions } from "@/components/club/home/JobQuestions";
import {
  answerJobSchema,
  byDate,
  clubJobText,
  isOnPaper,
  saveCoachEntrySchema,
  whenText,
  type CoachEntry,
  type CoachProfile,
} from "@/modules/coach-account/domain/coach-profile";
import { JOB_ASKED_TEXT } from "@/modules/user-notices/domain/user-notice";

const entry = (extra: Partial<CoachEntry> = {}): CoachEntry => ({
  id: ENTRY,
  kind: "job",
  title: "Entrenadora de base",
  place: "Club Alameda",
  startedOn: "2015",
  endedOn: "2019-06",
  club: null,
  revision: 3,
  ...extra,
});
const confirmed = entry({
  id: "55555555-5555-4555-8555-555555555555",
  title: "Club Inventado",
  place: null,
  startedOn: "2026-03",
  endedOn: null,
  club: { answer: "yes", answeredOn: "2026-12", confirmedName: "Marta Gil", here: true, askAgain: null },
});
const answered = (data: unknown = {}) => vi.fn(async () => Response.json({ ok: true, data }));
const sent = (request: ReturnType<typeof answered>) => {
  const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
  return { url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : null };
};

beforeEach(() => {
  mocks.user = { id: USER };
  mocks.limited = false;
  mocks.available = true;
  mocks.answer.mockReset().mockResolvedValue({ answer: "yes", replayed: false });
  mocks.refresh.mockReset();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("what she writes in her profile", () => {
  const good = { clientRequestId: ENTRY, expectedRevision: null, kind: "job", title: "  Base  tres ", place: " ", startedOn: "2019-03", endedOn: null };
  it("asks for what it was, with a year or a month, and nothing about gymnasts or clubs", () => {
    expect(saveCoachEntrySchema.parse(good)).toMatchObject({ title: "Base tres", place: null });
    for (const bad of [
      { title: " " }, { kind: "verified" }, { startedOn: "03-2019" }, { startedOn: "2019-13" }, { startedOn: null, endedOn: "2020" },
      { startedOn: "2020-05", endedOn: "2020-04" }, { startedOn: "2020", endedOn: "2019-12" }, { kind: "course", endedOn: "2020" },
      { club_answer: "yes" }, { organizationId: CLUB }, { athleteId: ENTRY },
      // Only a club says it, and only by answering.
      { place: "Confirmado por el club en marzo de 2025" }, { title: "Trabajo CONFIRMADO  por Zaltyko" },
      { place: "Confirmado\u200b por el club" },
    ]) {
      expect(saveCoachEntrySchema.safeParse({ ...good, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
    // The same year with one month of it is in order.
    expect(saveCoachEntrySchema.safeParse({ ...good, startedOn: "2019-05", endedOn: "2019" }).success).toBe(true);
  });

  it("says the dates as people do, and puts the last thing first", () => {
    expect(whenText(entry())).toBe("De 2015 a junio de 2019");
    expect(whenText(entry({ endedOn: null }))).toBe("Desde 2015");
    expect(whenText(entry({ kind: "course", startedOn: "2021-06", endedOn: null }))).toBe("Junio de 2021");
    expect(clubJobText({ startedOn: "2026-03", endedOn: null })).toBe("en Zaltyko desde marzo de 2026");
    expect(clubJobText({ startedOn: "2026-03", endedOn: "2026-03" })).toBe("en Zaltyko en marzo de 2026");
    const list = [entry({ startedOn: null, endedOn: null }), entry(), confirmed].sort(byDate);
    expect(list.map(({ startedOn }) => startedOn)).toEqual(["2026-03", "2015", null]);
  });

  it("the club can only say yes or no", () => {
    const yes = { organizationId: CLUB, answer: "yes", startedOn: "2026-03", endedOn: null };
    expect(answerJobSchema.safeParse(yes).success).toBe(true);
    for (const bad of [{ answer: "maybe" }, { comment: "Llegaba tarde" }, { startedOn: null }]) {
      expect(answerJobSchema.safeParse({ ...yes, ...bad }).success).toBe(false);
    }
    // And the bell does not say who asks.
    expect(JSON.stringify(JOB_ASKED_TEXT)).not.toMatch(/verific/i);
  });
});

describe("the answer of who runs the club", () => {
  const ask = (origin = "https://zaltyko.com") =>
    POST(
      new Request(`https://zaltyko.com/api/v1/owner/club/job-questions/${ENTRY}`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ answer: "yes" }),
      }),
      { params: Promise.resolve({ entryId: ENTRY }) }
    );
  it("needs the feature, our own web, a session and a limit, and uses the user of the session", async () => {
    mocks.available = false;
    expect((await ask()).status).toBe(404);
    mocks.available = true;
    expect((await ask("https://otra.example")).status).toBe(403);
    mocks.user = null;
    expect((await ask()).status).toBe(401);
    mocks.user = { id: USER };
    mocks.limited = true;
    expect((await ask()).status).toBe(429);
    expect(mocks.answer).not.toHaveBeenCalled();
    mocks.limited = false;
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.answer).toHaveBeenCalledWith(USER, ENTRY, { answer: "yes" });
  });

  it("asks with the dates of the club, answers once and says what happened", async () => {
    const request = answered({ answer: "yes" });
    vi.stubGlobal("fetch", request);
    const onSaved = vi.fn();
    const question = { id: ENTRY, name: "Marta Gil", startedOn: "2026-03", endedOn: null };
    render(<JobQuestions organizationId={CLUB} questions={[question]} onSaved={onSaved} onFailed={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "¿Marta Gil entrena en tu club?" })).toBeTruthy();
    expect(screen.getByText(/en Zaltyko desde marzo de 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sí, es verdad" }));
    // It cannot be taken back: one tap is not enough.
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText(/después no se puede retirar/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sí, confirmarlo" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("Confirmado. Marta Gil ya lo tiene en su currículum."));
    expect(sent(request).body).toEqual({ organizationId: CLUB, answer: "yes", startedOn: "2026-03", endedOn: null });
    // Nowhere to write about her.
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("her profile", () => {
  const show = (profile: Partial<CoachProfile> = {}) =>
    render(<ProfileScreen profile={{ entries: [], clubs: [], ...profile }} supportHref="/contact" />);

  it("empty, it says what goes in each part", () => {
    show();
    for (const name of ["Añadir un trabajo", "Añadir una titulación", "Añadir un curso", "Añadir una competición o evento"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("writes a course with one date, and does not close when it could not be saved", async () => {
    const request = vi.fn(async () => Response.json({ detail: "Has llegado a 100. Borra algo que ya no cuente." }, { status: 409 }));
    vi.stubGlobal("fetch", request);
    show();
    fireEvent.click(screen.getByRole("button", { name: "Añadir un curso" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByLabelText("Hasta (si ya no estás), año")).toBeNull();
    fireEvent.change(dialog.getByLabelText("De qué era el curso"), { target: { value: "Jueceo" } });
    expect((dialog.getByLabelText("Cuándo, mes") as HTMLSelectElement).disabled).toBe(true);
    fireEvent.change(dialog.getByLabelText("Cuándo, año"), { target: { value: "2024" } });
    fireEvent.change(dialog.getByLabelText("Cuándo, mes"), { target: { value: "05" } });
    fireEvent.click(dialog.getByRole("button", { name: "Guardar" }));
    expect((await dialog.findByRole("alert")).textContent).toContain("Has llegado a 100");
    expect(sent(request as unknown as ReturnType<typeof answered>).body).toMatchObject({ kind: "course", title: "Jueceo", startedOn: "2024-05", endedOn: null, expectedRevision: null });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("says what the club will see before asking, and only sends which club", async () => {
    const request = answered({ id: ENTRY });
    vi.stubGlobal("fetch", request);
    show({ clubs: [{ id: CLUB, name: "Club Inventado", checked: true, startedOn: "2026-03", endedOn: null }] });
    fireEvent.click(screen.getByRole("button", { name: "Pedir que lo confirme" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(/verá tu nombre y que estás en Zaltyko desde marzo de 2026/)).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Sí, preguntárselo" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(sent(request)).toEqual({ url: "/api/v1/coach/profile/clubs", method: "POST", body: { clubId: CLUB } });
  });

  it("with a club that Zaltyko has not checked there is nothing to press", () => {
    show({ clubs: [{ id: CLUB, name: "Club Inventado", checked: false, startedOn: "2026-03", endedOn: null }] });
    expect(screen.queryByRole("button", { name: "Pedir que lo confirme" })).toBeNull();
    expect(screen.getByRole("link", { name: "Escríbenos" })).toBeTruthy();
  });

  it("what a club answered can only be taken away, and never says verified", () => {
    const no = { answer: "no" as const, answeredOn: "2026-12", confirmedName: null, here: true };
    show({
      entries: [
        confirmed,
        entry({ id: CLUB, club: { ...no, askAgain: CLUB }, title: "Otro club" }),
        entry({ id: USER, club: { ...no, askAgain: null }, title: "Club cerrado" }),
      ],
    });
    expect(screen.getByText("Confirmado por el club en diciembre de 2026")).toBeTruthy();
    expect(screen.getAllByText("El club no lo ha confirmado. Solo lo ves tú")).toHaveLength(2);
    // A no is not the end, while there is a club to ask.
    expect(screen.getAllByRole("button", { name: /^Volver a preguntar/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Volver a preguntar a Otro club" }));
    expect(screen.getByRole("heading", { name: "¿Se lo preguntamos a Otro club?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Cambiar/ })).toBeNull();
    for (const file of ["ProfileScreen", "Curriculum", "EntryForm"]) {
      expect(readFileSync(`src/components/club/coach/${file}.tsx`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/verificad/i);
    }
  });
});

describe("her curriculum", () => {
  const account = { displayName: "Marta Gil", disciplines: ["gr" as const], countryCode: "ES", zone: "Marbella", revision: 1 };
  it("says who said each thing, and her email only if she wants", () => {
    render(<Curriculum account={account} entries={[confirmed, entry()]} email="marta@example.invalid" />);
    const sheet = within(screen.getByRole("article"));
    expect(sheet.getByRole("heading", { level: 1 }).textContent).toBe("Marta Gil");
    expect(sheet.getByText("Confirmado por el club en diciembre de 2026")).toBeTruthy();
    expect(sheet.getByText(/Lo demás lo ha escrito Marta Gil/)).toBeTruthy();
    expect(sheet.getByText("marta@example.invalid")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Que salga mi correo"));
    expect(sheet.queryByText("marta@example.invalid")).toBeNull();
    // A part with nothing in it is not on the sheet.
    expect(sheet.queryByText("Cursos")).toBeNull();
  });

  it("says whom the club confirmed when she goes by another name", () => {
    render(<Curriculum account={{ ...account, displayName: "Ana Ruiz" }} entries={[confirmed]} email={null} />);
    expect(screen.getByText("Confirmado por el club en diciembre de 2026, a nombre de Marta Gil")).toBeTruthy();
  });

  it("with nothing written sends her to her profile", () => {
    render(<Curriculum account={account} entries={[]} email={null} />);
    expect(screen.getByRole("link", { name: "Contar lo que he hecho" }).getAttribute("href")).toBe("/entrenadora/perfil");
  });

  it("leaves out what no club has said yes to", () => {
    const asked = (answer: "waiting" | "no") => entry({ club: { ...confirmed.club!, answer } });
    expect([confirmed, entry(), asked("waiting"), asked("no")].map(isOnPaper)).toEqual([true, true, false, false]);
    expect(readFileSync("src/app/entrenadora/curriculum/page.tsx", "utf8")).toContain("entries.filter(isOnPaper)");
  });
});
