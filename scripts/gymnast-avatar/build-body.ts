/**
 * Makes the bodies of "Mi gimnasta": a soft and childlike one, the same for every girl and boy, and two grown-up ones
 * in a tracksuit, a woman and a man, for whoever trains or runs a club. Round shapes along the bones of
 * public/gimnasta/gimnasta.glb, melted together, so that our own movements fit the child without a change.
 * The head is not here: it is built in the browser (src/lib/gymnast-avatar/head.ts).
 *
 *   npx tsx scripts/gymnast-avatar/build-body.ts   writes public/gimnasta/{cuerpo,adulto,hombre}.bin
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Matrix4, Quaternion, Vector3 } from "three";

const OUT = join(process.cwd(), "public/gimnasta");
const glb = readFileSync(join(OUT, "gimnasta.glb"));
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")) as {
  nodes: Array<{ name: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }>;
  scenes: Array<{ nodes: number[] }>;
  skins: Array<{ joints: number[] }>;
};
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const short = (values: number[]) => values.map((value) => Number(value.toFixed(5)));

/** A round cone from `a` to `b` that follows `bone`; `flat` presses it from front to back. */
interface Shape { bone: string; a: Vector3; b: Vector3; ra: number; rb: number; flat: number }
type Put = (bone: string, a: Vector3, b: Vector3, ra: number, rb?: number, flat?: number) => void;

/** `longer`: how many times each bone is as far from the one above as it was. */
function make(file: string, longer: (bone: string) => number, shape: (put: Put, at: (name: string) => Vector3) => void) {
const joints = new Map<string, Vector3>();
/** The bones, from the root out: name, place of its parent in this list, and how it sits on it. */
const skeleton: Array<[string, number, number[], number[]]> = [];
(function walk(ids: number[], parent: Matrix4, above: number) {
  for (const id of ids) {
    const { name, children = [], translation: was = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = json.nodes[id]!;
    const translation = was.map((value) => value * longer(name));
    const local = new Matrix4().compose(
      new Vector3(...translation),
      new Quaternion(...(rotation as [number, number, number, number])),
      new Vector3(...scale)
    );
    const world = new Matrix4().multiplyMatrices(parent, local);
    joints.set(name, new Vector3().setFromMatrixPosition(world));
    const isMesh = !children.length && !json.skins[0]!.joints.includes(id);
    if (!isMesh) skeleton.push([name, above, short(translation), short(rotation)]);
    walk(children, world, skeleton.length - 1);
  }
})(json.scenes[0]!.nodes, new Matrix4(), -1);
const at = (name: string) => joints.get(name)!.clone();
const shapes: Shape[] = [];
shape((bone, a, b, ra, rb = ra, flat = 1) => shapes.push({ bone, a, b, ra, rb, flat }), at);

const d = new Vector3();
function distance({ a, b, ra, rb, flat }: Shape, x: number, y: number, z: number): number {
  const middle = (a.z + b.z) / 2;
  const deep = middle + (z - middle) / flat;
  d.subVectors(b, a);
  const t = Math.min(Math.max(((x - a.x) * d.x + (y - a.y) * d.y + (deep - a.z) * d.z) / Math.max(d.lengthSq(), 1e-9), 0), 1);
  return (Math.hypot(x - a.x - d.x * t, y - a.y - d.y * t, deep - a.z - d.z * t) - (ra + (rb - ra) * t)) * (flat < 1 ? 0.9 : 1);
}
/** Inside a limb the shapes only touch: melting them would leave a bump in every joint. Between limbs they melt. */
const limbOf = ({ bone }: Shape) => (/^(clavicle|spine|pelvis|neck|head)/.test(bone) ? "trunk" : bone.replace(/^(upperarm|lowerarm|hand|thumb_0\d)/, "arm").replace(/^(thigh|calf|foot|ball)/, "leg"));
const limbs = [...new Set(shapes.map(limbOf))].map((limb) => shapes.filter((shape) => limbOf(shape) === limb));
const melted = (values: number[], much: number) => -much * Math.log(Math.max(values.reduce((sum, value) => sum + Math.exp(-value / much), 0), 1e-30));
const body = (x: number, y: number, z: number) =>
  melted(limbs.map((limb, i) => melted(limb.map((shape) => distance(shape, x, y, z)), i === 0 ? 0.014 : 0.0035)), 0.016);

/* The surface, by naive surface nets: one point for each cube it goes through. */
const STEP = 0.0145;
const low = v(-0.56, -0.03, -0.14);
const tall = Math.max(1.48, ...shapes.map(({ b, rb }) => b.y + rb + 0.06));
const size = [Math.ceil(1.12 / STEP), Math.ceil(tall / STEP), Math.ceil(0.46 / STEP)] as const;
const [nx, ny, nz] = size.map((n) => n + 1) as [number, number, number];
const field = new Float32Array(nx * ny * nz);
const cell = (i: number, j: number, k: number) => i + nx * (j + ny * k);
for (let k = 0; k < nz; k += 1)
  for (let j = 0; j < ny; j += 1)
    for (let i = 0; i < nx; i += 1) field[cell(i, j, k)] = body(low.x + i * STEP, low.y + j * STEP, low.z + k * STEP);

const points: number[] = [];
const pointOf = new Int32Array(field.length).fill(-1);
const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1, (n >> 1) & 1, n >> 2] as const);
const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
for (let k = 0; k < size[2]; k += 1)
  for (let j = 0; j < size[1]; j += 1)
    for (let i = 0; i < size[0]; i += 1) {
      const values = corners.map(([a, b, c]) => field[cell(i + a, j + b, k + c)]!);
      const inside = values.filter((value) => value < 0).length;
      if (inside === 0 || inside === 8) continue;
      const sum = [0, 0, 0];
      let count = 0;
      for (const [p, q] of edges) {
        const [one, two] = [values[p]!, values[q]!];
        if (one < 0 === two < 0) continue;
        const t = one / (one - two);
        for (let axis = 0; axis < 3; axis += 1) sum[axis]! += corners[p]![axis]! + t * (corners[q]![axis]! - corners[p]![axis]!);
        count += 1;
      }
      pointOf[cell(i, j, k)] = points.length / 3;
      points.push(low.x + (i + sum[0]! / count) * STEP, low.y + (j + sum[1]! / count) * STEP, low.z + (k + sum[2]! / count) * STEP);
    }
