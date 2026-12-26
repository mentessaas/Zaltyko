import { z } from "zod";

import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard } from "@/lib/club-ui/design";
import { type CoachLook, readCoachLook } from "@/lib/gymnast-avatar/look";

/**
 * Exact switch, off by default. Apart from the one of the girls: here nobody is a child and each one decides for
 * themself. The table needs its own authorization (docs/producto/tu-avatar.md).
 */
export const STAFF_AVATAR_FLAG = "ZALTYKO_STAFF_AVATAR_ENABLED";

export function isStaffAvatarFlagOn(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[STAFF_AVATAR_FLAG] === "true";
}

export const STAFF_AVATAR_PAGE = "/tu-avatar";

/** The drawing of whoever coaches or runs a club, in the tracksuit they chose. */
export interface StaffAvatar {
  look: CoachLook;
  leotard: Leotard;
}

/** Nothing when a code is not one of this version. */
export function readStaffAvatar(value: unknown): StaffAvatar | null {
  const look = readCoachLook(value);
  const { color: colorId, cut: cutId } = (value ?? {}) as { color?: unknown; cut?: unknown };
  const color = LEOTARD_COLORS.find(({ id }) => id === colorId);
  const cut = LEOTARD_CUTS.find(({ id }) => id === cutId);
  return look && color && cut ? { look, leotard: { color, cut, shape: "tracksuit" } } : null;
}

const code = z.string().max(20);
const oneOf = (list: ReadonlyArray<{ id: string }>) => code.refine((id) => list.some((item) => item.id === id));

/** Only what the app offers: a list of codes, never free text. */
export const saveStaffAvatarSchema = z
  .object({
    look: z
      .object({ body: code, hair: code, hairColor: code, skin: code, glasses: code, face: code })
      .strict()
      .transform((value, context): CoachLook => {
        const look = readCoachLook(value);
        if (look) return look;
        context.addIssue({ code: "custom", message: "Unknown look" });
        return z.NEVER;
      }),
    color: oneOf(LEOTARD_COLORS),
    cut: oneOf(LEOTARD_CUTS),
  })
  .strict();
export type SaveStaffAvatar = z.output<typeof saveStaffAvatarSchema>;
