// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import type { OwnerAcademySettings } from "@/modules/organizations/application/owner-academy-settings";
import { OwnerAcademySettingsManager } from "@/components/owner-dashboard/OwnerAcademySettingsManager";

// jsdom has no dialogs of its own.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const settings: OwnerAcademySettings = {
  organization: {
    id: "org-1",
    name: "Club Marea",
    legalName: null,
    countryCode: "ES",
    countryLabel: "España",
    defaultCurrency: "EUR",
    defaultTimezone: "Europe/Madrid",
    updatedAt: "2026-12-28T10:00:00.000Z",
  },
  programs: [],
  locations: [],
  locationsTruncated: false,
  locationCapacity: { planCode: "free", activeLocations: 0, locationLimit: 1, canAddLocation: true, blockedReason: null } as OwnerAcademySettings["locationCapacity"],
  timezoneOptions: ["Europe/Madrid"],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("a file that is no picture is refused with the reason that the server gives", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (!String(url).includes("/logo")) return answer(200, { data: settings });
      if (init?.method === "POST") return answer(400, { ok: false, code: "INVALID_LOGO", message: "El archivo debe ser una imagen PNG, JPG o WebP válida." });
      return answer(200, { data: { logoUrl: null, available: true } });
    })
  );
  render(<OwnerAcademySettingsManager organizationId="org-1" />);
  const file = await screen.findByLabelText("Subir el logo");
  fireEvent.change(file, { target: { files: [new File(["<svg/>"], "logo.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("El archivo debe ser una imagen PNG, JPG o WebP válida."));
});

const site = (id: string, name: string, isActive = true) => ({ id, name, timezone: "Europe/Madrid", isActive });
const club = (over: Partial<OwnerAcademySettings>) => ({ ...settings, ...over });
const show = (data: OwnerAcademySettings, send?: (init: RequestInit) => Response) => {
  const sent: RequestInit[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/logo")) return answer(200, { data: { logoUrl: null, available: true } });
      if (!init?.method) return answer(200, { data });
      sent.push(init);
      return send!(init);
    })
  );
  render(<OwnerAcademySettingsManager organizationId="org-1" clubHref="/owner/club" />);
  return sent;
};
const open = { ...settings.locationCapacity, canAddLocation: true, blockedReason: null };

it("says where the club trains, and what another site costs before adding it", async () => {
  const sent = show(club({ locations: [site("a", "Pabellón Norte")], locationCapacity: { ...open, activeLocations: 1 } }), () => answer(201, { data: { id: "b" } }));
  expect(await screen.findByRole("heading", { level: 1, name: "Tu club entrena en Pabellón Norte" })).toBeTruthy();
  // The last one cannot be closed.
  expect(screen.queryByRole("button", { name: /Cerrar la sede/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Añadir otra sede" }));
  expect(screen.getByText("20 € al mes")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Cómo se llama"), { target: { value: " Pabellón Sur " } });
  fireEvent.click(screen.getByRole("button", { name: "Añadir la sede" }));
  await waitFor(() => expect(screen.getByText(/Pabellón Sur ya es una sede/)).toBeTruthy());
  expect(JSON.parse(String(sent[0]!.body))).toEqual({ organizationId: "org-1", name: "Pabellón Sur", timezone: "Europe/Madrid" });
});

it("asks before closing a site, and repeats the same request when the answer is lost", async () => {
  let lost = true;
  const sent = show(club({ locations: [site("a", "Norte"), site("b", "Sur"), site("c", "Vieja", false)], locationCapacity: { ...open, activeLocations: 2 } }), () => {
    if (!lost) return answer(200, { data: { deactivated: true } });
    lost = false;
    throw new TypeError("offline");
  });
  fireEvent.click(await screen.findByRole("button", { name: "Cerrar la sede Sur" }));
  expect(sent).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Sí, cerrarla" }));
  fireEvent.click(await screen.findByRole("button", { name: "Volver a intentarlo" }));
  await waitFor(() => expect(screen.getByText("Sur está cerrada.")).toBeTruthy());
  const keys = sent.map(({ headers }) => (headers as Record<string, string>)["idempotency-key"]);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

it("takes to the plan when it has no room for another site", async () => {
  show(club({ locations: [site("a", "Norte")], locationCapacity: { ...open, activeLocations: 1, canAddLocation: false, blockedReason: "plan_limit" } }));
  expect((await screen.findByRole("link", { name: "Ver el plan" })).getAttribute("href")).toBe("/owner/subscription?organizationId=org-1");
  expect(screen.queryByRole("button", { name: "Añadir otra sede" })).toBeNull();
});
