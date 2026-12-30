// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/evento" }));
// The frame of the public pages has its own tests.
vi.mock("@/components/club/web/WebFrame", () => ({
  WebFrame: ({ children }: { children: React.ReactNode }) => children,
  Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  webWidth: "",
}));

import { AccountMenu } from "@/components/club/AccountMenu";
import { EventDoor } from "@/components/club/events/EventDoor";
import { EventsHome } from "@/components/club/events/EventsHome";
import { EventSeason } from "@/components/club/events/EventSeason";
import { SavedEvent } from "@/components/club/events/SavedEvent";
import { SavedEvents } from "@/components/club/events/SavedEvents";
import type { SavedEvent as Saved, SavedSummary } from "@/modules/club-events/application/follow";
import type { SeasonChoice } from "@/modules/club-events/application/season";
import type { EventPoster } from "@/modules/club-events/domain/club-event";

const ORG = "a0000000-0000-4000-8000-000000000001";
const TOKEN = "t".repeat(43);
const poster: EventPoster = {
  kind: "competition", discipline: "gaf", title: "Trofeo Marea", organiser: "Club Marea", organiserCountry: "España", logoUrl: null, startsOn: "2027-03-13", endsOn: "2027-03-13", startsAt: "10:00",
  place: "Pabellón Marea", closesOn: "2027-02-28", priceCents: null, teamPriceCents: null, currency: "EUR", places: null, clubPlaces: null, asksJudge: false, details: null,
  contact: "Marta, 612 345 678 o marta@club.es", categories: [],
};
const answers = (data: unknown) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, data })));
const refuses = (detail: string) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ detail }, { status: 422 })));
const sent = () =>
  vi.mocked(fetch).mock.calls.map(([url, init]) => [String(url), init?.method, init?.body ? JSON.parse(String(init.body)) : null]);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  window.sessionStorage.clear();
});

