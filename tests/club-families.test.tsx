// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { ClubFamilies } from "@/components/club/families/ClubFamilies";
import type { OwnerGuardianAccessRow } from "@/modules/family-access/application/guardian-invitations";

const answer = (data: unknown, status = 200) => new Response(JSON.stringify(status < 400 ? { data } : data), { status });
function adult(id: string, name: string, status: OwnerGuardianAccessRow["status"], over: Partial<OwnerGuardianAccessRow> = {}): OwnerGuardianAccessRow {
  const athletes = over.athletes ?? ["Noa Vega"];
  return {
    guardianId: id, name, email: `${id}@example.invalid`, athletes, status,
    actions: { invite: false, resend: false, revoke: false, removeAccess: false }, invitation: null, linkedSince: null,
    canViewAthletes: true, contactLocationId: null, pays: false, access: { status, athletes, sees: true, invitation: null }, ...over,
  };
}
const base = { organizationId: "org-1", locationId: "site-1", club: "Club Marea", country: "ES", truncated: false, noticesHref: "/owner/avisos", gymnastsHref: "/owner/athletes" };
const some = [adult("a", "Marta Vega", "linked"), adult("b", "Luis Ríos", "not_invited", { athletes: ["Alma Ríos"] }), adult("c", "Eva Sanz", "not_invited", { email: null, contactLocationId: "site-2" })];

beforeEach(() => refresh.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("who of the families signs in", () => {
  it("starts with the ones that are missing, and shows the others when asked", () => {
    render(<ClubFamilies {...base} guardians={some} />);
    expect(screen.getByRole("heading", { level: 1, name: "1 de 3 personas ya entran" })).toBeTruthy();
    expect(screen.queryByText("Marta Vega")).toBeNull();
    expect(screen.getByText("Luis Ríos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ya entran 1" }));
    expect(screen.getByText("Marta Vega")).toBeTruthy();
    expect(screen.queryByText("Luis Ríos")).toBeNull();
  });

  it("gives one the access after saying where it goes, and says that who pays sees the fees", async () => {
    const sent: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      sent.push(JSON.parse(String(init!.body)));
      return answer({ action: "invite", replayed: false, link: "https://zaltyko.test/x", emailSent: true, invitationId: "i" });
    }));
    render(<ClubFamilies {...base} guardians={[some[0]!, { ...some[1]!, pays: true }]} />);
    fireEvent.click(screen.getByRole("button", { name: /Luis Ríos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Darle acceso: Luis Ríos" }));
    expect(sent).toHaveLength(0);
    expect(screen.getByText(/b@example.invalid con un enlace/)).toBeTruthy();
    expect(screen.getByText(/y las cuotas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sí, darle acceso" }));
    await screen.findByLabelText("Enlace de Luis Ríos");
    expect(sent[0]).toEqual({ organizationId: "org-1", locationId: "site-1", action: "invite", guardianId: "b", grantViewAthletes: true });
  });

  it("asks for the e-mail that is missing at the site of her gymnast, and says when that cannot be done", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      asked.push(url);
      return answer({ guardianId: "c", contacts: { email: null, phone: null } });
    }));
    const { rerender } = render(<ClubFamilies {...base} guardians={some} />);
    fireEvent.click(screen.getByRole("button", { name: /Eva Sanz/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiar el teléfono o el correo de Eva Sanz" }));
    await waitFor(() => expect(asked).toEqual(["/api/v1/owner/guardians/c/contacts?organizationId=org-1&locationId=site-2"]));
    rerender(<ClubFamilies {...base} guardians={[some[0]!, { ...some[2]!, contactLocationId: null }]} />);
    expect(screen.getByText(/su gimnasta tiene que estar en un grupo o en una clase/)).toBeTruthy();
  });

  it("finds a family by its gymnast, without accents", () => {
    const many = Array.from({ length: 9 }, (_, at) => adult(`m${at}`, `Persona ${at}`, "not_invited", { athletes: [at === 4 ? "Inés Gálvez" : "Otra"] }));
    render(<ClubFamilies {...base} guardians={many} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ines gal" } });
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Persona 4")).toBeTruthy();
  });

  it("only takes access away while the invitations are off", () => {
    render(<ClubFamilies {...base} noticesHref={null} removeOnly guardians={[some[0]!]} />);
    expect(screen.queryByRole("button", { name: /Invitar/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Marta Vega/ }));
    expect(screen.getByRole("button", { name: "Quitarle el acceso: Marta Vega" })).toBeTruthy();
  });

  it("says what to do in a club without families", () => {
    render(<ClubFamilies {...base} guardians={[]} />);
    expect(screen.getByRole("link", { name: "Ir a tus gimnastas" }).getAttribute("href")).toBe("/owner/athletes");
  });
});
