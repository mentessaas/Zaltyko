/**
 * Closes a class: it ends on `lastDay`, its later sessions disappear and the
 * gymnasts leave it that day, all or nothing.
 *
 * - It does what ending each enrollment by hand does, so only today or a past
 *   day: nobody can be taken out of a class ahead of time.
 * - Sessions are cancelled with `SLOT_CHANGED` and not deleted, as when a slot
 *   is taken away: they may have a plan or a notice, and they are not shown as
 *   cancelled classes. If attendance was taken after `lastDay` it is refused,
 *   because the class did go on.
 * - Memberships of the groups stay. A gymnast can end in no class at all.
 * - A class closed before the month is invoiced takes its gymnasts off that
 *   invoice: the preview says who.
 * - Families are not told.
 */
import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { transitionEnrollmentInTransaction } from "@/modules/enrollments/application/enrollment-service";
import { derivedKey } from "@/modules/groups/application/group-class-enrollment-service";
import { isGroupClassEnrollmentEnabled } from "@/modules/groups/domain/group-class-enrollment";
import { type OperationalActor, operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

import type { ClassClosingPreview, ClassClosingRefusal, ClassClosingResult } from "../domain/class-closing";
import { classClosingSchema } from "../domain/class-closing";
import { SLOT_CHANGED } from "./class-slot-service";

const EVENT = "class_template.closed";

const previewSchema = classClosingSchema.extend({ classTemplateId: z.guid(), actor: operationalActorSchema });
const commandSchema = previewSchema.extend({ idempotencyKey: z.string().trim().min(8).max(180) });
type Scope = z.infer<typeof previewSchema>;

type OpenEnrollment = {
  enrollmentId: string;
  athleteId: string;
  status: "pending" | "trial" | "active" | "paused";
  startsOn: string;
  version: number;
};

const refuse = (reason: ClassClosingRefusal, message: string, status = 409, details: Record<string, string> = {}) =>
  new OperationalError(status === 422 ? "INVALID_DATE_RANGE" : "INVALID_STATE_TRANSITION", message, status, {
    reason,
    ...details,
  });

function assertEnabled(): void {
  if (!isGroupClassEnrollmentEnabled()) {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "Cerrar una clase todavía no está disponible.", 503);
  }
}

/** The class, if the actor manages its site. One of another site answers as one that does not exist. */
async function loadClass(
  tx: TransactionClient,
  input: { organizationId: string; classTemplateId: string; actor: OperationalActor },
  intent?: "write"
): Promise<{ locationId: string; name: string; effectiveFrom: string; effectiveTo: string | null; today: string }> {
  const notFound = () => new OperationalError("NOT_FOUND", "Clase no encontrada", 404);
  const { rows } = await tx.execute(sql`
    select class.location_id::text as "locationId", class.name, class.effective_from::text as "effectiveFrom",
           class.effective_to::text as "effectiveTo",
           (current_timestamp at time zone location.timezone)::date::text as today
    from zaltyko.class_templates as class
    join zaltyko.locations as location
      on location.organization_id = class.organization_id and location.id = class.location_id
    where class.organization_id = ${input.organizationId}::uuid and class.id = ${input.classTemplateId}::uuid
      and class.status = 'active'
  `);
  const found = rows[0] as Awaited<ReturnType<typeof loadClass>> | undefined;
  if (!found) throw notFound();
  await assertOperationalAccess(tx, {
    organizationId: input.organizationId,
    locationId: found.locationId,
    actor: input.actor,
    allowedRoles: ["owner", "admin", "manager"],
    ...(intent ? { intent } : {}),
  }).catch((error: unknown) => {
    throw error instanceof OperationalError && error.code === "LOCATION_SCOPE_DENIED" ? notFound() : error;
  });
  return found;
}