const triangles: number[] = [];
const strides = [1, nx, nx * ny];
for (let k = 1; k < size[2]; k += 1)
  for (let j = 1; j < size[1]; j += 1)
    for (let i = 1; i < size[0]; i += 1) {
      const here = cell(i, j, k);
      for (let axis = 0; axis < 3; axis += 1) {
        const next = here + strides[axis]!;
        if (field[here]! < 0 === field[next]! < 0) continue;
        const [u, w] = [strides[(axis + 1) % 3]!, strides[(axis + 2) % 3]!];
        const quad = [here, here - u, here - u - w, here - w].map((n) => pointOf[n]!);
        if (quad.some((n) => n < 0)) continue;
        const [a, b, c, e] = quad as [number, number, number, number];
        triangles.push(...(field[here]! < 0 ? [a, c, b, a, e, c] : [a, b, c, a, c, e]));
      }
    }

/* On the surface exactly, with its true normal, and who moves each point. */
const slope = (x: number, y: number, z: number) => {
  const e = 0.002;
  return v(body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)).normalize();
};
const count = points.length / 3;
const names = [...new Set(shapes.map(({ bone }) => bone))];
const positions = new Int16Array(count * 3);
const normals = new Int8Array(count * 4);
const bones = new Uint8Array(count * 4);
const weights = new Uint8Array(count * 4);
for (let n = 0; n < count; n += 1) {
  let [x, y, z] = points.slice(3 * n, 3 * n + 3) as [number, number, number];
  let normal = slope(x, y, z);
  for (let step = 0; step < 3; step += 1) {
    const off = body(x, y, z);
    [x, y, z] = [x - normal.x * off, y - normal.y * off, z - normal.z * off];
    normal = slope(x, y, z);
  }
  positions.set([x, y, z].map((value) => Math.round(value * 20000)), 3 * n);
  normals.set([normal.x, normal.y, normal.z, 0].map((value) => Math.round(value * 127)), 4 * n);
  const pull = new Map<string, number>();
  for (const shape of shapes) {
    const force = Math.exp(-Math.max(distance(shape, x, y, z), -0.01) / 0.0125);
    pull.set(shape.bone, Math.max(pull.get(shape.bone) ?? 0, force));
  }
  const best = [...pull].sort((one, two) => two[1] - one[1]).slice(0, 4);
  const all = best.reduce((sum, [, force]) => sum + force, 0);
  const shares = best.map(([, force]) => Math.round((255 * force) / all));
  shares[0]! += 255 - shares.reduce((sum, share) => sum + share, 0);
  best.forEach(([bone], i) => {
    bones[4 * n + i] = names.indexOf(bone);
    weights[4 * n + i] = shares[i]!;
  });
}

