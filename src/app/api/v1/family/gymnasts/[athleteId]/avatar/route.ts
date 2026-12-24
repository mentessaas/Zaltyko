import { z } from "zod";

import { apiSuccess } from "@/lib/api-response";
import { FAMILY_PORTAL_WRITE_LIMIT, readJson, withFamilyUser } from "@/app/api/v1/family-access-route-helpers";
import { removeFamilyAvatar, saveFamilyAvatar } from "@/modules/gymnast-avatar/application/gymnast-avatar-service";
import { isGymnastAvatarFlagOn, saveAvatarSchema } from "@/modules/gymnast-avatar/domain/gymnast-avatar";
import { OperationalError } from "@/modules/shared/domain/operational-error";

type Context = { params: Promise<{ athleteId: string }> };

async function athleteIdOf(context: Context): Promise<string> {
  const parsed = z.guid().safeParse((await context.params).athleteId);
  if (!parsed.success) throw new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404);
  return parsed.data;
}

/** The 3D gymnast a family keeps for one of its girls. */
// @auth-flexible route-guard-reason: withFamilyUser checks same origin, the session user (getCurrentUser) and a per-account limit; the write carries the SQL guard familyCanViewAthlete bound to that user and that gymnast, and answers 404 for any other.
export async function PUT(request: Request, context: Context) {
  return withFamilyUser(request, { mutation: true, limit: FAMILY_PORTAL_WRITE_LIMIT }, async (userId) => {
    if (!isGymnastAvatarFlagOn()) {
      throw new OperationalError("FEATURE_NOT_AVAILABLE", "La gimnasta de cada niña todavía no está activada.", 503);
    }
    const athleteId = await athleteIdOf(context);
    const { look, showToClub } = saveAvatarSchema.parse(await readJson(request));
    await saveFamilyAvatar({ userId, athleteId, look, showToClub });
    return apiSuccess({ saved: true });
  });
}

/** Also with the switches off: what a family saved, it can always remove. */
// @auth-flexible route-guard-reason: withFamilyUser checks same origin, the session user (getCurrentUser) and a per-account limit; the delete carries the SQL guard familyCanViewAthlete bound to that user and that gymnast, or that this same account saved or showed her, and answers 404 for any other.
export async function DELETE(request: Request, context: Context) {
  return withFamilyUser(
    request,
    { mutation: true, limit: FAMILY_PORTAL_WRITE_LIMIT, allowWhenFlagOff: true },
    async (userId) => {
      await removeFamilyAvatar({ userId, athleteId: await athleteIdOf(context) });
      return apiSuccess({ removed: true });
    }
  );
}
