// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OwnerMonthlyInvoicesManager } from "@/components/owner-dashboard/OwnerMonthlyInvoicesManager";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const manager = (
  <OwnerMonthlyInvoicesManager
    organizationId="10000000-0000-4000-8000-000000000111"
    organizationName="Academia sintética"
    defaultCurrency="EUR"
    locations={[
      { id: "10000000-0000-4000-8000-000000000112", name: "Sede uno" },
      { id: "10000000-0000-4000-8000-000000000113", name: "Sede dos" },
    ]}
    initialLocationId="10000000-0000-4000-8000-000000000112"
    initialServicePeriod="2026-10"
  />
);

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("OwnerMonthlyInvoicesManager before hydration", () => {
  // React has no listeners yet, so a change made now is silently dropped and
  // the screen keeps working with the previous month or location.
  it("does not accept a month or a location until it can react to them", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(manager);

    expect(screen.getByLabelText(/^Mes de la cuota/)).toHaveProperty("disabled", true);
    expect(screen.getByLabelText(/^Sede/)).toHaveProperty("disabled", true);

    await act(async () => {
      root = hydrateRoot(container, manager);
    });

    await waitFor(() =>
      expect(screen.getByLabelText(/^Mes de la cuota/)).toHaveProperty("disabled", false)
    );
    expect(screen.getByLabelText(/^Sede/)).toHaveProperty("disabled", false);
  });
});
