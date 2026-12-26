import {
  AmbientLight,
  Bone,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  PerspectiveCamera,
  Quaternion,
  RedFormat,
  Scene,
  Skeleton,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
} from "three";

import { type Cloth, createClothes, cutShorts, dress } from "./clothes";
import { createBow, createHair, type Hair } from "./hair";
import { createFace, createGlasses } from "./head";
import { type CoachLook, type GymnastLook, HAIR_COLORS, SKIN_TONES } from "./look";

export type Move = "mortal" | "rueda" | "pirueta";
export type Pose = "quieta" | "saluda" | "celebra" | "descansa" | "aplaude";
interface Clip { fps: number; duration: number; bones: string[]; root: number[][]; com: number[][]; quats: number[][] }
type Stance = Map<string, Quaternion>;
/** How big the eyes are, how thick the brows and how much colour there is in the cheeks. */
const FACE = { child: { eye: 1, brow: 1, blush: 1 }, woman: { eye: 0.86, brow: 1, blush: 1 }, man: { eye: 0.82, brow: 1.55, blush: 0.45 } };
/** The body of every girl and boy, and the two of whoever trains them. */
export type Who = keyof typeof BIG;

/** A child's head is bigger for the body than the one of a grown-up. */
const BIG = { child: 1.24, woman: 1.02, man: 1.06 };
/** Seen from the side, as an element is watched. */
const TURN: Record<Move, number> = { mortal: -1.05, rueda: -1.2, pirueta: -1.05 };

/** Which way each part of her points, in each pose: her left is +x, she looks to +z. */
const POSES: Record<Pose | "palmada", Record<string, [number, number, number]>> = {
  quieta: {
    upperarm_l: [0.36, -0.93, -0.02], lowerarm_l: [0.16, -0.95, 0.25], hand_l: [0.02, -0.96, 0.24],
    upperarm_r: [-0.36, -0.93, -0.02], lowerarm_r: [-0.16, -0.95, 0.25], hand_r: [-0.02, -0.96, 0.24],
  },
  saluda: {
    upperarm_l: [0.5, -0.86, -0.12], lowerarm_l: [-0.5, -0.66, 0.42], hand_l: [-0.7, -0.6, 0.2],
    upperarm_r: [-0.86, 0.32, 0.28], lowerarm_r: [-0.24, 0.94, 0.2], hand_r: [-0.05, 0.99, 0.08],
  },
  celebra: {
    upperarm_l: [0.6, 0.79, 0.04], lowerarm_l: [0.42, 0.9, 0.06], hand_l: [0.5, 0.86, 0.04],
    upperarm_r: [-0.6, 0.79, 0.04], lowerarm_r: [-0.42, 0.9, 0.06], hand_r: [-0.5, 0.86, 0.04],
  },
  aplaude: {
    upperarm_l: [0.3, -0.78, 0.55], lowerarm_l: [-0.14, 0.42, 0.9], hand_l: [-0.12, 0.62, 0.78],
    upperarm_r: [-0.3, -0.78, 0.55], lowerarm_r: [0.14, 0.42, 0.9], hand_r: [0.12, 0.62, 0.78],
  },
  /** Her hands together, when she claps. */
  palmada: {
    upperarm_l: [0.16, -0.8, 0.58], lowerarm_l: [-0.6, 0.38, 0.7], hand_l: [-0.24, 0.66, 0.72],
    upperarm_r: [-0.16, -0.8, 0.58], lowerarm_r: [0.6, 0.38, 0.7], hand_r: [0.24, 0.66, 0.72],
  },
  descansa: {
    upperarm_l: [0.62, -0.77, -0.16], lowerarm_l: [-0.66, -0.58, 0.44], hand_l: [-0.75, -0.6, 0.1],
    upperarm_r: [-0.62, -0.77, -0.16], lowerarm_r: [0.66, -0.58, 0.44], hand_r: [0.75, -0.6, 0.1],
  },
};
const LEGS: Record<string, [number, number, number]> = {
  thigh_l: [0.03, -1, 0.02], calf_l: [0.03, -1, -0.035], thigh_r: [-0.03, -1, 0.02], calf_r: [-0.03, -1, -0.035],
};
const NEXT: Record<string, string> = {
  upperarm_l: "lowerarm_l", lowerarm_l: "hand_l", hand_l: "middle_01_l", thigh_l: "calf_l", calf_l: "foot_l",
  upperarm_r: "lowerarm_r", lowerarm_r: "hand_r", hand_r: "middle_01_r", thigh_r: "calf_r", calf_r: "foot_r",
};

