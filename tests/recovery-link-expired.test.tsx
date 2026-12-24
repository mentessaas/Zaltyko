// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { RecoveryLinkExpired } from "@/components/auth/RecoveryLinkExpired";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("si el enlace ha caducado y tiene la sesión abierta, pide otro de una pulsación y vuelve donde iba", async () => {
  const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
  vi.stubGlobal("fetch", fetchMock);
  render(<RecoveryLinkExpired nextPath="/staff/accept" />);
  expect(screen.getByRole("heading", { level: 1, name: "El enlace ha caducado" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mándame otro correo" }));
  expect(await screen.findByRole("status")).toHaveTextContent("en este mismo móvil u ordenador");
  expect(fetchMock).toHaveBeenCalledWith("/api/auth/password-recovery", expect.objectContaining({ body: JSON.stringify({ next: "/staff/accept" }) }));
  fetchMock.mockResolvedValue({ ok: false, status: 503 } as Response);
  fireEvent.click(screen.getByRole("button", { name: "Mándame otro correo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido mandar el correo");
});
