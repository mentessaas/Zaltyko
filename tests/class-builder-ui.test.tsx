// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/owner-dashboard/owner-plan-usage-store", () => ({ useOwnerPlanPolicy: () => ({ status: "ready", readOnly: false }) }));

import { NewPlan } from "@/components/club/coach/NewPlan";
import { ClassPlan, type ClassPlanProps } from "@/components/club/plan/ClassPlan";
import { PlanParts } from "@/components/club/plan/PlanParts";
import { resolveLeotards } from "@/lib/club-ui/design";
import { CLASS_BUILDER_FLAG, isClassBuilderEnabled } from "@/modules/class-builder/config";
import { saveSessionPlanCommandSchema } from "@/modules/session-plans/domain/session-plan";

const ORG = "a0000000-0000-4000-8000-000000000001";
const SITE = "a0000000-0000-4000-8000-000000000002";
const view: ClassPlanProps["view"] = {
  session: { id: "s1", classTemplateId: "c1", startsAt: "2027-01-11T16:00:00Z", started: false, cancelled: false, canMarkBlocks: false },
  plan: null, template: { exists: false, revision: null }, canManageTemplate: false, objectiveOptions: [], libraryAvailable: false,
};
const show = (change: Partial<ClassPlanProps> = {}) =>
  render(
    <ClassPlan
      organizationId={ORG} locationId={SITE} name="Base 1" look={resolveLeotards([{ id: "g" }]).get("g")!} when="Hoy, 17:00" view={view}
      disciplines={["gaf"]} library={[]} animations={false} builder={{ minutes: 60, girls: 12 }} mine={[]} copied={null} here="/x" back="/y" {...change}
    />
  );
const press = (name: string | RegExp, inside = screen as Pick<typeof screen, "getByRole">) => fireEvent.click(inside.getByRole("button", { name }));
const builder = async () => within(await screen.findByRole("dialog", { name: "Prepárame la clase" }));