/** `public/gimnasta/cuerpo.bin` and `movimientos.json`; or a grown-up alone, who does no elements. */
export interface AvatarFiles { body: ArrayBuffer; moves?: Record<Move, Clip> }

function readBody(file: ArrayBuffer) {
  const words = new DataView(file).getUint32(0, true);
  const { count, index, scale, bones, skeleton } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, words))) as {
    count: number;
    index: number;
    scale: number;
    /** The bones that move her surface. */
    bones: string[];
    skeleton: Array<[name: string, parent: number, at: [number, number, number], turned: [number, number, number, number]]>;
  };
  const rig = new Group();
  const all: Bone[] = [];
  for (const [name, parent, at, turned] of skeleton) {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(...at);
    bone.quaternion.set(...turned);
    (all[parent] ?? rig).add(bone);
    all.push(bone);
  }
  let from = 4 + words;
  const next = (bytes: number) => {
    const start = from;
    from += bytes + ((4 - (bytes % 4)) % 4);
    return start;
  };
  const packed = new Int16Array(file, next(count * 6), count * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(packed, (value) => value * scale), 3));
  const normals = new Int8Array(file, next(count * 4), count * 4);
  geometry.setAttribute("normal", new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => normals[4 * Math.floor(i / 3) + (i % 3)]! / 127), 3));
  geometry.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(file, next(count * 4), count * 4), 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(new Uint8Array(file, next(count * 4), count * 4), 4, true));
  geometry.setIndex(new BufferAttribute(new Uint16Array(file, next(index * 2), index), 1));
  return { geometry, rig, all, moved: bones.map((name) => all.find((bone) => bone.name === name)!) };
}

export interface GymnastAvatar {
  readonly canvas: HTMLCanvasElement;
  wear(look: GymnastLook | CoachLook, cloth: Cloth): void;
  pose(name: Pose): void;
  /** Does the element and salutes. */
  play(move: Move): void;
  /** Stays in a pose for a moment and goes back to the one she had. */
  gesture(name: Pose): void;
  readonly busy: boolean;
  /** 0 the whole of her, 1 only her face. */
  closeUp(amount: number): void;
  /** Softly when a button asks for it; at once when a finger drags her. */
  turn(by: number, softly?: boolean): void;
  /** Stands without breathing or blinking until she is let go. Elements still work. */
  rest(on: boolean): void;
  /** Moves everything on and draws. */
  draw(seconds: number): void;
  /** A still picture of her, with nothing behind. */
  picture(width: number, height: number, options?: { pose?: Pose; move?: { name: Move; at: number }; yaw?: number; closeUp?: number }): string;
  dispose(): void;
}

