import { sql } from "drizzle-orm";

import {
  familyPreferencesSchema,
  familyUuidSchema,
  markNoticesReadSchema,
  type FamilyNoticeKind,
} from "@/modules/family-access/domain/family-access-contract";
import { familyAccessTransaction, iso, rows } from "@/modules/family-access/application/family-access-shared";
import { familyOwnsGuardian } from "@/modules/family-access/application/family-notice-reads-guard";
import { readFamilyQuestions } from "@/modules/family-answers/application/family-answers";
import { areFamilyAnswersAvailable } from "@/modules/family-answers/application/storage";
import type { FamilyQuestion } from "@/modules/family-answers/domain/family-answers";
import { OperationalError } from "@/modules/shared/domain/operational-error";

export { familyOwnsGuardian };

const FAMILY_NOTICES_LIMIT = 50;

export type FamilyNoticeItem = {
  id: string;
  kind: FamilyNoticeKind;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  /** What it asks, with her gymnasts. Null when it only tells. */
  question?: FamilyQuestion | null;
  /** Who it is about, when it is about somebody: a level passed. */
  names?: string[];
};

export type FamilyNoticesAcademy = {
  organizationId: string;
  organizationName: string;
  /** The calendar the dates are read with. */
  timezone: string;
  preferences: { emailSessionChanges: boolean; emailManualNotices: boolean };
  notices: FamilyNoticeItem[];
};

/** Avisos de la cuenta, agrupados por academia, con sus preferencias de correo. */
export async function listFamilyNotices(input: { userId: string }): Promise<FamilyNoticesAcademy[]> {
  familyUuidSchema.parse(input.userId);
  return familyAccessTransaction(async (tx) => {
    const academies = await rows<{
      organization_id: string; organization_name: string; timezone: string; email_session_changes: boolean | null; email_manual_notices: boolean | null;
    }>(tx, sql`select g.organization_id::text, o.name as organization_name, o.default_timezone as timezone, p.email_session_changes, p.email_manual_notices
      from zaltyko.guardians g
      join zaltyko.organizations o on o.id = g.organization_id
      left join zaltyko.guardian_notification_preferences p on p.organization_id = g.organization_id and p.guardian_id = g.id
      where ${familyOwnsGuardian({ userId: input.userId, organizationRef: sql`g.organization_id`, guardianRef: sql`g.id` })}
      order by o.name, g.organization_id
      limit 20`);
    if (academies.length === 0) return [];
    const notices = await rows<{
      organization_id: string; id: string; kind: FamilyNoticeKind; title: string; body: string; created_at: string | Date; read_at: string | Date | null;
    }>(tx, sql`select n.organization_id::text, n.id::text, n.kind, n.title, n.body, n.created_at, r.read_at
      from zaltyko.family_notice_recipients r
      join zaltyko.family_notices n on n.organization_id = r.organization_id and n.id = r.notice_id
      where ${familyOwnsGuardian({ userId: input.userId, organizationRef: sql`r.organization_id`, guardianRef: sql`r.guardian_id` })}
      order by n.created_at desc, n.id
      limit ${FAMILY_NOTICES_LIMIT}`);
    const questions = (await areFamilyAnswersAvailable(tx))
      ? await readFamilyQuestions(tx, { userId: input.userId, noticeIds: notices.map(({ id }) => id) })
      : null;
    return academies.map((academy) => ({
      organizationId: academy.organization_id,
      organizationName: academy.organization_name,
      timezone: academy.timezone,
      preferences: {
        emailSessionChanges: academy.email_session_changes ?? true,
        emailManualNotices: academy.email_manual_notices ?? true,
      },
      notices: notices
        .filter((notice) => notice.organization_id === academy.organization_id)
        .map((notice) => ({
          id: notice.id,
          kind: notice.kind,
          title: notice.title,
          body: notice.body,
          createdAt: iso(notice.created_at),
          readAt: notice.read_at ? iso(notice.read_at) : null,
          ...(questions ? { question: questions.get(notice.id)?.question ?? null, names: questions.get(notice.id)?.names ?? [] } : {}),
        })),
    }));
  });
}

/**
 * Marca como leídos avisos de la propia cuenta. Un id ajeno o inexistente no
 * cambia nada y no se distingue de uno ya leído.
 */
export async function markFamilyNoticesRead(input: { userId: string; body: unknown }): Promise<{ updated: number }> {
  familyUuidSchema.parse(input.userId);
  const parsed = markNoticesReadSchema.parse(input.body);
  return familyAccessTransaction(async (tx) => {
    const updated = await rows<{ id: string }>(tx, sql`update zaltyko.family_notice_recipients r
      set read_at = clock_timestamp()
      where r.read_at is null
        and r.notice_id in (${sql.join(parsed.noticeIds.map((id) => sql`${id}::uuid`), sql`,`)})
        and ${familyOwnsGuardian({ userId: input.userId, organizationRef: sql`r.organization_id`, guardianRef: sql`r.guardian_id` })}
      returning r.id::text`);
    return { updated: updated.length };
  });
}

/** Guarda las preferencias de correo de la cuenta en una academia. */
export async function setFamilyNotificationPreferences(input: { userId: string; body: unknown }) {
  familyUuidSchema.parse(input.userId);
  const parsed = familyPreferencesSchema.parse(input.body);
  return familyAccessTransaction(async (tx) => {
    const guardians = await rows<{ id: string }>(tx, sql`select g.id::text from zaltyko.guardians g
      where g.organization_id = ${parsed.organizationId}::uuid
        and ${familyOwnsGuardian({ userId: input.userId, organizationRef: sql`g.organization_id`, guardianRef: sql`g.id` })}`);
    const guardian = guardians[0];
    if (!guardian) throw new OperationalError("NOT_FOUND", "No tienes acceso a esta academia.", 404);
    await tx.execute(sql`insert into zaltyko.guardian_notification_preferences
        (organization_id, guardian_id, email_session_changes, email_manual_notices, updated_at)
      values (${parsed.organizationId}::uuid, ${guardian.id}::uuid, ${parsed.emailSessionChanges}, ${parsed.emailManualNotices}, clock_timestamp())
      on conflict (organization_id, guardian_id) do update
        set email_session_changes = excluded.email_session_changes,
            email_manual_notices = excluded.email_manual_notices,
            updated_at = excluded.updated_at`);
    return { organizationId: parsed.organizationId, emailSessionChanges: parsed.emailSessionChanges, emailManualNotices: parsed.emailManualNotices };
  });
}
