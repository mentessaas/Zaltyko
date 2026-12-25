// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ClubNotices, type ClubNoticesProps, type SentNotice } from "@/components/club/notices/ClubNotices";

const gymnast = (name: string, answer: "yes" | "no" | null, reachable = true) => ({
  athleteId: name,
  name,
  answer,
  reachable,
});
const sent = (extra: Partial<SentNotice> = {}): SentNotice => ({
  id: "n1",
  title: "Torneo de Reyes",
  body: "¿Viene al torneo?",
  to: "Base 3",
  when: "hoy a las 10:00",
  locationId: "north",
  read: 1,
  people: 4,
  question: {
    closesAt: "2026-12-28T22:59:00Z",
    timezone: "Europe/Madrid",
    open: true,
    remindedAt: null,
    canRemind: true,
    lastDay: "lunes 28 de diciembre",
    remindTomorrow: false,
    gymnasts: [
      gymnast("Alma Ruiz", "yes"),
      gymnast("Vera Gil", "no"),
      gymnast("Noa Paz", null),
      gymnast("Iris Sol", null, false),
    ],
  },
  ...extra,
});
const props = (extra: Partial<ClubNoticesProps> = {}): ClubNoticesProps => ({
  organizationId: "org",
  sites: [{ id: "north", name: "Norte" }],
  groups: [{ id: "base", name: "Base 3", locationId: "north" }],
  classes: [{ id: "class", name: "Clase de Base", locationId: "north" }],
  sent: [],
  days: { first: "2026-12-24", usual: "2026-12-27", last: "2027-02-22" },
  ...extra,
});

