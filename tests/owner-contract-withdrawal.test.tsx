// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OwnerContractWithdrawal } from "@/components/owner-dashboard/OwnerContractWithdrawal";
import type { ContractWithdrawal } from "@/modules/saas-billing/domain/contract-withdrawal";

const org = "10000000-0000-4000-8000-000000000001";
const fetchMock = vi.fn();
const onWithdrawn = vi.fn();

const available: ContractWithdrawal = {
  status: "available",
  clubName: "Club Prueba",
  billingInterval: "month",
  contractedAt: "2026-12-28T10:00:00.000Z",
  deadline: "2027-01-11T22:59:59.999Z",
  declarant: { name: "Ana Ruiz", email: "ana@example.invalid" },
  refund: { paidCents: 2900, usedDays: 5, totalDays: 31, refundCents: 2432 },
};
const received: ContractWithdrawal = { status: "received", receivedAt: "2027-01-02T17:40:12.000Z", refundCents: 2432 };
const answer = (withdrawal: ContractWithdrawal | null) => ({ ok: true, status: 200, json: async () => ({ ok: true, data: { withdrawal } }) });
const show = () => render(<OwnerContractWithdrawal organizationId={org} onWithdrawn={onWithdrawn} />);
const ask = async () => fireEvent.click(await screen.findByRole("button", { name: "Desistir del contrato aquí" }));

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(answer(available));
  onWithdrawn.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("leaving the contract from the plan screen", () => {
  it("has the two buttons with the words of the law, and the first one sends nothing", async () => {
    show();
    await ask();
    expect(screen.getByRole("heading", { name: "Puedes echarte atrás hasta el lunes, 11 de enero" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirmar desistimiento" })).toBeVisible();
    for (const fact of ["Club Prueba", "Ana Ruiz", /ana@example\.invalid/, /Plan Club, pagado por meses, del 28 de diciembre de 2026/, /^24,32\s€/, /Pagaste 29,00\s€ y has usado 5 de 31 días/]) {
      expect(screen.getByText(fact)).toBeVisible();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("confirms, says the date, the time and the money, and lets the screen know", async () => {
    show();
    await ask();
    fetchMock.mockResolvedValue(answer(received));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar desistimiento" }));

    const title = await screen.findByRole("heading", { name: "Hemos recibido tu desistimiento" });
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.getByText(/2 de enero de 2027, a las 18:40:12 \(hora de Madrid\)/)).toHaveTextContent(/Te hemos devuelto 24,32\s€/);
    expect(screen.queryByRole("button")).toBeNull();
    expect(onWithdrawn).toHaveBeenCalledTimes(1);
    const [url, sent] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/v1/owner/saas/withdrawal");
    expect(JSON.parse(sent.body)).toEqual({ organizationId: org, confirm: true });
  });

  it("does not send it twice with two quick presses", async () => {
    show();
    await ask();
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const button = screen.getByRole("button", { name: "Confirmar desistimiento" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole("button", { name: "Confirmando…" })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("without network it keeps the way open: again, or by mail", async () => {
    show();
    await ask();
    fetchMock.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar desistimiento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Vuelve a pulsar.*hola@zaltyko\.com/);
    expect(screen.getByRole("button", { name: "Confirmar desistimiento" })).toBeEnabled();
    expect(onWithdrawn).not.toHaveBeenCalled();
  });

  it("says it with the words of the server when the term is over", async () => {
    show();
    await ask();
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ ok: false, message: "Ya no hay un contrato del que desistir" }) });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar desistimiento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ya no hay un contrato del que desistir");
  });

  it("invents no amount when a person has to work it out", async () => {
    fetchMock.mockResolvedValue(answer({ ...available, refund: null }));
    show();
    await ask();
    expect(screen.getByText("Lo que pagaste menos los días usados")).toBeVisible();
    cleanup();
    fetchMock.mockResolvedValue(answer({ ...received, refundCents: null }));
    show();
    expect(await screen.findByText(/en 14 días como máximo/)).not.toHaveTextContent("€");
  });

  it("shows nothing when there is nothing to leave, and says so when it could not find out", async () => {
    fetchMock.mockResolvedValue(answer(null));
    const { container } = show();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    cleanup();

    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ ok: false }) });
    show();
    expect(await screen.findByText(/No hemos podido comprobar si estás en plazo/)).toBeVisible();
    fetchMock.mockResolvedValue(answer(available));
    fireEvent.click(screen.getByRole("button", { name: "Volver a comprobar" }));
    expect(await screen.findByRole("button", { name: "Desistir del contrato aquí" })).toBeVisible();
  });
});