/** Who is in the class and what closing it that day means. Refuses the days it cannot be closed on. */
async function planClosing(
  tx: TransactionClient,
  input: Scope,
  found: Awaited<ReturnType<typeof loadClass>>
): Promise<{ preview: ClassClosingPreview; open: OpenEnrollment[] }> {
  const { lastDay } = input;
  const org = sql`${input.organizationId}::uuid`;
  const template = sql`${input.classTemplateId}::uuid`;
  const day = sql`${lastDay}::date`;
  if (lastDay > found.today) {
    throw refuse("last_day_in_future", "Una clase se cierra hoy o en un día que ya ha pasado.", 422);
  }
  if (lastDay < found.effectiveFrom) {
    throw refuse("last_day_before_start", "Ese día la clase todavía no había empezado.", 422);
  }

  const gymnasts = await tx.execute(sql`
    with hers as (
      select enrollment.id, enrollment.athlete_id, enrollment.status, enrollment.starts_on, enrollment.version, fee.price_plan_id
      from zaltyko.enrollments as enrollment
      left join lateral (
        select assignment.price_plan_id from zaltyko.enrollment_price_assignments as assignment
        where assignment.organization_id = enrollment.organization_id and assignment.enrollment_id = enrollment.id
          and assignment.starts_on <= ${day} and (assignment.ends_on is null or assignment.ends_on >= ${day})
        order by assignment.starts_on desc limit 1
      ) as fee on true
      where enrollment.organization_id = ${org} and enrollment.class_template_id = ${template}
        and enrollment.status in ('pending', 'trial', 'active', 'paused')
    ), others as (
      select other.athlete_id, other.class_template_id, other.status, other.id
      from zaltyko.enrollments as other
      where other.organization_id = ${org} and other.class_template_id <> ${template}
        -- This site only: who manages one is not told about another.
        and other.location_id = ${found.locationId}::uuid
        and other.athlete_id in (select athlete_id from hers)
        and other.status in ('pending', 'trial', 'active', 'paused')
    )
    select hers.id::text as "enrollmentId", hers.athlete_id::text as "athleteId", hers.status::text as status,
           hers.starts_on::text as "startsOn", hers.version,
           btrim(concat_ws(' ', person.given_name, person.family_name)) as "athleteName",
           not exists (select 1 from others where others.athlete_id = hers.athlete_id) as "leftWithoutClass",
           case
             when exists (
               select 1 from zaltyko.family_members as member
               join zaltyko.invoices as invoice
                 on invoice.organization_id = member.organization_id and invoice.family_id = member.family_id
                and (invoice.location_id = ${found.locationId}::uuid or invoice.location_id is null)
                and invoice.voided_at is null and invoice.status <> 'void'
               join zaltyko.invoice_lines as line
                 on line.organization_id = invoice.organization_id and line.invoice_id = invoice.id
                and line.line_type = 'monthly_fee' and line.service_period_start = date_trunc('month', ${day})::date
               where member.organization_id = ${org} and member.athlete_id = hers.athlete_id
                 and member.starts_on <= ${day} and (member.ends_on is null or member.ends_on >= ${day})
             ) then 'issued'
             when hers.status <> 'active' or hers.price_plan_id is null then 'unaffected'
             when not exists (
               select 1 from others where others.athlete_id = hers.athlete_id and others.status = 'active'
             ) then 'drops_out'
             -- Her fee has to include one of the classes she stays in (ADR-0033).
             when exists (
               select 1 from others
               join zaltyko.enrollment_price_assignments as fee
                 on fee.organization_id = ${org} and fee.enrollment_id = others.id
                and fee.starts_on <= ${day} and (fee.ends_on is null or fee.ends_on >= ${day})
               join zaltyko.price_plan_class_template_coverage as covered
                 on covered.organization_id = ${org} and covered.price_plan_id = fee.price_plan_id
                and covered.location_id = ${found.locationId}::uuid
                and covered.starts_on <= ${day} and (covered.ends_on is null or covered.ends_on >= ${day})
               join others as included
                 on included.athlete_id = others.athlete_id and included.class_template_id = covered.class_template_id
                and included.status = 'active'
               where others.athlete_id = hers.athlete_id and others.status = 'active'
             ) then 'unaffected'
             else 'waits'
           end as invoice
    from hers
    join zaltyko.athletes as athlete on athlete.organization_id = ${org} and athlete.id = hers.athlete_id
    join zaltyko.people as person on person.organization_id = ${org} and person.id = athlete.person_id
    order by person.family_name, person.given_name, hers.id
  `);
  const open = gymnasts.rows as unknown as Array<OpenEnrollment & ClassClosingPreview["gymnasts"][number]>;
  // One whose end came on its own, with nobody left to take out.
  if (found.effectiveTo !== null && (found.effectiveTo < lastDay || (found.effectiveTo === lastDay && open.length === 0))) {
    throw refuse("already_closed", "Esta clase ya terminó.");
  }

  const sessions = (
    await tx.execute(sql`
      select count(*) filter (where dated.status = 'scheduled' and dated.day > ${day})::int as removed,
             max(dated.day) filter (where dated.taken and dated.day > ${day})::text as "lastTakenOn",
             coalesce(jsonb_agg(dated.starts_at order by dated.starts_at) filter (
               where dated.status <> 'cancelled' and not dated.taken and dated.day between ${day} - 6 and ${day}
             ), '[]'::jsonb) as "notTaken"
      from (
        select session.status, session.starts_at, (session.starts_at at time zone location.timezone)::date as day,
               exists (
                 select 1 from zaltyko.attendance_records as record
                 where record.organization_id = session.organization_id and record.session_id = session.id
               ) as taken
        from zaltyko.sessions as session
        join zaltyko.locations as location
          on location.organization_id = session.organization_id and location.id = session.location_id
        where session.organization_id = ${org} and session.class_template_id = ${template}
          and session.starts_at >= ${day} - 8
      ) as dated
    `)
  ).rows[0] as { removed: number; lastTakenOn: string | null; notTaken: string[] };
  if (sessions.lastTakenOn) {
    throw refuse(
      "lists_taken_after",
      "Se pasó lista en esta clase después de ese día. Elige un último día posterior.",
      409,
      { lastTakenOn: sessions.lastTakenOn }
    );
  }
  return {
    preview: {
      classTemplateId: input.classTemplateId.toLowerCase(),
      className: found.name,
      lastDay,
      month: lastDay.slice(0, 7),
      gymnasts: open.map(({ athleteId, athleteName, leftWithoutClass, invoice }) => ({
        athleteId,
        athleteName,
        leftWithoutClass,
        invoice,
      })),
      sessionsRemoved: sessions.removed,
      listsNotTaken: sessions.notTaken.map((instant) => new Date(instant).toISOString()),
    },
    open,
  };
}

