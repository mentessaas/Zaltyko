// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { JoinClass, OneClass } from "@/components/club/gymnasts/SingleClass";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

const SITE = "site-1";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const hers = (over: Partial<AthleteRecord["classes"][number]> = {}): AthleteRecord["classes"][number] => ({
  enrollmentId: "enr-1", classTemplateId: "class-1", name: "Base 3", locationId: SITE, status: "active", startsOn: "2026-09-01", schedule: [], version: 4, ...over,
});
const record = { athlete: { athleteId: "ath-1", givenName: "Noa" }, groups: [], classes: [hers()] } as unknown as AthleteRecord;
const shared = { organizationId: "org-1", timezones: { [SITE]: "Europe/Madrid" }, onBusy: () => undefined };
const options = {
  classTemplates: [
    { id: "class-1", name: "Base 3", effectiveFrom: "2026-09-01", effectiveTo: null },
    { id: "class-2", name: "Acrobacia", effectiveFrom: "2026-09-01", effectiveTo: null },
  ],
  items: [{ id: "plan-1", name: "Una tarde", amountCents: 1500, currency: "EUR" }],
};

function serve(write: (url: string, init: RequestInit, at: number) => Response) {
  const sent: Array<{ url: string; method: string; body: Record<string, unknown>; key: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (!init?.method) return answer(200, { data: options });
    sent.push({ url, method: init.method, body: JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)["idempotency-key"]! });
    return write(url, init, sent.length);
  }));
  return sent;
}
async function choose() {
  fireEvent.click(screen.getByRole("button", { name: "Apuntar a una clase suelta" }));
  fireEvent.change(await screen.findByLabelText("Qué clase"), { target: { value: "class-2" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a class of its own", () => {
  it("keeps her place and starts it, with one button, and offers only the classes she is not in", async () => {
    const onChanged = vi.fn();
    const sent = serve((_url, init) => answer(init.method === "POST" ? 201 : 200, { data: { id: "enr-2", version: 1, startsOn: today } }));
    render(<JoinClass {...shared} record={record} onChanged={onChanged} />);
    await choose();
    expect(screen.queryByRole("option", { name: "Base 3" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Su cuota por esta clase"), { target: { value: "plan-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntarla" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Noa ya está en Acrobacia."));
    expect(sent.map(({ url, method }) => `${method} ${url}`)).toEqual(["POST /api/v1/owner/enrollments", "PATCH /api/v1/owner/enrollments/enr-2"]);
    expect(sent[0]!.body).toEqual({ organizationId: "org-1", locationId: SITE, athleteId: "ath-1", classTemplateId: "class-2", startsOn: today, pricePlanId: "plan-1" });
    expect(sent[1]!.body).toEqual({ organizationId: "org-1", expectedVersion: 1, toStatus: "active", effectiveOn: today });
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("says why when the class is full, and starts nothing", async () => {
    const sent = serve(() => answer(409, { detail: "La clase está completa." }));
    render(<JoinClass {...shared} record={record} onChanged={() => undefined} />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Apuntarla" }));
    expect((await screen.findByRole("alert")).textContent).toBe("La clase está completa.");
    expect(sent).toHaveLength(1);
  });

  it("repeats the same request when the answer is lost, and does not keep two places", async () => {
    const sent = serve((_url, init, at) => {
      if (at === 1) throw new TypeError("offline");
      return answer(init.method === "POST" ? 201 : 200, { data: { id: "enr-2", version: 1, startsOn: today } });
    });
    render(<JoinClass {...shared} record={record} onChanged={() => undefined} />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Apuntarla" }));
    fireEvent.click(await screen.findByRole("button", { name: "Volver a intentarlo" }));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[1]!.key).toBe(sent[0]!.key);
    expect(sent[2]!.method).toBe("PATCH");
  });
});

describe("one class of hers", () => {
  it("asks before leaving it, and only leaves that one", async () => {
    const onChanged = vi.fn();
    const sent = serve(() => answer(200, { data: { id: "enr-1" } }));
    render(<OneClass {...shared} item={hers()} girl="Noa" onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Deja Base 3" }));
    expect(sent).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Sí, la deja" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(sent[0]).toMatchObject({ url: "/api/v1/owner/enrollments/enr-1", body: { expectedVersion: 4, toStatus: "cancelled", effectiveOn: today } });
  });

  it("starts a place that was only kept, on its own day", async () => {
    const sent = serve(() => answer(200, { data: { id: "enr-1" } }));
    render(<OneClass {...shared} item={hers({ status: "pending", startsOn: "2099-01-10" })} girl="Noa" onChanged={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Empieza en Base 3" }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ toStatus: "active", effectiveOn: "2099-01-10" }));
  });

  it("gives a coach nothing to press", () => {
    const { container } = render(<OneClass {...shared} item={hers({ version: undefined })} girl="Noa" onChanged={() => undefined} />);
    expect(container.textContent).toBe("");
  });
});
