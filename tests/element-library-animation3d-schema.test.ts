import { describe, expect, it } from "vitest";

import { elementAnimation3dSchema } from "@/modules/element-library/animation3d/types";

const clip = {
  formatVersion: 3,
  edition: "fig-wag-2025-2028",
  elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
  apparatus: "floor",
  apparatusParams: { floorSize: 12 },
  fps: 30,
  duration: 1,
  bones: ["pelvis"],
  quatScale: 10000,
  posScale: 1000,
  root: [[0, 0, 0]],
  com: [[0, 900, 0]],
  quats: [[0, 0, 0, 10000]],
  phases: [{ t: 0, name: "Inicio", cue: "Mantén el cuerpo alineado." }],
  source: "fisica",
};

describe("elementAnimation3dSchema", () => {
  it("acepta un clip válido y rechaza filas con longitudes incorrectas", () => {
    expect(elementAnimation3dSchema.safeParse(clip).success).toBe(true);
    expect(elementAnimation3dSchema.safeParse({ ...clip, root: [[0, 0]] }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...clip, com: [[0, 900]] }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...clip, quats: [[0, 0, 0]] }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...clip, com: [[0, 900, 0], [1, 2, 3]] }).success).toBe(false);
  });

  it("rechaza claves adicionales y aparatos desconocidos", () => {
    expect(elementAnimation3dSchema.safeParse({ ...clip, extra: true }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...clip, apparatus: "vault" }).success).toBe(false);
  });

  it("acepta el cuerpo masculino o femenino y rechaza otros", () => {
    expect(elementAnimation3dSchema.safeParse({ ...clip, body: "m" }).success).toBe(true);
    expect(elementAnimation3dSchema.safeParse({ ...clip, body: "x" }).success).toBe(false);
  });

  it("acepta y valida los campos de enseñanza y vuelo", () => {
    const teaching = {
      ...clip,
      phases: [{
        t: 0,
        name: "Inicio",
        cue: "Mantén el cuerpo alineado.",
        student: "Ponte recta.",
        why: "La tensión transmite la fuerza.",
        error: "Espalda arqueada.",
        fix: "Aprieta el abdomen.",
        key: 0.5,
        focus: ["arms"],
        angle: "hip",
      }],
      flights: [[0.2, 0.6]],
    };

    expect(elementAnimation3dSchema.safeParse(teaching).success).toBe(true);
    expect(elementAnimation3dSchema.safeParse({ ...teaching, phases: [{ ...teaching.phases[0], key: 5 }] }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...teaching, phases: [{ ...teaching.phases[0], focus: ["wings"] }] }).success).toBe(false);
    expect(elementAnimation3dSchema.safeParse({ ...teaching, flights: [[0.6, 0.2]] }).success).toBe(false);
  });
});
