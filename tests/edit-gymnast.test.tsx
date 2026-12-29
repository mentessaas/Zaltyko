// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditAdult } from "@/components/club/gymnasts/EditAdult";
import { EditGymnast } from "@/components/club/gymnasts/EditGymnast";

const ALMA = { athleteId: "a1", name: "Alma Vidal", givenName: "Alma", familyName: "Vidal", isActive: true, dateOfBirth: "2017-03-02" };
let asked: Array<{ method: string; url: string; body: Record<string, unknown>; key: string | null }>;
let answer: (call: (typeof asked)[number]) => Response;
const ok = (data: unknown) => Response.json({ ok: true, data });
const saved = vi.fn();
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const write = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sent = () => asked.filter(({ method }) => method === "PATCH");

beforeEach(() => {
  asked = [];
  saved.mockReset();
  answer = () => ok({});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const call = { method: init.method ?? "GET", url, body: init.body ? JSON.parse(String(init.body)) : {}, key: new Headers(init.headers).get("idempotency-key") };
      asked.push(call);
      return answer(call);
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("her data, changed in her record", () => {
  const open = (extra: object = {}) => {
    render(<EditGymnast organizationId="org" locationId="site" athlete={{ ...ALMA, ...extra }} onSaved={saved} />);
    fireEvent.click(button("Cambiar sus datos"));
  };

  it("sends only what was changed, with what she saw before", async () => {
    open();
    write("Apellidos", " Vidal Ros ");
    fireEvent.click(button("Guardar"));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(sent()[0]!.body).toEqual({ organizationId: "org", locationId: "site", expectedGivenName: "Alma", expectedFamilyName: "Vidal", givenName: "Alma", familyName: "Vidal Ros" });
    expect(sent()[0]!.key).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Guardado.");
  });

  it("puts a birthday right, writes one that was missing and takes one away", async () => {
    open();
    write("Fecha de nacimiento", "2016-03-02");
    fireEvent.click(button("Guardar"));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]!.body.birth).toEqual({ expected: "2017-03-02", next: "2016-03-02" });
    cleanup();
    open({ dateOfBirth: null });
    write("Fecha de nacimiento", "2016-03-02");
    fireEvent.click(button("Guardar"));
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()[1]!.body.birth).toEqual({ expected: null, next: "2016-03-02" });
    cleanup();
    open();
    write("Fecha de nacimiento", "");
    fireEvent.click(button("Guardar"));
    await waitFor(() => expect(sent()).toHaveLength(3));
    expect(sent()[2]!.body.birth).toEqual({ expected: "2017-03-02", next: null });
  });

  it("without changes sends nothing, and after a lost answer repeats the same", async () => {
    open();
    fireEvent.click(button("Guardar"));
    expect(asked).toHaveLength(0);
    fireEvent.click(button("Cambiar sus datos"));
    write("Nombre", "Alba");
    answer = () => new Response("", { status: 502 });
    fireEvent.click(button("Guardar"));
    await screen.findByRole("alert");
    answer = () => ok({});
    fireEvent.click(button("Volver a intentarlo"));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(sent()[0]!.key).toBe(sent()[1]!.key);
  });
});

describe("how to reach an adult, changed in the record", () => {
  const contact = (id: string, value: string) => ({ contactId: id, value, verifiedAt: null, updatedAt: "2026-12-29T10:00:00Z" });
  const open = async (contacts: object) => {
    const kept: Record<string, unknown> = { ...contacts };
    answer = ({ method, body }) => {
      if (method === "PATCH") kept[String(body.kind)] = contact(`new-${body.kind}`, String(body.value));
      return ok({ guardianId: "g1", contacts: { ...kept }, replayed: false });
    };
    render(<EditAdult organizationId="org" locationId="site" adult={{ guardianId: "g1", name: "Pilar" }} country="ES" onSaved={saved} />);
    fireEvent.click(button(/Cambiar el teléfono o el correo de Pilar/));
    await screen.findByLabelText("Teléfono");
  };

  it("saves both, one after the other, and closes", async () => {
    await open({ phone: contact("p", "+34600111222"), email: null });
    write("Teléfono", "600 333 444");
    write("Correo", "Pilar@example.com ");
    fireEvent.click(button("Guardar"));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(sent().map(({ body }) => [body.kind, body.expectedContactId, body.expectedValue, body.value])).toEqual([
      ["phone", "p", "+34600111222", "+34600333444"],
      ["email", null, null, "pilar@example.com"],
    ]);
    expect(screen.queryByLabelText("Teléfono")).toBeNull();
  });

  it("saved by half, the record is read again also when she cancels", async () => {
    await open({ phone: contact("p", "+34600111222"), email: null });
    write("Teléfono", "600 333 444");
    write("Correo", "pilar@example");
    fireEvent.click(button("Guardar"));
    expect((await screen.findByRole("alert")).textContent).toBe("Ese correo no está bien escrito. Lo otro ya está guardado.");
    expect(saved).not.toHaveBeenCalled();
    fireEvent.click(button("Cancelar"));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(sent()).toHaveLength(1);
  });

  it("does not leave empty what there was, and says what the server refuses", async () => {
    await open({ phone: contact("p", "+34600111222"), email: null });
    write("Teléfono", "");
    fireEvent.click(button("Guardar"));
    expect(screen.getByRole("alert").textContent).toContain("no se puede dejar vacío");
    expect(sent()).toHaveLength(0);
    write("Teléfono", "600 33");
    fireEvent.click(button("Guardar"));
    expect(screen.getByRole("alert").textContent).toContain("no está completo");
    expect(sent()).toHaveLength(0);
    write("Teléfono", "600333444");
    answer = () => Response.json({ detail: "Ese teléfono no vale." }, { status: 422 });
    fireEvent.click(button("Guardar"));
    await screen.findByText("Ese teléfono no vale.");
    expect(saved).not.toHaveBeenCalled();
  });
});
