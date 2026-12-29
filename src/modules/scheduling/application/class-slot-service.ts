/**
 * Changes one weekly slot of a class: another hour or day from now on, or gone.
 *
 * - Sessions that have started keep their hour and their attendance. The ones
 *   still to come move with the slot, inside their own week; who was going and
 *   any notice stay with them.
 * - One whose new hour has already passed this week stays as it was: it is a
 *   class somebody is expecting. `keptOn` says which day.
 * - A session changed on its own is no longer at the hours of the slot, so it
 *   is left alone.
 * - Taking a slot away cancels its sessions instead of deleting them: they may
 *   have a plan or a notice. `SLOT_CHANGED` marks the empty place a session
 *   left; it is not a cancelled class, and it steps aside when the place is
 *   needed again. A day the club did cancel stays cancelled.
 * - Nobody is enrolled or unenrolled and no fee changes. The only slot of a
 *   class cannot be taken away here: ending a class does change fees.
 * - Families are not told.
 */
import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { assertOperationalAccess } from "@/modules/shared/infrastructure/operational-authorization";
import {
  appendAuditEntry,
  appendOutboxEvent,
  assertIdempotencyPayload,
  findOutboxEvent,
  lockCommand,
} from "@/modules/shared/infrastructure/transactional-records";

import { isToCome, settleDaysOff } from "./days-off-sessions";

const SLOT_EVENT = "class_template.slot_changed";
/** The reason a day-by-day change of hour already writes. */
export const SLOT_CHANGED = "Cambio de horario";

const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const weekday = z.number().int().min(1).max(7);
export const classSlotChangeSchema = z
  .object({
    organizationId: z.guid(),
    slot: z.object({ isoWeekday: weekday, startsAtLocal: hour }).strict(),
    /** Null takes the slot away. */
    next: z
      .object({ isoWeekday: weekday, startsAtLocal: hour, endsAtLocal: hour })
      .strict()
      .refine((next) => next.endsAtLocal > next.startsAtLocal, "La clase tiene que terminar después de empezar.")
      .nullable(),
  })
  .strict();

const commandSchema = classSlotChangeSchema.extend({
  classTemplateId: z.guid(),
  idempotencyKey: z.string().trim().min(8).max(180),
  actor: operationalActorSchema,
});

export interface SlotChange {
  /** Sessions moved or taken away. */
  sessions: number;
  /** First day at the new hour. */
  firstOn: string | null;
  /** A day of this week that stays at the old one. */
  keptOn: string | null;
}

