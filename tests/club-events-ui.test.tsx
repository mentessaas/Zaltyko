// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/evento",
}));
// The frame of the public pages has its own tests.
vi.mock("@/components/club/web/WebFrame", () => ({
  WebFrame: ({ children }: { children: React.ReactNode }) => children,
  Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  webWidth: "",
}));

import { EventDoor } from "@/components/club/events/EventDoor";
import { EventsHome } from "@/components/club/events/EventsHome";
import { JoinedEvent } from "@/components/club/events/JoinedEvent";
import { OrganisedEvent } from "@/components/club/events/OrganisedEvent";
import type { JoinedEvent as Joined } from "@/modules/club-events/application/joined";
import type { OrganisedEvent as Organised } from "@/modules/club-events/application/organiser";
import { DATA_CONFIRM_VERSION, type EventPoster } from "@/modules/club-events/domain/club-event";

const ORG = "a0000000-0000-4000-8000-000000000001";
const EVENT = "a0000000-0000-4000-8000-000000000002";
const TOKEN = "t".repeat(43);
const categories = [
  {
    id: "ale",
    name: "Alevín",
    bornFrom: 2015,
    bornTo: 2016,
    places: null,
    programme: ["Suelo", "Salto"],
    ranked: true,
    groups: 1,
    passOf: null,
    passesOn: null,
    passesAt: null,
  },
  {
    id: "inf",
    name: "Infantil",
    bornFrom: 2012,
    bornTo: 2014,
    places: 2,
    programme: [],
    ranked: true,
    groups: 1,
    passOf: null,
    passesOn: null,
    passesAt: null,
  },
];
const poster: EventPoster = {
  kind: "friendly",
  discipline: "gaf",
  title: "Amistoso de primavera",
  organiser: "Club Marea",
  organiserCountry: "España",
  logoUrl: null,
  startsOn: "2027-03-13",
  endsOn: "2027-03-13",
  startsAt: "10:00",
  place: "Pabellón Marea",
  closesOn: "2027-02-28",
  priceCents: 1250,
  teamPriceCents: null,
  currency: "EUR",
  places: null,
  clubPlaces: null,
  asksJudge: false,
  details: null,
  contact: null,
  categories,
};
const entry = (id: string, more: object = {}) => ({
  id,
  revision: 1,
  givenName: id,
  familyName: "Ruiz",
  birthYear: 2015,
  coachName: null,
  categoryId: "ale",
  team: null,
  order: null,
  scores: [null, null],
  status: "sent" as const,
  ...more,
});
const organised = (more: Partial<Organised> = {}): Organised => ({
  id: EVENT,
  revision: 1,
  poster,
  status: "open",
  over: false,
  taking: true,
  checked: true,
  showsNames: true,
  orderPublished: false,
  resultsPublished: false,
  teamCounts: 3,
  linkToken: TOKEN,
  categories,
  clubs: [],
  changes: [],
  ownParticipationId: null,
  ...more,
});
const joined = (more: Partial<Joined> = {}): Joined => ({
  id: "p",
  poster,
  status: "open",
  over: false,
  open: true,
  taking: true,
  own: false,
  abroad: false,
  ownEventId: null,
  confirmed: false,
  paid: false,
  judge: null,
  categories,
  entries: [],
  changes: [],
  going: 0,
  teams: [],
  gymnasts: [
    {
      id: "g1",
      name: "Alma Vidal",
      birthYear: 2015,
      groups: [{ id: "peques", name: "Peques" }],
      inside: [],
    },
    { id: "g2", name: "Carla Ibáñez", birthYear: null, groups: [], inside: [] },
  ],
  coaches: [{ id: "c1", name: "Marta Sanz" }],
  ...more,
});
const bodies = () =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url, init]) => [
      String(url),
      JSON.parse(String(init!.body)),
    ]);
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const answers = (data: unknown = { saved: true }) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ ok: true, data }))
  );

beforeEach(() => {
  vi.clearAllMocks();
  answers();
  // jsdom has no window of its own for a dialog.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  window.sessionStorage.clear();
});

