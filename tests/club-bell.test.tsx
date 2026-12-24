// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClubBell, noticeWhen } from "@/components/club/ClubBell";
import type { UserNotice } from "@/modules/user-notices/domain/user-notice";

const notice = (id: string, extra: Partial<UserNotice> = {}): UserNotice => ({
  id,
  title: `Te toca Base ${id}`,
  body: "Sede Centro, jueves, 7 de enero, de 17:00 a 18:30.",
  href: "/owner/attendance?organizationId=o",
  createdAt: new Date().toISOString(),
  isNew: true,
  ...extra,
});

let asked: Array<{ url: string; body?: unknown }>;
let answer: () => Response;
const reply = (data: unknown, status = 200) => new Response(JSON.stringify({ ok: status < 400, ...(data as object) }), { status });

beforeEach(() => {
  asked = [];
  answer = () => reply({ data: { unread: 1, notices: [notice("3"), notice("2", { isNew: false })] } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    return url.endsWith("/read") ? reply({ data: { updated: 1 } }) : answer();
  }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the bell", () => {
  it("says how many are unread, and opening it reads them", async () => {
    render(<ClubBell coach />);
    await userEvent.click(await screen.findByRole("button", { name: "Avisos: 1 sin leer" }));
    const list = within(await screen.findByRole("dialog", { name: "Avisos" }));
    const [fresh, old] = list.getAllByRole("link");
    expect(fresh!.textContent).toContain("Nuevo.");
    expect(old!.textContent).not.toContain("Nuevo.");
    expect(fresh!.getAttribute("href")).toBe("/owner/attendance?organizationId=o");
    // Everything up to the newest is read, and the number goes; the mark stays while it is open.
    expect(asked.filter(({ url }) => url.endsWith("/read"))).toEqual([{ url: "/api/v1/notices/read", body: { upTo: "3" } }]);
    expect(await screen.findByRole("button", { name: "Avisos", hidden: true })).toBeTruthy();
    expect(list.getAllByRole("link")[0]!.textContent).toContain("Nuevo.");
  });

  it("with nothing to say, tells each person what will come here", async () => {
    answer = () => reply({ data: { unread: 0, notices: [] } });
    const { rerender } = render(<ClubBell coach />);
    await userEvent.click(screen.getByRole("button", { name: "Avisos" }));
    expect(await screen.findByText("Cuando cambie una de tus clases, lo verás aquí.")).toBeTruthy();
    expect(asked.some(({ url }) => url.endsWith("/read"))).toBe(false);
    rerender(<ClubBell coach={false} />);
    expect(screen.getByText(/solicitudes de prueba/)).toBeTruthy();
  });

  it("if it cannot be read, says so and lets her try again", async () => {
    answer = () => reply({}, 503);
    render(<ClubBell coach={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Avisos" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("No se ha podido completar");
    answer = () => reply({ data: { unread: 0, notices: [notice("1", { isNew: false })] } });
    await userEvent.click(within(alert).getByRole("button", { name: "Volver a intentarlo" }));
    expect(await screen.findByRole("link", { name: /Te toca Base 1/ })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks again when she comes back, not at every change of window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      render(<ClubBell coach />);
      await act(async () => {});
      const back = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      await back();
      expect(asked).toHaveLength(1);
      vi.setSystemTime(Date.now() + 61_000);
      await back();
      expect(asked).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

it("says when with the words of a person", () => {
  const now = new Date(2026, 11, 24, 18, 0);
  expect(noticeWhen(new Date(2026, 11, 24, 17, 5).toISOString(), now)).toBe("hoy, 17:05");
  expect(noticeWhen(new Date(2026, 11, 23, 23, 59).toISOString(), now)).toBe("ayer, 23:59");
  expect(noticeWhen(new Date(2026, 11, 17, 9, 0).toISOString(), now)).toBe("jue 17 dic");
});
