// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { EmptyStage, STAGES } from "@/components/club/EmptyStage";
import { NoFamily } from "@/components/club/family/NoFamily";
import { stillOf } from "@/components/club/web/story/who";

afterEach(cleanup);

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = vi.fn();
  HTMLDialogElement.prototype.close = vi.fn();
});

describe("the parts of the club with nothing in them yet", () => {
  it.each(Object.entries(STAGES))("%s has its gymnast drawn", (_, who) => {
    expect(existsSync(join(process.cwd(), "public", stillOf(who)))).toBe(true);
  });

  it("says what there is to do, and the picture adds nothing to who listens", () => {
    const { container } = render(
      <EmptyStage of="gimnastas" title="Aquí estarán tus gimnastas" actions={<button type="button">Añadir</button>}>
        <p>Empieza por un nombre.</p>
      </EmptyStage>
    );
    expect(screen.getByRole("heading", { level: 2, name: "Aquí estarán tus gimnastas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Añadir" })).toBeTruthy();
    expect(container.querySelector("img")!.getAttribute("alt")).toBe("");
  });

  it("a dialog opened from a cloth keeps its own colours", () => {
    const { container } = render(
      <EmptyStage of="gimnastas" title="x">
        <ClubDialog open label="Añadir gimnasta" onClose={() => {}}>
          <p>Nombre</p>
        </ClubDialog>
      </EmptyStage>
    );
    expect(container.querySelector("dialog")!.classList.contains("club")).toBe(true);
  });

  it("a page that is not there and an account without a gymnast keep one main title", () => {
    render(
      <ClubTrouble title="No encontramos esta página" home={{ href: "/", label: "Ir al inicio" }}>
        Puede que el enlace sea antiguo.
      </ClubTrouble>
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Ir al inicio" }).getAttribute("href")).toBe("/");
    cleanup();
    render(<NoFamily email="ana@example.invalid" />);
    expect(screen.getByRole("heading", { level: 1, name: "Todavía no vemos a tu gimnasta" })).toBeTruthy();
  });
});

describe("the cloth on the older pieces", () => {
  const css = readFileSync("src/components/club/web/web.css", "utf8");

  it("never repaints the label of a button", () => {
    expect(css).toContain('.club-web-hero [class*="text-white"]:not(a, button, a *, button *)');
  });

  it("gives white pieces back the grey of what is chosen", () => {
    expect(css).toMatch(/\.club-dressed :is\(\.web-device, \.bg-club-bg\) \{\s*--club-fill: #f1f1f7/);
  });
});
