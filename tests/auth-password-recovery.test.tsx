// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.hoisted(() => vi.fn());
vi.stubGlobal("fetch", fetchMock);

import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

afterEach(() => {
  cleanup();
});

const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as Response;
const sent = () => fetchMock.mock.calls.map(([url, init]) => ({ url, body: JSON.parse(String(init.body)) }));

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(answer(200, { ok: true, data: {} }));
});

describe("recuperación de contraseña", () => {
  it("solicita el enlace con correo normalizado y una respuesta que no revela cuentas", async () => {
    render(<ForgotPasswordForm nextPath="/app/academy-1/dashboard" />);

    fireEvent.change(screen.getByLabelText("Correo electrónico"), {
      target: { value: "  OWNER@EXAMPLE.COM " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Enviar enlace de recuperación" })
    );

    await waitFor(() =>
      expect(sent()).toEqual([
        { url: "/api/auth/password-recovery", body: { email: "owner@example.com", next: "/app/academy-1/dashboard" } },
      ])
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Si existe una cuenta con ese correo"
    );
  });

  it("no actualiza la contraseña cuando la confirmación no coincide", async () => {
    const firstCandidate = ["fixture", "value", "first", "42"].join("-");
    const secondCandidate = ["fixture", "value", "other", "84"].join("-");
    render(<ResetPasswordForm nextPath="/auth/redirect" />);

    fireEvent.change(screen.getByLabelText("Contraseña nueva"), {
      target: { value: firstCandidate },
    });
    fireEvent.change(screen.getByLabelText("Repite la contraseña"), {
      target: { value: secondCandidate },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar contraseña nueva" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Las contraseñas no coinciden"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("actualiza la contraseña y ofrece continuar tras una respuesta correcta", async () => {
    const candidate = ["fixture", "value", "matching", "168"].join("-");
    render(<ResetPasswordForm nextPath="/auth/redirect" />);

    fireEvent.change(screen.getByLabelText("Contraseña nueva"), {
      target: { value: candidate },
    });
    fireEvent.change(screen.getByLabelText("Repite la contraseña"), {
      target: { value: candidate },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar contraseña nueva" })
    );

    await waitFor(() => expect(sent()).toEqual([{ url: "/api/auth/new-password", body: { password: candidate } }]));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "La contraseña se actualizó correctamente"
    );
    expect(screen.getByRole("link", { name: "Continuar" })).toHaveAttribute(
      "href",
      "/auth/redirect"
    );
  });

  it("dice por qué no vale la contraseña y deja probar otra vez", async () => {
    fetchMock.mockResolvedValue(answer(400, { ok: false, code: "SAME_PASSWORD", message: "Esa es la contraseña que ya tenía la cuenta. Elige una distinta." }));
    render(<ResetPasswordForm nextPath="/auth/redirect" />);
    for (const label of ["Contraseña nueva", "Repite la contraseña"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "fixture-value-same" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña nueva" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Elige una distinta");
    expect(screen.getByRole("button", { name: "Guardar contraseña nueva" })).toBeEnabled();
  });

  it("si viene de una invitación, la devuelve a la pestaña donde sigue abierta", async () => {
    for (const path of ["/staff/accept", "/familia/aceptar"]) {
      render(<ResetPasswordForm nextPath={path} />);
      for (const label of ["Contraseña nueva", "Repite la contraseña"]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: "fixture-value-new" } });
      }
      fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña nueva" }));
      expect(await screen.findByText(/Vuelve a tu invitación: sigue abierta en la otra pestaña/u)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Continuar" })).toBeNull();
      cleanup();
    }
  });

  it("si la pidió desde la app del móvil, la devuelve a la app", async () => {
    // The address the app asks with: if one of the two changes alone, she ends up in the web again.
    expect(readFileSync("mobile/app/entrar.tsx", "utf8")).toContain("encodeURIComponent('/auth/redirect?origen=app')");
    render(<ResetPasswordForm nextPath="/auth/redirect?origen=app" />);
    for (const label of ["Contraseña nueva", "Repite la contraseña"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "fixture-value-new" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña nueva" }));
    expect(await screen.findByRole("link", { name: "Abrir la app" })).toHaveAttribute("href", "zaltyko://entrar");
    expect(screen.getByRole("link", { name: "Seguir en la web" })).toHaveAttribute("href", "/auth/redirect?origen=app");
  });

  it("avisa si ha pedido demasiados correos, sin decir si existe la cuenta", async () => {
    fetchMock.mockResolvedValue(answer(429, { ok: false }));
    render(<ForgotPasswordForm nextPath="/owner" />);
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar enlace de recuperación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Espera unos minutos");
  });
});
