import {
  AmbientLight,
  CircleGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  type IUniform,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  type Object3D,
  PerspectiveCamera,
  Plane,
  Quaternion,
  RedFormat,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { BLEED, type ClipName, type Coming, type Gymnast, type LeotardCutId, type Turn } from "./gymnast-types";

interface Clip {
  fps: number;
  duration: number;
  bones: string[];
  root: Array<[number, number, number]>;
  com: Array<[number, number, number]>;
  quats: number[][];
}

const CUTS: Record<LeotardCutId, number> = { diag: 0, v: 1, side: 2, sun: 3, wave: 4, half: 5, band: 6, gems: 7 };
/** One camera for the three elements, the one of the highest and longest, so that she keeps her size and her floor. */
const FULL = { width: 1000, height: 782 };
const CUTOUT = { x: 54, y: 64, width: 776, height: 656 };
const HIGH = 2.65;
const LONG = 3.47;

const EVERYTHING = new Plane(new Vector3(0, 1, 0), 1000);

/** The gymnast of the prototype (a CC0 body, moved by our own motion data): one for all the canvases of a page. */
async function loadBody() {
  const [model, clips] = await Promise.all([
    new GLTFLoader().loadAsync("/gimnasta/gimnasta.glb"),
    fetch("/gimnasta/movimientos.json").then((answer) => answer.json() as Promise<Record<ClipName, Clip>>),
  ]);
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 1.5));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(5, 7, 3);
  scene.add(sun);
  // Three flat tones: a drawing, not a doll.
  const tones = new DataTexture(new Uint8Array([150, 205, 255]), 3, 1, RedFormat);
  tones.minFilter = tones.magFilter = NearestFilter;
  tones.needsUpdate = true;

  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const light = new Color("#ffffff");
  const cloth = { uB: { value: light }, uCut: { value: 0 }, uMin: { value: low }, uMax: { value: high } };
  const materials: Record<string, MeshToonMaterial> = {};
  const bones: Record<string, Object3D> = {};
  const rest: Record<string, Quaternion> = {};
  model.scene.traverse((item) => {
    if (item.name) {
      bones[item.name] = item;
      rest[item.name] = item.quaternion.clone();
    }
    if (!(item instanceof Mesh)) return;
    item.frustumCulled = false;
    const { name } = item.material as MeshToonMaterial;
    const material = new MeshToonMaterial({ gradientMap: tones, side: DoubleSide });
    if (name === "leotard") {
      const { index, attributes } = item.geometry;
      const point = new Vector3();
      for (let i = 0; i < index.count; i += 1) {
        point.fromBufferAttribute(attributes.position, index.getX(i));
        low.min(point);
        high.max(point);
      }
      paintCut(material, cloth);
    }
    item.material = material;
    materials[name] = material;
  });
  materials.eye!.color.set("#1b1230");
  const shadow = new Mesh(
    new CircleGeometry(0.42, 40),
    new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 })
  );
  shadow.rotation.x = -Math.PI / 2;
  const floor = new Group();
  floor.add(model.scene, shadow);
  scene.add(floor);

  const from = new Quaternion();
  const to = new Quaternion();
  const moments = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, slowInTheAir(clip)]));

  return {
    scene,
    /** Every renderer leaves a mark on what it has drawn: without this, none of them would ever go. */
    rest() {
      tones.dispose();
      scene.traverse((item) => {
        if (item instanceof SkinnedMesh) item.skeleton.dispose();
        if (!(item instanceof Mesh)) return;
        item.geometry.dispose();
        item.material.dispose();
      });
    },
    pose(turn: Turn, at: number) {
      const clip = clips[turn.clip];
      for (const [name, bone] of Object.entries(bones)) bone.quaternion.copy(rest[name]!);
      materials.leotard!.color.set(turn.base);
      light.set(turn.light);
      cloth.uCut.value = CUTS[turn.cut];
      materials.skin!.color.set(turn.skin);
      materials.hair!.color.set(turn.hair);

      const last = clip.root.length - 1;
      const frame = Math.min(Math.max(moments[turn.clip]!(at), 0), last);
      const i = Math.min(Math.floor(frame), last - 1);
      const k = frame - i;
      const mix = (a: number, b: number) => a + (b - a) * k;
      const [r0, r1, c0, c1] = [clip.root[i]!, clip.root[i + 1]!, clip.com[i]!, clip.com[i + 1]!];
      bones.pelvis!.position.set(mix(r0[0], r1[0]), mix(r0[1], r1[1]), mix(r0[2], r1[2]));
      clip.bones.forEach((name, j) => {
        from.fromArray(clip.quats[i]!, 4 * j);
        to.fromArray(clip.quats[i + 1]!, 4 * j);
        bones[name]?.quaternion.slerpQuaternions(from, to, k);
      });
      const height = mix(c0[1], c1[1]);
      shadow.position.set(mix(c0[0], c1[0]), 0.01, mix(c0[2], c1[2]));
      shadow.scale.setScalar(Math.max(0.45, 1.25 - height * 0.35));
      shadow.material.opacity = Math.max(0.07, 0.3 - height * 0.1);
      const along = clip.com.map((point) => point[2]);
      floor.position.z = -(Math.min(...along) + Math.max(...along)) / 2;
    },
  };
}

