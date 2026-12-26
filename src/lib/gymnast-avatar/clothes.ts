import { BufferAttribute, type BufferGeometry, Color, type IUniform, type MeshToonMaterial, Vector3 } from "three";

import type { LeotardShape } from "@/lib/club-ui/design";

/** What is worn: the colour of the group, its light one, its cut, and which garment it is. */
export interface Cloth { base: string; light: string; cut: string; shape: LeotardShape }

const CUTS: Record<string, number> = { diag: 0, v: 1, side: 2, sun: 3, wave: 4, half: 5, band: 6, gems: 7 };
const SHAPES: Record<LeotardShape, number> = { leotard: 0, singlet: 1, tracksuit: 2 };

/** Where the shorts begin and end on the child's body. */
const SHORTS = { waist: 0.815, hem: 0.615 };

export function createClothes() {
  const uniforms: Record<string, IUniform> = {
    uA: { value: new Color() },
    uB: { value: new Color() },
    /** The trousers: the colour of the group, much darker. */
    uC: { value: new Color() },
    uCut: { value: 0 },
    uWorn: { value: 0 },
    /** Where the neck, the hips, a shoulder and a wrist are before anything moves: the tracksuit is cut to measure. */
    uNeck: { value: 0 },
    uHips: { value: 0 },
    uShoulder: { value: new Vector3() },
    uWrist: { value: new Vector3() },
  };
  return {
    uniforms,
    measure(at: (bone: string) => Vector3) {
      uniforms.uNeck!.value = at("neck_01").y;
      uniforms.uHips!.value = at("pelvis").y;
      uniforms.uShoulder!.value.copy(at("upperarm_l"));
      uniforms.uWrist!.value.copy(at("hand_l"));
    },
    wear({ base, light, cut, shape }: Cloth) {
      uniforms.uA!.value.set(base);
      uniforms.uB!.value.set(light);
      uniforms.uC!.value.set(base).lerp(new Color("#12142c"), 0.72);
      uniforms.uCut!.value = CUTS[cut] ?? 0;
      uniforms.uWorn!.value = SHAPES[shape];
    },
  };
}

const HEAD = /* glsl */ `
varying vec3 vP, vN; uniform vec3 uA, uB, uC, uShoulder, uWrist; uniform float uNeck, uHips; uniform int uCut, uWorn;
/* The eight cuts of LEOTARD_CUTS. x goes from side to side, y from the neck down. */
float cutAt(float x, float y) {
  if (uCut == 0) return step(abs(x * .55 + y - .5), .13);
  if (uCut == 1) return step(abs(y - (.62 - abs(x) * 1.15)), .1);
  if (uCut == 2) return step(.3, abs(x)) * step(abs(x), .62);
  // The zigzag of its drawing, twice as narrow so that it is seen whole on the chest.
  if (uCut == 3) { float top = 38. - abs(mod(8. + x * 64., 32.) - 16.), at = 5. + y * 62.; return step(top, at) * step(at, top + 15.); }
  if (uCut == 4) return step(abs(y - .5 - sin(x * 6.) * .06), .1);
  if (uCut == 5) return step(0., x);
  if (uCut == 6) return max(step(abs(y - .34), .07), step(abs(y - .5), .03));
  vec2 c = fract(vec2(x * 7., y * 10.)) - .5; return step(length(c), .25) * step(y, .66);
}`;

