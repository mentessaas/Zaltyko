import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";

/** Half of her head: width, height and depth, in metres. Bigger than a real one, as in a drawing. */
const [WIDE, HIGH, DEEP] = [0.126, 0.14, 0.13];

/** The point of her head in one direction (x to her left, y up, z to the front). */
export function headPoint(direction: Vector3, out = new Vector3()): Vector3 {
  const { x, y, z } = direction;
  const jaw = Math.max(0, -y) ** 1.4;
  const cheek = Math.exp(-((Math.abs(x) - 0.62) ** 2 + (y + 0.36) ** 2 + (z - 0.68) ** 2) / 0.12);
  out.set(x * WIDE * (1 - 0.2 * jaw), y * HIGH * (y < 0 ? 0.97 : 1), z * (z > 0 ? DEEP * (0.96 - 0.05 * jaw) : DEEP * 1.05));
  return out.addScaledVector(direction, 0.007 * cheek);
}
/** Straight out of her head, for what goes on it. */
export function headNormal(direction: Vector3): Vector3 {
  return new Vector3(direction.x / WIDE, direction.y / HIGH, direction.z / DEEP).normalize();
}
/** The front of her face at a height and a side. */
function face(x: number, y: number, lift: number): Vector3 {
  const direction = new Vector3(x / WIDE, y / HIGH, 1).normalize();
  const point = new Vector3();
  for (let i = 0; i < 12; i += 1) {
    headPoint(direction, point);
    direction.x += (x - point.x) / WIDE;
    direction.y += (y - point.y) / HIGH;
    direction.z = Math.sqrt(Math.max(1e-3, 1 - Math.min(0.99, direction.x ** 2 + direction.y ** 2)));
    direction.normalize();
  }
  return headPoint(direction, point).addScaledVector(headNormal(direction), lift);
}

