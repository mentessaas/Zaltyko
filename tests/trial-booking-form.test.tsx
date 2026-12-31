/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { TrialBooking } from "@/components/club/trial/TrialBooking";
import { LEOTARD_COLORS, LEOTARD_CUTS } from "@/lib/club-ui/design";
import type { TrialOffer, TrialOption } from "@/modules/trial-booking/domain/booking";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const option: TrialOption = {
  id: "g", name: "Iniciación", look: { color: LEOTARD_COLORS[0]!, cut: LEOTARD_CUTS[0]! }, sport: "gam", ages: [6, 10], competes: false, place: null,
  hours: "lunes a las 17:00", days: [{ sessionId: "s", day: "lunes 11 de enero", time: "17:00", away: 11 }], full: false,
};
const offer: TrialOffer = { club: "Club Alborada", year: 2026, price: null, hold: 48, auto: true, words: { gaf: "artística femenina", gam: "artística masculina", gr: "rítmica" }, options: [option] };

function until(shown: TrialOffer) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, data: { sent: true } }), { status: 201, headers: { "content-type": "application/json" } })));
  render(<TrialBooking linkToken="t" offer={shown} />);
  fireEvent.change(screen.getByLabelText("¿En qué año nació?"), { target: { value: "2018" } });
  fireEvent.click(screen.getByRole("button", { name: "Nunca" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver días" }));
}
async function send(label: string) {
  fireEvent.change(screen.getByLabelText("Cómo se llama quien va a probar"), { target: { value: "Leo" } });
  fireEvent.change(screen.getByLabelText("Tu nombre"), { target: { value: "Marta Gil" } });
  fireEvent.change(screen.getByLabelText("Tu correo"), { target: { value: "marta@example.com" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: label }));
  return (await screen.findByText(/Te hemos escrito a/)).textContent;
}

it.each([[true, "Reservar la prueba", "el sitio es tuyo"], [false, "Pedir la prueba", "el club te dice si puede ser ese día"]])("promises the place only when the club does not want to decide (auto: %s)", async (auto, label, words) => {
  until({ ...offer, auto });
  fireEvent.click(screen.getByRole("button", { name: /lunes 11 de enero/i }));
  fireEvent.click(screen.getByRole("button", { name: "Seguir" }));
  expect(await send(label)).toContain(words);
});

it("says how to get in the line of a full group", async () => {
  until({ ...offer, options: [{ ...option, days: [], full: true }] });
  fireEvent.click(screen.getByRole("button", { name: /Apuntarme a la lista/ }));
  expect(await send("Entrar en la lista")).toContain("entras en la lista");
});
