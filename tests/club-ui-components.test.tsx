// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AttendanceDots, RollCall, type AttendanceMark } from "@/components/club/attendance";
import { ClassBlock } from "@/components/club/ClassBlock";
import { LeotardPicker, Segmented } from "@/components/club/controls";
import { resolveLeotards } from "@/lib/club-ui/design";

afterEach(cleanup);

const look = resolveLeotards([{ id: "g", color: "#08754a", cut: "diag" }]).get("g")!;
const gymnasts = ["Abril Cano", "Claudia Sanz", "Noa Campos"].map((name, i) => ({ id: `a${i}`, name }));

function Rack({ onSave, ...props }: { onSave: (marks: Record<string, AttendanceMark>) => void } & Partial<React.ComponentProps<typeof RollCall>>) {
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({});
  return (
    <RollCall
      look={look}
      gymnasts={gymnasts}
      marks={marks}
      onMark={(id, mark) => setMarks((all) => ({ ...all, [id]: mark }))}
      {...props}
      onSave={() => onSave(marks)}
    />
  );
}

describe("RollCall", () => {
  it("saves a class with one absence in two taps, and records nothing before that", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Rack onSave={onSave} />);
    expect(screen.getByText(/Toca a quien falte/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Claudia Sanz: viene" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Claudia Sanz: falta" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Guardar lista" }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ a1: "absent" });
  });

  it("counts a late gymnast as here and an excused one as missing", async () => {
    const user = userEvent.setup();
    const { container } = render(<Rack onSave={vi.fn()} />);
    const count = () => container.querySelector("[aria-live]")!.textContent;
    await user.click(screen.getByRole("button", { name: "Noa Campos: viene" }));
    expect(count()).toBe("2 vienen, 1 falta");

    const reason = within(screen.getByRole("group", { name: "Motivo de Noa Campos" }));
    await user.click(reason.getByRole("button", { name: "Avisó" }));
    expect(count()).toBe("2 vienen, 1 falta");
    await user.click(reason.getByRole("button", { name: "Tarde" }));
    expect(count()).toBe("3 vienen. Toca a quien falte");
    expect(reason.getByRole("button", { name: "Tarde" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("a second tap brings the gymnast back", async () => {
    const user = userEvent.setup();
    render(<Rack onSave={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Abril Cano: viene" }));
    await user.click(screen.getByRole("button", { name: "Abril Cano: falta" }));
    expect(screen.queryByRole("group", { name: "Motivo de Abril Cano" })).toBeNull();
  });

  it("cannot be changed or saved twice while it is saving, and keeps the focus", async () => {
    const onSave = vi.fn();
    const { rerender } = render(<Rack onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: "Guardar lista" }));
    rerender(<Rack onSave={onSave} saving />);
    const save = screen.getByRole("button", { name: "Guardando…" });
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(save);
    expect((screen.getByRole("button", { name: "Abril Cano: viene" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<Rack onSave={onSave} saved />);
    expect(screen.getByRole("status").textContent).toBe("Lista guardada");
  });

  it("announces the whole count and moves nothing until a tap", async () => {
    const { container } = render(<Rack onSave={vi.fn()} />);
    expect(container.querySelector("[aria-live]")!.getAttribute("aria-atomic")).toBe("true");
    expect(container.querySelectorAll(".club-hop")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Abril Cano: viene" }));
    await userEvent.click(screen.getByRole("button", { name: "Abril Cano: falta" }));
    expect(container.querySelectorAll(".club-hop")).toHaveLength(1);
  });

  it("does not offer to save an empty class", () => {
    render(<Rack onSave={vi.fn()} gymnasts={[]} />);
    expect((screen.getByRole("button", { name: "Guardar lista" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("announces a problem", () => {
    render(<Rack onSave={vi.fn()} notice="Sin conexión" />);
    expect(screen.getByRole("alert").textContent).toBe("Sin conexión");
  });
});

describe("AttendanceDots", () => {
  it("says how many classes she came to, leaving out the ones without a list", () => {
    render(<AttendanceDots marks={["present", "late", "absent", "excused", null]} />);
    expect(screen.getByText("Ha venido a 2 de 4")).toBeTruthy();
  });

  it("tells a gymnast without classes from classes without a list", () => {
    const { rerender } = render(<AttendanceDots marks={[]} />);
    expect(screen.getByText("Sin listas en los últimos 3 meses")).toBeTruthy();
    rerender(<AttendanceDots marks={[null, null]} />);
    expect(screen.getByText("Sin listas todavía")).toBeTruthy();
  });
});

describe("choices", () => {
  it("Segmented tells which one is on", async () => {
    const onChange = vi.fn();
    render(<Segmented label="Mostrar" options={[{ value: "a", label: "Deben" }, { value: "b", label: "Pagadas" }]} value="a" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Deben", pressed: true })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pagadas", pressed: false }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("LeotardPicker changes one thing at a time", async () => {
    const onChange = vi.fn();
    render(<LeotardPicker look={look} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Cielo" }));
    expect(onChange.mock.lastCall![0]).toMatchObject({ color: { id: "cielo" }, cut: { id: "diag" } });
    await userEvent.click(screen.getByRole("button", { name: "Onda" }));
    expect(onChange.mock.lastCall![0]).toMatchObject({ color: { id: "esmeralda" }, cut: { id: "wave" } });
  });

  it("ClassBlock reads as name and detail, and marks the open one", () => {
    render(<ClassBlock look={look} name="Base 3" detail="17:30, Marta" current />);
    expect(screen.getByRole("button", { name: /Base 3\s*17:30, Marta/ }).getAttribute("aria-current")).toBe("true");
  });
});
