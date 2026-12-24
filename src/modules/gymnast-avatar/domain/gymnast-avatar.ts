import { z } from "zod";

import { type GymnastLook, readLook } from "@/lib/gymnast-avatar/look";

/** Exact switch, off by default. The table needs its own authorization (docs/producto/mi-gimnasta.md). */
export const GYMNAST_AVATAR_FLAG = "ZALTYKO_GYMNAST_AVATAR_ENABLED";

export function isGymnastAvatarFlagOn(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[GYMNAST_AVATAR_FLAG] === "true";
}

/** What the family's screens know. Without a look she has not been made yet. */
export interface FamilyAvatar {
  look: GymnastLook | null;
  /** A parent said that the club may see her. */
  shownToClub: boolean;
}

const code = z.string().max(20);

/** Only what the app offers: a list of codes, never free text. */
export const saveAvatarSchema = z
  .object({
    look: z
      .object({ hair: code, hairColor: code, skin: code, glasses: code, bow: code })
      .strict()
      .transform((value, context): GymnastLook => {
        const look = readLook(value);
        if (look) return look;
        context.addIssue({ code: "custom", message: "Unknown look" });
        return z.NEVER;
      }),
    /** Only when a parent changes it: a page left open never decides again. */
    showToClub: z.boolean().optional(),
  })
  .strict();
