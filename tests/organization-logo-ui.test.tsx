// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import type { OwnerAcademySettings } from "@/modules/organizations/application/owner-academy-settings";
import { OwnerAcademySettingsManager } from "@/components/owner-dashboard/OwnerAcademySettingsManager";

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
  const file = await screen.findByLabelText("Subir logo");
  fireEvent.change(file, { target: { files: [new File(["<svg/>"], "logo.png", { type: "image/png" })] } });
  fireEvent.submit(file.closest("form")!);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("El archivo debe ser una imagen PNG, JPG o WebP válida."));
});
