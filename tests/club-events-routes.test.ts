import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  actor: vi.fn(),
  limit: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  act: vi.fn(),
  list: vi.fn(),
  join: vi.fn(),
  joined: vi.fn(),
  poster: vi.fn(),
  save: vi.fn(),
  forget: vi.fn(),
  season: vi.fn(),
  plan: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.limit,
  getVerifiedTenantRateLimitIdentifier: (_: Request, organizationId: string) =>
    `org:${organizationId}`,
  getClientIdentifier: () => "ip",
  rateLimitExceededResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/club-events/application/shared", async (original) => ({
  ...(await original<object>()),
  resolveEventActor: mocks.actor,
}));
vi.mock("@/modules/club-events/application/organiser", async (original) => ({
  ...(await original<object>()),
  createEvent: mocks.create,
  updateEvent: mocks.update,
  actOnEvent: mocks.act,
  downloadList: mocks.list,
}));
vi.mock("@/modules/club-events/application/joined", async (original) => ({
  ...(await original<object>()),
  joinEvent: mocks.join,
  actAsJoined: mocks.joined,
  readPoster: mocks.poster,
}));

vi.mock("@/modules/club-events/application/follow", async (original) => ({
  ...(await original<object>()),
  saveEvent: mocks.save,
  forgetEvent: mocks.forget,
}));
vi.mock("@/modules/club-events/application/season", async (original) => ({
  ...(await original<object>()),
  putInSeason: mocks.season,
}));
vi.mock("@/app/api/v1/owner/session-plan-http", async (original) => ({
  ...(await original<object>()),
  resolvePlanActor: mocks.plan,
}));

import { POST as poster } from "@/app/api/public/event-poster/route";
import { DELETE as forget } from "@/app/api/v1/events/saved/[eventId]/route";
import { POST as save } from "@/app/api/v1/events/saved/route";
import { POST as inSeason } from "@/app/api/v1/owner/groups/[groupId]/season/event/route";
import { POST as list } from "@/app/api/v1/owner/events/[eventId]/list/route";
import {
  POST as act,
  PUT as change,
} from "@/app/api/v1/owner/events/[eventId]/route";
import { POST as create } from "@/app/api/v1/owner/events/route";
import { POST as asJoined } from "@/app/api/v1/owner/joined-events/[participationId]/route";
import { POST as join } from "@/app/api/v1/owner/joined-events/route";
import { logger } from "@/lib/logger";
import { OperationalError } from "@/modules/shared/domain/operational-error";

const ORG = "a0000000-0000-4000-8000-000000000001";
const ID = "a0000000-0000-4000-8000-000000000002";
const ACTOR = {
  userId: "u",
  organizationId: ORG,
  memberId: "m",
  clubName: "Club",
  mayWrite: true,
};
const TOKEN = "a".repeat(43);
const event = {
  organizationId: ORG,
  kind: "friendly",
  title: "Amistoso",
  startsOn: "2027-03-13",
  endsOn: "2027-03-13",
  startsAt: null,
  place: "Pabellón",
  closesOn: "2027-03-01",
  priceCents: null,
  places: null,
  details: null,
  contact: null,
  categories: [{ name: "Todas", bornFrom: null, bornTo: null, places: null }],
};
const request = (body: unknown, origin = "https://zaltyko.test") =>
  new Request("https://zaltyko.test/api", {
    method: "POST",
    headers: {
      origin,
      host: "zaltyko.test",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
const at = <Key extends string>(key: Key, id = ID) => ({
  params: Promise.resolve({ [key]: id } as Record<Key, string>),
});

/** Every door for whoever has signed in, with something it accepts and what does the work behind it. */
const doors: [
  string,
  (body?: object, origin?: string, id?: string) => Promise<Response>,
  ReturnType<typeof vi.fn>,
][] = [
  [
    "create",
    (body = {}, origin) =>
      create(request({ ...event, clientRequestId: ID, ...body }, origin)),
    mocks.create,
  ],
  [
    "change",
    (body = {}, origin, id) =>
      change(
        request({ ...event, revision: 1, ...body }, origin),
        at("eventId", id)
      ),
    mocks.update,
  ],
  [
    "act",
    (body = {}, origin, id) =>
      act(
        request({ organizationId: ORG, action: "close", ...body }, origin),
        at("eventId", id)
      ),
    mocks.act,
  ],
  [
    "list",
    (body = {}, origin, id) =>
      list(
        request({ organizationId: ORG, ...body }, origin),
        at("eventId", id)
      ),
    mocks.list,
  ],
  [
    "join",
    (body = {}, origin) =>
      join(request({ organizationId: ORG, token: TOKEN, ...body }, origin)),
    mocks.join,
  ],
  [
    "as joined",
    (body = {}, origin, id) =>
      asJoined(
        request(
          {
            organizationId: ORG,
            action: "withdraw",
            entryId: ID,
            revision: 1,
            ...body,
          },
          origin
        ),
        at("participationId", id)
      ),
    mocks.joined,
  ],
];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "u" });
  mocks.actor.mockResolvedValue(ACTOR);
  mocks.limit.mockResolvedValue({ success: true });
  mocks.create.mockResolvedValue(ID);
  mocks.join.mockResolvedValue(ID);
  mocks.list.mockResolvedValue("Categoría;Apellidos\r\n");
  mocks.poster.mockResolvedValue({
    poster: { title: "Amistoso" },
    taking: true,
  });
});