/** A leotard with sleeves, a round neck and high legs; a singlet; or a tracksuit with its trainers. */
const BODY = /* glsl */ `
float s = abs(vP.x);
if (uWorn == 2) {
  vec3 arm = normalize(vec3(.106, -.114, .131));
  bool isArm = s > (vP.y > uShoulder.y - .187 ? uShoulder.x - .004 : .215) && vP.y > .6 && dot(vec2(s, vP.y) - uShoulder.xy, vec2(.673, -.74)) > .012;
  float along = dot(vec3(s, vP.yz) - uWrist, arm);
  bool neck = !isArm && vP.y > uNeck + .003 && s < .09;
  if (isArm ? along < -.024 : !neck) {
    float hem = uHips - .018;
    if (vP.y < .088 && !isArm) diffuseColor.rgb = vP.y < .02 ? mix(uB, vec3(1.), .25) : vec3(.97, .97, 1.);
    else if (vP.y < hem && !isArm) {
      diffuseColor.rgb = uC;
      float down = (hem + .005 - vP.y) / (hem - .065);
      if (s > .1 + .07 * down && abs(vP.z - .018 - .022 * sin(down * 3.1)) < .0115) diffuseColor.rgb = uB;
    } else {
      float k = isArm ? 0. : cutAt(vP.x / .3, (uNeck - .022 - vP.y) / .56);
      diffuseColor.rgb = mix(uA, uB, k);
      vec3 out1 = normalize(vec3(.74, .67, 0.));
      if (isArm && dot(normalize(vec3(abs(vN.x), vN.yz)), out1) > .955) diffuseColor.rgb = uB;
      if (isArm && along > -.05) diffuseColor.rgb = uC;
      if (!isArm && (vP.y < hem + .032 || vP.y > uNeck - .057 && s < .1)) diffuseColor.rgb = uC;
      if (!isArm && vP.z > .02 && s < .0042) diffuseColor.rgb = vec3(.97, .97, 1.);
    }
  }
} else {
  float leg = .706 + smoothstep(.0, .16, s) * .125 + .012 * step(vP.z, 0.) * (1. - smoothstep(.0, .1, s));
  vec3 wrist = vec3(.405, .925, .153); vec3 arm = normalize(vec3(.106, -.114, .131));
  bool isArm = s > .2;
  bool on = isArm ? dot(vec3(s, vP.yz) - wrist, arm) < -.012 : vP.y > leg && length((vP - vec3(0., 1.3, .012)) * vec3(1., 1., 1.15)) > .118;
  if (uWorn == 1) on = !isArm && vP.y > .7 && length((vP - vec3(0., 1.3, .012)) * vec3(1., .8, 1.1)) > .125 && length(vec2(s - .205, (vP.y - 1.19) * .82)) > .098;
  if (on) diffuseColor.rgb = mix(uA, uB, cutAt(vP.x / .29, (1.286 - vP.y) / .593));
}`;

const SHORT = /* glsl */ `
if (vP.y > ${SHORTS.waist} || vP.y < ${SHORTS.hem} || abs(vP.x) > .22) discard;
diffuseColor.rgb = uC;
if (abs(vP.x) > .1 && abs(vP.z - .022) < .013) diffuseColor.rgb = uB;`;

/** Clothes are painted on the body, where each point was before it moved. */
export function dress(material: MeshToonMaterial, uniforms: Record<string, IUniform>, what: "body" | "shorts") {
  material.customProgramCacheKey = () => what;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP, vN; attribute vec3 onSkin;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvP = ${what === "body" ? "position" : "onSkin"}; vN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${what === "body" ? BODY : SHORT}`);
  };
}

/** Shorts: the skin of the hips and the thighs, a little further out and wider where they end. */
export function cutShorts(body: BufferGeometry): BufferGeometry {
  const { position, normal } = body.attributes as Record<string, BufferAttribute>;
  const shorts = body.clone();
  shorts.setAttribute("onSkin", position!.clone());
  const out = shorts.attributes.position as BufferAttribute;
  for (let i = 0; i < out.count; i += 1) {
    const down = Math.min(1, Math.max(0, (SHORTS.waist - position!.getY(i)) / (SHORTS.waist - SHORTS.hem)));
    const lift = 0.0035 + 0.0125 * down;
    out.setXYZ(
      i,
      position!.getX(i) + normal!.getX(i) * lift,
      position!.getY(i) + normal!.getY(i) * lift * 0.3,
      position!.getZ(i) + normal!.getZ(i) * lift
    );
  }
  const index = body.index!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.some((n) => position!.getY(n) > SHORTS.hem - 0.02 && position!.getY(n) < SHORTS.waist + 0.02)) kept.push(...corners);
  }
  shorts.setIndex(kept);
  return shorts;
}