/* cuerpo.bin: the length of the header, the header in JSON, and the arrays one after another. */
const padded = (text: string) => text.padEnd(Math.ceil(text.length / 4) * 4);
const index = new Uint16Array(triangles);
const words = Buffer.from(padded(JSON.stringify({ count, index: index.length, scale: 1 / 20000, bones: names, skeleton })));
const header = Buffer.concat([Buffer.from(new Uint32Array([words.length]).buffer), words]);
const parts = [positions, normals, bones, weights, index].map((array) => {
  const bytes = Buffer.from(array.buffer);
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
});
writeFileSync(join(OUT, file), Buffer.concat([header, ...parts]));
console.log(`${file}: ${count} points, ${index.length / 3} triangles, ${Math.round((header.length + parts.reduce((sum, part) => sum + part.length, 0)) / 1024)} KB, ${names.length} bones`);
}

/** A soft hand: the palm, the fingers together and the thumb. */
function hand(put: Put, at: (name: string) => Vector3, side: string, much = 1) {
  const wrist = at(`hand_${side}`);
  for (const finger of ["index", "middle", "ring", "pinky"]) {
    const [root, tip] = [at(`${finger}_01_${side}`), at(`${finger}_03_${side}`)];
    put(`hand_${side}`, wrist.clone().lerp(root, 0.15), root, 0.021 * much, 0.018 * much);
    put(`hand_${side}`, root, tip, 0.0165 * much, 0.0135 * much);
  }
  put(`thumb_01_${side}`, wrist.clone().lerp(at(`thumb_01_${side}`), 0.5), at(`thumb_02_${side}`), 0.017 * much, 0.015 * much);
  put(`thumb_02_${side}`, at(`thumb_02_${side}`), at(`thumb_03_${side}`), 0.015 * much, 0.0125 * much);
}

make("cuerpo.bin", () => 1, (put, at) => {
  put("pelvis", v(-0.045, 0.795, 0.004), v(0.045, 0.795, 0.004), 0.094, 0.094, 0.86);
  put("spine_01", v(0, 0.83, 0.006), v(0, 0.89, 0.008), 0.106, 0.1, 0.84);
  put("spine_02", v(0, 0.9, 0.012), v(0, 0.99, 0.012), 0.1, 0.1, 0.84);
  put("spine_03", v(0, 1.0, 0.012), v(0, 1.13, 0.01), 0.1, 0.099, 0.8);
  put("spine_03", v(-0.075, 1.165, 0.008), v(0.075, 1.165, 0.008), 0.062, 0.062, 0.9);
  put("neck_01", v(0, 1.19, 0.002), v(0, 1.3, 0.008), 0.054, 0.05);
  put("head", v(0, 1.31, 0.01), v(0, 1.4, 0.02), 0.045, 0.05);
  for (const side of ["l", "r"]) {
    const x = side === "l" ? 1 : -1;
    const [shoulder, elbow, wrist] = [at(`upperarm_${side}`), at(`lowerarm_${side}`), at(`hand_${side}`)];
    put(`clavicle_${side}`, v(0.06 * x, 1.175, 0.012), shoulder.clone().add(v(-0.012 * x, -0.008, 0)), 0.052, 0.047);
    put(`upperarm_${side}`, shoulder, elbow, 0.046, 0.037);
    put(`lowerarm_${side}`, elbow, elbow.clone().lerp(wrist, 0.35), 0.037, 0.039);
    put(`lowerarm_${side}`, elbow.clone().lerp(wrist, 0.35), wrist, 0.039, 0.027);
    hand(put, at, side);

    const [hip, knee, ankle, ball] = [at(`thigh_${side}`), at(`calf_${side}`), at(`foot_${side}`), at(`ball_${side}`)];
    put(`thigh_${side}`, hip.clone().add(v(-0.008 * x, 0, -0.004)), knee, 0.087, 0.054);
    put(`calf_${side}`, knee, knee.clone().lerp(ankle, 0.3).add(v(0, 0, -0.006)), 0.054, 0.053);
    put(`calf_${side}`, knee.clone().lerp(ankle, 0.3).add(v(0, 0, -0.006)), ankle, 0.053, 0.038);
    put(`foot_${side}`, ankle.clone().add(v(0, -0.028, -0.018)), ball.clone().add(v(0, 0.02, -0.01)), 0.036, 0.033);
    put(`foot_${side}`, ankle, ankle.clone().add(v(0, -0.02, 0.03)), 0.034, 0.034);
    put(`ball_${side}`, ball.clone().add(v(0, 0.017, 0)), ball.clone().add(v(0.002 * x, 0.012, 0.038)), 0.031, 0.025);
  }
});

