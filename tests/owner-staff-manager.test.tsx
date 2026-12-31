// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OwnerStaffManager } from "@/components/owner-dashboard/OwnerStaffManager";
import {
  makeOwnerStaffCommand,
  markOwnerStaffCommandAttempted,
  persistOwnerStaffCommand,
  readOwnerStaffCommand,
} from "@/components/owner-dashboard/owner-staff-command-journal";

const ORGANIZATION_ID = "80000000-0000-4000-8000-000000000001";
const STAFF_PROFILE_ID = "80000000-0000-4000-8000-000000000002";
const VERSION = `v1_${"a".repeat(64)}`;
const UPDATED_VERSION = `v1_${"b".repeat(64)}`;

function jsonResponse(status: number, payload: unknown) {
  return { status, json: async () => payload } as Response;
}

function emptyPage() {
  return jsonResponse(200, { ok: true, data: { items: [], nextCursor: null } });
}

const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");

function installAvailableLock() {
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: async (_name: string, _options: unknown, callback: (lock: object | null) => Promise<unknown>) => callback({}) },
  });
}

// jsdom has no dialogs of its own.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (originalLocks) Object.defineProperty(navigator, "locks", originalLocks);
  else Reflect.deleteProperty(navigator, "locks");
});

describe("OwnerStaffManager", () => {
  it("conserva la versión del borrador al refrescar una lista modificada por otro Owner", async () => {
    installAvailableLock();
    let listReads = 0;
    const patches: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        patches.push(init);
        return jsonResponse(409, { ok: false, code: "VERSION_CONFLICT" });
      }
      listReads += 1;
      return jsonResponse(200, { ok: true, data: {
        items: [{ id: STAFF_PROFILE_ID, givenName: listReads === 1 ? "Ada" : "Grace", familyName: "Lovelace", preferredName: null, isActive: true, version: listReads === 1 ? VERSION : UPDATED_VERSION }],
        nextCursor: null,
      } });
    }));
    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await screen.findByRole("heading", { name: "Ada Lovelace" });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar el nombre de Ada Lovelace" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Borrador" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    // The refusal reads the list again: it brings the new version, and the draft keeps the one it was opened with.
    await screen.findByText("Grace Lovelace");
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled());
    expect(screen.getByLabelText("Nombre")).toHaveValue("Borrador");
    expect(patches).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(JSON.parse(String(patches[1].body))).toEqual({
      organizationId: ORGANIZATION_ID,
      givenName: "Borrador",
      familyName: "Lovelace",
      preferredName: null,
      version: VERSION,
    });
    expect(JSON.parse(String(patches[1].body)).version).not.toBe(UPDATED_VERSION);
    expect(await screen.findByRole("alert")).toHaveTextContent("Alguien ha cambiado esta ficha mientras tanto");
    expect(patches).toHaveLength(2);
  });

  it("no reenvía al montar y conserva la misma clave y cuerpo tras un 403 de un comando incierto", async () => {
    const command = makeOwnerStaffCommand({
      operation: "create",
      organizationId: ORGANIZATION_ID,
      givenName: "Ada",
      familyName: "Lovelace",
      preferredName: null,
    }, "staff-create-key-0001");
    expect(persistOwnerStaffCommand(window.localStorage, command)).toBe(true);
    const attemptedCommand = markOwnerStaffCommandAttempted(window.localStorage, command);
    expect(attemptedCommand).not.toBeNull();
    installAvailableLock();

    const posts: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push({ url: String(input), init });
        return jsonResponse(403, { ok: false, error: "FORBIDDEN", code: "FORBIDDEN" });
      }
      return emptyPage();
    }));

    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await screen.findByRole("heading", { name: "No sabemos si se ha guardado" });
    expect(screen.getByText(/Se quedó a medias añadir a Ada Lovelace/u)).toBeInTheDocument();
    expect(posts).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Comprobar" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0].url).toBe(command.endpoint);
    expect(posts[0].init.body).toBe(command.body);
    expect((posts[0].init.headers as Record<string, string>)["Idempotency-Key"]).toBe(command.idempotencyKey);

    const saved = readOwnerStaffCommand(window.localStorage, ORGANIZATION_ID);
    expect(saved).toEqual({ kind: "pending", command: attemptedCommand });
    expect(await screen.findByRole("alert")).toHaveTextContent("no tiene permiso");
    expect(screen.getByRole("heading", { name: "No sabemos si se ha guardado" })).toBeInTheDocument();
    expect(screen.queryByText(/Sí se había guardado/u)).toBeNull();
  });

  it("al recuperar una respuesta perdida dice que se guardó, sin darlo por el estado actual", async () => {
    const command = makeOwnerStaffCommand({
      operation: "archive",
      organizationId: ORGANIZATION_ID,
      staffProfileId: STAFF_PROFILE_ID,
      version: VERSION,
    }, "staff-archive-key-0001");
    expect(persistOwnerStaffCommand(window.localStorage, command)).toBe(true);
    expect(markOwnerStaffCommandAttempted(window.localStorage, command)).not.toBeNull();
    installAvailableLock();

    let listReads = 0;
    const posts: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push({ url: String(input), init });
        return jsonResponse(200, {
          ok: true,
          data: { receipt: { staffProfileId: STAFF_PROFILE_ID, version: UPDATED_VERSION, isActive: false }, replayed: true },
        });
      }
      listReads += 1;
      if (listReads === 1) {
        return jsonResponse(200, {
          ok: true,
          data: {
            items: [{ id: STAFF_PROFILE_ID, givenName: "Ada", familyName: "Lovelace", preferredName: null, isActive: true, version: VERSION }],
            nextCursor: null,
          },
        });
      }
      return emptyPage();
    }));

    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await screen.findByRole("heading", { name: "Ada Lovelace" });
    expect(posts).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Comprobar" }));

    await screen.findByText("Sí se había guardado. Aquí tienes el equipo como está ahora.");
    await screen.findByRole("heading", { name: "Añade a quien aún no usa la app" });
    expect(listReads).toBeGreaterThanOrEqual(2);
    expect(posts).toHaveLength(1);
    expect(posts[0].init.body).toBe(command.body);
    expect((posts[0].init.headers as Record<string, string>)["Idempotency-Key"]).toBe(command.idempotencyKey);

    expect(screen.queryByText(new RegExp(STAFF_PROFILE_ID))).toBeNull();
    expect(readOwnerStaffCommand(window.localStorage, ORGANIZATION_ID)).toEqual({ kind: "none" });
  });

  it("bloquea un alta en otra pestaña sin crear un comando ni enviar POST", async () => {
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request: async (_name: string, _options: unknown, callback: (lock: object | null) => Promise<unknown>) => callback(null) },
    });
    const fetchMock = vi.fn(async () => emptyPage());
    vi.stubGlobal("fetch", fetchMock);
    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Añadir a alguien" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Añadir a alguien" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Lovelace" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("otra pestaña");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readOwnerStaffCommand(window.localStorage, ORGANIZATION_ID)).toEqual({ kind: "none" });
  });

  it("bloquea el POST si Web Locks no está disponible y conserva la vía de recuperación", async () => {
    Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
    const fetchMock = vi.fn(async () => emptyPage());
    vi.stubGlobal("fetch", fetchMock);
    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Añadir a alguien" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Añadir a alguien" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Lovelace" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha enviado nada");
    expect(screen.getByRole("alert")).toHaveTextContent("actualízalo");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readOwnerStaffCommand(window.localStorage, ORGANIZATION_ID)).toEqual({ kind: "none" });
  });

  it("relee bajo el lock un comando de otra pestaña y no lo reemplaza por un alta nueva", async () => {
    installAvailableLock();
    const fetchMock = vi.fn(async () => emptyPage());
    vi.stubGlobal("fetch", fetchMock);
    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Añadir a alguien" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Añadir a alguien" }));

    const foreignCommand = makeOwnerStaffCommand({
      operation: "create",
      organizationId: ORGANIZATION_ID,
      givenName: "Grace",
      familyName: "Hopper",
      preferredName: null,
    }, "staff-create-key-foreign");
    expect(persistOwnerStaffCommand(window.localStorage, foreignCommand)).toBe(true);

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Lovelace" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    expect(await screen.findByText(/Se quedó a medias añadir a Grace Hopper/u)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Comprobar" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readOwnerStaffCommand(window.localStorage, ORGANIZATION_ID)).toEqual({ kind: "pending", command: foreignCommand });
  });

  it("al guardar dice qué ha pasado y cierra la ventana, sin pasar por «no sabemos»", async () => {
    installAvailableLock();
    let saved = false;
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        saved = true;
        expect(screen.queryByRole("heading", { name: "No sabemos si se ha guardado" })).toBeNull();
        return jsonResponse(201, { ok: true, data: { receipt: { staffProfileId: STAFF_PROFILE_ID, version: VERSION, isActive: true }, replayed: false } });
      }
      return saved
        ? jsonResponse(200, { ok: true, data: { items: [{ id: STAFF_PROFILE_ID, givenName: "Ada", familyName: "Lovelace", preferredName: null, isActive: true, version: VERSION }], nextCursor: null } })
        : emptyPage();
    }));
    render(<OwnerStaffManager organizationId={ORGANIZATION_ID} clubHref="/owner/club" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Añadir a alguien" })).toBeEnabled());
    expect(screen.getByRole("link", { name: "Invitar desde Club" })).toHaveAttribute("href", "/owner/club");
    fireEvent.click(screen.getByRole("button", { name: "Añadir a alguien" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Lovelace" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(await screen.findByRole("heading", { name: "Una persona del equipo no tiene cuenta" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Ada Lovelace ya está en el equipo.");
    expect(screen.queryByLabelText("Nombre")).toBeNull();
  });
});
