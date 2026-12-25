import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";

import { db } from "@/db";
import { profiles } from "@/db/schema";
import { createClient } from "@/lib/supabase/server";
import { apiSuccess, apiError } from "@/lib/api-response";
import { logger } from "@/lib/logger";
import { rateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const EMAIL_CHANGE_LIMIT = { limit: 5, window: 900 } as const;

// PR 10 (Operate P2): `.nullable().optional()` en `name`/`email` para que el
// form de perfil no devuelva 400 si el front manda `null` (clear field).
// Phone/bio/photoUrl ya estaban correctos desde 2026-07-07.
const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(200).nullable().optional(),
  email: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
  phone: z.string().max(50).optional().nullable(),
  bio: z.string().max(1000).optional().nullable(),
  photoUrl: z.string().url().refine((value) => value.startsWith("https://") || value.startsWith("http://"), "La URL de la foto debe usar HTTPS o HTTP").optional().nullable(),
});

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = await createClient(cookieStore);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return apiError("UNAUTHENTICATED", "No autenticado", 401);
    }

    const [currentProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .limit(1);

    if (!currentProfile) {
      return apiError("PROFILE_NOT_FOUND", "Perfil no encontrado", 404);
    }

    const body = UpdateProfileSchema.parse(await request.json().catch(() => null));
    const updates: Partial<Pick<typeof currentProfile, "name" | "phone" | "bio" | "photoUrl">> = {};
    const currentEmail = user.email ?? null;
    const newEmail = body.email && body.email !== currentEmail?.toLowerCase() ? body.email : null;

    if (newEmail) {
      const limit = await rateLimit({ identifier: `/api/profile:email:${user.id}`, ...EMAIL_CHANGE_LIMIT });
      if (!limit.success) return rateLimitExceededResponse(limit);
    }

    // Actualizar nombre si se proporciona
    if (body.name !== undefined && body.name !== null && body.name.trim().length > 0) {
      const trimmedName = body.name.trim();
      if (trimmedName !== currentProfile.name) {
        updates.name = trimmedName;
      }
    }

    // Actualizar teléfono si se proporciona
    if (body.phone !== undefined) {
      const trimmedPhone = body.phone?.trim() || null;
      if (trimmedPhone !== currentProfile.phone) {
        updates.phone = trimmedPhone;
      }
    }

    // Actualizar biografía si se proporciona
    if (body.bio !== undefined) {
      const trimmedBio = body.bio?.trim() || null;
      if (trimmedBio !== currentProfile.bio) {
        updates.bio = trimmedBio;
      }
    }

    // Actualizar foto de perfil si se proporciona
    if (body.photoUrl !== undefined) {
      const trimmedPhotoUrl = body.photoUrl?.trim() || null;
      if (trimmedPhotoUrl !== currentProfile.photoUrl) {
        updates.photoUrl = trimmedPhotoUrl;
      }
    }

    // Si no hay cambios, retornar error
    if (Object.keys(updates).length === 0 && !newEmail) {
      return apiError("NO_CHANGES", "No hay cambios", 400);
    }

    if (Object.keys(updates).length > 0) {
      await db.update(profiles).set(updates).where(eq(profiles.id, currentProfile.id));
    }

    if (newEmail) {
      // Supabase writes to the mailbox and the email changes when it answers, not before.
      const callback = new URL("/auth/callback?email_change=1", request.url);
      const { error } = await supabase.auth.updateUser({ email: newEmail }, { emailRedirectTo: callback.toString() });
      // The answer is the same: one of the reasons to refuse is that the email has an account.
      if (error) logger.warn("auth.email_change_refused", { code: error.code ?? error.name, status: error.status });
    }

    const { id, userId, name, role, createdAt, phone, bio, photoUrl } = { ...currentProfile, ...updates };
    return apiSuccess({
      id,
      userId,
      name,
      role,
      createdAt,
      phone,
      bio,
      photoUrl,
      email: currentEmail,
      emailChangeRequested: newEmail !== null,
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return apiError("INVALID_INPUT", "Entrada inválida", 400);
    }
    logger.error("Error updating profile", error);
    return apiError("INTERNAL_ERROR", "Error al actualizar el perfil", 500);
  }
}