/** Jacket, trousers and trainers. They do no elements, so their bones may be longer than the ones of our movements. */
interface Adult {
  /** How many times each bone is as far from the one above as in the child. */
  longer: Record<string, number>;
  /** Half of the shoulders and how round they are, the chest, the waist, the edge of the jacket and the hips. */
  shoulders: [number, number]; chest: number; waist: number; edge: number; hips: number;
  neck: number; arm: [number, number]; leg: [number, number]; hand: number;
}
function adult(file: string, size: Adult) {
  make(file, (bone) => size.longer[bone] ?? size.longer[bone.replace(/_[lr]$/, "")] ?? 1, (put, at) => {
    const { shoulders, chest: wide, waist: middle, edge, arm, leg } = size;
    const [hips, waist, chest, neck, head] = [at("pelvis"), at("spine_02"), at("spine_03"), at("neck_01"), at("head")];
    put("pelvis", v(-0.05, hips.y - 0.02, 0.004), v(0.05, hips.y - 0.02, 0.004), size.hips, size.hips, 0.86);
    // The jacket ends over the trousers, with an edge that is seen.
    put("pelvis", v(-0.04, hips.y + 0.03, 0.006), v(0.04, hips.y + 0.03, 0.006), edge, edge, 0.86);
    put("spine_01", v(-0.02, hips.y + 0.07, 0.008), v(0.02, waist.y, 0.01), edge + 0.004, middle, 0.84);
    put("spine_02", v(-0.015, waist.y, 0.012), v(0.015, chest.y, 0.013), middle, wide, 0.84);
    put("spine_03", v(0, chest.y, 0.013), v(0, neck.y - 0.13, 0.012), wide - 0.002, wide, 0.8);
    put("spine_03", v(-shoulders[0], neck.y - 0.115, 0.008), v(shoulders[0], neck.y - 0.115, 0.008), shoulders[1], shoulders[1], 0.92);
    put("neck_01", v(0, neck.y - 0.1, 0.004), v(0, neck.y - 0.005, 0.008), size.neck + 0.027, size.neck + 0.017);
    put("neck_01", v(0, neck.y, 0.006), v(0, head.y - 0.05, 0.012), size.neck, size.neck - 0.002);
    put("head", v(0, head.y - 0.07, 0.014), v(0, head.y + 0.01, 0.022), size.neck - 0.004, 0.048);
    for (const side of ["l", "r"]) {
      const x = side === "l" ? 1 : -1;
      const [shoulder, elbow, wrist] = [at(`upperarm_${side}`), at(`lowerarm_${side}`), at(`hand_${side}`)];
      put(`clavicle_${side}`, v(0.07 * x, neck.y - 0.108, 0.012), shoulder.clone().add(v(-0.014 * x, -0.01, 0)), 0.062, arm[0] + 0.001);
      put(`upperarm_${side}`, shoulder, elbow, arm[0], arm[1]);
      put(`lowerarm_${side}`, elbow, elbow.clone().lerp(wrist, 0.82), arm[1], arm[1] - 0.004);
      put(`lowerarm_${side}`, elbow.clone().lerp(wrist, 0.86), wrist.clone().lerp(elbow, 0.04), 0.037 * size.hand / 1.08, 0.034 * size.hand / 1.08);
      hand(put, at, side, size.hand);

      const [hip, knee, ankle, ball] = [at(`thigh_${side}`), at(`calf_${side}`), at(`foot_${side}`), at(`ball_${side}`)];
      put(`thigh_${side}`, hip.clone().add(v(-0.006 * x, 0, -0.004)), knee, leg[0], leg[1]);
      put(`calf_${side}`, knee, ankle.clone().add(v(0, 0.045, 0)), leg[1], leg[1] - 0.011);
      put(`foot_${side}`, ankle.clone().add(v(0, -0.02, -0.022)), ball.clone().add(v(0, 0.032, -0.012)), 0.043, 0.041);
      put(`foot_${side}`, ankle.clone().add(v(0, 0.01, 0)), ankle.clone().add(v(0, -0.01, 0.03)), 0.042, 0.04);
      put(`ball_${side}`, ball.clone().add(v(0, 0.028, 0)), ball.clone().add(v(0.002 * x, 0.022, 0.045)), 0.04, 0.034);
    }
  });
}
adult("adulto.bin", {
  longer: { pelvis: 1.086, calf: 1.09, foot: 1.09, spine_02: 1.12, spine_03: 1.12, neck_01: 1.04, upperarm: 1.08, lowerarm: 1.07, hand: 1.05 },
  shoulders: [0.088, 0.068], chest: 0.116, waist: 0.107, edge: 0.113, hips: 0.1, neck: 0.045, arm: [0.055, 0.047], leg: [0.092, 0.066], hand: 1.08,
});
adult("hombre.bin", {
  longer: { pelvis: 1.1, calf: 1.106, foot: 1.106, spine_02: 1.16, spine_03: 1.16, neck_01: 1.05, upperarm: 1.4, lowerarm: 1.1, hand: 1.09 },
  shoulders: [0.136, 0.077], chest: 0.137, waist: 0.124, edge: 0.109, hips: 0.095, neck: 0.056, arm: [0.066, 0.057], leg: [0.09, 0.068], hand: 1.17,
});