/** What closing the class that day would do. Writes nothing. */
export async function previewClassClosing(command: z.input<typeof previewSchema>): Promise<ClassClosingPreview> {
  assertEnabled();
  const input = previewSchema.parse(command);
  return db.transaction(async (tx) => (await planClosing(tx, input, await loadClass(tx, input))).preview);
}

/** Names stay in the operational tables: a receipt keeps ids, and they are read again on a replay. */
async function restoreNames(
  tx: TransactionClient,
  organizationId: string,
  gymnasts: ReadonlyArray<Omit<ClassClosingPreview["gymnasts"][number], "athleteName">>
): Promise<ClassClosingPreview["gymnasts"]> {
  const { rows } = await tx.execute(sql`
    select athlete.id::text as id, btrim(concat_ws(' ', person.given_name, person.family_name)) as name
    from zaltyko.athletes as athlete
    join zaltyko.people as person on person.organization_id = athlete.organization_id and person.id = athlete.person_id
    where athlete.organization_id = ${organizationId}::uuid
      and athlete.id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(gymnasts.map((item) => item.athleteId))}::jsonb))
  `);
  const names = new Map(rows.map((row) => [String(row.id), String(row.name)]));
  return gymnasts.map((item) => ({ ...item, athleteName: names.get(item.athleteId) ?? "" }));
}

export async function closeClass(command: z.input<typeof commandSchema>): Promise<ClassClosingResult> {
  assertEnabled();
  const input = commandSchema.parse(command);
  const { organizationId, lastDay, idempotencyKey, actor } = input;
  const classTemplateId = input.classTemplateId.toLowerCase();
  const org = sql`${organizationId}::uuid`;

  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
    if (prior) {
      const { name } = await loadClass(tx, input);
      assertIdempotencyPayload(prior.payload, { classTemplateId, lastDay });
      const receipt = prior.payload as unknown as Omit<ClassClosingPreview, "className">;
      const gymnasts = await restoreNames(tx, organizationId, receipt.gymnasts);
      return { ...receipt, className: name, gymnasts, replayed: true };
    }
    const found = await loadClass(tx, input, "write");
    // The same lock as creating sessions and changing a slot.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:sessions:${classTemplateId}`}, 0))`
    );
    const { preview, open } = await planClosing(tx, input, found);

    for (const enrollment of open) {
      const neverStarted = enrollment.startsOn > lastDay;
      await transitionEnrollmentInTransaction(
        tx,
        {
          organizationId,
          enrollmentId: enrollment.enrollmentId,
          expectedVersion: enrollment.version,
          // Who only asked for a place, or was going to start later, never attended.
          toStatus: enrollment.status === "pending" || neverStarted ? "cancelled" : "completed",
          effectiveOn: neverStarted ? enrollment.startsOn : lastDay,
          reasonCode: "class_closed",
          idempotencyKey: derivedKey("class-closed", idempotencyKey, enrollment.enrollmentId),
          actor,
        },
        { beforeItStarts: true }
      );
    }
    await tx.execute(sql`
      update zaltyko.sessions as session
      set status = 'cancelled', cancellation_reason = ${SLOT_CHANGED}, updated_at = clock_timestamp()
      from zaltyko.locations as location
      where session.organization_id = ${org} and session.class_template_id = ${classTemplateId}::uuid
        and session.status = 'scheduled'
        and location.organization_id = session.organization_id and location.id = session.location_id
        and (session.starts_at at time zone location.timezone)::date > ${lastDay}::date
    `);
    await tx.execute(sql`
      update zaltyko.class_templates set effective_to = ${lastDay}::date, updated_at = clock_timestamp()
      where organization_id = ${org} and id = ${classTemplateId}::uuid
    `);

    const { className: _name, gymnasts, ...rest } = preview;
    await appendOutboxEvent(tx, {
      organizationId,
      locationId: found.locationId,
      eventName: EVENT,
      aggregateType: "class_template",
      aggregateId: classTemplateId,
      idempotencyKey,
      payload: { ...rest, gymnasts: gymnasts.map(({ athleteName: _athlete, ...item }) => item) },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId: found.locationId,
      actorUserId: actor.userId,
      action: EVENT,
      targetType: "class_template",
      targetId: classTemplateId,
      // Audit keys are unique per academy whatever the action.
      idempotencyKey: `${idempotencyKey}:class-closed`,
      before: { effectiveTo: found.effectiveTo },
      after: { effectiveTo: lastDay, enrollments: open.length, sessionsRemoved: preview.sessionsRemoved },
    });
    return { ...preview, replayed: false };
  });
}