describe("the events of a club", () => {
  const home = (more: Partial<Parameters<typeof EventsHome>[0]> = {}) =>
    render(
      <EventsHome
        organizationId={ORG}
        mayWrite
        checked
        today="2026-12-28"
        currency="EUR"
        country="ES"
        disciplines={["gr"]}
        organised={[]}
        joined={[]}
        {...more}
      />
    );
  const one = {
    id: EVENT,
    kind: "friendly" as const,
    title: "Amistoso",
    startsOn: "2027-03-13",
    endsOn: "2027-03-13",
    place: "Casa",
    status: "open" as const,
    over: false,
  };

  it("only a checked club is offered to create one; the rest are told what to do", () => {
    home();
    expect(
      screen.getByRole("button", { name: "Crear un evento" })
    ).toBeTruthy();
    cleanup();
    home({ checked: false });
    expect(
      screen.queryByRole("button", { name: "Crear un evento" })
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Escribir a Zaltyko" })
        .getAttribute("href")
    ).toMatch(/^mailto:hola@zaltyko\.com/);
    cleanup();
    home({ mayWrite: false });
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("puts the next ones first and what is over apart, with what waits for her", () => {
    home({
      organised: [
        {
          ...one,
          id: "late",
          title: "Verano",
          startsOn: "2027-07-01",
          endsOn: "2027-07-01",
          clubs: 0,
          waiting: 0,
          inside: 0,
        },
        { ...one, clubs: 2, waiting: 3, inside: 1 },
        {
          ...one,
          id: "old",
          title: "Viejo",
          over: true,
          clubs: 1,
          waiting: 0,
          inside: 4,
        },
      ],
      joined: [
        {
          ...one,
          id: "p",
          title: "Fuera",
          startsOn: "2027-05-01",
          endsOn: "2027-05-01",
          organiser: "Otro club",
          entries: 0,
        },
      ],
    });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "3 eventos por delante"
    );
    const links = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")!.split("?")[0]);
    expect(links).toEqual([
      `/owner/eventos/${EVENT}`,
      "/owner/eventos/apuntado/p",
      "/owner/eventos/late",
      "/owner/eventos/old",
    ]);
    expect(screen.getByText("3 gimnastas por mirar")).toBeTruthy();
  });
  it("the form says what is missing, and sends the price in cents and the last day when she leaves it", async () => {
    answers({ id: EVENT });
    home();
    press("Crear un evento");
    press("Crear el evento");
    expect(screen.getByRole("alert").textContent).toBe(
      "Ponle nombre al evento."
    );
    const write = (label: string | RegExp, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    write("Cómo se llama", "Amistoso");
    expect(screen.getByRole("alert").textContent).toBe("");
    write("Día", "2027-03-13");
    write("Se apuntan hasta el", "2027-03-01");
    write("Dónde es", "Casa");
    write(/Precio por gimnasta/, "doce");
    press("Crear el evento");
    expect(screen.getByRole("alert").textContent).toBe(
      "El precio va así: 12 o 12,50."
    );
    // It was closed: she is taken to it.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByLabelText(/Precio por gimnasta/)
      )
    );
    expect(document.activeElement!.closest("details")!.open).toBe(true);
    write(/Precio por gimnasta/, "12,50");
    press("Crear el evento");
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/owner/eventos/${EVENT}?organizationId=${ORG}`
      )
    );
    expect(bodies()).toEqual([
      [
        "/api/v1/owner/events",
        expect.objectContaining({
          endsOn: "2027-03-13",
          priceCents: 1250,
          teamPriceCents: null,
          categories: [
            {
              name: "Categoría única",
              bornFrom: null,
              bornTo: null,
              places: null,
              programme: [],
              ranked: true,
            },
          ],
        }),
      ],
    ]);
  });
});

describe("the club that organises", () => {
  const clubs = [
    {
      id: "c1",
      name: "Los Olivos",
      own: false,
      paid: false,
      judge: null,
      entries: [entry("Alma"), entry("June", { birthYear: 2017 })],
    },
    {
      id: "c2",
      name: "El Puerto",
      own: false,
      paid: false,
      judge: null,
      entries: [
        entry("Vega", {
          status: "accepted",
          categoryId: "inf",
          birthYear: 2013,
        }),
        entry("Noa", { status: "withdrawn" }),
      ],
    },
  ];
  const show = (more: Partial<Organised> = {}, mayWrite = true) =>
    render(
      <OrganisedEvent
        organizationId={ORG}
        country="ES"
        disciplines={["gaf"]}
        mayWrite={mayWrite}
        today="2026-12-28"
        event={organised(more)}
      />
    );

  it("whoever may change it is told where the logo of the poster goes, until there is one", () => {
    const link = () => screen.queryByRole("link", { name: "Ajustes" });
    show();
    expect(link()?.getAttribute("href")).toBe(
      `/owner/settings?organizationId=${ORG}`
    );
    cleanup();
    show({}, false);
    expect(link()).toBeNull();
    cleanup();
    show({ poster: { ...poster, logoUrl: "https://example.invalid/l.png" } });
    expect(link()).toBeNull();
  });
  it("all of them are in, she touches the ones that are not, and both answers go with what she saw", async () => {
    show({
      clubs: [
        {
          ...clubs[0]!,
          entries: clubs[0]!.entries.map((one) => ({
            ...one,
            categoryId: "inf",
          })),
        },
        clubs[1]!,
      ],
    });
    // Infantil has two places and one is taken.
    expect(screen.getByText("Infantil: 2 nombres, queda 1 plaza")).toBeTruthy();
    press(/June/);
    expect(screen.getByText("Infantil: 1 nombre, queda 1 plaza")).toBeTruthy();
    cleanup();
    show({ clubs });
    expect(
      screen.getByText("Por su año, esta no es su categoría")
    ).toBeTruthy();
    press(/June/);
    press("Aceptar 1 y dejar fuera 1");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    const url = `/api/v1/owner/events/${EVENT}`;
    expect(bodies()).toEqual([
      [
        url,
        {
          organizationId: ORG,
          action: "accept",
          entries: [{ id: "Alma", revision: 1 }],
        },
      ],
      [
        url,
        {
          organizationId: ORG,
          action: "refuse",
          entries: [{ id: "June", revision: 1 }],
        },
      ],
    ]);
  });
  it("when accepting is refused, nobody is told that she is out, and the reason is said", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ detail: "No caben." }, { status: 409 }))
    );
    show({ clubs });
    press(/June/);
    press("Aceptar 1 y dejar fuera 1");
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("region", { name: "2 gimnastas por mirar" })
        ).getByRole("alert").textContent
      ).toBe("No caben.")
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("the list has who is in, and crossed out who withdrew", () => {
    show({ clubs });
    const list = screen.getByRole("region", { name: "1 gimnasta dentro" });
    expect(within(list).getByText("Noa Ruiz").tagName).toBe("S");
    expect(within(list).queryByText("Alma Ruiz")).toBeNull();
    expect(within(list).getByText("Infantil, 1 de 2")).toBeTruthy();
  });
  it("whoever coordinates reads and changes nothing", () => {
    show({ clubs, linkToken: null }, false);
    expect(
      screen.queryByRole("button", {
        name: /Aceptar|Sacar|Quitar|pagado|enlace|Cambiar|Cancelar|Bajar/,
      })
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Imprimir" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Alma/ })).toHaveProperty(
      "disabled",
      true
    );
  });
  it("cancelled or past the date there are no names and nothing to press", () => {
    const empty = clubs.map((club) => ({
      ...club,
      entries: club.entries.map((one) => ({
        ...one,
        givenName: null,
        familyName: null,
        birthYear: null,
      })),
    }));
    show({
      clubs: empty,
      showsNames: false,
      over: true,
      taking: false,
      linkToken: null,
    });
    expect(
      screen.getByRole("region", { name: "Vino 1 club" }).textContent
    ).toContain("30 días después");
    expect(
      screen.queryByRole("button", {
        name: /Pasar el enlace|Cambiar algo|Quitar|Imprimir/,
      })
    ).toBeNull();
    expect(document.body.textContent).not.toContain("null");
  });
  it("taking one out asks first, and a list of hundreds goes in parts", async () => {
    show({ clubs });
    press("Sacar a Vega Ruiz");
    expect(document.activeElement?.textContent).toBe("¿Sacar a Vega Ruiz?");
    expect(fetch).not.toHaveBeenCalled();
    press("Sí, sacar");
    await waitFor(() =>
      expect(bodies().map(([, body]) => body.action)).toEqual(["refuse"])
    );
    cleanup();
    vi.mocked(fetch).mockClear();
    show({
      clubs: [
        {
          ...clubs[0]!,
          entries: Array.from({ length: 510 }, (_, n) => entry(`G${n}`)),
        },
      ],
    });
    // By its text: looking for a role among hundreds is slow here.
    fireEvent.click(screen.getByText("Aceptar 510 gimnastas"));
    await waitFor(() =>
      expect(bodies().map(([, body]) => body.entries.length)).toEqual([500, 10])
    );
  });
  it("past the closing day it offers neither the link nor opening it again", () => {
    render(
      <OrganisedEvent
        organizationId={ORG}
        country="ES"
        disciplines={["gaf"]}
        mayWrite
        today="2027-03-02"
        event={organised({ taking: false })}
      />
    );
    expect(
      screen.queryByRole("button", { name: /Pasar el enlace|inscripción/ })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Cancelar el evento" })
    ).toBeTruthy();
  });
  it("cancelling asks first", async () => {
    show();
    press("Cancelar el evento");
    expect(fetch).not.toHaveBeenCalled();
    press("Sí, cancelarlo");
    await waitFor(() =>
      expect(bodies()).toEqual([
        [
          `/api/v1/owner/events/${EVENT}`,
          { organizationId: ORG, action: "cancel" },
        ],
      ])
    );
  });
  it("the link goes in the message, after the «#»", () => {
    show();
    press("Pasar el enlace");
    expect(
      (screen.getByLabelText("El mensaje") as HTMLTextAreaElement).value
    ).toContain(`/evento#${TOKEN}`);
    expect(
      screen
        .getByRole("link", { name: "Mandar por WhatsApp" })
        .getAttribute("href")
    ).toContain(encodeURIComponent(`/evento#${TOKEN}`));
  });
});