export async function changeClassSlot(command: z.input<typeof commandSchema>): Promise<SlotChange> {
  const input = commandSchema.parse(command);
  const { organizationId, classTemplateId, slot, next, idempotencyKey, actor } = input;
  const org = sql`${organizationId}::uuid`;
  const template = sql`${classTemplateId}::uuid`;
  const requestHash = createHash("sha256")
    .update(JSON.stringify([classTemplateId, slot, next]))
    .digest("hex");

  return db.transaction(async (tx) => {
    await lockCommand(tx, organizationId, idempotencyKey);
    const found = await tx.execute(sql`
      select location_id::text as "locationId", effective_from::text as "effectiveFrom", effective_to::text as "effectiveTo"
      from zaltyko.class_templates
      where organization_id = ${org} and id = ${template} and status = 'active'
    `);
    const classTemplate = found.rows[0] as
      { locationId: string; effectiveFrom: string; effectiveTo: string | null } | undefined;
    const notFound = () => new OperationalError("NOT_FOUND", "Clase no encontrada", 404);
    if (!classTemplate) throw notFound();
    const { locationId } = classTemplate;
    /** A class of a site she does not manage answers as one that does not exist. */
    const assertAccess = (input: Parameters<typeof assertOperationalAccess>[1]) =>
      assertOperationalAccess(tx, input).catch((error: unknown) => {
        throw error instanceof OperationalError && error.code === "LOCATION_SCOPE_DENIED" ? notFound() : error;
      });
    const access = { organizationId, locationId, actor, allowedRoles: ["owner", "admin", "manager"] as const };

    const prior = await findOutboxEvent(tx, { organizationId, eventName: SLOT_EVENT, idempotencyKey });
    if (prior) {
      await assertAccess(access);
      assertIdempotencyPayload(prior.payload, { requestHash });
      const { sessions, firstOn, keptOn } = prior.payload as unknown as SlotChange;
      return { sessions, firstOn, keptOn };
    }
    await assertAccess({ ...access, intent: "write" });
    // The same lock as creating sessions and naming coaches.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:sessions:${classTemplateId}`}, 0))`
    );

    const week = (
      await tx.execute(sql`
        select id::text, iso_weekday as "isoWeekday", to_char(starts_at_local, 'HH24:MI') as "startsAtLocal",
               to_char(ends_at_local, 'HH24:MI') as "endsAtLocal"
        from zaltyko.class_template_weekdays where organization_id = ${org} and class_template_id = ${template}
      `)
    ).rows as Array<{ id: string; isoWeekday: number; startsAtLocal: string; endsAtLocal: string }>;
    const current = week.find(
      (item) => item.isoWeekday === slot.isoWeekday && item.startsAtLocal === slot.startsAtLocal
    );
    if (!current) {
      throw new OperationalError(
        "VERSION_CONFLICT",
        "El horario de esta clase ha cambiado. Vuelve a abrirla antes de cambiarlo.",
        409
      );
    }
    const others = week.filter((item) => item !== current);
    if (!next && others.length === 0) {
      throw new OperationalError(
        "INVALID_STATE_TRANSITION",
        "Es el único día de esta clase. Para quitarlo hay que cerrar la clase entera.",
        409
      );
    }
    if (
      next &&
      others.some(
        (item) =>
          item.isoWeekday === next.isoWeekday &&
          item.startsAtLocal < next.endsAtLocal &&
          next.startsAtLocal < item.endsAtLocal
      )
    ) {
      throw new OperationalError("INVALID_DATE_RANGE", "Esta clase ya tiene otro horario ese día a esa hora.", 422);
    }

    /** Sessions of the slot that have not started and nobody changed on their own. */
    const ahead = sql`
      select session.id, session.starts_at, location.timezone,
             (session.starts_at at time zone location.timezone)::date as local_date
      from zaltyko.sessions as session
      join zaltyko.locations as location
        on location.organization_id = session.organization_id and location.id = session.location_id
      where session.organization_id = ${org} and session.class_template_id = ${template}
        and ${isToCome} and session.starts_at > clock_timestamp()
        and extract(isodow from session.starts_at at time zone location.timezone)::int = ${current.isoWeekday}
        and (session.starts_at at time zone location.timezone)::time = ${current.startsAtLocal}::time
        and (session.ends_at at time zone location.timezone)::time = ${current.endsAtLocal}::time`;
    const result: SlotChange = { sessions: 0, firstOn: null, keptOn: null };
    if (next) {
      const shift = next.isoWeekday - current.isoWeekday;
      const local = (time: string) =>
        sql`((ahead.local_date + ${shift}::int + ${time}::time) at time zone ahead.timezone)`;
      const planned = (
        await tx.execute(sql`
          select ahead.id::text, ahead.local_date::text as "from", (ahead.local_date + ${shift}::int)::text as "to",
                 ${local(next.startsAtLocal)}::text as "startsAt", ${local(next.endsAtLocal)}::text as "endsAt",
                 ${local(next.startsAtLocal)} <= clock_timestamp() as "isPast",
                 (ahead.local_date + ${shift}::int) not between ${classTemplate.effectiveFrom}::date
                   and coalesce(${classTemplate.effectiveTo}::date, 'infinity'::date) as "isOutside"
          from (${ahead}) as ahead order by ahead.starts_at
        `)
      ).rows as Array<{
        id: string;
        from: string;
        to: string;
        startsAt: string;
        endsAt: string;
        isPast: boolean;
        isOutside: boolean;
      }>;
      result.keptOn = planned.find(({ isPast }) => isPast)?.from ?? null;
      const moving = planned.filter(({ isPast }) => !isPast);
      const targets = sql`(
        select value->>'id' as id, (value->>'startsAt')::timestamptz as starts_at, (value->>'endsAt')::timestamptz as ends_at,
               (value->>'isOutside')::boolean as is_outside
        from jsonb_array_elements(${JSON.stringify(moving)}::jsonb)
      ) as target`;
      await tx.execute(sql`
        update zaltyko.class_template_weekdays
        set iso_weekday = ${next.isoWeekday}, starts_at_local = ${next.startsAtLocal}::time, ends_at_local = ${next.endsAtLocal}::time
        where organization_id = ${org} and id = ${current.id}::uuid
      `);
      // The place is unique by its instant: an empty one that is in the way moves less than a minute.
      await tx.execute(sql`
        update zaltyko.sessions as gone
        set starts_at = gone.starts_at + (1 + floor(random() * 59000000)) * interval '1 microsecond', updated_at = clock_timestamp()
        from ${targets}
        where gone.organization_id = ${org} and gone.class_template_id = ${template} and gone.starts_at = target.starts_at
          and gone.id::text <> target.id and gone.status = 'cancelled' and gone.cancellation_reason = ${SLOT_CHANGED}
      `);
      // That day already has its own class, or was cancelled, at the new hour; or the class does not run then.
      const dropped = await tx.execute(sql`
        update zaltyko.sessions as session
        set status = 'cancelled', cancellation_reason = ${SLOT_CHANGED}, updated_at = clock_timestamp()
        from ${targets}
        where session.organization_id = ${org} and session.id::text = target.id
          and (target.is_outside or exists (
            select 1 from zaltyko.sessions as other
            where other.organization_id = ${org} and other.class_template_id = ${template}
              and other.starts_at = target.starts_at and other.id <> session.id
          ))
        returning session.id::text
      `);
      const lost = new Set((dropped.rows as Array<{ id: string }>).map(({ id }) => id));
      const moved = await tx.execute(sql`
        update zaltyko.sessions as session
        set starts_at = target.starts_at, ends_at = target.ends_at, updated_at = clock_timestamp()
        from ${targets}
        where session.organization_id = ${org} and session.id::text = target.id and ${isToCome}
        returning session.id
      `);
      result.sessions = moved.rows.length;
      const stay = moving.filter(({ id }) => !lost.has(id));
      await settleDaysOff(tx, { organizationId, sessionIds: stay.map(({ id }) => id) });
      const given = new Set(
        (
          await tx.execute(sql`select id::text from zaltyko.sessions
            where organization_id = ${org} and class_template_id = ${template} and status = 'scheduled' and starts_at > clock_timestamp()`)
        ).rows.map(({ id }) => String(id))
      );
      result.firstOn = stay.find(({ id }) => given.has(id))?.to ?? null;
    } else {
      await tx.execute(
        sql`delete from zaltyko.class_template_weekdays where organization_id = ${org} and id = ${current.id}::uuid`
      );
      const removed = await tx.execute(sql`
        update zaltyko.sessions as session
        set status = 'cancelled', cancellation_reason = ${SLOT_CHANGED}, updated_at = clock_timestamp()
        from (${ahead}) as ahead
        where session.organization_id = ${org} and session.id = ahead.id
        returning session.id
      `);
      result.sessions = removed.rows.length;
    }

    await appendOutboxEvent(tx, {
      organizationId,
      locationId,
      eventName: SLOT_EVENT,
      aggregateType: "class_template",
      aggregateId: classTemplateId,
      idempotencyKey,
      payload: { classTemplateId, requestHash, ...result },
    });
    await appendAuditEntry(tx, {
      organizationId,
      locationId,
      actorUserId: actor.userId,
      action: SLOT_EVENT,
      targetType: "class_template",
      targetId: classTemplateId,
      idempotencyKey,
      before: {
        isoWeekday: current.isoWeekday,
        startsAtLocal: current.startsAtLocal,
        endsAtLocal: current.endsAtLocal,
      },
      after: { slot: next, ...result },
    });
    return result;
  });
}
