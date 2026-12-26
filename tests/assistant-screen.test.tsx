/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { Assistant, type AssistantProps } from "@/components/assistant/Assistant";
import { ASSISTANT_TOOLS } from "@/modules/assistant/domain/assistant";
import { QUESTIONS, questionsFor } from "@/modules/assistant/domain/questions";

const ORG = "0198d1f0-0000-4000-8000-000000000001";
const NORTE = "0198d1f0-0000-4000-8000-0000000000a1";
const sent: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
let answers: Record<string, unknown>;

const props = (over: Partial<AssistantProps> = {}): AssistantProps => ({
  organizationId: ORG,
  sites: [{ id: NORTE, name: "Norte" }],
  siteId: null,
  wholeClub: true,
  tools: ASSISTANT_TOOLS.filter((tool) => tool !== "photo"),
  questions: questionsFor("owner").map((id) => ({ id, label: QUESTIONS[id].label })),
  status: { accepted: true, suspended: false, uses: 3, limit: 200 },
  terms: { version: "2026-12-25:anthropic", provider: "anthropic", names: true },
  noticesPath: "/owner/avisos",
  may: { accept: true, withdraw: true },
  ...over,
});
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const write = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  sent.length = 0;
  answers = {};
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    sent.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : {} });
    const key = Object.keys(answers).find((part) => url.includes(part));
    return Response.json({ ok: true, data: key ? answers[key] : {} });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("The screen of the assistant", () => {
  it("off: the owner reads who gets the texts before turning it on, and the others only wait", async () => {
    answers["/assistant?"] = { accepted: true, suspended: false, uses: 0, limit: 200 };
    const off = { status: { accepted: false, suspended: false, uses: 0, limit: 200 } };
    const { unmount } = render(<Assistant {...props({ ...off, may: { accept: false, withdraw: false } })} />);
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    render(<Assistant {...props(off)} />);
    expect(screen.getByText(/Anthropic, en Estados Unidos.*máximo de 30 días.*hasta 2 años.*hasta 7/u)).toBeTruthy();
    expect(screen.queryByText(/De una foto sale/u)).toBeNull();
    press("Encender el ayudante");
    await screen.findByText("¿En qué te ayudo?");
    expect(sent).toMatchObject([{ method: "PUT", body: { version: "2026-12-25:anthropic" } }]);
  });

  it("without names: only notices and buttons, and the text she accepts says so", () => {
    const narrow = { tools: ["question", "notice"] as AssistantProps["tools"], terms: { version: "v", provider: "anthropic" as const, names: false } };
    const { unmount } = render(<Assistant {...props({ ...narrow, status: { accepted: false, suspended: false, uses: 0, limit: 200 } })} />);
    expect(screen.getByText(/tapamos los nombres de gimnastas, familias y equipo/u)).toBeTruthy();
    expect(screen.queryByText(/ordenar una lista|Ordena la lista/u)).toBeNull();
    expect(screen.getByRole("link", { name: "política de privacidad" }).getAttribute("href")).toBe("/politica-privacidad");
    unmount();
    render(<Assistant {...props(narrow)} />);
    expect(screen.getAllByRole("button", { name: /^¿/u }).length).toBe(4);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /lista|gimnasta/u })).toBeNull();
  });

  it("who comes from Avisos starts writing one, if she may", () => {
    const { unmount } = render(<Assistant {...props({ start: "notice" })} />);
    expect(screen.getByLabelText("Cuéntamelo como te salga")).toBeTruthy();
    unmount();
    render(<Assistant {...props({ start: "notice", tools: ["question"] })} />);
    expect(screen.queryByLabelText("Cuéntamelo como te salga")).toBeNull();
  });

  it("a coach has neither fees, nor notices, nor lists, nor the switch", () => {
    render(
      <Assistant
        {...props({
          siteId: NORTE, wholeClub: false, tools: ["question", "progress_note"], may: { accept: false, withdraw: false },
          questions: questionsFor("coach").map((id) => ({ id, label: QUESTIONS[id].label })),
        })}
      />
    );
    expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["Preguntar", "Nota de una gimnasta", "¿Qué clases hay hoy?", "Preguntar"]);
  });

  it("what it answers is text, never a page", async () => {
    answers["/question"] = { outcome: "proposed", proposal: { id: "today", title: "<img src=x onerror=alert(1)>", items: [{ text: "**Base**", detail: "[x](https://evil.example)" }], more: 0, href: "/owner/attendance" } };
    const { container } = render(<Assistant {...props()} />);
    press("¿Qué clases hay hoy?");
    await screen.findByText("<img src=x onerror=alert(1)>");
    // The only picture is the gymnast of the heading.
    expect(container.querySelector("img:not([src^='/gimnasta/']), strong")).toBeNull();
    expect([...container.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual(["/owner/attendance"]);
    expect(sent[0]).toMatchObject({ url: expect.stringContaining("locationId=todas"), body: { id: "today" } });
  });

  it("a notice is written and corrected here, and sent nowhere", async () => {
    answers["/notice"] = { outcome: "proposed", proposal: { title: "El lunes no hay clase", body: "Hola, familias. El miércoles 14 sí." } };
    render(<Assistant {...props()} />);
    press("Escribir un aviso");
    write("Cuéntamelo como te salga", "el lunes no hay clase, traed certificado médico");
    expect((screen.getByRole("button", { name: "Escribir el aviso" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("checkbox")).toBeNull();
    write("Cuéntamelo como te salga", "el lunes no hay clase");
    press("Escribir el aviso");
    await screen.findByDisplayValue("El lunes no hay clase");
    expect(screen.getByText("14")).toBeTruthy();
    write("Título", "Lunes sin clase");
    expect(screen.getByRole("link", { name: "Ir a Avisos para enviarlo" }).getAttribute("href")).toBe(`/owner/avisos?organizationId=${ORG}`);
    expect(sent.map(({ url }) => url)).toEqual([expect.stringContaining("/assistant/notice?")]);
  });

  it("a note is saved only when she says so, for the team, and nothing of one girl goes to the next", async () => {
    answers["/search"] = { items: [{ type: "athlete", id: "a1", title: "Alma Ruiz", detail: "Base 2" }, { type: "guardian", id: "g", title: "Alma Madre", detail: null }] };
    answers["/progress_note"] = { outcome: "proposed", proposal: { body: "Alma ya saca el flic." } };
    render(<Assistant {...props()} />);
    press("Nota de una gimnasta");
    write("¿De quién es la nota?", "alma");
    fireEvent.click(await screen.findByRole("button", { name: /Alma Ruiz/u }));
    write("Qué has visto", "ya saca el flic");
    press("Escribir la nota");
    await screen.findByDisplayValue("Alma ya saca el flic.");
    expect(sent.some(({ url }) => url.includes("/observations"))).toBe(false);
    press("Compartible con la familia");
    press("Es otra");
    fireEvent.click(await screen.findByRole("button", { name: /Alma Ruiz/u }).catch(() => (write("¿De quién es la nota?", "alma"), screen.findByRole("button", { name: /Alma Ruiz/u }))));
    expect((screen.getByLabelText("Qué has visto") as HTMLTextAreaElement).value).toBe("");
    write("Qué has visto", "ya saca el flic");
    press("Escribir la nota");
    await screen.findByDisplayValue("Alma ya saca el flic.");
    press("Guardar la nota");
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ url: "/api/v1/owner/athletes/a1/observations", body: { visibility: "team", locationId: NORTE, body: "Alma ya saca el flic." } }));
  }, 20_000);
});
