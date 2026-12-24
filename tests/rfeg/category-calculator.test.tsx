// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CategoryCalculator } from "@/app/recursos/categorias-2027/CategoryCalculator";

const choose = (discipline: string, year: string) => {
  fireEvent.change(screen.getByLabelText("Modalidad"), { target: { value: discipline } });
  fireEvent.change(screen.getByLabelText("Año de nacimiento"), { target: { value: year } });
  return screen.getByTestId("answer").textContent ?? "";
};

describe("category calculator", () => {
  it("answers for the year and the discipline chosen", () => {
    render(<CategoryCalculator />);
    const women = choose("gaf", "2016");
    expect(women).toContain("En 2027 cumple 11 años");
    expect(women).toContain("recomienda Base 6");
    expect(women).toContain("Alevín VO4");
    expect(women).not.toContain("Pre-Alevín VO3");
    expect(choose("gaf", "2012")).toContain("recomienda Base 8, 9 o 10");

    const rhythmic = choose("gr", "2016");
    expect(rhythmic).toContain("Alevín 2016Con aro");
    expect(rhythmic).toContain("InfantilCon 5 cuerdas");
    expect(rhythmic).not.toContain("recomienda");
  });

  it("says so when there is no category yet, or no longer", () => {
    render(<CategoryCalculator />);
    expect(choose("gam", "2021")).toContain("Todavía no puede ir");
    expect(choose("gam", "2003")).toContain("cumple 24 años o más");
    expect(screen.getByTestId("answer").textContent).toContain("No hay categoría para su año.");
  });
});