describe.each(doors)("events between clubs: %s", (_, call, work) => {
  it("works for whoever may write in that club, and is never kept", async () => {
    const response = await call();
    expect([200, 201]).toContain(response.status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.actor).toHaveBeenCalledWith({
      userId: "u",
      organizationId: ORG,
      write: true,
    });
    expect(work).toHaveBeenCalledTimes(1);
    expect(work.mock.calls[0]![0]).toBe(ACTOR);
    expect(mocks.limit).toHaveBeenCalledWith(
      expect.objectContaining({ identifier: expect.stringContaining(ORG) })
    );
  });

  it("asks for the session, the origin, the data, her place and the limit, in that order", async () => {
    mocks.user.mockResolvedValueOnce(null);
    expect(
      (await call({ organizationId: "x" }, "https://otra.example")).status
    ).toBe(401);
    expect(
      (await call({ organizationId: "x" }, "https://otra.example")).status
    ).toBe(403);
    for (const body of [{ organizationId: "x" }, { extra: 1 }])
      expect((await call(body)).status).toBe(400);
    expect(mocks.actor).not.toHaveBeenCalled();
    mocks.actor.mockRejectedValueOnce(
      new OperationalError("FORBIDDEN", "Solo la dirección.", 403)
    );
    expect((await call()).status).toBe(403);
    // Off, or without its tables: as if it did not exist.
    mocks.actor.mockRejectedValueOnce(
      new OperationalError("NOT_FOUND", "No encontramos ese evento.", 404)
    );
    expect((await call()).status).toBe(404);
    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await call()).status).toBe(429);
    expect(work).not.toHaveBeenCalled();
  });
});

it("an address that is not an id is an event that does not exist", async () => {
  for (const [name, call] of doors.filter(
    ([one]) => !["create", "join"].includes(one)
  )) {
    expect((await call({}, undefined, "../otro")).status, name).toBe(404);
  }
  for (const work of [mocks.update, mocks.act, mocks.list, mocks.joined])
    expect(work).not.toHaveBeenCalled();
});

it("says what is wrong in her words, and never those of the library", async () => {
  const said = async (body: object) =>
    (
      (await (
        await create(request({ ...event, clientRequestId: ID, ...body }))
      ).json()) as { detail: string }
    ).detail;
  expect(await said({ title: " " })).toBe("Ponle nombre al evento.");
  expect(await said({ endsOn: "2027-03-01" })).toBe(
    "No puede acabar antes de empezar."
  );
  expect(await said({ kind: "otra" })).toBe("Revisa lo que has escrito.");
});

it("joins by the link or by its own event, not by the identifier of the event of another with a link", async () => {
  await join(request({ organizationId: ORG, eventId: ID }));
  expect(mocks.join).toHaveBeenCalledWith(ACTOR, { eventId: ID });
  expect(
    (await join(request({ organizationId: ORG, eventId: ID, token: TOKEN })))
      .status
  ).toBe(400);
});

it("the list is taken ten times an hour at most, with a name that says nothing", async () => {
  const response = await list(request({ organizationId: ORG }), at("eventId"));
  expect(mocks.limit).toHaveBeenCalledWith({
    identifier: `club-event-list:${ORG}`,
    limit: 10,
    window: 3600,
  });
  expect(response.headers.get("content-disposition")).toBe(
    'attachment; filename="lista-del-evento.csv"'
  );
  expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
});

it("a failure of ours is told without what was sent, on the screen and in the log", async () => {
  const log = vi.spyOn(logger, "error").mockImplementation(() => undefined);
  const broken = Object.assign(
    new Error(`Failed query: select 1 params: ${TOKEN},Alma`),
    { cause: { code: "57P01" } }
  );
  mocks.poster.mockRejectedValueOnce(broken);
  mocks.join.mockRejectedValueOnce(broken);
  for (const response of [
    await poster(request({ token: TOKEN })),
    await join(request({ organizationId: ORG, token: TOKEN })),
  ]) {
    expect(response.status).toBe(500);
    expect(await response.text()).not.toMatch(/Alma|Failed|aaaa/);
  }
  const said = JSON.stringify(log.mock.calls);
  expect(said).toContain("57P01");
  expect(said).not.toMatch(/Alma|aaaa/);
  log.mockRestore();
});

