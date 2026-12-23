import { z } from "zod";

const boneNameSchema = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);
const coordinateSchema = z.number().finite().min(-100_000).max(100_000);
const quaternionComponentSchema = z.number().int().min(-10_000).max(10_000);
const apparatusParamsSchema = z.record(
  z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/),
  z.number().finite().min(-100).max(100),
).refine((value) => Object.keys(value).length <= 16, "Too many apparatus parameters.");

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
  }).strict()).min(1).max(12),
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
  });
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
