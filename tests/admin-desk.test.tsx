// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/super-admin/dashboard", useRouter: () => ({ refresh }) }));

import { AdminClubs } from "@/components/club/admin/AdminClubs";
import { AdminToday } from "@/components/club/admin/AdminToday";
import { AdminMessages, type MessageLine } from "@/components/club/admin/AdminMessages";
import { clubLooks } from "@/components/club/admin/looks";
import { clubsToHelp, type DeskClub, helpMessage, mailTo, planText, stepOf, whereItIs } from "@/modules/admin-desk/domain/desk";
import { answerTo, readMessage } from "@/modules/admin-desk/domain/messages";
import { serializeMarketAccessMessage } from "@/lib/growth/market-access";

const now = new Date("2026-12-31T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
let n = 0;
const club = (over: Partial<DeskClub> = {}): DeskClub => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  name: `Club ${n}`,
  countryCode: "ES",
  createdAt: ago(10),
  athletes: 0,
  classes: 0,
  lists: 0,
  listsLast7Days: 0,
  weeksWithLists: 0,
  coaches: 0,
  families: 0,
  owner: { name: "Rosa Vidal Mar", email: "rosa@example.invalid", phone: null },
  lastSeenAt: ago(4),
  plan: null,
  note: null,
  mine: false,
  ...over,
});
const week = { accountsWithoutClub: 0, messages: 0, mailsFailed: 0, lastMailFailed: null };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockReset();
});

describe("where a club is", () => {
  it("climbs one step at a time", () => {
    expect(stepOf(club())).toBe(0);
    expect(stepOf(club({ athletes: 9 }))).toBe(1);
    expect(stepOf(club({ athletes: 9, classes: 2 }))).toBe(2);
    expect(stepOf(club({ athletes: 9, classes: 2, lists: 1, listsLast7Days: 1, weeksWithLists: 1 }))).toBe(3);
    expect(stepOf(club({ athletes: 9, classes: 2, lists: 8, listsLast7Days: 2, weeksWithLists: 3 }))).toBe(4);
  });

  it("says that it stopped only when a whole week has gone by", () => {
    const had = { athletes: 9, classes: 2, lists: 8, weeksWithLists: 3 };
    expect(whereItIs(club({ ...had, lastSeenAt: ago(8) }), now)).toBe("Ha dejado de pasar lista");
    expect(whereItIs(club({ ...had, lastSeenAt: ago(2) }), now)).not.toBe("Ha dejado de pasar lista");
  });
});

describe("who needs a hand", () => {
  it("begins with the one that lost the habit, and leaves alone her own, the busy, the new and the ones already written to", () => {
    const lost = club({ name: "Lo dejó", athletes: 9, classes: 2, lists: 8, weeksWithLists: 3, lastSeenAt: ago(12) });
    const half = club({ name: "A medias", lastSeenAt: ago(3) });
    const rest = [
      club({ mine: true }),
      club({ lastSeenAt: ago(1) }),
      club({ athletes: 9, classes: 2, lists: 8, listsLast7Days: 2, weeksWithLists: 3 }),
      club({ note: { state: "written", at: ago(3) } }),
      club({ note: { state: "later", at: ago(6) } }),
      club({ owner: { name: null, email: null, phone: null } }),
    ];
    expect(clubsToHelp([half, ...rest, lost], now).map(({ name }) => name)).toEqual(["Lo dejó", "A medias"]);
    // A week later it may be asked again.
    expect(clubsToHelp([club({ note: { state: "written", at: ago(8) } })], now)).toHaveLength(1);
  });

  it("writes the message with the names it knows, and never invents one", () => {
    const one = club({ name: "Gimnasia & Más", athletes: 9 });
    const said = helpMessage(one, "Elvis Valdés", now);
    expect(said.body).toMatch(/^Hola, Rosa:\n\nSoy Elvis, de Zaltyko\./);
    expect(said.body).toContain("los días y las horas");
    const bare = helpMessage({ ...one, owner: { ...one.owner, name: null } }, null, now);
    expect(bare.body).toMatch(/^Hola:\n\nTe escribo de Zaltyko\./);
    expect(bare.body).not.toMatch(/null|undefined|\{club\}/);
    const link = new URL(mailTo("rosa+club@example.invalid", said));
    expect(link.searchParams.get("subject")).toBe("Gimnasia & Más en Zaltyko");
    expect(decodeURIComponent(link.pathname)).toBe("rosa+club@example.invalid");
  });

  it("a gift ends on the day that was chosen", () => {
    expect(planText({ code: "starter", source: "contract", until: new Date("2027-03-31T23:59:59.999Z") }, now)).toBe("Club de regalo hasta el 31 de marzo de 2027");
  });

  it("a plan that is over is Gratis", () => {
    expect(planText({ code: "starter", source: "contract", until: ago(-30) }, now)).toBe("Club de regalo hasta el 30 de enero de 2027");
    expect(planText({ code: "starter", source: "trial", until: ago(1) }, now)).toBe("Gratis");
  });
});

