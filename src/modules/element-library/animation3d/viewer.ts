import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { buildApparatus } from "./apparatus";
import { comVelocity, speed } from "./biomechanics";
import type { Element3DAngleJoint, Element3DFocusPart, ElementAnimation3DClip } from "./types";

export type ElementAnimation3DView = "side" | "three" | "front" | "top";

export type ElementAnimation3DViewer = {
  setTime: (time: number) => void;
  setView: (view: ElementAnimation3DView) => void;
  setFollow: (follow: boolean) => void;
  setTrail: (visible: boolean) => void;
  setTeaching: (teaching: { focus: readonly Element3DFocusPart[]; angle: Element3DAngleJoint | null }) => void;
  setBiomechanics: (visible: boolean) => void;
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
  let positionLabel = () => {};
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

    const overlayMaterial = new THREE.MeshBasicMaterial({ color: 0xffb000, depthTest: false, transparent: true, opacity: 0.95 });
    const jointGeometry = new THREE.SphereGeometry(0.035, 16, 12);
    const jointMarkers = Array.from({ length: 8 }, () => {
      const marker = new THREE.Mesh(jointGeometry, overlayMaterial);
      marker.renderOrder = 20;
      marker.visible = false;
      marker.castShadow = false;
      scene.add(marker);
      return marker;
    });
    const segmentGeometry = new THREE.CylinderGeometry(0.014, 0.014, 1, 10);
    const segmentBars = Array.from({ length: 12 }, () => {
      const bar = new THREE.Mesh(segmentGeometry, overlayMaterial);
      bar.renderOrder = 19;
      bar.visible = false;
      bar.castShadow = false;
      scene.add(bar);
      return bar;
    });
    const angleMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
    const angleRays = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 3 }, () => new THREE.Vector3())), angleMaterial);
    angleRays.renderOrder = 21;
    angleRays.visible = false;
    scene.add(angleRays);
    const angleArc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 17 }, () => new THREE.Vector3())), angleMaterial);
    angleArc.renderOrder = 21;
    angleArc.visible = false;
    scene.add(angleArc);
    const angleLabel = document.createElement("div");
    angleLabel.setAttribute("aria-hidden", "true");
    Object.assign(angleLabel.style, {
      position: "absolute",
      pointerEvents: "none",
      padding: "2px 6px",
      borderRadius: "6px",
      background: "rgba(11,20,48,0.85)",
      color: "#fff",
      font: "600 12px system-ui,sans-serif",
      transform: "translate(-50%,-140%)",
      whiteSpace: "nowrap",
      display: "none",
    });
    container.append(angleLabel);
    const velocityArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.5, 0x10b981, 0.12, 0.07);
    (velocityArrow.line.material as THREE.Material).depthTest = false;
    (velocityArrow.cone.material as THREE.Material).depthTest = false;
    velocityArrow.line.renderOrder = 22;
    velocityArrow.cone.renderOrder = 22;
    velocityArrow.visible = false;
    scene.add(velocityArrow);
    const bodyAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x0b1430, dashSize: 0.05, gapSize: 0.04, depthTest: false }),
    );
    bodyAxis.renderOrder = 18;
    bodyAxis.visible = false;
    scene.add(bodyAxis);

    const focusDefinitions: Record<Element3DFocusPart, { segments: [string, string][]; joints: string[] }> = {
      arms: { segments: [["upperarm_l", "lowerarm_l"], ["lowerarm_l", "hand_l"], ["upperarm_r", "lowerarm_r"], ["lowerarm_r", "hand_r"]], joints: [] },
      shoulders: { segments: [], joints: ["upperarm_l", "upperarm_r"] },
      trunk: { segments: [["pelvis", "spine_03"], ["spine_03", "neck_01"]], joints: [] },
      hips: { segments: [], joints: ["thigh_l", "thigh_r"] },
      legs: { segments: [["thigh_l", "calf_l"], ["calf_l", "foot_l"], ["thigh_r", "calf_r"], ["calf_r", "foot_r"]], joints: [] },
      knees: { segments: [], joints: ["calf_l", "calf_r"] },
      feet: { segments: [["foot_l", "ball_l"], ["foot_r", "ball_r"]], joints: [] },
      head: { segments: [], joints: ["head"] },
    };
    const angleDefinitions: Record<Element3DAngleJoint, { vertex: string; a: string; b: string; label: string }> = {
      hip: { vertex: "thigh_l", a: "spine_03", b: "calf_l", label: "Cadera" },
      knee: { vertex: "calf_l", a: "thigh_l", b: "foot_l", label: "Rodilla" },
      shoulder: { vertex: "upperarm_l", a: "thigh_l", b: "lowerarm_l", label: "Hombro" },
      elbow: { vertex: "lowerarm_l", a: "upperarm_l", b: "hand_l", label: "Codo" },
    };
    const teachingVectorA = new THREE.Vector3();
    const teachingVectorB = new THREE.Vector3();
    const teachingVertex = new THREE.Vector3();
    const teachingMidpoint = new THREE.Vector3();
    const teachingDirection = new THREE.Vector3();
    const teachingAxis = new THREE.Vector3();
    const teachingRotation = new THREE.Quaternion();
    const angleArcPoints = Array.from({ length: 17 }, () => new THREE.Vector3());
    const projectedVertex = new THREE.Vector3();
    let activeFocus: readonly Element3DFocusPart[] = [];
    let activeAngle: Element3DAngleJoint | null = null;
    let biomechanicsVisible = false;

    const writeLinePoints = (line: THREE.Line, pointsToWrite: readonly THREE.Vector3[]) => {
      const attribute = line.geometry.getAttribute("position") as THREE.BufferAttribute;
      pointsToWrite.forEach((point, index) => attribute.setXYZ(index, point.x, point.y, point.z));
      attribute.needsUpdate = true;
    };

    const updateOverlays = () => {
      body.updateMatrixWorld(true);
      jointMarkers.forEach((marker) => { marker.visible = false; });
      segmentBars.forEach((bar) => { bar.visible = false; });
      let jointIndex = 0;
      let segmentIndex = 0;
      for (const part of activeFocus) {
        const definition = focusDefinitions[part];
        for (const name of definition.joints) {
          const bone = bones.get(name);
          const marker = jointMarkers[jointIndex++];
          if (!bone || !marker) continue;
          bone.getWorldPosition(teachingVertex);
          marker.position.copy(teachingVertex);
          marker.visible = true;
        }
        for (const [fromName, toName] of definition.segments) {
          const from = bones.get(fromName);
          const to = bones.get(toName);
          const bar = segmentBars[segmentIndex++];
          if (!from || !to || !bar) continue;
          from.getWorldPosition(teachingVectorA);
          to.getWorldPosition(teachingVectorB);
          teachingDirection.subVectors(teachingVectorB, teachingVectorA);
          const length = teachingDirection.length();
          bar.position.addVectors(teachingVectorA, teachingVectorB).multiplyScalar(0.5);
          bar.scale.set(1, length, 1);
          bar.quaternion.setFromUnitVectors(teachingAxis.set(0, 1, 0), teachingDirection.normalize());
          bar.visible = true;
        }
      }

      angleRays.visible = false;
      angleArc.visible = false;
      angleLabel.style.display = "none";
      if (activeAngle) {
        const definition = angleDefinitions[activeAngle];
        const vertex = bones.get(definition.vertex);
        const aBone = bones.get(definition.a);
        const bBone = bones.get(definition.b);
        if (vertex && aBone && bBone) {
          vertex.getWorldPosition(teachingVertex);
          aBone.getWorldPosition(teachingVectorA);
          bBone.getWorldPosition(teachingVectorB);
          teachingVectorA.sub(teachingVertex).normalize();
          teachingVectorB.sub(teachingVertex).normalize();
          const radians = Math.acos(THREE.MathUtils.clamp(teachingVectorA.dot(teachingVectorB), -1, 1));
          const degrees = THREE.MathUtils.radToDeg(radians);
          writeLinePoints(angleRays, [
            teachingMidpoint.copy(teachingVertex).addScaledVector(teachingVectorA, 0.28),
            teachingVertex,
            teachingDirection.copy(teachingVertex).addScaledVector(teachingVectorB, 0.28),
          ]);
          angleRays.visible = true;
          if (Math.abs(teachingVectorA.dot(teachingVectorB)) < 0.999999) {
            teachingAxis.crossVectors(teachingVectorA, teachingVectorB).normalize();
            for (let index = 0; index <= 16; index += 1) {
              teachingRotation.setFromAxisAngle(teachingAxis, radians * index / 16);
              angleArcPoints[index]!.copy(teachingVectorA).applyQuaternion(teachingRotation).multiplyScalar(0.16).add(teachingVertex);
            }
            writeLinePoints(angleArc, angleArcPoints);
            angleArc.visible = true;
          }
          angleLabel.textContent = `${definition.label} ${Math.round(degrees)}°`;
          angleLabel.style.display = "block";
          positionLabel();
        }
      }

      if (biomechanicsVisible && comDot) {
        const velocity = comVelocity(clip, time);
        const velocitySpeed = speed(velocity);
        if (velocitySpeed >= 0.15) {
          teachingDirection.set(velocity[0], velocity[1], velocity[2]).normalize();
          velocityArrow.position.copy(comDot.position);
          velocityArrow.setDirection(teachingDirection);
          velocityArrow.setLength(Math.min(velocitySpeed * 0.18, 1.4), 0.12, 0.07);
          velocityArrow.visible = true;
        } else {
          velocityArrow.visible = false;
        }
        const leftFoot = bones.get("foot_l");
        const rightFoot = bones.get("foot_r");
        const head = bones.get("head");
        if (leftFoot && rightFoot && head) {
          leftFoot.getWorldPosition(teachingVectorA);
          rightFoot.getWorldPosition(teachingVectorB);
          head.getWorldPosition(teachingDirection);
          teachingMidpoint.addVectors(teachingVectorA, teachingVectorB).multiplyScalar(0.5);
          writeLinePoints(bodyAxis, [teachingMidpoint, teachingDirection]);
          bodyAxis.computeLineDistances();
          bodyAxis.visible = true;
        } else {
          bodyAxis.visible = false;
        }
      } else {
        velocityArrow.visible = false;
        bodyAxis.visible = false;
      }
      positionLabel();
    };

    positionLabel = () => {
      if (!activeAngle || !angleRays.visible || !renderer) return;
      projectedVertex.copy(teachingVertex).project(camera);
      angleLabel.style.left = `${(projectedVertex.x * 0.5 + 0.5) * renderer.domElement.clientWidth}px`;
      angleLabel.style.top = `${(-projectedVertex.y * 0.5 + 0.5) * renderer.domElement.clientHeight}px`;
    };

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
      positionLabel();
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
      updateOverlays();
      render();
    };

    const setView = (view: ElementAnimation3DView) => {
      activeView = view;
      const direction = views[view].clone().normalize();
      // Closer on narrow screens (phones), where the figure would otherwise be tiny.
      const followDistance = container.clientWidth > 0 && container.clientWidth < 480 ? 3.1 : 4;
      const distance = follow ? followDistance : spanDistance;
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
      setTeaching(teaching) {
        activeFocus = teaching.focus;
        activeAngle = teaching.angle;
        updateOverlays();
        render();
      },
      setBiomechanics(visible) {
        biomechanicsVisible = visible;
        updateOverlays();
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
