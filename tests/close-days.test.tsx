// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CloseDays } from "@/components/club/schedule/CloseDays";
import { daysOffSpan, daysOffText } from "@/modules/family-access/domain/days-off";
import { daysOffReason, readDaysOffReason } from "@/modules/scheduling/domain/days-off-reason";

const ORG = "10000000-0000-4000-8000-000000000001";
const SITE = { id: "20000000-0000-4000-8000-000000000001", name: "Pabellón" };
const NAVIDAD = { name: "Navidad", from: "2026-12-23", to: "2027-01-07" };
let asked: Array<{ body: Record<string, unknown>; key: string | null }>;
let answer: (body: Record<string, unknown>) => Response;
const ok = (data: unknown) => Response.json({ ok: true, data });
const done = vi.fn();

beforeEach(() => {
  asked = [];
  done.mockReset();
  answer = ({ action, from }) =>
    ok(action === "look" ? { classes: from === NAVIDAD.from ? 20 : 0, families: 31, untold: 4, closed: [] } : { classes: 20, families: 31, stillCancelled: 0, replayed: false });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      asked.push({ body, key: new Headers(init.headers).get("idempotency-key") });
      return answer(body);
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = () => {
  const onLeave = { current: null };
  render(
    <CloseDays organizationId={ORG} sites={[SITE]} severalSites={false} today="2026-12-01" holidays={[NAVIDAD]} onClose={vi.fn()} onLeave={onLeave} onLeaveAndRead={vi.fn()} onDone={done} />
  );
};
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("closing the club some days", () => {
  it("closes Christmas in two presses, and says before what changes", async () => {
    open();
    expect(button("Cerrar y avisar").disabled).toBe(true);
    fireEvent.click(button("Navidad"));
    expect(await screen.findByText(/20 clases se cancelan del 23 de diciembre al 7 de enero/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("31 familias reciben el aviso. 4 gimnastas no tienen a nadie con cuenta: avisa tú a su familia. Las cuotas del mes no cambian.");
    expect(asked.every(({ body }) => body.action === "look")).toBe(true);
    fireEvent.click(button("Cerrar y avisar"));
    await waitFor(() => expect(done).toHaveBeenCalledWith("Cerrado del 23 de diciembre al 7 de enero. 20 clases canceladas. 31 familias reciben el aviso."));
    expect(asked.at(-1)!.body).toEqual({ organizationId: ORG, locationIds: [SITE.id], action: "close", ...NAVIDAD });
    expect(asked.at(-1)!.key).toBeTruthy();
  });

  it("after a lost answer asks again with the same key", async () => {
    open();
    fireEvent.click(button("Navidad"));
    await screen.findByText(/20 clases se cancelan/);
    const before = answer;
    answer = () => new Response("", { status: 502 });
    fireEvent.click(button("Cerrar y avisar"));
    await screen.findByRole("alert");
    answer = before;
    fireEvent.click(button("Cerrar y avisar"));
    await waitFor(() => expect(done).toHaveBeenCalled());
    const keys = asked.filter(({ body }) => body.action === "close").map(({ key }) => key);
    expect(new Set(keys).size).toBe(1);
  });

  it("does not offer to close days without class", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Primer día sin clase"), { target: { value: "2026-12-13" } });
    expect(await screen.findByText("Esos días no hay ninguna clase.")).toBeTruthy();
    expect(asked.at(-1)!.body).toMatchObject({ from: "2026-12-13", to: "2026-12-13" });
    expect(button("Cerrar y avisar").disabled).toBe(true);
  });

  it("opens again after a second press", async () => {
    answer = ({ action }) => ok(action === "look" ? { classes: 0, families: 0, untold: 0, closed: [{ ...NAVIDAD, classes: 20 }] } : { classes: 20, families: 1, stillCancelled: 3, replayed: false });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Volver a abrir" }));
    expect(asked.some(({ body }) => body.action === "reopen")).toBe(false);
    fireEvent.click(button("Sí, abrir y avisar"));
    await waitFor(() => expect(done).toHaveBeenCalledWith("Abierto del 23 de diciembre al 7 de enero. 20 clases vuelven al horario. 3 siguen canceladas, y el aviso lo dice. 1 familia recibe el aviso."));
  });
});

describe("the words of the days off", () => {
  it("keeps the days in the reason and reads them back, also with odd names", () => {
    for (const name of ["Navidad", "", "Obras: 1 a 2"]) expect(readDaysOffReason(daysOffReason({ ...NAVIDAD, name }))).toEqual({ ...NAVIDAD, name });
    expect(readDaysOffReason("Fiebre")).toBeNull();
  });
  it("says one day, one month and two", () => {
    expect(daysOffSpan({ from: "2027-02-28", to: "2027-02-28" })).toBe("el domingo 28 de febrero");
    expect(daysOffSpan({ from: "2027-02-01", to: "2027-02-03" })).toBe("del 1 al 3 de febrero");
    expect(daysOffText(NAVIDAD, "Pabellón", null)).toEqual({
      title: "Sin clase del 23 de diciembre al 7 de enero",
      body: "Pabellón cierra del 23 de diciembre al 7 de enero. Después sigue el horario de siempre.\nMotivo: Navidad",
    });
  });
});
