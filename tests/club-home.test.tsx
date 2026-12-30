// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ClubHome, type ClubHomeProps } from "@/components/club/home/ClubHome";
import { publishOwnerPlanUsage } from "@/components/owner-dashboard/owner-plan-usage-store";
import { LEOTARD_COLORS, resolveLeotards } from "@/lib/club-ui/design";
import type { ClubTeam, HomeGroup } from "@/modules/owner-dashboard/application/club-home";

const looks = resolveLeotards([{ id: "base" }, { id: "mini" }, { id: "alevin" }]);
const group = (groupId: string, name: string, chosen = false): HomeGroup => ({ groupId, name, locationId: "l", memberCount: 4, look: looks.get(groupId)!, chosen });
const GROUPS = [group("alevin", "Alevín", true), group("base", "Base 3"), group("mini", "Mini")];
const invitation = (extra: object = {}) => ({
  id: "inv", name: "Eva Sanz", expired: false, expiresAt: "2026-12-30T10:00:00Z", revision: 3, ...extra,
});
const TEAM: ClubTeam = {
  people: [
    { key: "me", name: "", role: "owner", you: true, staffProfileId: null, account: true, groupIds: [], accessChange: null },
    { key: "marta", name: "Marta Gil", role: "coach", you: false, staffProfileId: "sp-marta", account: true, groupIds: ["base", "mini"], accessChange: "take" },
    { key: "luz", name: "Luz Rey", role: null, you: false, staffProfileId: "sp-luz", account: false, groupIds: [], accessChange: null },
  ],
  withoutAccess: [],
  invitations: [invitation()],
  invite: { roles: ["coach", "manager"], sites: [{ id: "l", name: "Norte" }], classes: true },
};
const academy = { organization: { id: "org", name: "Club Marea", legalName: null, countryCode: "ES", countryLabel: "España", defaultCurrency: "EUR", defaultTimezone: "Europe/Madrid", updatedAt: "2026-12-01T10:00:00.000000Z" }, programs: [], locations: [{ id: "l", name: "Norte", timezone: "Europe/Madrid", isActive: true }, { id: "old", name: "Vieja", timezone: "Europe/Madrid", isActive: false }], locationsTruncated: false, timezoneOptions: [], locationCapacity: {} } as unknown as ClubHomeProps["home"]["academy"];
const props = (home: Partial<ClubHomeProps["home"]> = {}, extra: Partial<ClubHomeProps> = {}): ClubHomeProps => ({
  organizationId: "org", name: "Club Marea", role: "owner",
  home: { groups: GROUPS, canDress: true, missing: [], sites: [{ id: "l", name: "Norte" }], programs: [{ id: "p", name: "Rítmica" }], team: TEAM, plan: { name: "Club", gymnasts: 38, limit: 150 }, academy, ...home }, ...extra,
});

