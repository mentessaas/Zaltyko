/**
 * Lógica de negocio para academies
 * Extraída para facilitar testing y mantenimiento
 */
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  academies,
  memberships,
  plans,
  profiles,
  subscriptions,
} from "@/db/schema";
import { apiSuccess, apiError, apiCreated } from "@/lib/api-response";
import { assertUserAcademyLimit } from "@/lib/limits";
import { LimitError } from "@/lib/limits/errors";
import { seedOnboardingForAcademy, markWizardStep } from "@/lib/onboarding";
import { trackEvent } from "@/lib/analytics";
import { logEvent } from "@/lib/event-logging";
import { activateAcademySportConfig } from "@/lib/sport-config/seed";
import type { DatabaseClient } from "@/lib/db-transactions";
import {
  inferDisciplineFromVariant,
  mapDisciplineVariantToAcademyType,
  normalizeCountryCode,
  getCountryNameFromCode,
} from "@/lib/specialization/registry";

export const dynamic = "force-dynamic";

const ACADEMY_TYPES = ["artistica", "ritmica", "general"] as const;
const DISCIPLINE_VARIANTS = [
  "artistic_female",
  "artistic_male",
  "rhythmic",
  "general",
] as const;
export const ACADEMY_TYPES_CONST = ACADEMY_TYPES;

export const CreateAcademyBodySchema = z.object({
  name: z.string().min(3),
  country: z.string().optional(),
  countryCode: z.string().min(2).max(8).optional(),
  region: z.string().optional(),
  city: z.string().optional(),
  academyType: z.enum(ACADEMY_TYPES).optional(),
  disciplineVariant: z.enum(DISCIPLINE_VARIANTS).optional(),
  tenantId: z.guid().optional(),
  ownerProfileId: z.guid().optional(),
});

export const QuerySchema = z.object({
  tenantId: z.guid().optional(),
  academyType: z.enum(ACADEMY_TYPES).optional(),
});

export interface CreateAcademyContext {
  profile: {
    id: string;
    userId: string;
    role: string;
    tenantId: string | null;
  };
  tx?: DatabaseClient;
}

