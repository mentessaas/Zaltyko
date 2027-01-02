/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { CampPage } from "@/components/club/camps/CampPage";
import { CampPanel } from "@/components/club/camps/CampPanel";
import { CampsHome } from "@/components/club/camps/CampsHome";
import { PlacePage } from "@/components/club/camps/PlacePage";
import { campCount, type Camp, type ClubSignup, type PublicCamp } from "@/modules/camps/domain/camp";
import { proposeCamp } from "@/modules/camps/domain/proposal";
import { SPORT_WORDS } from "@/modules/club-rules/domain/rules";

const today = "2027-01-11";
const propose = (sport: "gaf" | "gam" | "gr", country = "ES") => proposeCamp(sport, country, country === "ES" ? "EUR" : "MXN", today);
const sent = () => vi.mocked(fetch).mock.calls.map(([url, init]) => [String(url), JSON.parse(String(init!.body))] as const);
const answer = (data: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(status < 400 ? { ok: true, data } : data), { status, headers: { "content-type": "application/json" } })));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
  vi.stubGlobal("scrollTo", vi.fn());
  answer({ id: "new", told: 1, sent: true });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); router.push.mockReset(); router.refresh.mockReset(); });

describe("the club", () => {
  const home = (country = "ES") => render(<CampsHome organizationId="o" camps={[]} proposals={{ gaf: propose("gaf", country), gam: propose("gam", country), gr: propose("gr", country) }} currency={country === "ES" ? "EUR" : "MXN"} today={today} words={SPORT_WORDS} />);
  it("publishes what is proposed without writing anything", async () => {
    home();
    fireEvent.click(screen.getByRole("button", { name: /rítmica/i }));
    fireEvent.click(screen.getByRole("button", { name: "Publicarlo" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/owner/campus/new?organizationId=o"));
    expect(sent()[0]![1].camp).toMatchObject({ sport: "gr", startsOn: "2027-03-22", endsOn: "2027-03-24", decideOn: "2027-03-12", priceCents: 4500, costCents: null, places: 20, minimum: 10 });
    expect(sent()[0]![1].camp.week).toHaveLength(3);
  });
  it("asks for what we do not know of another country", () => {
    home("MX");
    fireEvent.click(screen.getByRole("button", { name: /artística femenina/i }));
    fireEvent.click(screen.getByRole("button", { name: "Publicarlo" }));
    expect(screen.getByRole("alert").textContent).toBe("Di qué días es.");
    fireEvent.change(screen.getByLabelText("Empieza"), { target: { value: "2027-07-19" } });
    expect((screen.getByLabelText("Acaba") as HTMLInputElement).value).toBe("2027-07-23");
    fireEvent.click(screen.getByRole("button", { name: "Publicarlo" }));
    expect(screen.getByRole("alert").textContent).toBe("Pon el precio, o 0 si es gratis.");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("says with how many it loses money, and goes back to the proposal", () => {
    home();
    fireEvent.click(screen.getByRole("button", { name: /rítmica/i }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiar algo antes" }));
    fireEvent.change(screen.getByLabelText("Te cuesta a ti (EUR)"), { target: { value: "800" } });
    expect(screen.getByRole("status").textContent).toMatch(/Con 10 pierdes 350\s€\. No pierdes desde 18\./u);
    fireEvent.change(screen.getByLabelText("Mínimo para que salga"), { target: { value: "18" } });
    expect(screen.getByRole("status").textContent).toBe("No pierdes desde 18.");
    fireEvent.click(screen.getByRole("button", { name: "Volver a lo que propone Zaltyko" }));
    expect((screen.getByLabelText("Mínimo para que salga") as HTMLInputElement).value).toBe("10");
  });

  const { why: _why, ages, startsOn, priceCents, minimum: _minimum, ...rest } = propose("gr");
  const camp: Camp = { ...rest, id: "c", sport: "gr", place: null, startsOn: startsOn!, endsOn: "2027-03-26", decideOn: "2027-03-12", priceCents: priceCents!, costCents: 15_000, minimum: 2, places: 3, ageFrom: ages[0], ageTo: ages[1], outsiders: true, showsPlan: true, currency: "EUR", status: "open", token: "t", version: 4 };
  const who = (id: string, state: ClubSignup["state"], more: Partial<ClubSignup> = {}): ClubSignup => ({ id, state, name: `Vega ${id}`, birthYear: 2018, contact: "Marta", email: `${id}@example.com`, phone: "+34 600 123 123", ours: false, paidOn: null, ...more });
  const panel = (signups: ClubSignup[], more: Partial<Camp> = {}, due = false) => {
    const now = { ...camp, ...more };
    return render(<CampPanel organizationId="o" camp={now} signups={signups} summary={{ ...now, count: campCount(now, signups), due, over: false }} proposal={propose("gr")} today={today} sportName="rítmica" url="https://zaltyko.test/campus/t" />);
  };
  it("shows how it goes, who comes and what is missing", () => {
    panel([who("a", "in"), who("b", "sent")]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Falta 1 para que salga");
    expect(screen.getByText(/Ahora faltan/).textContent).toMatch(/105\s€/u);
    expect(within(screen.getByRole("region", { name: "Tienen plaza" })).getByText(/Vega a, de 2018/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "No han confirmado su correo" })).getByText(/Vega b/)).toBeTruthy();
  });
  it("says that it goes ahead with the version she saw, and writes down who has paid", async () => {
    panel([who("a", "in"), who("b", "in")]);
    fireEvent.click(screen.getByRole("button", { name: "Decir que se hace" }));
    await screen.findByText("Hecho. Se lo decimos a una familia.");
    expect(sent()[0]).toEqual(["/api/v1/owner/camps/c", { organizationId: "o", version: 4, action: "go" }]);
    fireEvent.click(screen.getByRole("button", { name: "Ya ha pagado Vega a" }));
    await waitFor(() => expect(sent()[1]).toEqual(["/api/v1/owner/camps/c/signups/a", { organizationId: "o", action: "paid" }]));
  });
  it("asks before calling it off or taking somebody out", async () => {
    panel([who("a", "in")]);
    fireEvent.click(screen.getByRole("button", { name: "Quitar a Vega a" }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Dejarlo como está" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelarlo" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelarlo" }));
    await waitFor(() => expect(sent()[0]![1].action).toBe("cancel"));
  });
  it("remembers what has to be given back, and offers nothing to do on one that is off", () => {
    panel([who("a", "in", { paidOn: "2027-01-02" }), who("b", "out", { paidOn: "2027-01-02" })], { status: "cancelled" });
    expect(screen.getAllByText(/Hay que devolver/)).toHaveLength(2);
    for (const name of ["Cancelarlo", "Cambiar algo", "Decir que se hace"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});

describe("the family", () => {
  const camp: PublicCamp = {
    token: "t", club: "Club Alborada", sport: "gr", sportName: "rítmica", name: "Campus", when: "Del 22 al 26 de marzo", hours: "de 9:00 a 14:00", place: null, price: "75 €", ages: [5, 14], year: 2027, bring: "Agua.", outsiders: true,
    day: [{ at: "09:00", what: "Ballet" }], week: [{ day: "lunes 22", what: "Pelota" }], minimum: 10, decide: "viernes 12 de marzo", status: "open", full: false, closed: false,
  };
  const fill = () => {
    fireEvent.click(screen.getByRole("button", { name: "Apuntarse" }));
    fireEvent.change(screen.getByLabelText("Cómo se llama quien viene"), { target: { value: "Leire" } });
    fireEvent.change(screen.getByLabelText("¿En qué año nació?"), { target: { value: "2018" } });
    fireEvent.change(screen.getByLabelText("Tu nombre"), { target: { value: "Marta Gil" } });
    fireEvent.change(screen.getByLabelText("Tu correo"), { target: { value: "marta@example.com" } });
  };
  it("signs up, once the club may use its data and it has said if she trains there", async () => {
    render(<CampPage camp={camp} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Apuntarse" }));
    expect(screen.getByRole("alert").textContent).toBe("Dinos si entrena en el club.");
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    fireEvent.click(screen.getByRole("button", { name: "Apuntarse" }));
    expect(screen.getByRole("alert").textContent).toMatch(/permiso/);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Apuntarse" }));
    await screen.findByText(/Te hemos escrito a/);
    expect(sent()[0]![1]).toMatchObject({ campToken: "t", athleteGivenName: "Leire", athleteBirthYear: 2018, ours: false, privacyConsent: true });
  });
  it("offers the years of its ages, and nothing once it is closed", () => {
    const { unmount } = render(<CampPage camp={camp} />);
    fireEvent.click(screen.getByRole("button", { name: "Apuntarse" }));
    const years = within(screen.getByLabelText("¿En qué año nació?")).getAllByRole("option").map(({ textContent }) => textContent);
    expect([years[1], years.at(-1)]).toEqual(["2022", "2013"]);
    unmount();
    render(<CampPage camp={{ ...camp, closed: true }} />);
    expect(screen.queryByRole("button", { name: "Apuntarse" })).toBeNull();
  });
  it("confirms its place, and asks before giving it up", async () => {
    const view = { key: "k", name: "Leire", state: "sent" as const, camp, paid: false };
    const title = document.body.appendChild(document.createElement("h1"));
    const top = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const { rerender } = render(<PlacePage view={view} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(sent()[0]).toEqual(["/api/public/camps/k", { action: "confirm" }]));
    expect(top).not.toHaveBeenCalled();
    rerender(<PlacePage view={{ ...view, state: "in" }} />);
    // The title says that the place is hers: it cannot stay above, out of sight.
    expect([top.mock.calls, document.activeElement]).toEqual([[[{ top: 0 }]], title]);
    title.remove();
    top.mockRestore();
    fireEvent.click(await screen.findByRole("button", { name: "Al final no puede venir" }));
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Sí" }));
    await waitFor(() => expect(sent()[1]![1]).toEqual({ action: "leave" }));
  });
});
