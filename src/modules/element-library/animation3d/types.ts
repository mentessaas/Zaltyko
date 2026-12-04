import { z } from "zod";

const boneNameSchema = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);
const coordinateSchema = z.number().finite().min(-100_000).max(100_000);
const quaternionComponentSchema = z.number().int().min(-10_000).max(10_000);
const apparatusParamsSchema = z.record(
  z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/),
  z.number().finite().min(-100).max(100),
).refine((value) => Object.keys(value).length <= 16, "Too many apparatus parameters.");

// Teaching layer (docs: "modo enseñar"): body parts to highlight and the joint whose angle is drawn.
export const ELEMENT_3D_FOCUS_PARTS = ["arms", "shoulders", "trunk", "hips", "legs", "knees", "feet", "head"] as const;
export const ELEMENT_3D_ANGLE_JOINTS = ["hip", "knee", "shoulder", "elbow"] as const;
export type Element3DFocusPart = (typeof ELEMENT_3D_FOCUS_PARTS)[number];
export type Element3DAngleJoint = (typeof ELEMENT_3D_ANGLE_JOINTS)[number];

export const elementAnimation3dSchema = z.object({
  formatVersion: z.literal(3),
  edition: z.string().min(1).max(64),
  elementKey: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  apparatus: z.enum(["floor", "uneven_bars"]),
  // Which body the motion was computed for; older files have none and mean the female body.
  body: z.enum(["f", "m"]).optional(),
  apparatusParams: apparatusParamsSchema,
  fps: z.literal(30),
  duration: z.number().finite().gt(0).max(30),
  bones: z.array(boneNameSchema).min(1).max(80),
  quatScale: z.literal(10_000),
  posScale: z.literal(1_000),
  root: z.array(z.array(coordinateSchema).length(3)).min(1).max(600),
  com: z.array(z.array(coordinateSchema).length(3)).min(1).max(600),
  quats: z.array(z.array(quaternionComponentSchema)).min(1).max(600),
  phases: z.array(z.object({
    t: z.number().finite().min(0).max(30),
    name: z.string().trim().min(1).max(80),
    cue: z.string().trim().min(1).max(240),
    // Optional teaching fields: the same instruction in simple words, the biomechanical reason,
    // the typical error and its fix, the instant that best shows the phase, and what to highlight.
    student: z.string().trim().min(1).max(240).optional(),
    why: z.string().trim().min(1).max(320).optional(),
    error: z.string().trim().min(1).max(240).optional(),
    fix: z.string().trim().min(1).max(240).optional(),
    key: z.number().finite().min(0).max(30).optional(),
    focus: z.array(z.enum(ELEMENT_3D_FOCUS_PARTS)).max(4).optional(),
    angle: z.enum(ELEMENT_3D_ANGLE_JOINTS).optional(),
  }).strict()).min(1).max(12),
  // Spans [start, end] in seconds where the body is airborne, derived by the exporter.
  flights: z.array(z.tuple([z.number().finite().min(0).max(30), z.number().finite().min(0).max(30)])).max(6).optional(),
  source: z.enum(["fisica", "captura-cmu"]),
}).strict().superRefine((clip, context) => {
  if (clip.root.length !== clip.com.length || clip.root.length !== clip.quats.length) {
    context.addIssue({ code: "custom", message: "Clip frame arrays must have matching lengths." });
  }
  clip.quats.forEach((frame, index) => {
    if (frame.length !== clip.bones.length * 4) {
      context.addIssue({ code: "custom", path: ["quats", index], message: "Quaternion row must contain four values per bone." });
    }
  });
  clip.phases.forEach((phase, index) => {
    if (phase.t > clip.duration) {
      context.addIssue({ code: "custom", path: ["phases", index, "t"], message: "Phase time exceeds clip duration." });
    }
    if (index > 0 && phase.t < clip.phases[index - 1]!.t) {
      context.addIssue({ code: "custom", path: ["phases", index, "t"], message: "Phases must be ordered by time." });
    }
    const phaseEnd = clip.phases[index + 1]?.t ?? clip.duration;
    if (phase.key !== undefined && (phase.key < phase.t || phase.key > phaseEnd)) {
      context.addIssue({ code: "custom", path: ["phases", index, "key"], message: "Key instant must fall inside its phase." });
    }
  });
  for (const [index, [start, end]] of (clip.flights ?? []).entries()) {
    if (start >= end || end > clip.duration) {
      context.addIssue({ code: "custom", path: ["flights", index], message: "Flight span must be ordered and inside the clip." });
    }
  }
  if (clip.apparatus === "floor" && !(clip.apparatusParams.floorSize > 0)) {
    context.addIssue({ code: "custom", path: ["apparatusParams", "floorSize"], message: "Floor size must be positive." });
  }
  if (clip.apparatus === "uneven_bars") {
    const positiveParams = ["lowBarHeight", "highBarHeight", "barRadius", "barLength", "matThickness", "matWidth", "matLength"];
    for (const key of positiveParams) {
      if (!(clip.apparatusParams[key] > 0)) {
        context.addIssue({ code: "custom", path: ["apparatusParams", key], message: "Apparatus dimensions must be positive." });
      }
    }
    for (const key of ["lowBarZ", "highBarZ", "matCenterZ"]) {
      if (typeof clip.apparatusParams[key] !== "number") {
        context.addIssue({ code: "custom", path: ["apparatusParams", key], message: "Apparatus position is required." });
      }
    }
  }
});

export type ElementAnimation3DClip = z.infer<typeof elementAnimation3dSchema>;
