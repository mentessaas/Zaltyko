import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { bookingTitle, type BookingState, type BookingView } from "@/modules/trial-booking/domain/booking";

const view = (state: BookingState, more: Partial<BookingView> = {}): BookingView => ({ key: "a".repeat(32), club: "Club", state, name: "Mía", group: null, day: null, over: false, until: null, bring: null, price: null, hold: 48, open: true, others: [], ...more });

it("has a title for each state, and the server takes nothing but components from the files of the browser", () => {
  const states: BookingState[] = ["sent", "talk", "asked", "booked", "waiting", "offered", "accepted", "passed", "cancelled", "dropped"];
  for (const state of states) expect(bookingTitle(view(state)), state).toBeTruthy();
  expect(bookingTitle(view("booked", { over: true }))).not.toBe(bookingTitle(view("booked")));
  for (const file of ["src/app/prueba/[key]/page.tsx", "src/app/solicitar-prueba/[token]/page.tsx"]) {
    const page = readFileSync(file, "utf8");
    for (const [, names] of page.matchAll(/import \{([^}]*)\} from "@\/components\//g)) for (const name of names!.split(",").map((one) => one.trim())) expect(name, file).toMatch(/^[A-Z]/);
  }
});