describe("the poster of a link", () => {
  it("is read without a session, by whoever has it", async () => {
    const response = await poster(request({ token: TOKEN }));
    expect([response.status, response.headers.get("cache-control")]).toEqual([
      200,
      "private, no-store",
    ]);
    expect(mocks.user).not.toHaveBeenCalled();
    expect(mocks.limit).toHaveBeenCalledWith({
      identifier: "event-poster:ip",
      limit: 30,
      window: 60,
    });
  });
  it("answers the same whatever the reason that it does not work", async () => {
    const answers = [];
    for (const [body, found] of [
      [{ token: TOKEN }, null],
      [{ token: "corto" }, null],
      [{ token: TOKEN, more: 1 }, undefined],
      [null, undefined],
    ] as const) {
      if (found === null) mocks.poster.mockResolvedValueOnce(null);
      const response = await poster(request(body));
      const {
        instance: _instance,
        requestId: _requestId,
        ...said
      } = (await response.json()) as Record<string, unknown>;
      answers.push(JSON.stringify([response.status, said]));
    }
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toContain("404");
  });
  it("only from our own page, and with a limit", async () => {
    expect(
      (await poster(request({ token: TOKEN }, "https://otra.example"))).status
    ).toBe(403);
    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await poster(request({ token: TOKEN }))).status).toBe(429);
    expect(mocks.poster).not.toHaveBeenCalled();
  });
});

describe("following an event (ADR-0041)", () => {
  const LOCATION = "a0000000-0000-4000-8000-000000000003";
  const place = { organizationId: ORG, locationId: LOCATION, eventId: ID };
  const put = (body: object = {}, origin?: string, id?: string) =>
    inSeason(
      request({ ...place, main: false, ...body }, origin),
      at("groupId", id)
    );
  beforeEach(() => {
    mocks.save.mockResolvedValue(ID);
    mocks.plan.mockResolvedValue({ actor: { userId: "u", memberId: "m" } });
  });

  it("is of whoever has signed in, with her own limit and no club in it", async () => {
    const response = await save(request({ token: TOKEN }));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ data: { id: ID } });
    expect(mocks.save).toHaveBeenCalledWith("u", TOKEN);
    expect((await forget(request({}), at("eventId"))).status).toBe(200);
    expect(mocks.forget).toHaveBeenCalledWith("u", ID);
    expect(mocks.actor).not.toHaveBeenCalled();
    for (const [sent] of mocks.limit.mock.calls)
      expect(sent.identifier).toBe("event-saves:u");
  });

  it.each([
    ["save", (origin?: string) => save(request({ token: TOKEN }, origin))],
    [
      "forget",
      (origin?: string) => forget(request({}, origin), at("eventId")),
    ],
  ] as const)(
    "%s: session, origin and limit before anything",
    async (_, call) => {
      mocks.user.mockResolvedValueOnce(null);
      expect((await call()).status).toBe(401);
      expect((await call("https://otra.example")).status).toBe(403);
      mocks.limit.mockResolvedValueOnce({ success: false });
      expect((await call()).status).toBe(429);
      expect(mocks.save).not.toHaveBeenCalled();
      expect(mocks.forget).not.toHaveBeenCalled();
    }
  );

  it("anything that is not a link is one that does not work, and an error never repeats it", async () => {
    mocks.save.mockRejectedValue(
      new OperationalError("NOT_FOUND", "No encontramos ese evento.", 404)
    );
    for (const body of [{}, { token: 3 }, { token: "x".repeat(101) }])
      expect((await save(request(body))).status).toBe(404);
    for (const [, token] of mocks.save.mock.calls) expect(token).toBe("");
    const log = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    mocks.save.mockRejectedValueOnce(new Error(`insert ${TOKEN}`));
    const response = await save(request({ token: TOKEN }));
    expect(response.status).toBe(500);
    expect((await response.text()) + JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
  });

  it("the macrocycle: session, origin, data, her place in the site, and then the plan", async () => {
    mocks.user.mockResolvedValueOnce(null);
    expect((await put()).status).toBe(401);
    expect((await put({}, "https://otra.example")).status).toBe(403);
    for (const body of [{ main: "yes" }, { eventId: "x" }, { extra: 1 }])
      expect((await put(body)).status).toBe(400);
    expect((await put({}, undefined, "x")).status).toBe(400);
    expect(mocks.plan).not.toHaveBeenCalled();
    mocks.plan.mockRejectedValueOnce(
      new OperationalError("LOCATION_SCOPE_DENIED", "Sin acceso.", 403)
    );
    expect((await put()).status).toBe(403);
    expect(mocks.season).not.toHaveBeenCalled();
    expect((await put({ main: true })).status).toBe(200);
    expect(mocks.plan).toHaveBeenLastCalledWith(expect.anything(), {
      userId: "u",
      organizationId: ORG,
      locationId: LOCATION,
      surface: "session",
    });
    expect(mocks.season).toHaveBeenCalledWith({
      actor: { userId: "u", memberId: "m" },
      groupId: ID,
      ...place,
      main: true,
    });
    mocks.season.mockRejectedValueOnce(
      new OperationalError("INVALID_RELATION", "Va después.", 422)
    );
    expect(await (await put()).json()).toMatchObject({ detail: "Va después." });
  });

  it("a club enters by one that it follows, and never by two ways at once", async () => {
    expect((await join(request({ organizationId: ORG, savedId: ID }))).status).toBe(200);
    expect(mocks.join).toHaveBeenCalledWith(ACTOR, { savedId: ID });
    expect((await join(request({ organizationId: ORG, savedId: ID, token: TOKEN }))).status).toBe(400);
  });
});