/** `calm`, for whoever asks for less movement: she only moves when an element is asked for. */
export function createAvatar(files: AvatarFiles, { calm = false, who = "child" }: { calm?: boolean; who?: Who } = {}): GymnastAvatar {
  const big = BIG[who];
  const { geometry, rig, all, moved } = readBody(files.body);
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 1.55));
  const sun = new DirectionalLight(0xffffff, 2.1);
  sun.position.set(3.2, 6, 5.5);
  scene.add(sun);
  // Flat tones, as in the rest of the club: a drawing, not a doll.
  const tones = new DataTexture(new Uint8Array([168, 214, 255]), 3, 1, RedFormat);
  tones.minFilter = tones.magFilter = NearestFilter;
  tones.needsUpdate = true;
  const toon = () => new MeshToonMaterial({ gradientMap: tones, side: DoubleSide });

  rig.updateMatrixWorld(true);
  const bones = new Map(all.map((item) => [item.name, item]));
  const bone = (name: string) => bones.get(name)!;
  const rest = new Map([...bones].map(([name, item]) => [name, item.quaternion.clone()]));
  const restWorld = new Map([...bones].map(([name, item]) => [name, item.getWorldQuaternion(new Quaternion())]));
  const restAt = new Map([...bones].map(([name, item]) => [name, item.getWorldPosition(new Vector3())]));
  const restPelvis = bone("pelvis").position.clone();

  const [skin, bodySkin, hairPaint, shinePaint, tiePaint, bowPaint, frame] = [toon(), toon(), toon(), new MeshBasicMaterial(), toon(), toon(), toon()];
  frame.color.set("#2a2340");
  const clothes = createClothes();
  dress(bodySkin, clothes.uniforms, "body");
  clothes.measure((name) => restAt.get(name)!);

  const mesh = new SkinnedMesh(geometry, bodySkin);
  mesh.frustumCulled = false;
  mesh.bind(new Skeleton(moved), mesh.matrixWorld);
  const floor = new Group();
  floor.add(rig, mesh);
  const shadow = new Mesh(new CircleGeometry(0.3, 48), new MeshBasicMaterial({ color: 0x1a1430, transparent: true, opacity: 0.16 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  scene.add(floor, shadow);

  // Her head follows its bone and is drawn as if she always stood straight.
  const headBone = bone("head");
  const head = new Group();
  const holder = new Group();
  holder.quaternion.copy(restWorld.get("head")!).invert();
  holder.position.copy(headBone.worldToLocal(restAt.get("head")!.clone().add(new Vector3(0, 0.067 * (who === "child" ? 1 : 0.9), -0.009))));
  head.scale.setScalar(big);
  holder.add(head);
  headBone.add(holder);
  const face = createFace(skin, hairPaint, FACE[who]);
  head.add(face.group);

  let shorts: SkinnedMesh | null = null;
  let hair: Hair | null = null;
  let extras = new Group();
  let worn = "";
  const camera = new PerspectiveCamera(24, 1, 0.05, 40);
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";

  /* Poses: each part is turned until it points where it should. */
  const stances = new Map<keyof typeof POSES, { stance: Stance; lift: number }>();
  const stand = () => rest.forEach((turned, name) => bone(name).quaternion.copy(turned));
  for (const name of Object.keys(POSES) as Array<keyof typeof POSES>) {
    stand();
    bone("pelvis").position.copy(restPelvis);
    rig.updateMatrixWorld(true);
    for (const [part, direction] of Object.entries({ ...LEGS, ...POSES[name] })) {
      const from = restAt.get(NEXT[part]!)!.clone().sub(restAt.get(part)!).normalize();
      const goal = new Quaternion().setFromUnitVectors(from, new Vector3(...direction).normalize()).multiply(restWorld.get(part)!);
      const parent = bone(part).parent!.getWorldQuaternion(new Quaternion());
      bone(part).quaternion.copy(parent.invert().multiply(goal));
      bone(part).updateMatrixWorld(true);
    }
    for (const side of ["l", "r"]) {
      const foot = bone(`foot_${side}`);
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(restWorld.get(`foot_${side}`)!));
      foot.updateMatrixWorld(true);
    }
    const lift = restAt.get("foot_l")!.y - bone("foot_l").getWorldPosition(new Vector3()).y;
    stances.set(name, { stance: new Map([...bones].map(([key, item]) => [key, item.quaternion.clone()])), lift });
  }
  stand();

  let wanted: Pose = "quieta";
  let clock = 0;
  let still = false;
  let zoom = 0;
  let zoomTo = 0;
  /** 1 when an element needs the whole gym. */
  let room = 0;
  let dragged = 0;
  let toTurn = 0;
  let resting = calm;
  let yaw = 0;
  let blinkAt = 2.2;
  let moving: { name: Move; at: number } | null = null;
  let held = 0;
  let heldAs: Pose = "celebra";
  /** What she was doing, to go softly into the next thing. */
  let blend = { from: new Map<string, Quaternion>(), root: new Vector3(), along: 0, yaw: 0, left: 0, whole: 0.001 };
  const turnOf = new Vector3();
  const now = new Map([...bones].map(([name, item]) => [name, item.quaternion.clone()]));
  const root = restPelvis.clone();
  let along = 0;

  const startBlend = (much: number) => {
    const seconds = calm && !moving ? 0.001 : much;
    blend = { from: new Map([...now].map(([name, turned]) => [name, turned.clone()])), root: root.clone(), along: -rig.position.z, yaw, left: seconds, whole: seconds };
  };
  const clipOf = (name: Move) => files.moves![name];
  const begins = (name: Move) => {
    const heights = clipOf(name).com.map((point) => point[1]!);
    const run = heights.slice(0, 20);
    return heights[0]! > 1.1 ? run.indexOf(Math.min(...run)) / (heights.length - 1) : 0;
  };
  const goals = new Map([...bones.keys()].map((name) => [name, new Quaternion()]));
  const goalRoot = new Vector3();

  function setClip(name: Move, at: number) {
    const clip = clipOf(name);
    const last = clip.root.length - 1;
    const frameAt = Math.min(Math.max(at, 0), 1) * last;
    const i = Math.min(Math.floor(frameAt), last - 1);
    const k = frameAt - i;
    rest.forEach((turned, part) => goals.get(part)!.copy(turned));
    const [one, two] = [new Quaternion(), new Quaternion()];
    clip.bones.forEach((part, j) => {
      one.fromArray(clip.quats[i]!, 4 * j);
      two.fromArray(clip.quats[i + 1]!, 4 * j);
      goals.get(part)?.copy(one.slerp(two, k));
    });
    const mix = (list: number[][], axis: number) => list[i]![axis]! + (list[i + 1]![axis]! - list[i]![axis]!) * k;
    // She does it on the spot: the floor goes with her.
    goalRoot.set(mix(clip.root, 0), mix(clip.root, 1), mix(clip.root, 2));
    along = mix(clip.com, 2);
  }
  function setPose(name: Pose) {
    const { stance, lift } = stances.get(name)!;
    stance.forEach((turned, part) => goals.get(part)!.copy(turned));
    // Her pelvis is measured in the axes of the skeleton, where up is z.
    goalRoot.copy(restPelvis);
    goalRoot.z += lift;
    along = 0;
    if (still || (resting && held === 0)) return;
    if (name === "aplaude") {
      const near = 0.5 - 0.5 * Math.cos(clock * 15);
      stances.get("palmada")!.stance.forEach((turned, part) => goals.get(part)!.slerp(turned, near));
    }
    const breath = Math.sin(clock * 2.1);
    const sway = (part: string, x: number, y: number, z: number) =>
      goals.get(part)!.multiply(new Quaternion().setFromAxisAngle(turnOf.set(x, y, z).normalize(), Math.hypot(x, y, z)));
    sway("spine_03", 0.012 * breath, 0, 0.0001);
    sway("head", 0.02 * breath, 0.05 * Math.sin(clock * 0.7), 0.035 * Math.sin(clock * 0.9 + 1));
    if (name === "saluda") sway("lowerarm_r", 0, 0, 0.32 * Math.sin(clock * 9));
    if (name === "celebra") {
      goalRoot.z += Math.max(0, Math.sin(clock * 7)) * 0.05;
      sway("spine_01", 0, 0, 0.03 * Math.sin(clock * 3.5));
    } else goalRoot.z += 0.0018 * breath;
  }

  /** Her head is big: arms that go up beside it open a little. */
  function openArms() {
    const up = bone("neck_01").getWorldPosition(new Vector3()).sub(bone("spine_02").getWorldPosition(new Vector3())).normalize();
    const across = bone("upperarm_l").getWorldPosition(new Vector3()).sub(bone("upperarm_r").getWorldPosition(new Vector3())).normalize();
    const front = new Vector3().crossVectors(across, up).normalize();
    for (const side of [1, -1]) {
      const [arm, elbow] = side > 0 ? ["upperarm_l", "lowerarm_l"] : ["upperarm_r", "lowerarm_r"];
      const goes = bone(elbow!).getWorldPosition(new Vector3()).sub(bone(arm!).getWorldPosition(new Vector3())).normalize();
      const raised = Math.min(1, Math.max(0, (goes.dot(up) - 0.35) / 0.55));
      // On her hands they stay straighter: she is standing on them.
      const open = (up.y < -0.2 ? 0.2 : 0.42) * raised - Math.max(0, goes.dot(across) * side);
      if (open <= 0) continue;
      const world = bone(arm!).getWorldQuaternion(new Quaternion()).premultiply(new Quaternion().setFromAxisAngle(front, -side * open));
      bone(arm!).quaternion.copy(bone(arm!).parent!.getWorldQuaternion(new Quaternion()).invert().multiply(world));
      bone(arm!).updateMatrixWorld(true);
    }
  }

  const solids = () => [
    { at: head.getWorldPosition(new Vector3()), radius: 0.137 * big },
    { at: bone("neck_01").getWorldPosition(new Vector3()), radius: 0.07 },
    { at: bone("spine_03").localToWorld(new Vector3(0, 0, 0)).lerp(bone("neck_01").getWorldPosition(new Vector3()), 0.45), radius: 0.104 },
    { at: bone("spine_02").getWorldPosition(new Vector3()), radius: 0.105 },
    { at: bone("upperarm_l").getWorldPosition(new Vector3()), radius: 0.055 },
    { at: bone("upperarm_r").getWorldPosition(new Vector3()), radius: 0.055 },
  ];
  function place(seconds: number) {
    const k = blend.left > 0 ? 1 - blend.left / blend.whole : 1;
    const soft = k * k * (3 - 2 * k);
    goals.forEach((goal, name) => {
      const value = now.get(name)!;
      if (soft < 1) value.copy(blend.from.get(name)!).slerp(goal, soft);
      else value.copy(goal);
      bone(name).quaternion.copy(value);
    });
    root.copy(soft < 1 ? blend.root.clone().lerp(goalRoot, soft) : goalRoot);
    bone("pelvis").position.copy(root);
    rig.position.z = -(soft < 1 ? blend.along + (along - blend.along) * soft : along);
    const goalYaw = moving ? TURN[moving.name] : 0;
    yaw = soft < 1 ? blend.yaw + (goalYaw - blend.yaw) * soft : goalYaw;
    floor.rotation.y = yaw + dragged;
    floor.updateMatrixWorld(true);
    openArms();
    const high = bone("spine_01").getWorldPosition(new Vector3());
    shadow.position.set(high.x, 0.004, high.z);
    shadow.scale.setScalar(Math.max(0.5, 1.15 - Math.max(0, high.y - 0.86) * 0.55));
    (shadow.material as MeshBasicMaterial).opacity = Math.max(0.05, 0.17 - Math.max(0, high.y - 0.86) * 0.1);
    for (const tail of hair?.tails ?? []) tail.swing(head, seconds, solids());
  }
  function look(aspect: number) {
    const wide = 1.3 + 0.75 * room;
    const whole = Math.max((1.98 + 0.72 * room) / 2, wide / 2 / aspect) / Math.tan((camera.fov * Math.PI) / 360);
    const near = Math.max((0.468 * big) / 2, (0.452 * big) / 2 / aspect) / Math.tan((camera.fov * Math.PI) / 360);
    const away = whole + (near - whole) * zoom;
    const aim = new Vector3(0, 0.88 + 0.3 * room, 0).lerp(new Vector3(0, restAt.get("head")!.y + 0.0694 * big, 0), zoom);
    camera.aspect = aspect;
    camera.position.set(aim.x, aim.y + away * 0.06, away);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
  }
  const fit = (width: number, height: number, ratio: number) => {
    if (canvas.width === Math.floor(width * ratio) && canvas.height === Math.floor(height * ratio)) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  };

  setPose("quieta");
  goals.forEach((goal, name) => now.get(name)!.copy(goal));

  return {
    canvas,
    get busy() {
      return Boolean(moving) || held > 0;
    },
    wear(chosen, cloth) {
      const { light, shape } = cloth;
      const tone = SKIN_TONES.find(({ id }) => id === chosen.skin)!.value;
      const color = HAIR_COLORS.find(({ id }) => id === chosen.hairColor)!.value;
      skin.color.set(tone);
      bodySkin.color.set(tone);
      hairPaint.color.set(color);
      shinePaint.color.set(color).offsetHSL(0, 0, 0.1);
      tiePaint.color.set(light);
      bowPaint.color.set(light);
      clothes.wear(cloth);
      if (shape === "singlet" && !shorts) {
        const paint = toon();
        dress(paint, clothes.uniforms, "shorts");
        shorts = new SkinnedMesh(cutShorts(geometry), paint);
        shorts.frustumCulled = false;
        // As the body was when it was put on, not as it stands now.
        shorts.bind(mesh.skeleton, mesh.bindMatrix);
        floor.add(shorts);
      }
      if (shorts) shorts.visible = shape === "singlet";
      face.paint(tone, color);
      face.wear("face" in chosen ? chosen.face : shape === "singlet" ? "lisa" : "pestanas");
      const bow = "bow" in chosen && chosen.bow === "si";
      const wears = [chosen.hair, chosen.glasses, bow].join();
      if (wears === worn) return;
      worn = wears;
      extras.removeFromParent();
      extras.traverse((item) => item instanceof Mesh && item.geometry.dispose());
      extras = new Group();
      hair = createHair(chosen.hair, hairPaint, shinePaint, tiePaint);
      extras.add(hair.group, ...hair.tails.map(({ group }) => group));
      if (chosen.glasses !== "no") extras.add(createGlasses(chosen.glasses, frame));
      if (bow) extras.add(createBow(hair.bow.at, hair.bow.out, hair.bow.size, bowPaint));
      extras.traverse((item) => (item.frustumCulled = false));
      head.add(extras);
    },
    pose(name) {
      if (name === wanted && !moving) return;
      startBlend(0.4);
      wanted = name;
      moving = null;
      held = 0;
    },
    play(name) {
      if (moving || !files.moves) return;
      startBlend(0.32);
      moving = { name, at: begins(name) };
      held = 0;
    },
    gesture(name) {
      if (moving) return;
      startBlend(0.3);
      heldAs = name;
      held = 2.4;
    },
    closeUp: (amount) => void (zoomTo = amount),
    turn(by, softly = false) {
      if (softly && !calm) toTurn += by;
      else dragged += by;
    },
    rest(on) {
      if (calm || on === resting) return;
      startBlend(0.4);
      resting = on;
    },
    draw(seconds) {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      clock += seconds;
      const [entering, step] = [blend.left > 0, Math.min(seconds, 0.05)];
      blend.left = Math.max(0, blend.left - step);
      if (moving) {
        if (!entering) moving.at += step / clipOf(moving.name).duration;
        setClip(moving.name, moving.at);
        if (moving.at >= 0.93) {
          moving = null;
          held = 1.7;
          heldAs = "celebra";
          startBlend(0.38);
        }
      }
      if (!moving) {
        held = Math.max(0, held - step);
        if (held > 0 && held <= step) startBlend(0.45);
        setPose(held > 0 ? heldAs : wanted);
      }
      zoom += (zoomTo - zoom) * Math.min(1, step * 7);
      const turned = toTurn * Math.min(1, step * 8);
      dragged += turned;
      toTurn -= turned;
      room += ((moving ? 1 : 0) - room) * Math.min(1, step * 6);
      if (clock > blinkAt) blinkAt = clock + 2.4 + 2.6 * Math.abs(Math.sin(clock * 12.9));
      face.blink(!resting && blinkAt - clock < 0.13 ? 0 : 1);
      face.cheer(held > 0 || wanted === "celebra" || Boolean(moving));
      place(step);
      fit(width, height, Math.min(window.devicePixelRatio, 2));
      look(width / height);
      renderer.render(scene, camera);
    },
    picture(width, height, { pose = "celebra", move, yaw: side = 0, closeUp = 0 } = {}) {
      const kept = { moving, held, blend, yaw, dragged, zoom, wanted, room, size: [canvas.clientWidth, canvas.clientHeight] as const };
      still = true;
      moving = move ? { name: move.name, at: move.at } : null;
      held = move ? 1 : 0;
      blend = { ...blend, left: 0 };
      if (move) setClip(move.name, move.at);
      else setPose(pose);
      dragged = side;
      zoom = closeUp;
      room = move ? 1 : 0;
      face.blink(1);
      face.cheer(pose === "celebra" || Boolean(move));
      for (let i = 0; i < 70; i += 1) place(0.03);
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      look(width / height);
      renderer.render(scene, camera);
      const image = canvas.toDataURL("image/png");
      still = false;
      ({ moving, held, blend, yaw, dragged, zoom, wanted, room } = kept);
      if (kept.size[0]) fit(kept.size[0], kept.size[1], Math.min(window.devicePixelRatio, 2));
      return image;
    },
    dispose() {
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return;
        item.geometry.dispose();
        for (const material of [item.material].flat()) material.dispose();
      });
      tones.dispose();
      canvas.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