describe("the link, for who only wants to follow it", () => {
  const open = async (more: Partial<Parameters<typeof EventDoor>[0]> = {}, found: object = { poster, taking: true }) => {
    answers(found);
    window.history.replaceState(null, "", `/evento#${TOKEN}`);
    render(<EventDoor signedIn clubs={[]} saves {...more} />);
    await screen.findByRole("heading", { level: 1, name: "Trofeo Marea" });
  };

  it("keeps it with the link, and goes to where it is kept", async () => {
    await open();
    expect(screen.getByText(/Club Marea no sabrá que lo has guardado/)).toBeTruthy();
    answers({ id: "e1" });
    press("Guardar el evento");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/evento/guardados/e1"));
    expect(sent()).toEqual([["/api/v1/events/saved", "POST", { token: TOKEN }]]);
  });

  it("without an account it asks, puts it in the calendar and offers to come in to keep it", async () => {
    await open({ signedIn: false });
    expect(screen.queryByRole("button", { name: "Guardar el evento" })).toBeNull();
    expect(screen.getByRole("link", { name: "Entrar para guardarlo" }).getAttribute("href")).toBe("/auth/login?next=%2Fevento");
    const whatsapp = new URL(screen.getByRole("link", { name: "Pedir información por WhatsApp" }).getAttribute("href")!);
    expect(whatsapp.origin + whatsapp.pathname).toBe("https://wa.me/34612345678");
    expect(whatsapp.searchParams.get("text")).toContain("«Trofeo Marea»");
    // One way to ask: the others are read in the contact.
    expect(screen.queryByRole("link", { name: "Pedir información por correo" })).toBeNull();
    const file = vi.fn((_: Blob) => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: file, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    press("Ponerlo en tu calendario");
    expect(click).toHaveBeenCalledTimes(1);
    expect(file.mock.calls[0]![0].type).toContain("text/calendar");
    click.mockRestore();
  });

  it("asks by mail, or by calling, when there is no mobile", async () => {
    await open({}, { poster: { ...poster, contact: "marta@club.es, 952 12 34 56" }, taking: true });
    expect(screen.getByRole("link", { name: "Pedir información por correo" }).getAttribute("href")).toMatch(/^mailto:marta@club\.es\?subject=Trofeo%20Marea&body=Hola\.%20/);
    cleanup();
    await open({}, { poster: { ...poster, contact: "952 12 34 56" }, taking: true });
    expect(screen.getByRole("link", { name: "Llamar para pedir información" }).getAttribute("href")).toBe("tel:952123456");
  });

  it("where nothing can be kept it does not offer it, and also with the entries closed it can be asked and kept", async () => {
    await open({ saves: false });
    expect(screen.queryByRole("button", { name: "Guardar el evento" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ponerlo en tu calendario" })).toBeTruthy();
    cleanup();
    await open({}, { poster: { ...poster, contact: null }, taking: false });
    expect(screen.getByText("Ya no se puede apuntar nadie")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar el evento" })).toBeTruthy();
    expect(screen.getByText(/Club Marea no ha puesto un contacto/)).toBeTruthy();
    refuses("Puedes guardar 60 eventos. Quita alguno que ya no te interese.");
    press("Guardar el evento");
    expect((await screen.findByText(/Puedes guardar 60 eventos/)).getAttribute("role")).toBe("alert");
  });
});

describe("what somebody follows", () => {
  const saved = (more: Partial<Saved> = {}): Saved => ({ id: "e1", poster, status: "open", over: false, taking: true, changes: [], ...more });
  const summary = (id: string, more: Partial<SavedSummary> = {}): SavedSummary => ({
    id, kind: "competition", title: `Trofeo ${id}`, organiser: "Club Marea", status: "open", over: false, taking: true, changed: false,
    poster: { startsOn: "2027-03-13", endsOn: "2027-03-13", startsAt: null, place: "Pabellón", closesOn: "2027-02-28" }, ...more,
  });

  it("the list says what has changed, what is over and whom to ask for the new link", () => {
    render(<SavedEvents events={[summary("uno", { changed: true }), summary("dos", { title: "", poster: null, taking: false }), summary("tres", { over: true, changed: true }), summary("cuatro", { status: "cancelled" })]} />);
    expect(screen.getAllByText("Ha cambiado")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Un evento de Club Marea" }).closest("li")!.textContent).toContain("Si sigue en pie, pídeles el nuevo.");
    const past = screen.getByRole("heading", { name: "Los que ya han pasado o se han cancelado" }).parentElement!;
    expect(past.querySelectorAll("a")).toHaveLength(2);
    cleanup();
    render(<SavedEvents events={[]} />);
    expect(screen.getByRole("heading", { level: 1, name: "No has guardado ningún evento" })).toBeTruthy();
  });

  it("one of them: what changed, entering the club from here, and leaving it", async () => {
    answers({ id: "p1" });
    render(
      <SavedEvent
        event={saved({ changes: [{ at: "2026-12-20T10:00:00Z", changes: [{ field: "startsOn", before: "2027-03-06", after: "2027-03-13" }] }] })}
        clubs={[{ id: ORG, name: "Los Olivos" }]}
      />
    );
    expect(screen.getByRole("heading", { name: "Ha cambiado el día" })).toBeTruthy();
    press("Apuntar al club");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/owner/eventos/apuntado/p1?organizationId=${ORG}`));
    expect(sent()).toEqual([["/api/v1/owner/joined-events", "POST", { organizationId: ORG, savedId: "e1" }]]);
    answers({ removed: true });
    press("Quitar de guardados");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/evento/guardados"));
    expect(sent()).toEqual([["/api/v1/events/saved/e1", "DELETE", null]]);
  });

  it("cancelled or over, there is nothing to press but leaving it", () => {
    for (const more of [{ status: "cancelled" as const }, { over: true }]) {
      render(<SavedEvent event={saved({ taking: false, ...more })} clubs={[{ id: ORG, name: "Los Olivos" }]} />);
      expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["Quitar de guardados"]);
      cleanup();
    }
  });

  it("the club sees among its events the ones that whoever looks follows", () => {
    render(
      <EventsHome
        organizationId={ORG} mayWrite checked={false} today="2026-12-28" currency="EUR" country="ES" disciplines={[]} organised={[]} joined={[]}
        saved={[summary("uno"), summary("dos", { poster: null })]}
      />
    );
    expect(screen.getByRole("heading", { level: 1, name: "Un evento por delante" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Trofeo uno/ }).textContent).toContain("Lo has guardado. Lo organiza Club Marea");
    expect(screen.queryByText(/Trofeo dos/)).toBeNull();
  });

  it("every account finds them in its menu, only where there are events", () => {
    render(<AccountMenu events />);
    expect(screen.getByRole("link", { name: "Eventos guardados", hidden: true }).getAttribute("href")).toBe("/evento/guardados");
    cleanup();
    render(<AccountMenu />);
    expect(screen.queryByRole("link", { name: "Eventos guardados", hidden: true })).toBeNull();
  });
});

describe("the macrocycle of each group", () => {
  const choice = (more: Partial<SeasonChoice> = {}): SeasonChoice => ({
    organizationId: ORG, club: "Los Olivos", locationId: "l", groupId: "g", group: "Base 3", main: { name: "Nacional Base", date: "2027-06-21" }, has: null, same: null, ...more,
  });
  const show = (day: string, more: Partial<SeasonChoice> = {}) => {
    cleanup();
    render(<EventSeason eventId="e1" day={day} choices={[choice(more)]} />);
    return screen.queryAllByRole("button").map(({ textContent }) => textContent);
  };

  it("offers the one thing that can be done, and says why", async () => {
    expect(show("2027-03-13", { has: { main: false, date: "2027-03-13" } })).toEqual([]);
    expect(screen.getByRole("link", { name: "Ver el plan" }).getAttribute("href")).toBe(`/owner/attendance/temporada?organizationId=${ORG}&locationId=l&groupId=g`);
    // Taking the place of another one is said before it is done, also when the event has moved onto that day.
    for (const has of [null, { main: false, date: "2027-03-13" }]) {
      expect(show("2027-06-21", { has, same: "Nacional Base" })).toEqual(["Es el mismo"]);
      expect(screen.getByText("Ese día ya tiene Nacional Base. Si es este evento, queda con este nombre.")).toBeTruthy();
    }
    expect(show("2027-07-10")).toEqual(["Que sea la principal"]);
    expect(screen.getByText(/Va después de su competición principal, Nacional Base/)).toBeTruthy();
    expect(show("2027-07-10", { has: { main: false, date: "2027-03-13" } })).toEqual(["Que sea la principal"]);
    expect(show("2027-07-10", { has: { main: true, date: "2027-07-03" } })).toEqual(["Cambiar el día"]);
    expect(show("2027-03-20", { has: { main: false, date: "2027-03-13" } })).toEqual(["Cambiar el día"]);
    expect(screen.getByText("Su plan lo tiene el 13 de marzo de 2027, y ahora es el 20 de marzo de 2027.")).toBeTruthy();
    expect(show("2027-03-13")).toEqual(["Añadir"]);
    answers({ saved: true });
    press("Añadir: Base 3");
    await screen.findByText("Hecho: el plan de Base 3 ya se cuenta con este día.");
    expect(sent()).toEqual([["/api/v1/owner/groups/g/season/event", "POST", { organizationId: ORG, locationId: "l", eventId: "e1", main: false }]]);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("later than the main one goes as the main one, and a refusal is read", async () => {
    show("2027-07-10");
    refuses("Son demasiados meses: una temporada es un curso.");
    press("Que sea la principal: Base 3");
    await screen.findByText("Son demasiados meses: una temporada es un curso.");
    expect(sent()[0]![2]).toMatchObject({ main: true });
  });

  it("without any macrocycle it says where one is made, only to who can", () => {
    render(<EventSeason eventId="e1" day="2027-03-13" choices={[]} prepare="/owner/club" />);
    expect(screen.getByRole("link", { name: "Club" }).getAttribute("href")).toBe("/owner/club");
    cleanup();
    const { container } = render(<EventSeason eventId="e1" day="2027-03-13" choices={[]} />);
    expect(container.textContent).toBe("");
  });
});