describe("the order and the scores", () => {
  const scored = (
    id: string,
    order: number | null,
    scores: (number | null)[],
    more: object = {}
  ) => entry(id, { status: "accepted", order, scores, ...more });
  const show = (
    entries: ReturnType<typeof entry>[],
    more: Partial<Organised> = {}
  ) =>
    render(
      <OrganisedEvent
        organizationId={ORG}
        country="ES"
        disciplines={["gaf"]}
        mayWrite
        today="2026-12-28"
        event={organised({
          clubs: [
            {
              id: "c1",
              name: "Los Olivos",
              own: false,
              paid: false,
              judge: null,
              entries,
            },
          ],
          ...more,
        })}
      />
    );
  const open = (title: string) => {
    const box = screen
      .getByText(title, { selector: "span" })
      .closest("details")!;
    box.open = true;
    fireEvent(box, new Event("toggle"));
    return within(box);
  };

  it("draws first, shows later, and in artistic each group says where it starts", async () => {
    show([
      scored("Alma", null, [null, null]),
      scored("Bruna", null, [null, null]),
    ]);
    const box = open("Orden de paso");
    expect(
      box.queryByRole("button", { name: "Enseñarlo a los clubes" })
    ).toBeNull();
    fireEvent.change(box.getByLabelText("Empieza a las"), {
      target: { value: "10:00" },
    });
    fireEvent.change(box.getByLabelText("Grupos"), { target: { value: "2" } });
    fireEvent.click(box.getByRole("button", { name: "Guardar las horas" }));
    await waitFor(() =>
      expect(bodies()[0]![1]).toMatchObject({
        action: "schedule",
        categories: [
          { id: "ale", passesOn: "2027-03-13", passesAt: "10:00", groups: 2 },
          { id: "inf" },
        ],
      })
    );
    cleanup();
    const rotating = [
      {
        ...categories[0]!,
        groups: 2,
        passOf: 2,
        passesOn: "2027-03-13",
        passesAt: "10:00",
      },
      categories[1]!,
    ];
    show([scored("Alma", 2, [null, null]), scored("Bruna", 1, [null, null])], {
      categories: rotating,
      orderPublished: true,
    });
    const shown = open("Orden de paso");
    expect(shown.getByText("Grupo 1. Empieza en Suelo")).toBeTruthy();
    expect(shown.getByText("Grupo 2. Empieza en Salto")).toBeTruthy();
    expect(shown.getByLabelText("Grupos")).toHaveProperty("disabled", true);
    expect(shown.queryByRole("button", { name: /Sortear|Subir/ })).toBeNull();
  });

  it("a score that is not one goes nowhere, and what she types while saving stays", async () => {
    let answer = (_: Response) => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((done) => (answer = done)))
    );
    show([
      scored("Alma", 1, [12_000, null]),
      scored("Bruna", 2, [11_000, 11_000]),
    ]);
    const box = open("Notas y puestos");
    const field = (name: string) =>
      box.getByLabelText(name) as HTMLInputElement;
    expect(field("Suelo de Alma Ruiz").value).toBe("12,000");
    fireEvent.change(field("Salto de Alma Ruiz"), {
      target: { value: "doce" },
    });
    fireEvent.click(box.getByRole("button", { name: "Guardar las notas" }));
    expect(box.getByRole("alert").textContent).toBe(
      "La nota de Alma Ruiz no se entiende. Va así: 12,350."
    );
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(field("Salto de Alma Ruiz"), {
      target: { value: "11,5" },
    });
    fireEvent.click(box.getByRole("button", { name: "Guardar las notas" }));
    await waitFor(() =>
      expect(bodies()[0]![1]).toMatchObject({
        action: "score",
        scores: [{ entryId: "Alma", line: 1, score: 11_500 }],
      })
    );
    fireEvent.change(field("Suelo de Bruna Ruiz"), { target: { value: "10" } });
    answer(Response.json({ ok: true, data: { saved: true } }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(field("Suelo de Bruna Ruiz").value).toBe("10");
  });

  it("the teams of artistic add up with the scores that count", () => {
    const team = ["Alma", "Bruna", "Carla"].map((name, index) =>
      scored(name, index + 1, [10_000, 10_000], { team: "Equipo A" })
    );
    show(team);
    expect(
      open("Notas y puestos").getByText(/^1\. Equipo A, Los Olivos$/)
    ).toBeTruthy();
    cleanup();
    show(team.slice(0, 2));
    expect(
      open("Notas y puestos").getByText(
        "Todavía ningún equipo tiene bastantes notas."
      )
    ).toBeTruthy();
  });
});

