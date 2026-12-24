import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

import { ANIMATION_FLAGS, ANIMATION_JOINTS } from "./types";

const FRAME_LENGTH = ANIMATION_JOINTS.length * 2 + ANIMATION_FLAGS.length;
const frameSchema = z.array(z.number().int().min(-3600).max(3600)).length(FRAME_LENGTH);
const animationSchema = z.object({
  formatVersion: z.literal(2),
  edition: z.string(),
  elementKey: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/),
  scene: z.enum(["floor", "floor_pass", "beam", "beam_mount", "beam_side_dismount", "high_bar", "uneven_bars", "rings", "parallel_bars", "pommel_horse", "vault"]),
  fps: z.literal(30),
  size: z.tuple([z.number().positive().max(1000), z.number().positive().max(1000)]),
  floorY: z.number().finite().min(0).max(1000),
  headroom: z.number().int().nonnegative(),
  floorBand: z.boolean(),
  // exported by scripts/element-library/animation/export_app.py from scenes.py: plain shapes in currentColor only
  sceneSvg: z.string().max(4000).refine((value) => !/<script|on[a-z]+=|href|url\(|#[0-9a-f]{3}/i.test(value), "Scene drawing is not plain SVG shapes."),
  rings: z.tuple([z.number().finite()]).nullable(),
  joints: z.array(z.string()).refine((value) => value.join() === ANIMATION_JOINTS.join(), "Unknown joint layout."),
  jointEncoding: z.literal("delta"),
  flags: z.array(z.string()).refine((value) => value.join() === ANIMATION_FLAGS.join(), "Unknown flag layout."),
  poster: z.object({ main: z.number().int().nonnegative(), ghosts: z.array(z.number().int().nonnegative()) }).strict(),
  frames: z.array(frameSchema).min(1).max(600),
}).strict().superRefine((data, context) => {
  if (data.poster.main >= data.frames.length || data.poster.ghosts.some((index) => index >= data.frames.length)) {
    context.addIssue({ code: "custom", message: "Poster frame indexes are out of range." });
  }
});

/**
 * The movement of an element already shown to whoever asks for it. `null`: it
 * has none yet. `"unavailable"`: the file is not what it should be.
 */
export async function loadElementAnimation(element: {
  editionCode: string;
  elementKey: string;
}): Promise<z.infer<typeof animationSchema> | null | "unavailable"> {
  const baseDir = path.resolve(process.cwd(), "src/modules/element-library/data");
  const file = path.resolve(baseDir, element.editionCode, "animaciones", `${element.elementKey}.json`);
  if (!file.startsWith(`${baseDir}${path.sep}`)) return "unavailable";
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
  const parsed = animationSchema.safeParse(JSON.parse(text));
  return parsed.success && parsed.data.edition === element.editionCode && parsed.data.elementKey === element.elementKey
    ? parsed.data
    : "unavailable";
}