let answer: () => unknown;
let asked: Array<{
  url: string;
  key: string | null;
  body: Record<string, unknown>;
}>;
const user = userEvent.setup();
beforeEach(() => {
  asked = [];
  answer = () => ({ recipients: 3 });
  router.refresh.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      asked.push({
        url,
        key: new Headers(init?.headers).get("idempotency-key"),
        body: JSON.parse(String(init?.body)),
      });
      const result = answer();
      if (result instanceof Error) throw result;
      return result instanceof Response ? result : Response.json({ ok: true, data: result });
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const press = (name: string) => user.click(screen.getByRole("button", { name }));
const write = async () => {
  await user.type(screen.getByLabelText("Título"), "Cerramos el lunes");
  await user.type(screen.getByLabelText("Mensaje"), "Es festivo.");
};

describe("writing to the families", () => {
  it("offers the assistant only when it is there", () => {
    const { unmount } = render(<ClubNotices {...props()} />);
    expect(screen.queryByRole("link", { name: /ayudante/u })).toBeNull();
    unmount();
    render(<ClubNotices {...props({ assistant: true })} />);
    expect(screen.getByRole("link", { name: "Que lo escriba el ayudante" }).getAttribute("href")).toBe("/owner/ayudante?organizationId=org&hacer=aviso");
  });

  it("to the whole club, and says how many it reached", async () => {
    render(<ClubNotices {...props()} />);
    await press("Todo el club");
    await write();
    await press("Enviar a todo el club");
    expect(asked).toEqual([
      {
        url: "/api/v1/owner/family-notices",
        key: expect.any(String),
        body: {
          organizationId: "org",
          locationId: "north",
          target: { kind: "site" },
          title: "Cerramos el lunes",
          body: "Es festivo.",
          question: null,
        },
      },
    ]);
    expect(screen.getByRole("status").textContent).toBe("Enviado a 3 personas de todo el club.");
    expect(router.refresh).toHaveBeenCalled();
    expect((screen.getByLabelText("Título") as HTMLInputElement).value).toBe("");
  });

  it("asks for yes or no until a day, to one group", async () => {
    render(<ClubNotices {...props()} />);
    await press("Base 3");
    await write();
    await user.click(screen.getByRole("checkbox", { name: /Que contesten/ }));
    expect((screen.getByLabelText("Último día para contestar") as HTMLInputElement).value).toBe("2026-12-27");
    await press("Enviar a Base 3");
    expect(asked[0]!.body).toMatchObject({
      target: { kind: "group", groupId: "base" },
      question: { lastDay: "2026-12-27" },
    });
  });

  it("does not send without saying to whom, and one class unpicks the group", async () => {
    render(<ClubNotices {...props()} />);
    await write();
    await press("Enviar");
    expect(screen.getByRole("alert").textContent).toBe("Elige a quién se lo mandas.");
    expect(document.activeElement?.textContent).toBe("Todo el club");
    expect(asked).toEqual([]);
    await press("Base 3");
    await user.selectOptions(screen.getByLabelText("O a una clase"), "class");
    expect(screen.getByRole("button", { name: "Base 3" }).getAttribute("aria-pressed")).toBe("false");
    await press("Enviar a Clase de Base");
    expect(asked[0]!.body).toMatchObject({
      target: { kind: "class", classTemplateId: "class" },
    });
  });

  it("after an answer that was lost, the same notice goes with the same key", async () => {
    answer = () => new Error("lost");
    render(<ClubNotices {...props()} />);
    await press("Base 3");
    await write();
    await press("Enviar a Base 3");
    await screen.findByRole("alert");
    expect((screen.getByLabelText("Título") as HTMLInputElement).value).toBe("Cerramos el lunes");
    await press("Enviar a Base 3");
    await user.type(screen.getByLabelText("Título"), "!");
    await press("Enviar a Base 3");
    const [first, again, other] = asked.map(({ key }) => key);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  it("with two sites, names each one", () => {
    render(
      <ClubNotices
        {...props({
          sites: [
            { id: "north", name: "Norte" },
            { id: "south", name: "Sur" },
          ],
        })}
      />
    );
    const chips = (site: string) =>
      within(screen.getByRole("group", { name: site }))
        .getAllByRole("button")
        .map(({ textContent }) => textContent);
    expect(chips("Norte")).toEqual(["Toda la sede", "Base 3"]);
    expect(chips("Sur")).toEqual(["Toda la sede"]);
  });

  it("says it when nobody there can read it", async () => {
    answer = () => ({ recipients: 0 });
    render(<ClubNotices {...props()} />);
    await press("Base 3");
    await write();
    await press("Enviar a Base 3");
    expect(screen.getByRole("status").textContent).toContain("nadie de Base 3 tiene acceso al portal todavía");
  });
});

describe("what they answered", () => {
  it("counts and names who said what, and who has to be told in person", () => {
    render(<ClubNotices {...props({ sent: [sent()] })} />);
    const item = screen.getByRole("listitem");
    const said = (label: string) =>
      within(item)
        .getAllByText(label)
        .map((term) => term.parentElement!.querySelector("dd")!.textContent);
    expect(said("Sí")).toEqual(["1", "Alma Ruiz"]);
    expect(said("No")).toEqual(["1", "Vera Gil"]);
    expect(said("Sin contestar")).toEqual(["1", "Noa Paz"]);
    expect(said("Sin acceso")).toEqual(["1"]);
    expect(said("Sin acceso al portal")).toEqual(["Iris Sol"]);
    expect(item.textContent).toContain("De 4 gimnastas. Pueden contestar hasta el lunes 28 de diciembre.");
    expect(item.textContent).toContain("Hay una familia sin acceso al portal: díselo tú.");
  });

  it("reminds those who are missing", async () => {
    answer = () => ({ people: 1 });
    render(<ClubNotices {...props({ sent: [sent()] })} />);
    await press("Recordárselo a quien no ha contestado");
    expect(asked[0]).toMatchObject({
      url: "/api/v1/owner/family-notices/remind",
      body: { organizationId: "org", locationId: "north", noticeId: "n1" },
    });
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Se lo recordamos a 1 persona por correo.")
    );
  });

  it.each([
    ["it was said less than a day ago", { canRemind: false }],
    ["it is closed", { canRemind: false, open: false }],
    ["only who has no access is missing", { gymnasts: [gymnast("Iris Sol", null, false)] }],
  ])("does not offer to remind when %s", (_when, extra) => {
    render(
      <ClubNotices
        {...props({
          sent: [sent({ question: { ...sent().question!, ...extra } })],
        })}
      />
    );
    expect(screen.queryByRole("button", { name: /Recordárselo/ })).toBeNull();
  });

  it("says when she can insist, instead of hiding it", () => {
    const early = (extra: object) => [sent({ question: { ...sent().question!, canRemind: false, remindTomorrow: true, ...extra } })];
    const view = render(<ClubNotices {...props({ sent: early({ remindedAt: "2026-12-24T09:00:00Z" }) })} />);
    screen.getByText("Ya se lo has recordado. Podrás repetirlo mañana.");
    view.rerender(<ClubNotices {...props({ sent: early({}) })} />);
    screen.getByText("Si alguna no contesta, mañana podrás recordárselo.");
  });

  it("what waits for an answer goes first, apart from what was only told", () => {
    render(<ClubNotices {...props({ sent: [sent({ id: "n2", title: "Rifa", question: null }), sent()] })} />);
    within(screen.getByRole("region", { name: "Esperando respuesta" })).getByText("Torneo de Reyes");
    within(screen.getByRole("region", { name: "Enviados" })).getByText("Rifa");
    expect(screen.getAllByRole("listitem")[0]!.textContent).toContain("Torneo de Reyes");
  });

  it("of a notice that only tells, says who has read it", () => {
    render(<ClubNotices {...props({ sent: [sent({ question: null })] })} />);
    expect(screen.getByRole("listitem").textContent).toContain("Leído por 1 de 4.");
  });
});