describe("the club that goes", () => {
  const show = (more: Partial<Joined> = {}, mayWrite = true) =>
    render(
      <JoinedEvent
        organizationId={ORG}
        clubName="Los Olivos"
        mayWrite={mayWrite}
        event={joined(more)}
        looks={{}}
      />
    );

  it("reads the exact lines and says that the families know before a name leaves", async () => {
    show();
    press("Apuntar gimnastas");
    press(/Alma Vidal/);
    press(/Carla Ibáñez/);
    press("Seguir con 2 gimnastas");
    expect(screen.getByRole("alert").textContent).toBe(
      "Falta el año de nacimiento de Carla Ibáñez."
    );
    const year = screen.getByLabelText("Año en que nació");
    await waitFor(() => expect(document.activeElement).toBe(year));
    // No category takes this one: the club chooses. The next one has only one, and it is chosen for her.
    fireEvent.change(year, { target: { value: "2009" } });
    press("Seguir con 2 gimnastas");
    expect(screen.getByRole("alert").textContent).toBe(
      "Elige la categoría de Carla Ibáñez."
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Categoría"))
    );
    fireEvent.change(year, { target: { value: "2013" } });
    press("Seguir con 2 gimnastas");
    expect(screen.getByText("Alma Vidal, 2015")).toBeTruthy();
    expect(screen.getByText("Carla Ibáñez, 2013")).toBeTruthy();
    press("Mandar 2 nombres");
    expect(screen.getByRole("alert").textContent).toBe(
      "Marca la casilla para poder mandarlo."
    );
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("¿Quién va con el grupo?"), {
      target: { value: "c1" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    press("Mandar 2 nombres");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(bodies()).toEqual([
      [
        "/api/v1/owner/joined-events/p",
        {
          organizationId: ORG,
          action: "send",
          confirm: { version: DATA_CONFIRM_VERSION, organiser: "Club Marea" },
          coachId: "c1",
          team: null,
          gymnasts: [
            { athleteId: "g1", categoryId: "ale", birthYear: null },
            { athleteId: "g2", categoryId: "inf", birthYear: 2013 },
          ],
        },
      ],
    ]);
  });
  it("says in which country they will be, and warns when it is under another law", () => {
    const review = (more: Partial<Joined>) => {
      cleanup();
      show({ confirmed: true, ...more });
      press("Apuntar gimnastas");
      press(/Alma Vidal/);
      press("Seguir con 1 gimnasta");
    };
    review({});
    expect(screen.getByText("Club Marea (España)")).toBeTruthy();
    expect(screen.queryByText(/Unión Europea/)).toBeNull();
    review({ abroad: true, poster: { ...poster, organiserCountry: "México" } });
    expect(screen.getByText("Club Marea (México)")).toBeTruthy();
    expect(screen.getByText(/está fuera de la Unión Europea\. Antes de mandar/)).toBeTruthy();
    review({ abroad: true, poster: { ...poster, organiserCountry: null } });
    expect(screen.getByText(/No sabemos en qué país está ese club/)).toBeTruthy();
  });
  it("a refusal of the server stays in the window with what she had chosen", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ detail: "Ya ha pasado el plazo." }, { status: 409 })
      )
    );
    show({ confirmed: true });
    press("Apuntar gimnastas");
    press(/Alma Vidal/);
    press("Seguir con 1 gimnasta");
    press("Mandar 1 nombre");
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "Ya ha pasado el plazo."
      )
    );
    expect(screen.getByText("Alma Vidal, 2015")).toBeTruthy();
  });
  it("a club reads when its gymnast passes, her place and what she was given in each apparatus", () => {
    show({
      categories: [
        { ...categories[0]!, programme: ["Manos libres", "Pelota", "Mazas"] },
      ],
      entries: [
        {
          id: "e1",
          revision: 2,
          name: "Alma Vidal",
          birthYear: 2015,
          coachName: null,
          categoryId: categories[0]!.id,
          team: null,
          status: "accepted",
          passes: { order: 3, of: 12, group: null, place: 3, startsWith: null },
          result: { scores: [12_350, null, 9_000], total: 21_350, place: 2 },
          nowSays: null,
        },
      ],
    });
    expect(screen.getByText("Orden de salida: 3 de 12")).toBeTruthy();
    expect(screen.getByText("Puesto 2, con 21,350")).toBeTruthy();
    const read = (name: string) =>
      screen.getByText(name, { selector: "dt" }).nextSibling?.textContent;
    expect(["Manos libres", "Pelota", "Mazas"].map(read)).toEqual([
      "12,350",
      "–",
      "9,000",
    ]);
  });
  it("the logo of the organiser goes on the poster when it has one", () => {
    show();
    expect(screen.queryByRole("img", { name: /Logo/ })).toBeNull();
    cleanup();
    show({
      poster: { ...poster, logoUrl: "https://example.invalid/logo.png" },
    });
    expect(
      screen.getByRole("img", { name: "Logo de Club Marea" })
    ).toBeTruthy();
  });
  it("whoever only reads is not told that the time is over", () => {
    show({ taking: false }, false);
    expect(
      screen.getByText(
        "Quien dirige el club, o lleva la administración, puede apuntar gimnastas."
      )
    ).toBeTruthy();
    cleanup();
    show({ taking: false, open: false });
    expect(
      screen.getByText(
        "Ahora no se puede apuntar a nadie más. Habla con quien lo organiza."
      )
    ).toBeTruthy();
  });
  it("tells what has changed, what each one is and what to send again, and nothing of other clubs", () => {
    show({
      changes: [
        {
          at: "2026-12-28T10:00:00Z",
          changes: [{ field: "place", before: "Uno", after: "Dos" }],
        },
      ],
      entries: [
        {
          id: "e1",
          revision: 1,
          name: "Alma Vidal",
          birthYear: 2015,
          coachName: null,
          categoryId: "ale",
          status: "accepted",
          team: null,
          passes: null,
          result: null,
          nowSays: "Alma Vidal Ortega, 2015",
        },
        {
          id: "e2",
          revision: 1,
          name: "Vega Luque",
          birthYear: 2013,
          coachName: null,
          categoryId: "inf",
          status: "refused",
          team: null,
          passes: null,
          result: null,
          nowSays: null,
        },
      ],
    });
    expect(
      screen.getByRole("region", { name: "Ha cambiado el lugar" }).textContent
    ).toContain("Dos (antes, Uno)");
    expect(
      screen.getByRole("region", { name: "Lleváis 1 gimnasta" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Mandar lo de ahora" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Quitar de la lista a Vega Luque" })
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d+ clubes|plazas libres/);
  });
});

