import { describe, expect, it } from "vitest";

import { comVelocity, flightAt, flightStats, speed, spinRate } from "@/modules/element-library/animation3d/biomechanics";
import type { ElementAnimation3DClip } from "@/modules/element-library/animation3d/types";

const turn = (degrees: number) => {
  const half = degrees * Math.PI / 360;
  return [Math.round(Math.sin(half) * 10000), 0, 0, Math.round(Math.cos(half) * 10000)];
};

const clip = {
  formatVersion: 3,
  edition: "fig-wag-2025-2028",
  elementKey: "fx_test",
  apparatus: "floor",
  apparatusParams: { floorSize: 12 },
  fps: 30,
  duration: 0.1,
  bones: ["pelvis"],
  quatScale: 10000,
  posScale: 1000,
  root: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  com: [[0, 1000, 0], [100, 1100, 0], [200, 1150, 0], [300, 1150, 0]],
  quats: [turn(0), turn(12), turn(24), turn(36)],
  phases: [{ t: 0, name: "Inicio", cue: "Empieza." }],
  flights: [[0, 0.1]],
  source: "fisica",
} as const satisfies ElementAnimation3DClip;

describe("3D animation biomechanics", () => {
  it("calculates centre-of-mass velocity and speed", () => {
    const velocity = comVelocity(clip, 1 / 30);
    expect(velocity[0]).toBeCloseTo(3, 3);
    expect(velocity[1]).toBeCloseTo(2.25, 3);
    expect(velocity[2]).toBeCloseTo(0, 3);
    expect(speed([3, 4, 0])).toBeCloseTo(5, 3);
  });

  it("calculates spin and reports zero when the pelvis is absent", () => {
    expect(spinRate(clip, 1 / 30)).toBeCloseTo(1, 2);
    expect(spinRate({ ...clip, bones: ["spine_01"] }, 1 / 30)).toBe(0);
  });

  it("calculates flight statistics and finds the active flight", () => {
    const flight = flightStats(clip)[0]!;
    expect(flight.airTime).toBeCloseTo(0.1, 3);
    expect(flight.rise).toBeCloseTo(0.15, 3);
    expect(flight.takeoffSpeed).toBeCloseTo(3.6, 2);
    expect(flightAt(clip, 0.05)).not.toBeNull();
    expect(flightAt({ ...clip, flights: [] }, 0.05)).toBeNull();
  });
});