let sent: { url: string; body: Record<string, unknown> }[] = [];
beforeEach(() => {
  sent = [];
  window.scrollTo = vi.fn() as never;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ data: { id: "x", revision: 1, replayed: false } }), { status: 201 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("«Prepárame la clase»", () => {
  it("is off unless it is switched on with the exact word", () => {
    for (const value of [undefined, "", "1", "TRUE", "yes"]) expect(isClassBuilderEnabled({ [CLASS_BUILDER_FLAG]: value })).toBe(false);
    expect(isClassBuilderEnabled({ [CLASS_BUILDER_FLAG]: "true" })).toBe(true);
    show({ builder: undefined });
    expect(screen.queryByRole("button", { name: "Prepárame la clase" })).toBeNull();
    press("Escribirlo de cero");
    expect(screen.queryByRole("button", { name: "Prepárame la clase" })).toBeNull();
  });

  it("is not offered to a club that does not train women's artistic", () => {
    show({ disciplines: ["gr", "gam"] });
    expect(screen.queryByRole("button", { name: "Prepárame la clase" })).toBeNull();
    // The only thing to do there still looks like a button.
    expect(screen.getByRole("button", { name: "Escribirlo de cero" }).className).toContain("bg-club-paper");
    press("Escribirlo de cero");
    expect(screen.queryByRole("button", { name: "Prepárame la clase" })).toBeNull();
  });

  it("goes from what has to come out to a plan that the club saves", async () => {
    show();
    press("Prepárame la clase");
    const box = await builder();
    expect(box.queryByRole("button", { name: "Ponerlo en el plan" })).toBeNull();
    press(/^Iniciación/, box);
    press("Rueda y rondada", box);
    press("Rueda lateral por una línea", box);
    expect(box.getByRole("heading", { name: "Tu clase de 60 minutos" })).toBeTruthy();
    expect(box.getByText(/ya tiene que salirles/).parentElement!.textContent).toContain("rueda pequeña y pino a la pared");
    expect(box.getByText(/en 2 grupos que cambian cada \d+ minutos/)).toBeTruthy();
    press("Ponerlo en el plan", box);

    expect(screen.queryByRole("dialog", { name: "Prepárame la clase" })).toBeNull();
    expect((screen.getByLabelText("Qué buscas hoy") as HTMLInputElement).value).toBe("Que salga: rueda lateral");
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^\d partes, \d+ minutos$/));
    // Nothing is written until she saves it.
    expect(sent).toHaveLength(0);
    press("Guardar el plan");
    await waitFor(() => expect(sent).toHaveLength(1));
    const saved = saveSessionPlanCommandSchema.parse(sent[0]!.body);
    expect(saved.blocks[0]!.kind).toBe("warmup");
    expect(saved.blocks.at(-1)!.kind).toBe("cooldown");
    expect(saved.blocks.reduce((sum, { durationMinutes }) => sum + (durationMinutes ?? 0), 0)).toBeLessThanOrEqual(60);
    expect(saved.blocks.some(({ content }) => content.includes("Contigo:\n· Rueda lateral en una línea"))).toBe(true);
  });

  it("changes with every tap: another goal, more minutes, an exercise that they do not have", async () => {
    show();
    press("Prepárame la clase");
    const box = await builder();
    press(/^Iniciación/, box);
    press("Rueda y rondada", box);
    press("Rueda lateral por una línea", box);
    press("Hasta el pino", box);
    press("Pino a la pared", box);
    // Two are the most in an hour, and it says so.
    expect((box.getByRole("button", { name: "Saltos de conejo" }) as HTMLButtonElement).disabled).toBe(true);
    expect(box.getByText("En 60 minutos caben 2. Quita una para elegir otra.")).toBeTruthy();
    for (let at = 0; at < 6; at += 1) press("Minutos: 5 más", box);
    expect(box.getByRole("heading", { name: "Tu clase de 90 minutos" })).toBeTruthy();
    expect((box.getByRole("button", { name: "Saltos de conejo" }) as HTMLButtonElement).disabled).toBe(false);

    const lines = () => box.getAllByRole("listitem", { hidden: true }).map((one) => one.querySelector("summary")?.textContent ?? "");
    expect(lines().some((line) => line.startsWith("Rueda pequeña"))).toBe(true);
    const card = box.getAllByText(/^Rueda pequeña en una línea/)[0]!.closest("details")!;
    fireEvent.click(within(card).getByText("No, este no"));
    expect(lines().some((line) => line.startsWith("Rueda pequeña"))).toBe(false);
    expect(box.getByText(/^Has quitado: rueda pequeña/)).toBeTruthy();
    press("Volver a contar con todo", box);
    expect(lines().some((line) => line.startsWith("Rueda pequeña"))).toBe(true);

    // Back to an hour: what no longer fits is left out, and the class is still one.
    press("Quitar Rueda lateral", box);
    press("Quitar Pino a la pared", box);
    expect(box.queryByRole("heading", { name: /^Tu clase de/ })).toBeNull();
    press(/^Peques/, box);
    expect(box.queryByRole("button", { name: "Rueda y rondada" })).toBeNull();
  });

  it("says when the little ones are too many for one", async () => {
    show({ builder: { minutes: 45, girls: 13 } });
    press("Prepárame la clase");
    const box = await builder();
    press(/^Peques/, box);
    press("Volteretas", box);
    press("Voltereta adelante por la cuña", box);
    expect(box.getByText(/^Con más de 12 peques hace falta otra persona/)).toBeTruthy();
    press("Gimnastas: 1 menos", box);
    expect(box.queryByText(/hace falta otra persona/)).toBeNull();
  });

  it("explains each exercise with its page, and says what is ours", async () => {
    show();
    press("Prepárame la clase");
    const box = await builder();
    press(/^Iniciación/, box);
    press("Hasta el pino", box);
    press("Pino a la pared", box);
    const card = box.getAllByText(/^Pino a la pared, \d veces$/)[0]!.closest("details")!;
    expect(card.textContent).toContain("Tus manos, hasta que le salga");
    expect(within(card).getAllByRole("link", { hidden: true })[0]!.getAttribute("href")).toMatch(/^https:\/\/.*\.pdf#page=\d+$/);
    expect(box.getByText(/lo propone Zaltyko, porque los manuales casi nunca lo dicen/)).toBeTruthy();
  });

  it("keeps her own words, and says before that it takes the place of the parts", async () => {
    show();
    press("Escribirlo de cero");
    fireEvent.change(screen.getByLabelText("Qué buscas hoy"), { target: { value: "Que disfruten" } });
    press(/minutos.*Calentamiento/);
    fireEvent.change(screen.getByLabelText("Qué se hace"), { target: { value: "Pilla-pilla" } });
    press("Prepárame la clase");
    const box = await builder();
    press(/^Peques/, box);
    press("Volteretas", box);
    press("Voltereta adelante por la cuña", box);
    expect(box.getByText(/^Quita lo que hay escrito en las partes\./)).toBeTruthy();
    press("Ponerlo en el plan", box);
    expect((screen.getByLabelText("Qué buscas hoy") as HTMLInputElement).value).toBe("Que disfruten");
    expect(screen.queryByText("Pilla-pilla")).toBeNull();
  });

  it("closes without touching anything", async () => {
    show();
    press("Prepárame la clase");
    press("Cerrar", await builder());
    expect(screen.queryByRole("dialog", { name: "Prepárame la clase" })).toBeNull();
    expect(screen.getByText("4 partes, 90 minutos")).toBeTruthy();
    // With the keyboard she is where she was.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Prepárame la clase" })));
  });

  it("names a plan of her own, which cannot be saved without a name", async () => {
    render(<NewPlan disciplines={["gaf"]} library={[]} animations={false} builder={{}} />);
    press("Prepárame la clase");
    const box = await builder();
    press(/^Primeras/, box);
    press("Salto", box);
    press(/^Batida en el trampolín/, box);
    press("Ponerlo en el plan", box);
    expect((screen.getByPlaceholderText("Ponle un nombre") as HTMLInputElement).value).toBe("Batida y salto extendido");
  });
});

describe("a plan read in the gym", () => {
  const block = (content: string) => ({ kind: "technique" as const, discipline: null, apparatus: null, content, durationMinutes: 10, catalogLink: null });

  it("tells how to do what is in the library, whoever wrote it", async () => {
    render(<PlanParts blocks={[block("Pilla-pilla"), block("Voltereta adelante, las que salgan")]} explain />);
    fireEvent.click(await screen.findByRole("button", { name: "Cómo se hace" }));
    const box = within(screen.getByRole("dialog", { name: "Cómo se hace" }));
    expect(box.getAllByRole("heading", { level: 2 }).map((one) => one.textContent)).toEqual(["Voltereta adelante"]);
  });

  it("says nothing with the switch off", async () => {
    render(<PlanParts blocks={[block("Voltereta adelante")]} />);
    await new Promise((done) => setTimeout(done, 50));
    expect(screen.queryByRole("button", { name: "Cómo se hace" })).toBeNull();
  });
});