let answer: (method: string, url: string, body: Record<string, never>) => unknown;
let asked: Array<{ method: string; url: string; body?: Record<string, never>; headers: Record<string, string> }>;
const user = userEvent.setup();
beforeEach(() => {
  asked = [];
  answer = () => ({});
  router.refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const [method, body] = [init?.method ?? "GET", init?.body ? JSON.parse(String(init.body)) : undefined];
    asked.push({ method, url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    const result = answer(method, url, body);
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json({ ok: true, data: result });
  }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const said = () => screen.getAllByRole("status").map((item) => item.textContent).join("");

describe("the leotards of the club", () => {
  const dress = async (name: string, color: number) => {
    await user.click(within(screen.getByRole("group", { name: "Grupo" })).getByRole("button", { name }));
    await user.click(screen.getByRole("button", { name: LEOTARD_COLORS[color]!.name }));
  };
  const free = LEOTARD_COLORS.findIndex((color) => ![...looks.values()].some((look) => look.color.id === color.id));

  it("saves the one that changed and keeps the proposals of the others, so that none moves", async () => {
    render(<ClubHome {...props()} />);
    expect(screen.queryByRole("button", { name: /^Guardar/ })).toBeNull();
    await dress("Mini", free);
    await user.click(screen.getByRole("button", { name: "Guardar el de Mini" }));
    await waitFor(() => expect(said()).toBe("Mini ya tiene su maillot."));
    // Alevín was already chosen: it is not sent. Base 3 was only proposed: it is kept as it looks.
    expect(asked.map(({ method, url, body }) => [method, url, body!.leotard])).toEqual([
      ["PATCH", "/api/v1/owner/groups/base", { color: looks.get("base")!.color.base, cut: looks.get("base")!.cut.id }],
      ["PATCH", "/api/v1/owner/groups/mini", { color: LEOTARD_COLORS[free]!.base, cut: looks.get("mini")!.cut.id }],
    ]);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("reads them again when one fails, and then sends only what is left", async () => {
    let down = true;
    answer = (_method, url) => (down && url.endsWith("/mini") ? Response.json({ detail: "Ahora no" }, { status: 409 }) : {});
    const view = render(<ClubHome {...props()} />);
    await dress("Mini", free);
    await user.click(screen.getByRole("button", { name: /^Guardar el de/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("Ahora no");
    expect(router.refresh).toHaveBeenCalledOnce();
    view.rerender(<ClubHome {...props({ groups: GROUPS.map((item) => (item.groupId === "base" ? { ...item, chosen: true } : item)) })} />);
    down = false;
    await user.click(screen.getByRole("button", { name: /^Guardar el de/ }));
    await waitFor(() => expect(said()).toContain("Mini"));
    expect(asked.map(({ url }) => url.split("/").at(-1))).toEqual(["base", "mini", "mini"]);
  });

  it("shows what the server kept after a lost answer, and can put it back", async () => {
    answer = () => new TypeError("network");
    const view = render(<ClubHome {...props({ groups: [group("alevin", "Alevín", true)] })} />);
    await dress("Alevín", free);
    await user.click(screen.getByRole("button", { name: /^Guardar el de/ }));
    await screen.findByRole("alert");
    // It had been saved. Going back to the old one is now a change.
    const stored = { ...looks.get("alevin")!, color: LEOTARD_COLORS[free]! };
    view.rerender(<ClubHome {...props({ groups: [{ ...group("alevin", "Alevín", true), look: stored }] })} />);
    expect(screen.queryByRole("button", { name: /^Guardar/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: looks.get("alevin")!.color.name }));
    answer = () => ({});
    await user.click(screen.getByRole("button", { name: /^Guardar el de/ }));
    await waitFor(() => expect(said()).toContain("Alevín"));
    expect(asked.map(({ body }) => (body!.leotard as { color: string }).color)).toEqual([LEOTARD_COLORS[free]!.base, looks.get("alevin")!.color.base]);
  });

  it("keeps what is not saved yet when a group is created meanwhile", async () => {
    const view = render(<ClubHome {...props()} />);
    await dress("Mini", free);
    view.rerender(<ClubHome {...props({ groups: [...GROUPS, { ...group("base", "Nuevo"), groupId: "nuevo" }] })} />);
    expect(screen.getByRole("button", { name: "Guardar el de Mini" })).toBeTruthy();
  });

  it("shows them without offering what the environment, or a read-only club, cannot save", () => {
    const view = render(<ClubHome {...props({ canDress: false })} />);
    expect(screen.getByRole("group", { name: "Grupo" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Color" })).toBeNull();
    view.unmount();
    publishOwnerPlanUsage("full", { readOnly: true, planCode: "free" });
    render(<ClubHome {...props({}, { organizationId: "full" })} />);
    expect(screen.queryByRole("group", { name: "Color" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Crear un grupo|^Invitar/ })).toBeNull();
  });

  it("takes to the season of the group on the cloth, and only of the groups that can have one", async () => {
    const link = () => screen.queryByRole("link", { name: /temporada/ });
    const on = (name: string) => user.click(within(screen.getByRole("group", { name: "Grupo" })).getByRole("button", { name }));
    const { unmount } = render(<ClubHome {...props({}, { seasons: new Map([["base", true], ["mini", false]]) })} />);
    await on("Base 3");
    expect(link()!.textContent).toBe("La temporada de Base 3");
    expect(link()!.getAttribute("href")).toBe("/owner/attendance/temporada?organizationId=org&locationId=l&groupId=base");
    await on("Mini");
    expect(link()!.textContent).toBe("Preparar la temporada de Mini");
    await on("Alevín");
    expect(link()).toBeNull();
    unmount();
    // Switched off: nothing of it.
    render(<ClubHome {...props({}, { seasons: null })} />);
    await on("Base 3");
    expect(link()).toBeNull();
  });

  it("warns when two groups would look the same", async () => {
    render(<ClubHome {...props({ groups: [group("alevin", "Alevín", true), group("base", "Base 3")] })} />);
    const pick = async (from: string, name: string) => user.click(within(screen.getByRole("group", { name: from })).getByRole("button", { name }));
    await pick("Grupo", "Base 3");
    expect(screen.queryByText(/Es igual que/)).toBeNull();
    await pick("Color", looks.get("alevin")!.color.name);
    await pick("Corte", looks.get("alevin")!.cut.name);
    expect(screen.getByText("Es igual que el de Alevín")).toBeTruthy();
  });

  it("creates a group with its name and only what cannot be guessed", async () => {
    const view = render(<ClubHome {...props({ groups: [] })} />);
    await user.click(screen.getByRole("button", { name: "Crear un grupo" }));
    const form = screen.getByRole("dialog", { name: "Crear un grupo" });
    expect(within(form).queryByText("Sede")).toBeNull();
    expect(within(form).queryByText("Actividad")).toBeNull();
    await user.type(within(form).getByLabelText("Nombre"), "  Base   4 ");
    answer = () => ({ id: "base4" });
    await user.click(within(form).getByRole("button", { name: "Crear el grupo" }));
    await waitFor(() => expect(said()).toBe("Base 4 ya está creado. Ponle su maillot."));
    expect(asked[0]!.body).toEqual({ organizationId: "org", locationId: "l", programId: "p", name: "Base 4", capacity: null });
    // And it is the one to dress, not the first of the list.
    view.rerender(<ClubHome {...props({ groups: [...GROUPS, { ...group("base", "Base 4"), groupId: "base4" }] })} />);
    expect(screen.getByRole("button", { name: "Base 4" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the team", () => {
  it("says who they are by what they do", () => {
    render(<ClubHome {...props()} />);
    const lines = within(screen.getByRole("region", { name: "Equipo" })).getAllByRole("listitem").map((item) => item.textContent);
    expect(lines).toEqual([
      "TúDirección",
      "Marta GilEntrena a Base 3 y MiniQuitar acceso",
      "Luz ReyTodavía no usa la appInvitar",
      "Eva SanzFalta que acepte. Su enlace vale hasta el 30 de diciembreAnularEnlace nuevo",
    ]);
  });

  it("invites somebody with a link to pass on, shown once", async () => {
    const token = "T".repeat(43);
    answer = () => ({ token, replayed: false, invitation: { email: "eva@example.invalid" } });
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Invitar al equipo" }));
    const box = screen.getByRole("dialog", { name: "Invitar al equipo" });
    await user.type(within(box).getByLabelText("Nombre"), "Eva");
    await user.type(within(box).getByLabelText("Apellidos"), "Sanz");
    await user.type(within(box).getByLabelText("Correo con el que va a entrar"), "Eva@Example.invalid");
    await user.click(within(box).getByRole("button", { name: "Coordina" }));
    expect(within(box).getByText(/No ve las cuotas/)).toBeTruthy();
    await user.click(within(box).getByRole("button", { name: "Crear su enlace" }));
    const link = await screen.findByLabelText("Enlace de la invitación");
    expect((link as HTMLInputElement).value).toBe(`${window.location.origin}/staff/accept#token=${token}`);
    expect(asked[0]!.body).toEqual({ organizationId: "org", email: "eva@example.invalid", role: "manager", locationIds: ["l"], givenName: "Eva", familyName: "Sanz" });
    // The link never travels in the address of another site.
    expect(document.querySelector(`a[href*="${token}"]`)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Copiar el mensaje" }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain(`/staff/accept#token=${token} `);
    expect(copied).toContain("Entra con el correo eva@example.invalid.");
    expect(await screen.findByText("Copiado. Pégalo en su conversación.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Hecho" }));
    expect(document.body.innerHTML).not.toContain(token);
  });

  it("offers her groups to who trains, not to who coordinates", async () => {
    answer = () => ({ token: "T".repeat(43), replayed: false, invitation: { email: "luz@example.invalid" } });
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Invitar a Luz Rey" }));
    const hers = () => screen.queryByRole("group", { name: "Sus grupos, si ya los sabes" });
    await user.click(within(hers()!).getByRole("button", { name: "Mini" }));
    await user.click(within(hers()!).getByRole("button", { name: "Base 3" }));
    await user.click(within(hers()!).getByRole("button", { name: "Base 3" }));
    expect(within(hers()!).getByRole("button", { name: "Mini", pressed: true })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Coordina" }));
    expect(hers()).toBeNull();
    await user.click(screen.getByRole("button", { name: "Entrena" }));
    await user.type(screen.getByLabelText("Correo con el que va a entrar"), "luz@example.invalid");
    await user.click(screen.getByRole("button", { name: "Crear su enlace" }));
    await screen.findByRole("heading", { name: "El enlace de Luz Rey" });
    expect(asked[0]!.body).toMatchObject({ role: "coach", groupIds: ["mini"] });
  });

  it("invites who is already in the team by her own record", async () => {
    answer = () => ({ token: "T".repeat(43), replayed: false, invitation: { email: "luz@example.invalid" } });
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Invitar a Luz Rey" }));
    expect(screen.queryByLabelText("Nombre")).toBeNull();
    await user.type(screen.getByLabelText("Correo con el que va a entrar"), "luz@example.invalid");
    await user.click(screen.getByRole("button", { name: "Crear su enlace" }));
    await screen.findByRole("heading", { name: "El enlace de Luz Rey" });
    expect(asked[0]!.body).toMatchObject({ staffProfileId: "sp-luz", role: "coach" });
    expect(asked[0]!.body).not.toHaveProperty("givenName");
  });

  it("says what to do when the answer with the link was lost", async () => {
    let first = true;
    answer = () => {
      if (first) return (first = false), new TypeError("network");
      return { token: null, replayed: true };
    };
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Invitar a Luz Rey" }));
    await user.type(screen.getByLabelText("Correo con el que va a entrar"), "luz@example.invalid");
    await user.click(screen.getByRole("button", { name: "Crear su enlace" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Crear su enlace" }));
    await waitFor(() => expect(said()).toContain("La invitación de Luz Rey ya estaba creada. Pulsa «Enlace nuevo» junto a su nombre."));
    expect(asked[0]!.headers["idempotency-key"]).toBe(asked[1]!.headers["idempotency-key"]);
  });

  it("renews a link, and asks before cancelling it", async () => {
    answer = (method) => (method === "POST" ? { token: "R".repeat(43), replayed: false, invitation: { email: "eva@example.invalid" } } : { id: "inv", status: "revoked" });
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Enlace nuevo para Eva Sanz" }));
    await screen.findByRole("heading", { name: "El enlace de Eva Sanz" });
    expect(asked[0]).toMatchObject({ method: "POST", url: "/api/v1/owner/staff/invitations/inv/reissue", headers: { "if-match": "3" } });
    await user.click(screen.getByRole("button", { name: "Hecho" }));
    await user.click(screen.getByRole("button", { name: "Anular la invitación de Eva Sanz" }));
    expect(asked).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Sí, anular" }));
    await waitFor(() => expect(said()).toContain("La invitación de Eva Sanz ya no sirve."));
    expect(asked[1]).toMatchObject({ method: "DELETE", url: "/api/v1/owner/staff/invitations/inv?organizationId=org", headers: { "if-match": "3" } });
  });
});

describe("somebody who leaves the team", () => {
  const VERSION = `v1_${"a".repeat(64)}`;
  const seen = (extra: object = {}) => ({
    id: "marta", name: "Marta Gil", role: "coach", status: "active", version: VERSION, classes: ["Base 3", "Mini"], sessions: 9, uncovered: 7, invitations: 0, ...extra,
  });
  const out: ClubTeam = { ...TEAM, people: [TEAM.people[0]!], withoutAccess: [{ ...TEAM.people[1]!, groupIds: [], accessChange: "give" }] };
  const dialog = () => screen.getByRole("dialog");
  const open = (name = "Quitar acceso a Marta Gil") => user.click(screen.getByRole("button", { name }));

  it("says what changes before taking her access away, and only then does it", async () => {
    answer = (method) => (method === "GET" ? seen() : { id: "marta", status: "suspended", sessions: 9, uncovered: 7, replayed: false });
    render(<ClubHome {...props()} />);
    await open();
    expect(await within(dialog()).findByText(/Deja de salir en Base 3 y Mini: son 9 clases por venir\./)).toBeTruthy();
    expect(dialog().textContent).toContain("7 se quedan sin nadie");
    expect(dialog().textContent).toContain("también en el móvil");
    expect(asked.map(({ method, url }) => [method, url])).toEqual([["GET", "/api/v1/owner/staff/members/marta/access?organizationId=org"]]);
    await user.click(within(dialog()).getByRole("button", { name: "Quitar el acceso" }));
    await waitFor(() => expect(said()).toBe("Marta Gil ya no puede entrar. 7 clases se han quedado sin nadie: elige quién las da en Horario."));
    expect(asked[1]).toMatchObject({
      method: "DELETE", url: "/api/v1/owner/staff/members/marta/access?organizationId=org", headers: { "if-match": VERSION, "idempotency-key": expect.stringMatching(/^club-access:/) },
    });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("does nothing when she thinks better of it", async () => {
    answer = () => seen({ classes: [], sessions: 0, uncovered: 0 });
    render(<ClubHome {...props()} />);
    await open();
    expect(await within(dialog()).findByText("No tiene clases por venir.")).toBeTruthy();
    await user.click(within(dialog()).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it("says that the links she sent stop working", async () => {
    answer = () => seen({ role: "manager", invitations: 2 });
    render(<ClubHome {...props()} />);
    await open();
    expect(await within(dialog()).findByText(/Los 2 enlaces que ha mandado/)).toBeTruthy();
  });

  it("asks again with the same key after a lost answer, and reads her again after a refusal", async () => {
    let step = 0;
    answer = (method) => {
      if (method === "GET") return seen(step > 1 ? { version: `v1_${"c".repeat(64)}`, sessions: 10 } : {});
      step += 1;
      if (step === 1) return new TypeError("network");
      if (step === 2) return Response.json({ detail: "Su acceso ha cambiado mientras lo mirabas." }, { status: 409 });
      return { id: "marta", status: "suspended", sessions: 10, uncovered: 0, replayed: false };
    };
    render(<ClubHome {...props()} />);
    await open();
    const confirm = async () => user.click(await within(dialog()).findByRole("button", { name: "Quitar el acceso" }));
    await confirm();
    expect((await within(dialog()).findByRole("alert")).textContent).toContain("No hay conexión");
    await confirm();
    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toContain("ha cambiado"));
    expect(await within(dialog()).findByText(/son 10 clases por venir/)).toBeTruthy();
    await confirm();
    await waitFor(() => expect(said()).toContain("Marta Gil ya no puede entrar."));
    const [lost, refused, done] = asked.filter(({ method }) => method === "DELETE").map(({ headers }) => headers);
    expect(lost!["idempotency-key"]).toBe(refused!["idempotency-key"]);
    expect(done!["idempotency-key"]).not.toBe(refused!["idempotency-key"]);
    expect(done!["if-match"]).toBe(`v1_${"c".repeat(64)}`);
  });

  it("lets her try again when what changes cannot be read, and takes nothing away blind", async () => {
    let down = true;
    answer = () => (down ? new TypeError("network") : seen());
    render(<ClubHome {...props()} />);
    await open();
    await within(dialog()).findByRole("alert");
    expect(within(dialog()).queryByRole("button", { name: "Quitar el acceso" })).toBeNull();
    down = false;
    await user.click(within(dialog()).getByRole("button", { name: "Volver a intentarlo" }));
    expect(await within(dialog()).findByRole("button", { name: "Quitar el acceso" })).toBeTruthy();
  });

  it("shows who has no access apart, and gives it back saying that her classes do not come with it", async () => {
    answer = (method) => (method === "GET" ? seen({ status: "suspended", classes: [], sessions: 0, uncovered: 0 }) : { id: "marta", status: "active", sessions: 0, uncovered: 0, replayed: false });
    render(<ClubHome {...props({ team: out })} />);
    const lines = within(screen.getByRole("list", { name: "Sin acceso" })).getAllByRole("listitem").map((item) => item.textContent);
    expect(lines).toEqual(["Marta GilYa no puede entrarDevolver acceso"]);
    await open("Devolver acceso a Marta Gil");
    expect(await within(dialog()).findByText(/Sus clases no vuelven solas/)).toBeTruthy();
    await user.click(within(dialog()).getByRole("button", { name: "Devolver el acceso" }));
    await waitFor(() => expect(said()).toBe("Marta Gil ya puede entrar otra vez. Elige sus clases en Horario."));
    expect(asked[1]).toMatchObject({ method: "POST", url: "/api/v1/owner/staff/members/marta/access", body: { organizationId: "org" }, headers: { "if-match": VERSION } });
  });

  it("lets a read-only club take it away, not give it back, and says so before", async () => {
    publishOwnerPlanUsage("shut", { readOnly: true, planCode: "free" });
    answer = () => seen();
    const view = render(<ClubHome {...props({}, { organizationId: "shut" })} />);
    await open();
    expect(await within(dialog()).findByText(/solo lectura/)).toBeTruthy();
    view.unmount();
    render(<ClubHome {...props({ team: out }, { organizationId: "shut" })} />);
    expect(screen.getByRole("list", { name: "Sin acceso" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Devolver/ })).toBeNull();
  });

  it("offers it for nobody the server does not allow", () => {
    render(<ClubHome {...props({ team: { ...TEAM, people: TEAM.people.map((person) => ({ ...person, accessChange: null })) } })} />);
    expect(screen.queryByRole("button", { name: /^Quitar/ })).toBeNull();
    expect(screen.queryByRole("list", { name: "Sin acceso" })).toBeNull();
  });
});

describe("when something changes meanwhile", () => {
  it("can give one new link after another", async () => {
    answer = () => ({ token: "R".repeat(43), replayed: false, invitation: { email: "eva@example.invalid" } });
    const view = render(<ClubHome {...props()} />);
    const renew = async () => {
      await user.click(screen.getByRole("button", { name: "Enlace nuevo para Eva Sanz" }));
      await user.click(await screen.findByRole("button", { name: "Hecho" }));
    };
    await renew();
    view.rerender(<ClubHome {...props({ team: { ...TEAM, invitations: [invitation({ revision: 4 })] } })} />);
    await renew();
    const [first, second] = asked.map(({ headers }) => headers);
    expect([first!["if-match"], second!["if-match"]]).toEqual(["3", "4"]);
    expect(first!["idempotency-key"]).not.toBe(second!["idempotency-key"]);
  });

  it("reads the team again after a refusal and keeps saying why", async () => {
    answer = () => Response.json({ detail: "La invitación ha cambiado." }, { status: 409 });
    const view = render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Enlace nuevo para Eva Sanz" }));
    await screen.findByRole("alert");
    expect(router.refresh).toHaveBeenCalledOnce();
    view.rerender(<ClubHome {...props({ team: { ...TEAM, invitations: [invitation({ revision: 4 })] } })} />);
    expect(screen.getByRole("alert").textContent).toBe("La invitación ha cambiado.");
  });

  it("lets a read-only club cancel a link, and nothing else", () => {
    publishOwnerPlanUsage("closed", { readOnly: true, planCode: "free" });
    render(<ClubHome {...props({}, { organizationId: "closed" })} />);
    expect(screen.getByRole("button", { name: "Anular la invitación de Eva Sanz" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Enlace nuevo|^Invitar/ })).toBeNull();
  });

  it("says which part could not be read and shows the rest", () => {
    render(<ClubHome {...props({ groups: [], team: null, missing: ["groups", "team"] })} />);
    expect(screen.getByRole("alert").textContent).toContain("los grupos y el equipo");
    expect(screen.getByRole("button", { name: "Volver a intentarlo" })).toBeTruthy();
    expect(screen.queryByText(/Todavía no hay grupos/)).toBeNull();
    expect(screen.getByRole("region", { name: "Tu plan" })).toBeTruthy();
  });
});

describe("the rest of the club", () => {
  it("shows the plan and the data only to who has them", () => {
    const view = render(<ClubHome {...props()} />);
    expect(screen.getByText("38 de 150 gimnastas")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Datos del club" })).getByText("Norte")).toBeTruthy();
    view.unmount();
    render(<ClubHome {...props({ team: null, plan: null, academy: null }, { role: "manager" })} />);
    for (const name of ["Equipo", "Tu plan", "Datos del club"]) expect(screen.queryByRole("region", { name })).toBeNull();
    expect(screen.queryByRole("link", { name: /Sedes|Descargar/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Acceso y avisos de las familias" })).toBeTruthy();
  });

  it("changes the name with the version it read", async () => {
    render(<ClubHome {...props()} />);
    await user.click(screen.getByRole("button", { name: "Cambiar los datos" }));
    const name = screen.getByLabelText("Nombre");
    await user.clear(name);
    await user.type(name, "Club Marea Alta");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(said()).toContain("Datos del club guardados."));
    expect(asked[0]!.body).toEqual({ organizationId: "org", expectedUpdatedAt: "2026-12-01T10:00:00.000000Z", name: "Club Marea Alta", legalName: null });
  });
});

describe("the families that sign in", () => {
  const families = { total: 40, inside: 5, waiting: 2, toInvite: 30, noEmail: 3, locationId: "l" };

  it("invites them a few at a time, and says how it ended", async () => {
    const batches = [{ invited: 20, emailed: 20, remaining: 10 }, { invited: 10, emailed: 9, remaining: 0 }];
    answer = (method) => (method === "POST" ? { action: "invite_all", replayed: false, link: null, emailSent: null, invitationId: null, counts: { skippedNoEmail: 3, skippedExisting: 7, ...batches.shift() } } : {});
    render(<ClubHome {...props({}, { families })} />);
    expect(screen.getByText("5 de 40 personas ya tienen acceso")).toBeTruthy();
    expect(screen.getByText("3 personas sin correo: no se les puede invitar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Invitar a 30 personas" }));
    expect(screen.getByText("¿Invitar a 30 personas?")).toBe(document.activeElement);
    const sent = () => asked.filter(({ url }) => url === "/api/v1/owner/family-access");
    expect(sent()).toHaveLength(0);
    await user.dblClick(screen.getByRole("button", { name: "Sí, invitar" }));
    await waitFor(() => expect(said()).toContain("Invitadas 30 personas. Un correo no ha salido: mándale otro enlace desde la ficha de su gimnasta."));
    expect(sent().map(({ body }) => body)).toEqual(Array(2).fill({ organizationId: "org", locationId: "l", action: "invite_all", grantViewAthletes: true }));
    expect(new Set(sent().map(({ headers }) => headers["idempotency-key"])).size).toBe(2);
  });

  const counts = (invited: number, emailed: number, remaining: number) => ({ action: "invite_all", replayed: false, link: null, counts: { invited, emailed, remaining } });
  const start = async (answers: unknown[]) => {
    answer = (method) => (method === "POST" ? answers.shift() : {});
    render(<ClubHome {...props({}, { families })} />);
    await user.click(screen.getByRole("button", { name: "Invitar a 30 personas" }));
    await user.click(screen.getByRole("button", { name: "Sí, invitar" }));
  };

  it("goes on with the same request when the answer is lost halfway", async () => {
    await start([counts(20, 20, 10), new Error("no signal"), { ...counts(10, 0, 0), replayed: true }]);
    await user.click(await screen.findByRole("button", { name: "Volver a intentarlo" }));
    await waitFor(() => expect(said()).toContain("Invitadas 30 personas. No sabemos si han salido todos los correos"));
    const keys = asked.filter(({ method }) => method === "POST").map(({ headers }) => headers["idempotency-key"]);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[2]);
  });

  it("stops when no e-mail leaves, instead of leaving everybody invited", async () => {
    await start([counts(20, 0, 10)]);
    await waitFor(() => expect(said()).toContain("Hemos parado: quedan 10 personas por invitar."));
    expect(asked.filter(({ method }) => method === "POST")).toHaveLength(1);
  });

  it("is not there for who does not run it, nor in a club without families", () => {
    const { rerender } = render(<ClubHome {...props()} />);
    expect(screen.queryByRole("heading", { name: "Familias" })).toBeNull();
    rerender(<ClubHome {...props({}, { families: { ...families, total: 0 } })} />);
    expect(screen.queryByRole("heading", { name: "Familias" })).toBeNull();
  });
});