/**
 * From 0–1 to a frame of the clip, staying almost three times longer in the air.
 * One that begins in the flight of another element begins when she lands.
 */
function slowInTheAir(clip: Clip) {
  const heights = clip.com.map((point) => point[1]);
  const run = heights.slice(0, 20);
  const begins = heights[0]! > 1.1 ? run.indexOf(Math.min(...run)) : 0;
  const top = Math.max(...heights);
  const reached = [0];
  heights.slice(1).forEach((height, i) => reached.push(reached[i]! + (top > 1.1 && height > 0.8 * top ? 2.65 : 1)));
  const whole = reached.at(-1)!;
  return (at: number) => {
    const before = reached[begins]!;
    const goal = before + Math.min(Math.max(at, 0), 1) * (whole - before);
    const next = reached.findIndex((value) => value >= goal);
    return next <= 0 ? 0 : next - (reached[next]! - goal) / (reached[next]! - reached[next - 1]!);
  };
}

let body: ReturnType<typeof loadBody> | null = null;
let living = 0;

/**
 * Draws only when it is asked to: nothing runs while nothing changes. The canvas
 * is hers and goes with her: a browser only keeps a few of them alive.
 */
export async function createGymnast(place: HTMLElement): Promise<Gymnast> {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.autoClear = false;
  body ??= loadBody();
  body.catch(() => (body = null));
  const leave = () => {
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  const { scene, pose, rest } = await body.catch((error) => {
    leave();
    throw error;
  });
  living += 1;
  place.append(canvas);

  const camera = new PerspectiveCamera(26, FULL.width / FULL.height, 0.1, 60);
  const away = (Math.max(HIGH / 2, LONG / 2 / camera.aspect) / Math.tan((camera.fov * Math.PI) / 360)) * 1.25;
  const [padX, padY] = [CUTOUT.width * BLEED, CUTOUT.height * BLEED];
  const seen = { width: CUTOUT.width + 2 * padX, height: CUTOUT.height + 2 * padY };
  camera.setViewOffset(FULL.width, FULL.height, CUTOUT.x - padX, CUTOUT.y - padY, seen.width, seen.height);
  const [left, right, up] = [new Vector3(), new Vector3(), new Vector3()];
  const aim = (yaw: number) => {
    const angle = Math.atan2(0.3, 0.94) + (yaw * Math.PI) / 180;
    const reach = away * Math.hypot(0.94, 0.3);
    camera.position.set(reach * Math.cos(angle), HIGH * 0.5 + away * 0.1, reach * Math.sin(angle));
    camera.lookAt(0, HIGH * 0.46, 0);
    camera.updateMatrixWorld();
  };
  /** What is seen over the line, or under it: a plane that goes from the eye through the line. */
  const sideOf = (line: Coming["line"], height: number, over: boolean) => {
    const ray = (point: Vector3, x: number, y: number) =>
      point
        .set(x, 1 - (2 * y) / height, 0.5)
        .unproject(camera)
        .sub(camera.position);
    ray(left, -1, line[0]);
    ray(right, 1, line[1]);
    ray(up, 0, Math.min(...line) - height);
    const plane = new Plane().setFromNormalAndCoplanarPoint(left.cross(right).normalize(), camera.position);
    return plane.normal.dot(up) > 0 === over ? plane : plane.negate();
  };

  return {
    draw(turn, at, yaw, coming) {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio, 2);
      if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
      }
      renderer.clear();
      aim(yaw);
      // Always one plane: changing how many there are would compile her again in the middle of the scroll.
      renderer.clippingPlanes = [coming ? sideOf(coming.line, height, true) : EVERYTHING];
      pose(turn, at);
      renderer.render(scene, camera);
      if (!coming) return;
      renderer.clearDepth();
      aim(coming.yaw);
      renderer.clippingPlanes = [sideOf(coming.line, height, false)];
      pose(coming.turn, coming.at);
      renderer.render(scene, camera);
    },
    dispose() {
      leave();
      living -= 1;
      if (!living) rest();
    },
  };
}

/** The same eight cuts as the drawn leotards (`LEOTARD_CUTS`), painted on her body. */
function paintCut(material: MeshToonMaterial, uniforms: Record<string, IUniform>) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vP; uniform vec3 uB, uMin, uMax; uniform int uCut;"
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 q = (vP - uMin) / (uMax - uMin); float x = (q.x - .5) * 2.9, y = 1. - q.y; float k = 0.;
        if (uCut == 0) k = step(abs(x * .55 + y - .5), .13);
        else if (uCut == 1) k = step(abs(y - (.62 - abs(x) * 1.15)), .1);
        else if (uCut == 2) k = step(.3, abs(x)) * step(abs(x), .62);
        else if (uCut == 3) { float z = abs(fract(x * .9 + .5) - .5) * 2.; k = step(abs(y - .34 - z * .2), .085); }
        else if (uCut == 4) k = step(abs(y - .5 - sin(x * 6.) * .06), .1);
        else if (uCut == 5) k = step(0., x);
        else if (uCut == 6) k = max(step(abs(y - .34), .07), step(abs(y - .5), .03));
        else { vec2 c = fract(vec2(x * 9., y * 13.)) - .5; k = step(length(c), .24) * step(y, .62); }
        diffuseColor.rgb = mix(diffuseColor.rgb, uB, k);`
      );
  };
}
