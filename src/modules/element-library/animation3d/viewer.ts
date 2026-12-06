import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { buildApparatus } from "./apparatus";
import type { ElementAnimation3DClip } from "./types";

export type ElementAnimation3DView = "side" | "three" | "front" | "top";

export type ElementAnimation3DViewer = {
  setTime: (time: number) => void;
  setView: (view: ElementAnimation3DView) => void;
  setFollow: (follow: boolean) => void;
  setTrail: (visible: boolean) => void;
  render: () => void;
  resize: () => void;
  setActive: (active: boolean) => void;
  dispose: () => void;
};

const degToRad = THREE.MathUtils.degToRad;

function disposeObjects(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const skinnedMesh = object as THREE.SkinnedMesh;
    if (skinnedMesh.isSkinnedMesh) skeletons.add(skinnedMesh.skeleton);
    if (mesh.material) {
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

export async function createViewer(
  container: HTMLElement,
  clip: ElementAnimation3DClip,
  bodyUrl: string,
): Promise<ElementAnimation3DViewer> {
  let renderer: THREE.WebGLRenderer | null = null;
  let controls: OrbitControls | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let environmentTarget: THREE.WebGLRenderTarget | null = null;
  let environmentGenerator: THREE.PMREMGenerator | null = null;
  let roomEnvironment: RoomEnvironment | null = null;
  let trail: THREE.Line<THREE.BufferGeometry, THREE.LineDashedMaterial> | null = null;
  let comDot: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null = null;
  let disposed = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe7eaf0);
  scene.fog = new THREE.Fog(0xe7eaf0, 12, 28);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  const apparatus = buildApparatus(clip.apparatus, clip.apparatusParams);
  scene.add(apparatus);

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x8090a8, 0.7);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 25 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 0.9);
  rim.position.set(-4, 3, -5);
  scene.add(rim);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    resizeObserver?.disconnect();
    controls?.dispose();
    disposeObjects(scene);
    environmentTarget?.dispose();
    environmentGenerator?.dispose();
    roomEnvironment?.dispose();
    if (trail) scene.remove(trail);
    if (comDot) scene.remove(comDot);
    renderer?.renderLists.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer?.domElement.remove();
    container.replaceChildren();
  };

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    environmentGenerator = new THREE.PMREMGenerator(renderer);
    roomEnvironment = new RoomEnvironment();
    environmentTarget = environmentGenerator.fromScene(roomEnvironment, 0.04);
    scene.environment = environmentTarget.texture;

    const gltf = await new GLTFLoader().loadAsync(bodyUrl);
    if (disposed) {
      disposeObjects(gltf.scene);
      throw new Error("Viewer was disposed during load.");
    }
    const body = gltf.scene;
    const bones = new Map<string, THREE.Bone>();
    body.traverse((object) => {
      if ((object as THREE.Bone).isBone) bones.set(object.name, object as THREE.Bone);
      if ((object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      }
    });
    const pelvis = bones.get("pelvis");
    if (!pelvis) throw new Error("The gymnast body has no pelvis bone.");
    const restRotations = new Map<string, THREE.Quaternion>();
    for (const name of clip.bones) {
      const bone = bones.get(name);
      if (bone) restRotations.set(name, bone.quaternion.clone());
    }
    scene.add(body);

    const trailMaterial = new THREE.LineDashedMaterial({ color: 0xff7a1a, dashSize: 0.04, gapSize: 0.03 });
    const points = clip.com.map((point) => new THREE.Vector3(point[0] / clip.posScale, point[1] / clip.posScale, point[2] / clip.posScale));
    trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), trailMaterial);
    trail.computeLineDistances();
    scene.add(trail);
    comDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false }),
    );
    comDot.renderOrder = 10;
    scene.add(comDot);

    const bounds = new THREE.Box3().setFromPoints(points);
    bounds.expandByScalar(0.6);
    const focus = bounds.getCenter(new THREE.Vector3());
    focus.y = Math.max(focus.y, 0.9);
    const extents = bounds.getSize(new THREE.Vector3());
    const span = Math.max(extents.x, extents.y, extents.z, 2.2);
    const spanDistance = 1.25 * span + 2.2;
    const views: Record<ElementAnimation3DView, THREE.Vector3> = {
      side: new THREE.Vector3(1, 0.15 / 4, 0),
      three: new THREE.Vector3(0.72, 0.32, 0.68),
      front: new THREE.Vector3(0.01, 0.15 / 4, 1),
      top: new THREE.Vector3(0.01, 1.25, 0.02),
    };
    const target = new THREE.Vector3();
    let activeView: ElementAnimation3DView = "side";
    let follow = true;
    let active = true;
    let time = 0;
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();

    controls = new OrbitControls(camera, renderer.domElement);
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Animación 3D de una gimnasta realizando el elemento");
    controls.enableDamping = true;
    controls.minDistance = 1.6;
    controls.maxDistance = 14;
    controls.maxPolarAngle = degToRad(89);
    controls.addEventListener("change", () => {
      if (active && !disposed) renderer?.render(scene, camera);
    });

    const setTarget = () => {
      if (follow && comDot) {
        target.set(comDot.position.x, Math.max(1, 1.12 + 0.6 * (comDot.position.y - 1)), comDot.position.z);
      } else {
        target.copy(focus);
      }
      const offset = camera.position.clone().sub(controls!.target);
      controls!.target.copy(target);
      camera.position.copy(target).add(offset);
    };

    const render = () => {
      if (disposed || !renderer || !controls) return;
      controls.update();
      renderer.render(scene, camera);
    };

    const setTime = (requestedTime: number) => {
      time = THREE.MathUtils.clamp(requestedTime, 0, clip.duration);
      const frame = THREE.MathUtils.clamp(time * clip.fps, 0, clip.root.length - 1);
      const first = Math.min(Math.floor(frame), clip.root.length - 1);
      const second = Math.min(first + 1, clip.root.length - 1);
      const blend = frame - first;
      const rootA = clip.root[first]!;
      const rootB = clip.root[second]!;
      pelvis.position.set(
        (rootA[0] + (rootB[0] - rootA[0]) * blend) / clip.posScale,
        (rootA[1] + (rootB[1] - rootA[1]) * blend) / clip.posScale,
        (rootA[2] + (rootB[2] - rootA[2]) * blend) / clip.posScale,
      );
      const quatA = clip.quats[first]!;
      const quatB = clip.quats[second]!;
      clip.bones.forEach((name, index) => {
        const bone = bones.get(name);
        if (!bone) return;
        qa.fromArray(quatA, index * 4).normalize();
        qb.fromArray(quatB, index * 4).normalize();
        bone.quaternion.slerpQuaternions(qa, qb, blend).normalize();
      });
      const comA = clip.com[first]!;
      const comB = clip.com[second]!;
      comDot!.position.set(
        (comA[0] + (comB[0] - comA[0]) * blend) / clip.posScale,
        (comA[1] + (comB[1] - comA[1]) * blend) / clip.posScale,
        (comA[2] + (comB[2] - comA[2]) * blend) / clip.posScale,
      );
      setTarget();
      render();
    };

    const setView = (view: ElementAnimation3DView) => {
      activeView = view;
      const direction = views[view].clone().normalize();
      const distance = follow ? 4 : spanDistance;
      controls!.target.copy(target);
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      render();
    };

    sun.position.set(focus.x + 3, 8, focus.z + 4);
    sun.target.position.copy(focus);
    sun.target.position.y = 0;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    sun.shadow.camera.updateProjectionMatrix();

    const resize = () => {
      if (!renderer || disposed) return;
      const bounds = container.getBoundingClientRect();
      const width = Math.max(1, bounds.width);
      const height = Math.max(1, bounds.height);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // setSize clears the canvas: repaint now, or a paused animation stays blank after a resize or rotation.
      render();
    };
    // setSize(..., false) leaves the CSS size alone: without this the canvas shows at its buffer size (2x on retina).
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    container.append(renderer.domElement);
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();
    const viewer: ElementAnimation3DViewer = {
      setTime,
      setView,
      setFollow(nextFollow) {
        follow = nextFollow;
        setTarget();
        setView(activeView);
      },
      setTrail(visible) {
        trail!.visible = visible;
        comDot!.visible = visible;
        render();
      },
      render,
      resize,
      setActive(nextActive) {
        active = nextActive;
        if (active) render();
      },
      dispose,
    };
    setTime(0);
    setView(activeView);
    return viewer;
  } catch (error) {
    dispose();
    throw error;
  }
}