describe("the link of an event", () => {
  const arrive = (hash = `#${TOKEN}`) =>
    window.history.replaceState(null, "", `/evento${hash}`);
  const open = (more: Partial<Parameters<typeof EventDoor>[0]> = {}) =>
    render(<EventDoor signedIn={false} clubs={[]} {...more} />);

  it("takes the secret out of the address, reads the poster and keeps the link while she signs in", async () => {
    answers({ poster, taking: true });
    arrive();
    open();
    await screen.findByRole("heading", {
      level: 1,
      name: "Amistoso de primavera",
    });
    expect(window.location.hash).toBe("");
    expect(bodies()).toEqual([["/api/public/event-poster", { token: TOKEN }]]);
    const enter = screen.getByRole("link", { name: "Entrar" });
    expect(enter.getAttribute("href")).toBe("/auth/login?next=%2Fevento");
    enter.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(enter);
    cleanup();
    // Back from signing in, without the secret in the address.
    arrive("");
    open({ signedIn: true, clubs: [{ id: ORG, name: "Los Olivos" }] });
    await screen.findByText("¿Va Los Olivos?");
    answers({ id: "p" });
    press("Apuntar al club");
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/owner/eventos/apuntado/p?organizationId=${ORG}`
      )
    );
    expect(bodies()).toEqual([
      ["/api/v1/owner/joined-events", { organizationId: ORG, token: TOKEN }],
    ]);
  });
  it("reloading or going back finds the event again, until the server says that it is gone", async () => {
    answers({ poster, taking: true });
    arrive();
    open();
    await screen.findByText("¿Va tu club?");
    cleanup();
    open();
    await screen.findByText("¿Va tu club?");
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ detail: "No encontramos ese evento." }, { status: 404 })
      )
    );
    open();
    await screen.findByText("Este enlace no funciona");
    expect(window.sessionStorage.length).toBe(0);
  });
  it("another link pasted over this one opens the other event", async () => {
    answers({ poster, taking: true });
    arrive();
    open();
    await screen.findByText("¿Va tu club?");
    arrive(`#${"u".repeat(43)}`);
    fireEvent(window, new HashChangeEvent("hashchange"));
    await waitFor(() =>
      expect(bodies().at(-1)).toEqual([
        "/api/public/event-poster",
        { token: "u".repeat(43) },
      ])
    );
    expect(window.location.hash).toBe("");
    await screen.findByText("¿Va tu club?");
  });
  it("a link that is wrong or does not work says the same, and a cut connection lets her try again", async () => {
    // This tab had another event open: a link that was cut never shows that one.
    window.sessionStorage.setItem("zaltyko:event-link", TOKEN);
    arrive("#corto");
    open();
    await screen.findByText("Este enlace no funciona");
    expect(fetch).not.toHaveBeenCalled();
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ detail: "No encontramos ese evento." }, { status: 404 })
      )
    );
    arrive();
    open();
    await screen.findByText("Este enlace no funciona");
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("fetch")))
    );
    arrive();
    open();
    await screen.findByText("No hemos podido abrirlo");
    answers({ poster, taking: false });
    press("Probar otra vez");
    await screen.findByText("Ya no se puede apuntar nadie");
  });
  it("whoever does not run a club is told who can", async () => {
    answers({ poster, taking: true });
    arrive();
    open({ signedIn: true });
    await screen.findByText("Lo apunta la dirección");
    expect(
      screen.queryByRole("button", { name: "Apuntar al club" })
    ).toBeNull();
  });
});
