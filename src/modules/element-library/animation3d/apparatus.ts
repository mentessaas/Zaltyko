import * as THREE from "three";

type Apparatus = "floor" | "uneven_bars";
type ApparatusParams = Record<string, number>;

function carpetTexture(color: string, grain: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas textures are unavailable.");
  context.fillStyle = color;
  context.fillRect(0, 0, 512, 512);
  let seed = 0x5a17;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  for (let index = 0; index < 9000; index += 1) {
    context.fillStyle = `rgba(255,255,255,${random() * grain})`;
    context.fillRect(random() * 512, random() * 512, 1.5, 1.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function dimension(params: ApparatusParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function coordinate(params: ApparatusParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function buildApparatus(kind: Apparatus, params: ApparatusParams): THREE.Group {
  const apparatus = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0xcfd5df, roughness: 1 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.receiveShadow = true;

  if (kind === "floor") {
    const size = dimension(params, "floorSize", 12);
    outer.position.y = -0.002;
    apparatus.add(outer);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({ map: carpetTexture("#1c4aa6", 0.035), roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    apparatus.add(floor);
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const half = size / 2 - 0.05;
    for (const [width, depth, x, z] of [
      [size - 0.1, 0.05, 0, half], [size - 0.1, 0.05, 0, -half],
      [0.05, size - 0.1, half, 0], [0.05, size - 0.1, -half, 0],
    ]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(width!, depth!), lineMaterial);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x!, 0.002, z!);
      apparatus.add(line);
    }
    return apparatus;
  }

  const matThickness = dimension(params, "matThickness", 0.2);
  const floorY = -matThickness;
  outer.position.y = floorY;
  apparatus.add(outer);
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(
      dimension(params, "matWidth", 3),
      matThickness,
      dimension(params, "matLength", 6),
    ),
    new THREE.MeshStandardMaterial({ color: 0x2f5fb8, roughness: 0.9 }),
  );
  mat.position.set(0, floorY + matThickness / 2, coordinate(params, "matCenterZ", 0));
  mat.receiveShadow = true;
  apparatus.add(mat);

  const barLength = dimension(params, "barLength", 2.4);
  const lowBarZ = coordinate(params, "lowBarZ", 0);
  const highBarZ = coordinate(params, "highBarZ", 1.5);
  const barRadius = dimension(params, "barRadius", 0.02);
  const railMaterial = new THREE.MeshPhysicalMaterial({ color: 0xe9dcc4, roughness: 0.45, clearcoat: 0.3 });
  const steelMaterial = new THREE.MeshStandardMaterial({
    color: 0xb8bec8, roughness: 0.35, metalness: 0.7, transparent: true, opacity: 0.45, depthWrite: false,
  });

  for (const [height, z] of [
    [dimension(params, "lowBarHeight", 1.7), lowBarZ],
    [dimension(params, "highBarHeight", 2.5), highBarZ],
  ]) {
    const y = floorY + height!;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, barLength, 32), railMaterial);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, y, z!);
    bar.castShadow = true;
    apparatus.add(bar);
    for (const side of [-1, 1]) {
      const x = side * (barLength / 2 + 0.03);
      const postHeight = height! + 0.05;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, postHeight, 20), steelMaterial);
      post.position.set(x, floorY + postHeight / 2, z!);
      post.castShadow = true;
      apparatus.add(post);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), steelMaterial);
      cap.position.set(x, y, z!);
      apparatus.add(cap);
    }
  }

  for (const side of [-1, 1]) {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, Math.abs(highBarZ - lowBarZ) + 0.6),
      steelMaterial,
    );
    base.position.set(side * (barLength / 2 + 0.03), floorY + 0.025, (lowBarZ + highBarZ) / 2);
    apparatus.add(base);
  }
  return apparatus;
}
