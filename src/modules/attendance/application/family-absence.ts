import { randomUUID } from "node:crypto";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { isFamilyAccessFlagOn } from "@/modules/family-access/domain/family-access-contract";
import { familyCanViewAthlete } from "@/modules/family-portal/application/family-portal-sql";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { lockOrganizationForSaasMutation } from "@/modules/saas-billing/application/entitlement-service";
import {
  appendAuditEntry,
  appendOutboxEvent,
} from "@/modules/shared/infrastructure/transactional-records";

/**
 * "Hoy no va": a family says that its gymnast will not come (docs/producto/hoy-no-va.md).
 *
 * It is the mark a coach already writes for whoever gave notice, "Avisó", on
 * the same row. `recorded_by_member_id` stays empty, and that is what tells it
 * apart: nobody of the club took a list. The reason is never asked: most of the
 * time it would be about her health.
 */
export const FAMILY_ABSENCE_FLAG = "ZALTYKO_FAMILY_ABSENCE_ENABLED";

export function isFamilyAbsenceOn(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[FAMILY_ABSENCE_FLAG] === "true" && isFamilyAccessFlagOn(env);
}

export const familyAbsenceSchema = z
  .object({ sessionId: z.guid(), athleteId: z.guid(), absent: z.boolean() })
  .strict();

export type FamilyAbsenceResult = {
  absent: boolean;
  changed: boolean;
  organizationId: string;
  sessionId: string;
};

type Found = {
  organization_id: string;
  location_id: string;
  enrollment_id: string;
  status: "scheduled" | "completed" | "cancelled";
  started: boolean;
};

export async function setFamilyAbsence(input: {
  userId: string;
  body: unknown;
}): Promise<FamilyAbsenceResult> {
  const { sessionId, athleteId, absent } = familyAbsenceSchema.parse(
    input.body
  );
  return db.transaction(async (tx) => {
    const rows = async <Row>(statement: SQL) =>
      (await tx.execute(statement)).rows as unknown as Row[];
    // The class must be hers and the account must be allowed to see her. Anything else is a class that does not exist.
    const find = () =>
      rows<Found>(sql`
        select s.organization_id::text, s.location_id::text, e.id::text as enrollment_id, s.status::text as status,
          s.starts_at <= clock_timestamp() as started
        from zaltyko.sessions s
        join zaltyko.locations l on l.organization_id = s.organization_id and l.id = s.location_id
        join zaltyko.enrollments e on e.organization_id = s.organization_id and e.location_id = s.location_id
          and e.class_template_id = s.class_template_id and e.athlete_id = ${athleteId}::uuid
          and e.status in ('active', 'trial')
          and e.starts_on <= (s.starts_at at time zone l.timezone)::date
          and (e.ends_on is null or e.ends_on > (s.starts_at at time zone l.timezone)::date)
        where s.id = ${sessionId}::uuid
          and ${familyCanViewAthlete({
            userId: input.userId,
            now: new Date(),
            organizationRef: sql`s.organization_id`,
            athleteRef: sql`e.athlete_id`,
          })}
        limit 1`);
    const [seen] = await find();
    if (!seen)
      throw new OperationalError(
        "NOT_FOUND",
        "No encontramos esa clase. Vuelve a abrir la página.",
        404
      );

    // The same locks and in the same order as a coach marking her or the club cancelling the class
    // (attendance-service, family-notices): the organization first. Whoever comes second sees what the first one wrote.
    await lockOrganizationForSaasMutation(tx, seen.organization_id);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${seen.organization_id}:attendance:${sessionId}:${seen.enrollment_id}`}, 0))`
    );
    await tx.execute(
      sql`select id from zaltyko.sessions where organization_id = ${seen.organization_id}::uuid and id = ${sessionId}::uuid for share`
    );
    const [found] = await find();
    if (!found || found.enrollment_id !== seen.enrollment_id) {
      throw new OperationalError(
        "NOT_FOUND",
        "No encontramos esa clase. Vuelve a abrir la página.",
        404
      );
    }
    if (found.status === "cancelled")
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Esa clase está cancelada: no hace falta avisar.",
        409
      );
    // From here on it is the list of whoever gives the class: a later tap of the family must not win over it.
    if (found.started)
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "La clase ya ha empezado. Díselo al club.",
        409
      );

    const [mark] = await rows<{
      id: string;
      status: string;
      by_family: boolean;
    }>(sql`
      select id::text, status::text as status, recorded_by_member_id is null as by_family
      from zaltyko.attendance_records
      where organization_id = ${found.organization_id}::uuid and session_id = ${sessionId}::uuid and enrollment_id = ${found.enrollment_id}::uuid
      for update`);
    const answer = (changed: boolean) => ({
      absent,
      changed,
      organizationId: found.organization_id,
      sessionId,
    });
    const isTold = mark?.status === "excused";
    if (mark && !(mark.by_family && isTold) && isTold !== absent) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Su entrenadora ya la ha apuntado en la lista. Si hay un error, díselo al club.",
        409
      );
    }
    if (isTold === absent) return answer(false);

    const audit = {
      organizationId: found.organization_id,
      locationId: found.location_id,
      actorUserId: input.userId,
      targetType: "attendance",
      metadata: { sessionId, enrollmentId: found.enrollment_id },
    };
    if (!absent) {
      // Taken a little early, the list has everybody: without her mark it would be missing one.
      const [taken] = await rows(sql`select 1 from zaltyko.attendance_records
        where organization_id = ${found.organization_id}::uuid and session_id = ${sessionId}::uuid
          and recorded_by_member_id is not null and status in ('present', 'late') limit 1`);
      if (taken)
        throw new OperationalError(
          "INVALID_STATE_TRANSITION",
          "Ya han pasado lista en esa clase. Díselo a su entrenadora.",
          409
        );
      await tx.execute(
        sql`delete from zaltyko.attendance_records where organization_id = ${found.organization_id}::uuid and id = ${mark!.id}::uuid`
      );
      await appendAuditEntry(tx, {
        ...audit,
        action: "attendance.family_withdrew",
        targetId: mark!.id,
        idempotencyKey: `family-absence:${randomUUID()}`,
        before: { status: "excused" },
        after: null,
      });
      return answer(true);
    }
    const [created] = await rows<{ id: string }>(sql`
      insert into zaltyko.attendance_records (organization_id, location_id, session_id, enrollment_id, athlete_id, status, recorded_by_member_id)
      values (${found.organization_id}::uuid, ${found.location_id}::uuid, ${sessionId}::uuid, ${found.enrollment_id}::uuid, ${athleteId}::uuid, 'excused', null)
      returning id::text`);
    const idempotencyKey = `family-absence:${created!.id}`;
    await appendOutboxEvent(tx, {
      organizationId: found.organization_id,
      locationId: found.location_id,
      eventName: "attendance.recorded",
      aggregateType: "attendance",
      aggregateId: created!.id,
      idempotencyKey,
      payload: {
        attendanceId: created!.id,
        sessionId,
        enrollmentId: found.enrollment_id,
        status: "excused",
        corrected: false,
      },
    });
    await appendAuditEntry(tx, {
      ...audit,
      action: "attendance.family_told",
      targetId: created!.id,
      idempotencyKey,
      before: null,
      after: { status: "excused" },
    });
    return answer(true);
  });
}
