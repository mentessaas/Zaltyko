// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OwnerClubClosure } from "@/components/owner-dashboard/OwnerClubClosure";
import type { ClubClosureState } from "@/modules/data-rights/domain/club-closure";

const org = "10000000-0000-4000-8000-000000000001";
const fetchMock = vi.fn();
const open: ClubClosureState = { clubName: "Club Rítmica  Ñandú", closure: null, renews: true };
const closing: ClubClosureState = { ...open, renews: false, closure: { requestedAt: "2026-12-28T17:00:00.000Z", eraseOn: "2027-01-27T17:00:00.000Z" } };
const answer = (club: ClubClosureState | null) => ({ ok: true, status: 200, json: async () => ({ ok: true, data: { club } }) });
const show = () => render(<OwnerClubClosure organizationId={org} />);
const ask = async () => fireEvent.click(await screen.findByRole("button", { name: "Cerrar el club" }));
const confirm = () => screen.getByRole("button", { name: "Cerrar el club en 30 días" });
const write = (value: string) => fireEvent.change(screen.getByLabelText(/escribe el nombre del club/), { target: { value } });

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(answer(open));
  vi.stubGlobal("fetch", fetchMock);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("closing the club from the plan screen", () => {
  it("says what is erased and when, and waits for the name of the club", async () => {
    show();
    await ask();
    expect(screen.getByText(/Durante 30 días puedes seguir usándolo/)).toHaveTextContent("deja de renovarse desde hoy");
    expect(screen.getByText(/No se puede recuperar/)).toBeVisible();
    expect(screen.getByText(/y la tuya si no tienes ninguno más/)).toBeVisible();
    expect(confirm()).toBeDisabled();
    write("Club Ritmica Ñandú");
    expect(confirm()).toBeDisabled();
    write(" club rítmica ñandú ");
    expect(confirm()).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks, says the day and lets the club stay", async () => {
    show();
    await ask();
    write("Club Rítmica Ñandú");
    fetchMock.mockResolvedValue(answer(closing));
    fireEvent.click(confirm());
    const title = await screen.findByRole("heading", { name: "El club se borra a partir del 27 de enero de 2027" });
    await waitFor(() => expect(title).toHaveFocus());
    expect(fetchMock.mock.calls[1]).toEqual(["/api/v1/owner/club-closure", expect.objectContaining({ method: "POST", body: JSON.stringify({ organizationId: org, clubName: "Club Rítmica Ñandú" }) })]);

    fetchMock.mockResolvedValue(answer({ ...open, renews: false }));
    fireEvent.click(screen.getByRole("button", { name: "No cerrar el club" }));
    expect(await screen.findByRole("heading", { name: "Cerrar el club" })).toHaveFocus();
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: "DELETE" });
  });

  it("keeps the dialog and what was written when it fails, with the reason", async () => {
    show();
    await ask();
    write("Club Rítmica Ñandú");
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ ok: false, message: "No hemos podido parar la renovación" }) });
    fireEvent.click(confirm());
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido parar la renovación");
    expect(confirm()).toBeEnabled();
    fetchMock.mockRejectedValue(new Error("offline"));
    fireEvent.click(confirm());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Comprueba tu conexión"));
  });

  it("offers nothing while it is not ready or without an answer", async () => {
    for (const nothing of [answer(null), { ok: false, status: 503, json: async () => ({ ok: false }) }]) {
      fetchMock.mockReset().mockResolvedValue(nothing);
      const { container } = show();
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(container).toBeEmptyDOMElement();
      cleanup();
    }
  });
});
