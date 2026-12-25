// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { FamilyInvitationAcceptance } from "@/components/family-portal/FamilyInvitationAcceptance";
import { takeFamilyInvitationToken } from "@/lib/auth/family-invitation-fragment";

const TOKEN = "c".repeat(43);
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as Response;

beforeEach(() => {
  takeFamilyInvitationToken();
  window.history.replaceState(null, "", `/familia/aceptar#token=${TOKEN}`);
});
afterEach(() => { cleanup(); takeFamilyInvitationToken(); vi.unstubAllGlobals(); });

it("una cuenta anterior a la invitación elige antes otra contraseña, también si solo lo dice al aceptar", async () => {
  let step: "asks" | "asks on accept" | "proven" = "asks";
  const calls: Array<{ url: string; body: unknown }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    if (url.endsWith("/inspect")) return answer(200, { ok: true, data: { academyName: "Club Marea", grantViewAthletes: true, mailboxProofRequired: step === "asks" } });
    if (url.endsWith("/accept")) return step === "proven" ? answer(200, { ok: true, data: { academyName: "Club Marea" } }) : answer(403, { ok: false, code: "MAILBOX_PROOF_REQUIRED", message: "x" });
    return answer(200, { ok: true, data: { requested: true } });
  }));
  render(<FamilyInvitationAcceptance />);
  fireEvent.click(await screen.findByRole("button", { name: "Mándame el correo" }));
  expect(await screen.findByRole("status")).toHaveTextContent("vuelve a esta pantalla");
  expect(calls.at(-1)).toEqual({ url: "/api/auth/password-recovery", body: { next: "/familia/aceptar" } });

  step = "asks on accept";
  fireEvent.click(screen.getByRole("button", { name: "Ya la he cambiado" }));
  fireEvent.click(await screen.findByRole("button", { name: "Aceptar invitación" }));
  const done = await screen.findByRole("button", { name: "Ya la he cambiado" });
  expect(screen.queryByRole("alert")).toBeNull();

  step = "proven";
  fireEvent.click(done);
  fireEvent.click(await screen.findByRole("button", { name: "Aceptar invitación" }));
  expect(await screen.findByText("Invitación aceptada.")).toBeInTheDocument();
});
