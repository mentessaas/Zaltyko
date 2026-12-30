import { describe, expect, it } from "vitest";

import {
  changedTitle,
  changeText,
  dayText,
  inviteText,
  whenText,
} from "@/components/club/events/words";
import {
  bornText,
  categoryFor,
  changesOf,
  createEventSchema,
  fits,
  isClubEventsFlagOn,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

const ORG = "a0000000-0000-4000-8000-000000000001";
const good = {
  organizationId: ORG,
  clientRequestId: ORG,
  kind: "camp",
  title: "  Campus\u200b   de  verano ",
  startsOn: "2027-07-01",
  endsOn: "2027-07-05",
  startsAt: "09:30",
  place: "Pabellón",
  closesOn: "2027-06-15",
  priceCents: 4500,
  places: 40,
  details: "Uno\r\n\r\n\r\n\r\nDos",
  contact: " ",
  categories: [{ name: "Alevín", bornFrom: 2015, bornTo: 2016, places: null }],
};
const wrong = (change: object) =>
  createEventSchema.safeParse({ ...good, ...change }).error?.issues[0]?.message;
const category = (
  id: string,
  bornFrom: number | null,
  bornTo: number | null
) => ({ id, name: id, bornFrom, bornTo, places: null });

describe("what is written of an event", () => {
  it("is off unless both switches say exactly true", () => {
    const env = (events?: string, ui?: string) =>
      isClubEventsFlagOn({
        ZALTYKO_CLUB_EVENTS_ENABLED: events,
        ZALTYKO_NEW_UI_ENABLED: ui,
      } as unknown as NodeJS.ProcessEnv);
    expect(env("true", "true")).toBe(true);
    for (const [events, ui] of [
      ["true"],
      ["TRUE", "true"],
      ["1", "true"],
      [undefined, "true"],
      ["true", "false"],
    ])
      expect(env(events, ui)).toBe(false);
  });
  it("is cleaned, and empty is nothing", () => {
    const read = createEventSchema.parse(good);
    expect(read).toMatchObject({
      title: "Campus de verano",
      details: "Uno\n\nDos",
      contact: null,
    });
  });
  it("says what is wrong with the dates and the categories", () => {
    expect(wrong({ endsOn: "2027-06-30" })).toBe(
      "No puede acabar antes de empezar."
    );
    expect(wrong({ closesOn: "2027-07-02" })).toBe(
      "Tiene que ser antes del evento, o ese mismo día."
    );
    expect(wrong({ startsOn: "2027-02-31" })).toBe("Pon el día.");
    expect(
      createEventSchema.safeParse({ ...good, priceCents: 1_500_000 }).success
    ).toBe(true);
    expect(wrong({ priceCents: 2_000_000_001 })).toBe(
      "Ese precio es demasiado alto. Míralo."
    );
    expect(wrong({ categories: [] })).toBe("Pon al menos una categoría.");
    expect(
      wrong({
        categories: [
          good.categories[0],
          { ...good.categories[0], name: "ALEVÍN" },
        ],
      })
    ).toBe("Ya hay otra categoría que se llama así.");
    expect(
      wrong({ categories: [{ ...good.categories[0], bornFrom: 2017 }] })
    ).toBe("El primer año no puede ser posterior al último.");
  });
});

describe("the category of a gymnast", () => {
  it("is the only one that takes her year; with several, or without a year, the club chooses", () => {
    const list = [
      category("a", 2015, 2016),
      category("b", 2012, 2014),
      category("c", null, 2012),
    ];
    expect(categoryFor(list, 2015)).toBe("a");
    expect(categoryFor(list, 2012)).toBeNull();
    expect(categoryFor(list, 2020)).toBeNull();
    expect(categoryFor(list, null)).toBeNull();
    expect([
      fits(list[0]!, 2016),
      fits(list[0]!, 2017),
      fits(list[2]!, 1990),
    ]).toEqual([true, false, true]);
  });
  it("is said in words", () => {
    expect([
      bornText({ bornFrom: 2015, bornTo: 2016 }),
      bornText({ bornFrom: 2015, bornTo: 2015 }),
      bornText({ bornFrom: 2015, bornTo: null }),
      bornText({ bornFrom: null, bornTo: 2010 }),
      bornText({ bornFrom: null, bornTo: null }),
    ]).toEqual([
      "años 2015 a 2016",
      "año 2015",
      "año 2015 o después",
      "año 2010 o antes",
      "cualquier año",
    ]);
  });
});

describe("the words of the screens", () => {
  it("the days, with their year, also across two months and two years", () => {
    const when = (
      startsOn: string,
      endsOn: string,
      startsAt: string | null = null
    ) => whenText({ startsOn, endsOn, startsAt });
    expect(when("2027-03-13", "2027-03-13", "10:00")).toBe(
      "Sábado 13 de marzo de 2027, a las 10:00"
    );
    expect(when("2027-07-01", "2027-07-05")).toBe(
      "Del 1 al 5 de julio de 2027"
    );
    expect(when("2027-06-28", "2027-07-02")).toBe(
      "Del 28 de junio al 2 de julio de 2027"
    );
    expect(when("2026-12-28", "2027-01-02")).toBe(
      "Del 28 de diciembre de 2026 al 2 de enero de 2027"
    );
    expect(dayText("2027-01-02")).toBe("2 de enero de 2027");
  });
  it("tells what it was and what it is now", () => {
    const before = {
      title: "Uno",
      startsOn: "2027-03-13",
      endsOn: "2027-03-13",
      startsAt: null,
      place: "A",
      closesOn: "2027-03-01",
      priceCents: null,
    };
    const changes = changesOf(before, {
      ...before,
      startsOn: "2027-03-20",
      startsAt: "10:00",
      priceCents: 1200,
    });
    expect(
      changes.map((one) =>
        Object.values(changeText(one, "EUR"))
          .join(" | ")
          .replace(/\u00a0/g, " ")
      )
    ).toEqual([
      "20 de marzo de 2027 | 13 de marzo de 2027",
      "10:00 | sin poner",
      "12 € | gratis",
    ]);
    expect(changesOf(before, before)).toEqual([]);
    // One that lasts a day has no last day to tell apart, until it lasts more.
    const moved = (startsOn: string, endsOn: string) =>
      changesOf(before, { ...before, startsOn, endsOn }).map(({ field }) => field);
    expect(moved("2027-03-20", "2027-03-20")).toEqual(["startsOn"]);
    expect(moved("2027-03-20", "2027-03-21")).toEqual(["startsOn", "endsOn"]);
    expect(moved("2027-03-13", "2027-03-14")).toEqual(["endsOn"]);
    expect(changedTitle([{ at: "", changes }])).toBe(
      "Han cambiado el día, la hora y el precio"
    );
    expect(
      changedTitle([
        { at: "", changes: [changes[0]!] },
        { at: "", changes: [changes[0]!] },
      ])
    ).toBe("Ha cambiado el día");
  });
  it("the message carries the link on a line of its own", () => {
    const poster = {
      ...createEventSchema.parse(good),
      organiser: "Club",
      currency: "EUR",
    } as unknown as EventPoster;
    expect(
      inviteText(poster, "https://zaltyko.com/evento#x").split("\n").at(-1)
    ).toBe("https://zaltyko.com/evento#x");
  });
});
