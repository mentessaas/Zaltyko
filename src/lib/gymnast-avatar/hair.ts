import {
  BufferGeometry,
  CapsuleGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";

import { headNormal, headPoint } from "./head";
import type { GymnastLook } from "./look";

type Style = GymnastLook["hair"];
const toward = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();
/** On her hair, in one direction, `lift` metres out. */
const on = (direction: Vector3, lift: number) => headPoint(direction).addScaledVector(headNormal(direction), lift);

/** Where the hair ends, from the front (0) to the nape (180°), as a height on her head. */
const LINES: Record<"up" | "short" | "curly", Array<[number, number]>> = {
  up: [[0, 0.56], [28, 0.53], [52, 0.38], [72, 0.12], [88, -0.02], [100, 0.0], [122, -0.3], [150, -0.56], [180, -0.62]],
  short: [[0, 0.4], [28, 0.36], [48, 0.22], [64, -0.12], [82, -0.42], [104, -0.56], [140, -0.7], [180, -0.72]],
  curly: [[0, 0.5], [28, 0.46], [52, 0.28], [72, -0.02], [90, -0.2], [115, -0.4], [150, -0.6], [180, -0.64]],
};
function endsAt(line: Array<[number, number]>, angle: number): number {
  const degrees = Math.abs((angle * 180) / Math.PI);
  const next = Math.max(1, line.findIndex(([at]) => at >= degrees));
  const [[a, low], [b, high]] = [line[next - 1]!, line[next]!];
  const t = (degrees - a) / (b - a);
  return low + (high - low) * t * t * (3 - 2 * t);
}

interface Cut {
  /** Moves the edge, as a height on the head. */
  edge?: (around: number) => number;
  /** More hair in one direction. */
  more?: (direction: Vector3) => number;
}
/** Hair close to her head, with a round edge. */
function cap(kind: keyof typeof LINES, thick: number, material: Material, puff = 0, { edge, more }: Cut = {}): Mesh {
  const [turns, rings] = [96, 26];
  const position: number[] = [];
  const index: number[] = [];
  const direction = new Vector3();
  for (let j = 0; j <= rings; j += 1)
    for (let i = 0; i <= turns; i += 1) {
      const around = (i / turns) * 2 * Math.PI - Math.PI;
      const s = j / rings;
      // Rings gather at the edge, where the curve is.
      const polar = (1 - (1 - s) ** 1.35) * Math.acos(endsAt(LINES[kind], around) + (edge?.(around) ?? 0));
      direction.set(Math.sin(polar) * Math.sin(around), Math.cos(polar), Math.sin(polar) * Math.cos(around));
      const low = Math.max(0, -direction.y) * puff;
      const lift = (thick + (more?.(direction) ?? 0)) * Math.sqrt(Math.max(0, 1 - s ** 12)) + low - (j === rings ? 0.004 : 0);
      position.push(...on(direction, lift).toArray());
      if (j === rings || i === turns) continue;
      const a = j * (turns + 1) + i;
      index.push(a, a + turns + 1, a + 1, a + 1, a + turns + 1, a + turns + 2);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
const hill = (value: number, at: number, wide: number) => Math.exp(-(((value - at) / wide) ** 2));

/** Loose hair down to the chin, open in front: it hangs from the widest part of her head. */
function curtain(material: Material): Mesh {
  const [turns, rings] = [60, 16];
  const position: number[] = [];
  const index: number[] = [];
  for (const inside of [0, 1])
    for (let j = 0; j <= rings; j += 1)
      for (let i = 0; i <= turns; i += 1) {
        const t = i / turns;
        const around = 1.17 + t * (2 * Math.PI - 2.34);
        const side = Math.sin(Math.PI * t);
        const down = j / rings;
        const top = on(toward(Math.sin(around), 0.12, Math.cos(around)), 0.02);
        const wide = 1 + 0.1 * Math.sin(down * 2.5) - 0.07 * down ** 3;
        const thick = inside ? 0.016 * Math.sqrt(Math.max(0, 1 - down ** 6)) * Math.min(1, side * 7) : 0;
        const out = new Vector3(top.x, 0, top.z);
        const reach = out.length() * wide - thick;
        out.setLength(reach);
        position.push(out.x, top.y - down * (0.172 + 0.02 * side) - (inside ? 0.004 * down : 0), out.z);
        if (j === rings || i === turns) continue;
        const a = inside * (rings + 1) * (turns + 1) + j * (turns + 1) + i;
        index.push(a, a + turns + 1, a + 1, a + 1, a + turns + 1, a + turns + 2);
      }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
/** The light on combed hair: a band that follows her head. */
function shine(material: Material, lift: number): Mesh {
  const position: number[] = [];
  const index: number[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i += 1) {
    const around = -0.9 + (i / steps) * 1.05;
    const wide = 0.04 * Math.sin((i / steps) * Math.PI) ** 0.5;
    for (const edge of [-1, 1]) {
      const polar = 0.72 + edge * wide;
      position.push(
        ...on(new Vector3(Math.sin(polar) * Math.sin(around), Math.cos(polar), Math.sin(polar) * Math.cos(around)), lift).toArray()
      );
    }
    if (i < steps) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
const ball = (material: Material, at: Vector3, radius: number, flat = 1) => {
  const mesh = new Mesh(new SphereGeometry(radius, 28, 20), material);
  mesh.position.copy(at);
  mesh.scale.y = flat;
  return mesh;
};
function band(material: Material, at: Vector3, out: Vector3, radius: number, thick: number): Mesh {
  const mesh = new Mesh(new TorusGeometry(radius, thick, 12, 32), material);
  mesh.position.copy(at);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), out);
  return mesh;
}
/** Always the same curls: a made-up order that does not change. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

/** Hair that hangs and swings: what holds it is on her head, the rest falls by its own weight. */
export class Tail {
  readonly group = new Group();
  private readonly points: Vector3[] = [];
  private readonly before: Vector3[] = [];
  private readonly tube: Mesh | null = null;
  private readonly beads: Object3D[] = [];
  private readonly step: number;

  constructor(
    private readonly root: Vector3,
    private readonly out: Vector3,
    length: number,
    private readonly radius: number[],
    kind: "loose" | "braid",
    hair: Material,
    tie: Material
  ) {
    const count = radius.length;
    this.step = length / (count - 1);
    for (let i = 0; i < count; i += 1) {
      this.points.push(new Vector3());
      this.before.push(new Vector3());
    }
    if (kind === "loose") {
      this.tube = new Mesh(new BufferGeometry(), hair);
      this.tube.frustumCulled = false;
      const index: number[] = [];
      const [rings, turns] = [Tail.RINGS, Tail.TURNS];
      for (let j = 0; j < rings; j += 1)
        for (let i = 0; i < turns; i += 1) {
          const [a, b] = [j * turns + i, j * turns + ((i + 1) % turns)];
          index.push(a, b, a + turns, b, b + turns, a + turns);
        }
      this.tube.geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array((rings + 1) * turns * 3), 3));
      this.tube.geometry.setIndex(index);
      this.group.add(this.tube);
    } else {
      radius.forEach((size, i) => {
        const last = i === count - 1;
        const bead = new Group();
        if (last) {
          const tip = new Mesh(new SphereGeometry(size, 18, 14), hair);
          tip.scale.set(0.8, 1.5, 0.8);
          bead.add(tip);
        } else if (i === count - 2) {
          const knot = new Mesh(new TorusGeometry(size * 0.72, size * 0.36, 10, 22), tie);
          knot.rotation.x = Math.PI / 2;
          bead.add(knot);
        } else
          for (const side of [-1, 1]) {
            const strand = new Mesh(new SphereGeometry(size, 18, 14), hair);
            strand.scale.set(0.72, 1.02, 0.86);
            strand.position.set(side * size * 0.42, (side * this.step) / 4, 0);
            strand.rotation.z = side * 0.55;
            bead.add(strand);
          }
        this.beads.push(bead);
        this.group.add(bead);
      });
    }
  }
  private static readonly RINGS = 30;
  private static readonly TURNS = 18;
  private started = false;

  /** `solids` are the round parts of her that the hair cannot go through. */
  swing(head: Object3D, seconds: number, solids: Array<{ at: Vector3; radius: number }>): void {
    const root = head.localToWorld(this.root.clone());
    const step = this.step * head.scale.x;
    const turned = head.getWorldQuaternion(new Quaternion());
    const out = this.out.clone().applyQuaternion(turned);
    if (!this.started) {
      this.points.forEach((point, i) => {
        point.copy(root).addScaledVector(out, i * step * 0.5).add(new Vector3(0, -i * step * 0.8, 0));
        this.before[i]!.copy(point);
      });
      this.started = true;
    }
    const steps = Math.max(1, Math.min(8, Math.round(seconds / 0.008)));
    const dt = Math.min(seconds, 0.064) / steps;
    for (let n = 0; n < steps; n += 1) {
      for (let i = 1; i < this.points.length; i += 1) {
        const [point, old] = [this.points[i]!, this.before[i]!];
        const moved = point.clone().sub(old).multiplyScalar(0.965);
        old.copy(point);
        point.add(moved);
        point.y -= 7.5 * dt * dt;
      }
      for (let round = 0; round < 6; round += 1) {
        this.points[0]!.copy(root);
        // The hair leaves the tie in one direction before it falls.
        this.points[1]!.lerp(root.clone().addScaledVector(out, step), 0.55);
        for (let i = 1; i < this.points.length; i += 1) {
          const [one, two] = [this.points[i - 1]!, this.points[i]!];
          const gap = two.clone().sub(one);
          const wrong = (gap.length() - step) / Math.max(gap.length(), 1e-6);
          if (i > 1) one.addScaledVector(gap, wrong * 0.5);
          two.addScaledVector(gap, -wrong * (i > 1 ? 0.5 : 1));
        }
        for (let i = 1; i < this.points.length; i += 1) {
          // Nor through the floor, when she is on her hands.
          this.points[i]!.y = Math.max(this.points[i]!.y, this.radius[i]! * head.scale.x);
          for (const solid of solids) {
            const away = this.points[i]!.clone().sub(solid.at);
            const least = solid.radius + this.radius[i]! * head.scale.x * 0.8;
            if (away.length() < least) this.points[i]!.copy(solid.at).addScaledVector(away.normalize(), least);
          }
        }
      }
    }
    this.draw();
  }

  private draw() {
    // A softer line than the one of the weights that fall.
    const soft = this.points.map((point, i, all) =>
      i === 0 || i === all.length - 1 ? point.clone() : point.clone().multiplyScalar(2).add(all[i - 1]!).add(all[i + 1]!).divideScalar(4)
    );
    const local = soft.map((point) => this.group.worldToLocal(point));
    const along = (t: number) => {
      const at = Math.min(t * (local.length - 1), local.length - 1.0001);
      const i = Math.floor(at);
      const k = at - i;
      const [p0, p1, p2, p3] = [local[Math.max(0, i - 1)]!, local[i]!, local[i + 1]!, local[Math.min(local.length - 1, i + 2)]!];
      const spline = (axis: "x" | "y" | "z") =>
        0.5 *
        (2 * p1[axis] +
          (p2[axis] - p0[axis]) * k +
          (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * k * k +
          (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * k * k * k);
      const r = this.radius[i]! + (this.radius[i + 1]! - this.radius[i]!) * k * k * (3 - 2 * k);
      return { point: new Vector3(spline("x"), spline("y"), spline("z")), r };
    };
    if (this.tube) {
      const attribute = this.tube.geometry.attributes.position as Float32BufferAttribute;
      const side = new Vector3(1, 0, 0);
      for (let j = 0; j <= Tail.RINGS; j += 1) {
        const t = j / Tail.RINGS;
        const { point, r } = along(t);
        const ahead = along(Math.min(1, t + 0.02)).point.sub(along(Math.max(0, t - 0.02)).point).normalize();
        side.addScaledVector(ahead, -side.dot(ahead)).normalize();
        const up = new Vector3().crossVectors(ahead, side);
        for (let i = 0; i < Tail.TURNS; i += 1) {
          const angle = (i / Tail.TURNS) * 2 * Math.PI;
          const spot = point.clone().addScaledVector(side, Math.cos(angle) * r).addScaledVector(up, Math.sin(angle) * r);
          attribute.setXYZ(j * Tail.TURNS + i, spot.x, spot.y, spot.z);
        }
      }
      attribute.needsUpdate = true;
      this.tube.geometry.computeVertexNormals();
      return;
    }
    this.beads.forEach((bead, i) => {
      bead.position.copy(local[i]!);
      const down = local[Math.min(i + 1, local.length - 1)]!.clone().sub(local[Math.max(i - 1, 0)]!).normalize().negate();
      bead.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), down);
    });
  }
}

export interface Hair {
  group: Group;
  tails: Tail[];
  /** Where a bow goes, and which way it looks. */
  bow: { at: Vector3; out: Vector3; size: number };
}

export function createHair(style: Style, hair: Material, light: Material, tie: Material): Hair {
  const group = new Group();
  const tails: Tail[] = [];
  const combed = () => {
    group.add(cap("up", 0.0095, hair), shine(light, 0.0105));
  };
  let bow = { at: on(toward(0.62, 0.72, 0.28), 0.014), out: toward(0.62, 0.72, 0.35), size: 0.9 };

  if (style === "mono") {
    combed();
    const out = toward(0, 0.86, -0.52);
    const at = on(out, 0.05);
    group.add(ball(hair, at, 0.058, 0.88), band(tie, on(out, 0.016), out, 0.036, 0.0095));
    bow = { at: on(toward(0, 0.95, -0.06), 0.03), out: toward(0, 0.55, 0.8), size: 1 };
  } else if (style === "coleta" || style === "trenza") {
    combed();
    const out = toward(0, 0.62, -0.78);
    group.add(band(tie, on(out, 0.017), out, 0.02, 0.0105));
    tails.push(
      style === "coleta"
        ? new Tail(on(out, 0.02), out, 0.3, [0.022, 0.03, 0.038, 0.043, 0.044, 0.041, 0.034, 0.023, 0.003], "loose", hair, tie)
        : new Tail(on(out, 0.022), out, 0.33, [0.028, 0.0285, 0.028, 0.0265, 0.025, 0.023, 0.021, 0.019, 0.0165, 0.014, 0.0145], "braid", hair, tie)
    );
    bow = { at: on(toward(0, 0.88, -0.4), 0.034), out: toward(0, 0.75, 0.55), size: 1 };
  } else if (style === "trenzas") {
    combed();
    for (const side of [-1, 1]) {
      const out = toward(side * 0.86, -0.14, -0.42);
      tails.push(new Tail(on(out, 0.012), out, 0.25, [0.026, 0.0265, 0.026, 0.0245, 0.0225, 0.0205, 0.018, 0.0145, 0.0145], "braid", hair, tie));
    }
  } else if (style === "monos") {
    combed();
    for (const side of [-1, 1]) {
      const out = toward(side * 0.7, 0.74, -0.12);
      group.add(ball(hair, on(out, 0.036), 0.046, 0.94), band(tie, on(out, 0.012), out, 0.03, 0.008));
    }
    bow = { at: on(toward(0, 0.98, 0.1), 0.014), out: toward(0, 0.7, 0.7), size: 0.95 };
  } else if (style === "rizos" || style === "afro") {
    const wide = style === "afro";
    group.add(cap("curly", wide ? 0.03 : 0.012, hair));
    const curls = wide ? 150 : 104;
    for (let i = 0; i < curls; i += 1) {
      // Spread evenly from the top, only where there is hair.
      const y = 1 - ((i + 0.5) / curls) * 1.72;
      const around = i * 2.399963 + 0.4;
      const flat = Math.sqrt(1 - y * y);
      const direction = new Vector3(flat * Math.sin(around), y, flat * Math.cos(around));
      if (y < endsAt(LINES.curly, Math.atan2(direction.x, direction.z)) + 0.05) continue;
      const size = (wide ? 0.027 : 0.0245) * (0.85 + 0.35 * chance(i));
      group.add(ball(hair, on(direction, (wide ? 0.05 : 0.014) + 0.006 * chance(i + 50)), size));
    }
    bow = { at: on(toward(0.66, 0.66, 0.36), wide ? 0.076 : 0.042), out: toward(0.6, 0.55, 0.6), size: 1 };
  } else if (style === "melena") {
    // Parted at one side, away from the face.
    group.add(cap("up", 0.016, hair, 0, { edge: (around) => 0.05 * hill(around, 0.3, 0.3) - 0.1 * hill(Math.abs(around), 0.95, 0.4) }));
    group.add(curtain(hair), shine(light, 0.0172));
    bow = { at: on(toward(0.62, 0.68, 0.38), 0.024), out: toward(0.55, 0.55, 0.62), size: 0.9 };
  } else if (style === "de-lado") {
    // From the parting, on her left, everything is combed to the other side.
    const swept: Cut = {
      edge: (around) => 0.07 * hill(around, 0.5, 0.22) - 0.17 * hill(around, -0.45, 0.42),
      more: ({ x, y, z }) => 0.03 * hill(x, -0.12, 0.42) * hill(z, 0.62, 0.42) * Math.max(0, y) - 0.007 * hill(x, 0.42, 0.05) * Math.max(0, z),
    };
    group.add(cap("up", 0.0125, hair, 0, swept));
    bow = { at: on(toward(0.62, 0.68, 0.38), 0.02), out: toward(0.55, 0.55, 0.62), size: 0.9 };
  } else if (style === "tupe") {
    group.add(
      cap("up", 0.0085, hair, 0, {
        edge: (around) => 0.05 * hill(around, 0, 0.5),
        // High in front, a little to one side, and flat behind.
        more: ({ x, y, z }) => 0.047 * Math.exp(-(((x - 0.08) / 0.6) ** 4)) * Math.exp(-(((z - 0.5) / 0.46) ** 4)) * Math.max(0, y) ** 0.5,
      })
    );
    bow = { at: on(toward(0.66, 0.6, 0.3), 0.018), out: toward(0.6, 0.5, 0.6), size: 0.85 };
  } else if (style === "rapado") {
    group.add(cap("up", 0.0035, hair));
    bow = { at: on(toward(0.62, 0.72, 0.28), 0.01), out: toward(0.62, 0.72, 0.35), size: 0.85 };
  } else {
    group.add(cap("short", 0.0165, hair, 0.012), shine(light, 0.0178));
    bow = { at: on(toward(0.62, 0.68, 0.38), 0.024), out: toward(0.55, 0.55, 0.62), size: 0.9 };
  }
  return { group, tails, bow };
}

export function createBow(at: Vector3, out: Vector3, size: number, cloth: Material): Group {
  const bow = new Group();
  for (const side of [-1, 1]) {
    const loop = new Mesh(new SphereGeometry(1, 24, 16), cloth);
    loop.scale.set(0.029, 0.0195, 0.0095);
    loop.position.set(side * 0.028, 0.0045, 0);
    loop.rotation.z = side * 0.38;
    const end = new Mesh(new CapsuleGeometry(0.0072, 0.022, 4, 12), cloth);
    end.scale.z = 0.7;
    end.position.set(side * 0.013, -0.02, -0.001);
    end.rotation.z = side * 0.5;
    bow.add(loop, end);
  }
  const knot = new Mesh(new SphereGeometry(0.0105, 18, 14), cloth);
  knot.scale.z = 1.1;
  knot.position.z = 0.003;
  bow.add(knot);
  bow.position.copy(at);
  bow.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), out);
  bow.scale.setScalar(size * 1.15);
  return bow;
}