describe("«Hoy»", () => {
  const show = (clubs: DeskClub[], more = {}) => render(<AdminToday clubs={clubs} week={{ ...week, ...more }} placesLeft={50} me="Elvis" now={now} />);

  it("asks for one club, with one main button, and notes that it was written to", async () => {
    const answer = vi.fn(async () => Response.json({ ok: true, data: { state: "written" } }));
    vi.stubGlobal("fetch", answer);
    const one = club({ name: "Club Brisa" });
    show([one, club({ lastSeenAt: ago(6) })]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Escribe a Club Brisa");
    expect(screen.getByText("Después, otro club")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Abrirlo en mi correo" }));
    fireEvent.click(screen.getByRole("button", { name: "Ya se lo he mandado" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    const [url, init] = answer.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/super-admin/organizations/${one.id}/note`);
    expect(JSON.parse(String(init.body))).toEqual({ state: "written" });
  });

  it("does not count her own clubs as clubs that came", () => {
    show([club({ mine: true, name: "Mío" })]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Todavía no ha entrado ningún club");
    expect(screen.getByRole("link", { name: "0 clubes nuevos" })).toBeTruthy();
    expect(screen.getByText("De momento, solo los tuyos.")).toBeTruthy();
  });

  it("says that mail is failing, and only then", () => {
    show([club({ lastSeenAt: ago(0) })]);
    expect(screen.queryByText(/no ha salido/)).toBeNull();
    cleanup();
    show([club({ lastSeenAt: ago(0) })], { mailsFailed: 1 });
    expect(screen.getByText(/1 correo no ha salido esta semana/)).toBeTruthy();
  });
});

describe("«Clubes»", () => {
  it("finds a club without its accents and keeps the ones that are half way", () => {
    const clubs = [club({ name: "Gimnàstica Mérida" }), club({ name: "Otro", mine: true })];
    const looks = clubLooks(clubs);
    render(
      <AdminClubs
        clubs={clubs.map((one, index) => ({
          id: one.id, name: one.name, look: looks.get(one.id)!, where: "Le falta el horario", gymnasts: 1, plan: "Gratis", seen: "hoy", needsHelp: index === 0, mine: one.mine, path: `/c/${one.id}`,
        }))}
      />
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "gimnastica mer" } });
    expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(1);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Míos" }));
    expect(screen.getByRole("link").textContent).toContain("Otro");
  });
});

describe("«Mensajes»", () => {
  it("reads the form for other countries, and never loses a message that it does not understand", () => {
    const stored = serializeMarketAccessMessage({ countryName: "Perú", role: "coach", disciplines: ["rhythmic"] }, "¿Se puede usar aquí?");
    expect(readMessage("market_access", stored)).toEqual({ text: "¿Se puede usar aquí?", facts: "Perú. Entrenador/a. Rítmica" });
    for (const odd of ["no es json", "null", '{"message":3}']) expect(readMessage("market_access", odd)).toEqual({ text: odd, facts: null });
    expect(readMessage("support", stored).text).toBe(stored);
  });

  it("starts the answer with her name and her words below, short enough to open", () => {
    const { body } = answerTo({ name: "Rosa Vidal", text: `Hola\n${"a".repeat(4000)}` }, "Elvis Valdés");
    expect(body.startsWith("Hola, Rosa:")).toBe(true);
    expect(body).toContain("Elvis\n\n> Hola\n> aaa");
    expect(body.length).toBeLessThan(700);
  });

  it("stops waiting when she says that it is answered, and can wait again", async () => {
    const answer = vi.fn(async () => Response.json({ ok: true, data: { answered: true } }));
    vi.stubGlobal("fetch", answer);
    const line = (id: string, answered: boolean): MessageLine => ({ id, name: `Persona ${id}`, email: "a@example.invalid", about: "Desde la web", facts: null, text: "Hola", when: "Hoy", answered, mail: "mailto:a@example.invalid" });
    render(<AdminMessages messages={[line("1", false), line("2", true)]} />);
    expect(screen.queryByText("Persona 2")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Contestar en mi correo" }));
    fireEvent.click(screen.getByRole("button", { name: "Ya le he contestado" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Contestados" }));
    fireEvent.click(screen.getByRole("button", { name: "Volver a dejarlo por contestar" }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(2));
    const calls = answer.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, { body }]) => [url.split("/").pop(), JSON.parse(String(body)).answered])).toEqual([["1", true], ["2", false]]);
  });
});