export async function createAcademy(
  body: z.infer<typeof CreateAcademyBodySchema>,
  context: CreateAcademyContext
) {
  const { profile } = context;
  const client = context.tx ?? db;
  const requesterRole = profile.role;

  if (!["owner", "admin", "super_admin"].includes(requesterRole)) {
    return {
      error: apiError(
        "PROFILE_REQUIRED",
        "No tienes permisos para crear academias",
        403
      ),
    };
  }

  // Only the super admin opens a club for somebody else, or inside a tenant that exists.
  if (
    requesterRole !== "super_admin" &&
    (body.tenantId || (body.ownerProfileId && body.ownerProfileId !== profile.id))
  ) {
    return { error: apiError("FORBIDDEN", "Solo puedes crear tu propia academia", 403) };
  }

  const ownerProfile = body.ownerProfileId
    ? (
        await client
          .select()
          .from(profiles)
          .where(eq(profiles.id, body.ownerProfileId))
          .limit(1)
      )[0]
    : profile;

  if (!ownerProfile) {
    return {
      error: apiError(
        "OWNER_PROFILE_NOT_FOUND",
        "No se encontró el perfil del propietario",
        404
      ),
    };
  }

  if (!["owner", "admin"].includes(ownerProfile.role)) {
    return {
      error: apiError(
        "PROFILE_REQUIRED",
        "No tienes permisos para crear academias",
        403
      ),
    };
  }

  // Validate academy limit
  try {
    await assertUserAcademyLimit(ownerProfile.userId);
  } catch (error: unknown) {
    if (error instanceof LimitError && error.code === "LIMIT_REACHED") {
      return {
        error: apiError(
          "ACADEMY_LIMIT_REACHED",
          `Has alcanzado el límite de academias de tu plan actual (${error.payload?.limit ?? 1} academia). Si gestionas más de una academia, escríbenos y vemos tu caso.`,
          402,
          {
            ...error.payload,
            upgradeInfo: {
              plan: "club",
              benefits: [
                "Una sede incluida y sedes adicionales para la misma organización",
                "Gimnastas, grupos y clases sin límite",
              ],
            },
          }
        ),
      };
    }
    throw error;
  }

  const tenantId =
    body.tenantId || ownerProfile.tenantId || crypto.randomUUID();

  const academyId = crypto.randomUUID();
  const disciplineVariant = body.disciplineVariant ?? "rhythmic";
  const normalizedCountryCode = normalizeCountryCode(
    body.countryCode ?? body.country
  );
  const academyType = (body.academyType ??
    mapDisciplineVariantToAcademyType(disciplineVariant)) as
    | "artistica"
    | "ritmica"
    | "general";
  const discipline = inferDisciplineFromVariant(disciplineVariant);
  const countryName =
    body.country ?? getCountryNameFromCode(normalizedCountryCode);
  await client.insert(academies).values({
    id: academyId,
    tenantId,
    name: body.name,
    country: countryName,
    countryCode: normalizedCountryCode,
    region: body.region,
    city: body.city,
    academyType,
    discipline,
    disciplineVariant,
    // federationConfigVersion/specializationStatus se corrigen abajo con el
    // resultado real de activateAcademySportConfig - no adivinar aquí si el
    // país+variante tiene catálogo propio, eso es responsabilidad exclusiva
    // de getSportConfigSeedByVariant (ver src/lib/sport-config/catalog.ts).
    federationConfigVersion: "legacy-default-v1",
    specializationStatus: "legacy",
    ownerId: ownerProfile.id,
    trialStartsAt: null,
    trialEndsAt: null,
    isTrialActive: false,
    // Attribution stays unset until the server has a verifiable consent contract.
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmTerm: null,
    utmContent: null,
    utmCapturedAt: null,
  });

  const activatedSportConfig = await activateAcademySportConfig(
    {
      tenantId,
      academyId,
      countryCode: normalizedCountryCode,
      disciplineVariant,
      academyKind: "mixed",
    },
    client
  );

  await client
    .update(academies)
    .set({
      federationConfigVersion:
        activatedSportConfig?.configVersion ?? "legacy-default-v1",
      specializationStatus: activatedSportConfig?.isGenericFallback
        ? "generic_fallback"
        : activatedSportConfig
          ? "configured"
          : "legacy",
    })
    .where(eq(academies.id, academyId));

  await client
    .insert(memberships)
    .values({
      userId: ownerProfile.userId,
      academyId,
      role: "owner",
    })
    .onConflictDoNothing();

  await seedOnboardingForAcademy({
    academyId,
    tenantId,
    ownerProfileId: ownerProfile.id,
    tx: client,
  });

  await markWizardStep({
    academyId,
    tenantId,
    step: "academy",
    tx: client,
  });

  const shouldUpdateTenant = ownerProfile.tenantId !== tenantId;

  await client
    .update(profiles)
    .set({
      tenantId: shouldUpdateTenant
        ? tenantId
        : (ownerProfile.tenantId ?? undefined),
      activeAcademyId: academyId,
    })
    .where(eq(profiles.id, ownerProfile.id));

  // Create or ensure subscription exists
  const [existingSubscription] = await client
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.userId, ownerProfile.userId))
    .limit(1);

  if (!existingSubscription) {
    const [freePlan] = await client
      .select({ id: plans.id })
      .from(plans)
      .where(eq(plans.code, "free"))
      .limit(1);

    await client
      .insert(subscriptions)
      .values({
        userId: ownerProfile.userId,
        planId: freePlan?.id ?? null,
        status: "active",
      })
      .onConflictDoNothing();
  }

  // Un caller transaccional todavía no ha hecho commit en este punto. Un
  // insert first-party por otra conexión podría perder la FK o quedar
  // visible aunque la creación se revierta; el caller lo registra después.
  if (!context.tx) {
    await trackEvent("academy_created", {
      academyId,
      tenantId,
      userId: ownerProfile.userId,
      metadata: {
        country: countryName,
        countryCode: normalizedCountryCode,
        academyType,
        disciplineVariant,
      },
      idempotencyKey: `academy_created:v1:${academyId}`,
    });
  }

  // A transactional caller records the audit event after commit. Writing it
  // through a separate pool connection before commit can race the academy FK.
  if (!context.tx) {
    await logEvent({
      academyId,
      eventType: "academy_created",
      metadata: {
        country: countryName,
        countryCode: normalizedCountryCode,
        academyType,
        disciplineVariant,
      },
    });
  }

  return {
    id: academyId,
    tenantId,
    academyType,
  };
}

export interface ListAcademiesParams {
  tenantId?: string;
  academyType?: string;
}

export async function listAcademies(
  params: ListAcademiesParams,
  context: { profile: { role: string; tenantId: string | null } }
) {
  const { profile } = context;
  const isSuperAdmin = profile.role === "super_admin";

  const effectiveTenantId = isSuperAdmin
    ? (params.tenantId ?? profile.tenantId ?? null)
    : (profile.tenantId ?? null);

  if (!effectiveTenantId && !isSuperAdmin) {
    return { items: [] };
  }

  const filters: Array<ReturnType<typeof eq>> = [];

  if (effectiveTenantId) {
    filters.push(eq(academies.tenantId, effectiveTenantId));
  }
  if (params.academyType) {
    filters.push(
      eq(
        academies.academyType,
        params.academyType as (typeof ACADEMY_TYPES)[number]
      )
    );
  }

  // unbounded-read-ok: both execution branches apply a hard result cap
  const baseQuery = db
    .select({
      id: academies.id,
      name: academies.name,
      academyType: academies.academyType,
      tenantId: academies.tenantId,
    })
    .from(academies);

  const rows =
    filters.length > 0
      ? await baseQuery
          .where(filters.length === 1 ? filters[0]! : and(...filters))
          .orderBy(asc(academies.name))
          .limit(5000)
      : await baseQuery.orderBy(asc(academies.name)).limit(5000);

  return { items: rows };
}