/** A flat drawing laid on her face: `edge` is its outline, from 0 to 1. */
function patch(edge: (t: number) => [number, number], center: [number, number], lift: number, material: Material): Mesh {
  const [turns, rings] = [40, 5];
  const position: number[] = [...face(...center, lift).toArray()];
  const index: number[] = [];
  for (let ring = 1; ring <= rings; ring += 1)
    for (let i = 0; i < turns; i += 1) {
      const [x, y] = edge(i / turns);
      const k = ring / rings;
      position.push(...face(center[0] + (x - center[0]) * k, center[1] + (y - center[1]) * k, lift).toArray());
    }
  const at = (ring: number, i: number) => 1 + (ring - 1) * turns + (i % turns);
  for (let i = 0; i < turns; i += 1) {
    index.push(0, at(1, i), at(1, i + 1));
    for (let ring = 1; ring < rings; ring += 1)
      index.push(at(ring, i), at(ring + 1, i), at(ring + 1, i + 1), at(ring, i), at(ring + 1, i + 1), at(ring, i + 1));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
const oval = (x: number, y: number, w: number, h: number, tilt = 0) => (t: number): [number, number] => {
  const [a, b] = [Math.cos(t * 2 * Math.PI) * w, Math.sin(t * 2 * Math.PI) * h];
  return [x + a * Math.cos(tilt) - b * Math.sin(tilt), y + a * Math.sin(tilt) + b * Math.cos(tilt)];
};
/** A line drawn on her face, round at the ends. */
function line(points: Array<[number, number]>, thick: number, lift: number, material: Material): Group {
  const group = new Group();
  const curve = new CatmullRomCurve3(points.map(([x, y]) => face(x, y, lift)));
  group.add(new Mesh(new TubeGeometry(curve, 24, thick, 8), material));
  for (const end of [0, 1]) {
    const cap = new Mesh(new SphereGeometry(thick, 10, 8), material);
    cap.position.copy(curve.getPoint(end));
    group.add(cap);
  }
  return group;
}

export interface Face {
  group: Group;
  /** 1 open, 0 closed. */
  blink(open: number): void;
  /** Her big smile, when something went well. */
  cheer(on: boolean): void;
  /** Two lashes in each eye, nothing, or a beard. */
  wear(what: "pestanas" | "lisa" | "barba"): void;
  paint(skin: string, hair: string): void;
}

/** Where the beard begins, from under the mouth (0) to the ears (100°), as a height on the head. */
const BEARD: Array<[number, number]> = [[0, -0.72], [13, -0.7], [25, -0.5], [52, -0.42], [72, -0.24], [92, -0.02], [104, 0.02]];
function createBeard(material: Material): Group {
  const [turns, rings] = [64, 14];
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j += 1)
    for (let i = 0; i <= turns; i += 1) {
      const degrees = -104 + (208 * i) / turns;
      const next = Math.max(1, BEARD.findIndex(([at]) => at >= Math.abs(degrees)));
      const [[a, low], [b, high]] = [BEARD[next - 1]!, BEARD[next]!];
      const t = (Math.abs(degrees) - a) / (b - a);
      const begins = Math.acos(low + (high - low) * t * t * (3 - 2 * t));
      const s = j / rings;
      const polar = begins + (2.86 - begins) * s;
      const around = (degrees * Math.PI) / 180;
      const direction = new Vector3(Math.sin(polar) * Math.sin(around), Math.cos(polar), Math.sin(polar) * Math.cos(around));
      const edge = Math.min(1, 4 * s, (104 - Math.abs(degrees)) / 9);
      const lift = 0.0105 * Math.sqrt(Math.max(0, 1 - (1 - edge) ** 2)) + 0.007 * Math.max(0, Math.cos(around)) * s - (edge > 0 ? 0 : 0.002);
      position.push(...headPoint(direction).addScaledVector(headNormal(direction), lift).toArray());
      if (j === rings || i === turns) continue;
      const at = j * (turns + 1) + i;
      index.push(at, at + turns + 1, at + 1, at + 1, at + turns + 1, at + turns + 2);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const beard = new Group();
  beard.add(new Mesh(geometry, material));
  for (const side of [-1, 1]) beard.add(line([[0, -0.0508], [side * 0.013, -0.0495], [side * 0.0265, -0.054], [side * 0.0365, -0.066]], 0.0066, -0.0012, material));
  return beard;
}

/** The eyes of a grown-up are smaller for the face. */
export function createFace(skin: Material, hair: Material, { eye, brow: thick, blush: rosy }: { eye: number; brow: number; blush: number }): Face {
  const group = new Group();
  const [turns, rings] = [56, 40];
  const position: number[] = [];
  const index: number[] = [];
  const direction = new Vector3();
  for (let j = 0; j <= rings; j += 1)
    for (let i = 0; i <= turns; i += 1) {
      const [polar, around] = [(j / rings) * Math.PI, (i / turns) * 2 * Math.PI];
      direction.set(Math.sin(polar) * Math.sin(around), Math.cos(polar), Math.sin(polar) * Math.cos(around));
      position.push(...headPoint(direction).toArray());
      if (j === rings || i === turns) continue;
      const a = j * (turns + 1) + i;
      index.push(a, a + turns + 1, a + 1, a + 1, a + turns + 1, a + turns + 2);
    }
  const skull = new BufferGeometry();
  skull.setAttribute("position", new Float32BufferAttribute(position, 3));
  skull.setIndex(index);
  skull.computeVertexNormals();
  group.add(new Mesh(skull, skin));

  for (const side of [-1, 1]) {
    const ear = new Mesh(new SphereGeometry(1, 20, 14), skin);
    ear.scale.set(0.013, 0.027, 0.02);
    ear.position.set(side * 0.126, -0.012, -0.006);
    ear.rotation.set(0.1, side * -0.35, side * -0.12);
    group.add(ear);
  }
  const nose = new Mesh(new SphereGeometry(1, 20, 14), skin);
  nose.scale.set(0.0125, 0.0095, 0.011);
  nose.position.copy(face(0, -0.036, 0.003));
  group.add(nose);

  const ink = new MeshBasicMaterial({ color: "#241a33" });
  const white = new MeshBasicMaterial({ color: "#ffffff" });
  const blush = new MeshBasicMaterial();
  const lips = new MeshBasicMaterial();
  const brow = new MeshBasicMaterial();
  const inside = new MeshBasicMaterial({ color: "#7d2236" });
  const beard = createBeard(hair);
  beard.visible = false;
  group.add(beard);
  const lashes: Group[] = [];
  const eyes: Array<{ open: Group; shut: Group }> = [];
  for (const side of [-1, 1]) {
    const [x, y] = [side * 0.046, -0.006];
    const open = new Group();
    open.add(patch(oval(x, y, 0.0158 * eye, 0.0225 * eye, side * -0.06), [x, y], 0.0012, ink));
    const near = (right: number, up: number): [number, number] => [x + right * eye, y + up * eye];
    open.add(patch(oval(...near(0.0052, 0.0088), 0.0055 * eye, 0.0062 * eye), near(0.0052, 0.0088), 0.0022, white));
    open.add(patch(oval(...near(-0.0055, -0.0095), 0.0027 * eye, 0.003 * eye), near(-0.0055, -0.0095), 0.0022, white));
    // Two lashes, at the outer corner.
    const two = new Group();
    two.add(line([near(side * 0.0125, 0.0155), near(side * 0.0215, 0.0205)], 0.0017, 0.0014, ink));
    two.add(line([near(side * 0.0148, 0.0085), near(side * 0.0235, 0.0105)], 0.0015, 0.0014, ink));
    lashes.push(two);
    open.add(two);
    const shut = line([[x - 0.016, y + 0.001], [x, y - 0.0075], [x + 0.016, y + 0.001]], 0.0022, 0.0016, ink);
    shut.visible = false;
    group.add(open, shut);
    eyes.push({ open, shut });
    group.add(line([[x - side * 0.013, y + 0.039], [x + side * 0.002, y + 0.0435], [x + side * 0.017, y + 0.0385]], 0.0028 * thick, 0.0012, brow));
    group.add(patch(oval(side * 0.078, -0.047, 0.0165, 0.0115), [side * 0.078, -0.047], 0.0009, blush));
  }
  const smile = line([[-0.0225, -0.0605], [-0.0115, -0.0685], [0, -0.071], [0.0115, -0.0685], [0.0225, -0.0605]], 0.0023, 0.0012, lips);
  const laugh = new Group();
  const mouth = (t: number): [number, number] => {
    const angle = Math.PI + t * 2 * Math.PI;
    return [0.0255 * Math.cos(angle), -0.0605 + (Math.sin(angle) < 0 ? 0.0235 : 0.0035) * Math.sin(angle)];
  };
  laugh.add(patch(mouth, [0, -0.066], 0.0012, inside));
  laugh.add(patch(oval(0, -0.0622, 0.0185, 0.0034), [0, -0.0622], 0.002, white));
  laugh.visible = false;
  group.add(smile, laugh);

  return {
    group,
    blink(open) {
      for (const eye of eyes) {
        eye.open.visible = open > 0.4;
        eye.shut.visible = open <= 0.4;
      }
    },
    cheer(on) {
      smile.visible = !on;
      laugh.visible = on;
    },
    wear(what) {
      beard.visible = what === "barba";
      for (const two of lashes) two.visible = what === "pestanas";
    },
    paint(tone, hair) {
      const base = new Color(tone);
      const light = (base.r + base.g + base.b) / 3;
      blush.color.copy(base).lerp(new Color("#ff4d6d"), (0.14 + 0.24 * Math.min(1, light * 1.6)) * rosy);
      lips.color.copy(base).lerp(new Color("#5a1626"), 0.62);
      brow.color.set(hair).lerp(new Color("#1a1016"), 0.25);
    },
  };
}

/** Frames on her nose and ears. */
export function createGlasses(kind: "redondas" | "cuadradas", material: Material): Group {
  const group = new Group();
  const thick = 0.0032;
  const front = face(0, -0.006, 0).z + 0.012;
  for (const side of [-1, 1]) {
    const x = side * 0.047;
    if (kind === "redondas") {
      const ring = new Mesh(new TorusGeometry(0.0315, thick, 10, 44), material);
      ring.position.set(x, -0.008, front - 0.008);
      ring.rotation.y = side * 0.3;
      group.add(ring);
    } else {
      const corners: Vector3[] = [];
      for (let i = 0; i < 40; i += 1) {
        const angle = (i / 40) * 2 * Math.PI;
        const soft = (value: number) => Math.sign(value) * Math.abs(value) ** 0.42;
        corners.push(new Vector3(0.034 * soft(Math.cos(angle)), 0.0245 * soft(Math.sin(angle)), 0));
      }
      const ring = new Mesh(new TubeGeometry(new CatmullRomCurve3(corners, true), 80, thick, 8, true), material);
      ring.position.set(x, -0.008, front - 0.008);
      ring.rotation.y = side * 0.3;
      group.add(ring);
    }
    const temple = new CatmullRomCurve3([
      new Vector3(side * 0.077, 0.001, front - 0.018),
      new Vector3(side * 0.118, 0.003, 0.055),
      new Vector3(side * 0.133, 0.003, 0.0),
      new Vector3(side * 0.131, -0.012, -0.03),
    ]);
    group.add(new Mesh(new TubeGeometry(temple, 24, thick * 0.85, 8), material));
  }
  const bridge = new Mesh(new CapsuleGeometry(thick * 0.9, 0.024, 4, 10), material);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, -0.002, front);
  group.add(bridge);
  return group;
}
