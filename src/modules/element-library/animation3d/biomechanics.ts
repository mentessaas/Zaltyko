import type { ElementAnimation3DClip } from "./types";

// Numbers shown in the teaching layer. Pure functions over the clip data: the browser only reads
// what the offline engine computed (ADR-0032), it never simulates.

export type Vec3 = [number, number, number];
const GRAVITY = 9.81;
export type FlightStats = { start: number; end: number; airTime: number; rise: number; takeoffSpeed: number };

function frameIndex(clip: ElementAnimation3DClip, time: number): number {
  const last = clip.com.length - 1;
  return Math.min(Math.max(Math.round(time * clip.fps), 0), last);
}

/** Centre of mass in metres at the frame nearest to `time`. */
export function comAt(clip: ElementAnimation3DClip, time: number): Vec3 {
  const point = clip.com[frameIndex(clip, time)]!;
  return [point[0]! / clip.posScale, point[1]! / clip.posScale, point[2]! / clip.posScale];
}

/** Velocity of the centre of mass in m/s (central difference over the neighbouring frames). */
export function comVelocity(clip: ElementAnimation3DClip, time: number): Vec3 {
  const last = clip.com.length - 1;
  const index = frameIndex(clip, time);
  const before = Math.max(index - 1, 0);
  const after = Math.min(index + 1, last);
  if (after === before) return [0, 0, 0];
  const scale = clip.fps / ((after - before) * clip.posScale);
  const a = clip.com[before]!;
  const b = clip.com[after]!;
  return [(b[0]! - a[0]!) * scale, (b[1]! - a[1]!) * scale, (b[2]! - a[2]!) * scale];
}

export function speed(velocity: Vec3): number {
  return Math.hypot(velocity[0], velocity[1], velocity[2]);
}

/** How fast the whole body is turning, in turns per second, from the pelvis rotation between frames. */
export function spinRate(clip: ElementAnimation3DClip, time: number): number {
  const pelvis = clip.bones.indexOf("pelvis");
  if (pelvis < 0) return 0;
  const last = clip.quats.length - 1;
  const index = frameIndex(clip, time);
  const before = Math.max(index - 1, 0);
  const after = Math.min(index + 1, last);
  if (after === before) return 0;
  const a = clip.quats[before]!;
  const b = clip.quats[after]!;
  let dot = 0;
  let lengthA = 0;
  let lengthB = 0;
  for (let offset = pelvis * 4; offset < pelvis * 4 + 4; offset += 1) {
    dot += a[offset]! * b[offset]!;
    lengthA += a[offset]! * a[offset]!;
    lengthB += b[offset]! * b[offset]!;
  }
  const cosine = Math.min(Math.abs(dot) / Math.sqrt(lengthA * lengthB || 1), 1);
  const angle = 2 * Math.acos(cosine);
  return angle * clip.fps / ((after - before) * 2 * Math.PI);
}

/** One entry per airborne span: time in the air, rise of the centre of mass and take-off speed. */
export function flightStats(clip: ElementAnimation3DClip): FlightStats[] {
  return (clip.flights ?? []).map(([start, end]) => {
    const first = frameIndex(clip, start);
    const final = frameIndex(clip, end);
    const base = clip.com[first]![1]!;
    let top = base;
    for (let index = first; index <= final; index += 1) top = Math.max(top, clip.com[index]![1]!);
    // In the air the centre of mass follows a parabola, so the take-off velocity follows exactly from
    // where it starts, where it ends and how long it flies; frame differences would blur it.
    const airTime = end - start;
    const from = clip.com[first]!;
    const to = clip.com[final]!;
    const horizontalX = (to[0]! - from[0]!) / clip.posScale / airTime;
    const horizontalZ = (to[2]! - from[2]!) / clip.posScale / airTime;
    const vertical = (to[1]! - from[1]!) / clip.posScale / airTime + GRAVITY * airTime / 2;
    return {
      start,
      end,
      airTime,
      rise: (top - base) / clip.posScale,
      takeoffSpeed: Math.hypot(horizontalX, vertical, horizontalZ),
    };
  });
}

/** The airborne span that contains `time`, or null on the ground. */
export function flightAt(clip: ElementAnimation3DClip, time: number): FlightStats | null {
  return flightStats(clip).find((flight) => time >= flight.start && time <= flight.end) ?? null;
}
