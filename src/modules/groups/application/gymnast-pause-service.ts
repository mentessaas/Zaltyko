/**
 * A gymnast stops coming for some weeks and then comes back: an injury, exams, a trip.
 *
 * - Her active groups and classes are paused together, and go on together. She keeps her place in them, and her fee.
 * - Paused she is in no list and has no fee: a month that is already prepared stays as it is.
 * - Back, the month is whole: the club has no fees by days. The preview says it before.
 * - Only what this person manages: a manager of one site pauses what she has there.
 * - What has ended meanwhile does not come back: it leaves her record, and she goes on in the rest.
 * - What has not started, and a class she is only trying, cannot be paused: the preview says so.
 * - Why she stops is not written down: it may be her health.
 */
import { createHash, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import type { TransactionClient } from "@/lib/db-transactions";
import { foreseeInvoices, monthsAround } from "@/modules/billing/application/monthly-invoice-service";
import { transitionEnrollmentInTransaction } from "@/modules/enrollments/application/enrollment-service";
import { sqlUuidArray } from "@/modules/owner-dashboard/application/sql-uuid-array";
import { assertOrganizationOperationalWritable } from "@/modules/saas-billing/application/organization-usage";
import { operationalActorSchema } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";
import { appendAuditEntry, appendOutboxEvent, assertIdempotencyPayload, findOutboxEvent, lockCommand } from "@/modules/shared/infrastructure/transactional-records";

import { gymnastPauseSchema, type GymnastPausePreview, type GymnastPauseResult } from "../domain/gymnast-pause";
import { transitionGroupMembership } from "./group-membership-service";

const EVENT = "athlete.pause_changed";
const REASON = "temporary_pause";

const scopeSchema = gymnastPauseSchema.extend({ athleteId: z.guid(), actor: operationalActorSchema });
const commandSchema = scopeSchema.extend({ idempotencyKey: z.string().trim().min(8).max(150) });
type Scope = z.infer<typeof scopeSchema>;

interface Item {
  id: string;
  name: string;
  locationId: string;
  /** Today at its site. */
  today: string;
  /** The group or the class is no longer there. */
  over: boolean;
}
interface Plan {
  groups: Array<Item & { groupId: string }>;
  classes: Array<Item & { version: number }>;
  stays: Array<{ name: string; startsOn: string | null }>;
  seesMoney: boolean;
}

/** The sites this person manages; null for every one. */
async function managedSites(tx: TransactionClient, { organizationId, actor }: Scope): Promise<{ sites: string[] | null; seesMoney: boolean }> {
  const { rows } = await tx.execute(sql`
    select member.role::text as role, member.location_scope_mode::text as mode,
      coalesce((select jsonb_agg(site.location_id) from zaltyko.member_location_scopes as site
        where site.organization_id = member.organization_id and site.member_id = member.id), '[]'::jsonb) as sites
    from zaltyko.organization_members as member
    where member.organization_id = ${organizationId}::uuid and member.id = ${actor.memberId}::uuid and member.user_id = ${actor.userId}::uuid and member.status = 'active'
  `);
  const member = rows[0] as { role: string; mode: string; sites: string[] } | undefined;
  if (!member || !["owner", "admin", "manager"].includes(member.role)) throw new OperationalError("FORBIDDEN", "Esto lo hace la dirección o la coordinación del club.", 403);
  return { sites: member.mode === "all" ? null : member.sites, seesMoney: member.role !== "manager" };
}

async function plan(tx: TransactionClient, input: Scope): Promise<Plan> {
  const { organizationId, athleteId, to } = input;
  const { sites, seesMoney } = await managedSites(tx, input);
  const org = sql`${organizationId}::uuid`;
  const athlete = sql`${athleteId}::uuid`;
  const here = sites ? sql`and site.id = any(${sqlUuidArray(sites)})` : sql``;
  const from = to === "pause" ? "active" : "paused";
  const back = to === "back";
  const today = sql`(current_timestamp at time zone site.timezone)::date`;
  const groups = await tx.execute(sql`
    select member.id::text as id, academy_group.id::text as "groupId", academy_group.name, site.id::text as "locationId", ${today}::text as today,
      ${back} and academy_group.status <> 'active' as over
    from zaltyko.group_memberships as member
    join zaltyko.athletes as athlete on athlete.organization_id = member.organization_id and athlete.id = member.athlete_id and athlete.is_active
    join zaltyko.groups as academy_group on academy_group.organization_id = member.organization_id and academy_group.id = member.group_id
    join zaltyko.locations as site on site.organization_id = academy_group.organization_id and site.id = academy_group.location_id
    where member.organization_id = ${org} and member.athlete_id = ${athlete} and member.status = ${from} and member.starts_on <= ${today} ${here}
    order by lower(academy_group.name), member.id
  `);
  const classes = await tx.execute(sql`
    select enrollment.id::text as id, class.name, enrollment.version, site.id::text as "locationId", ${today}::text as today,
      ${back} and (class.status <> 'active' or class.effective_to < ${today} or enrollment.ends_on <= ${today}) is true as over
    from zaltyko.enrollments as enrollment
    join zaltyko.athletes as athlete on athlete.organization_id = enrollment.organization_id and athlete.id = enrollment.athlete_id and athlete.is_active
    join zaltyko.class_templates as class on class.organization_id = enrollment.organization_id and class.id = enrollment.class_template_id
    join zaltyko.locations as site on site.organization_id = enrollment.organization_id and site.id = enrollment.location_id
    where enrollment.organization_id = ${org} and enrollment.athlete_id = ${athlete} and enrollment.status = ${from} and enrollment.starts_on <= ${today}
      and (${back} or enrollment.ends_on is null or enrollment.ends_on > ${today}) ${here}
    order by lower(class.name), enrollment.id
  `);
  const stays = back
    ? { rows: [] }
    : await tx.execute(sql`
        select class.name, case when enrollment.starts_on > ${today} then enrollment.starts_on::text end as "startsOn"
        from zaltyko.enrollments as enrollment
        join zaltyko.class_templates as class on class.organization_id = enrollment.organization_id and class.id = enrollment.class_template_id
        join zaltyko.locations as site on site.organization_id = enrollment.organization_id and site.id = enrollment.location_id
        where enrollment.organization_id = ${org} and enrollment.athlete_id = ${athlete} ${here}
          and (enrollment.ends_on is null or enrollment.ends_on > ${today})
          and (enrollment.status = 'trial' or (enrollment.status in ('pending', 'active') and enrollment.starts_on > ${today}))
        order by enrollment.starts_on, lower(class.name), enrollment.id
      `);
  const found: Plan = {
    groups: groups.rows as unknown as Plan["groups"],
    classes: classes.rows as unknown as Plan["classes"],
    stays: stays.rows as unknown as Plan["stays"],
    seesMoney,
  };
  if (!found.groups.length && !found.classes.length) {
    throw new OperationalError("NOT_FOUND", back ? "No está en pausa." : "No está en ningún grupo ni clase que haya empezado.", 404);
  }
  return found;
}

const namesOf = (items: Item[], over: boolean) => items.filter((item) => item.over === over).map(({ name }) => name);
const keyFor = (key: string, id: string) => `gymnast-pause:${createHash("sha256").update(`${key}:${id}`).digest("hex")}`;

export async function previewGymnastPause(command: z.input<typeof scopeSchema>): Promise<GymnastPausePreview> {
  const input = scopeSchema.parse(command);
  return db.transaction(async (tx) => {
    const found = await plan(tx, input);
    const preview = { athleteId: input.athleteId, to: input.to, groups: namesOf(found.groups, false), classes: namesOf(found.classes, false), stays: found.stays, over: namesOf([...found.groups, ...found.classes], true) };
    if (!found.seesMoney) return preview;
    const sites = new Map(found.classes.map(({ locationId, today }) => [locationId, today]));
    const invoices: NonNullable<GymnastPausePreview["invoices"]> = [];
    for (const [locationId, today] of sites) {
      const months = await foreseeInvoices(
        tx,
        { organizationId: input.organizationId, locationId, actor: input.actor, months: monthsAround(today), athleteIds: [input.athleteId] },
        (savepoint) => run({ ...input, idempotencyKey: randomUUID() }, savepoint)
      );
      invoices.push({ locationId, months: months.get(input.athleteId) ?? [] });
    }
    return { ...preview, invoices };
  });
}

export async function changeGymnastPause(command: z.input<typeof commandSchema>): Promise<GymnastPauseResult> {
  const input = commandSchema.parse(command);
  return db.transaction((tx) => run(input, tx));
}

async function run(input: z.infer<typeof commandSchema>, tx: TransactionClient): Promise<GymnastPauseResult> {
  const { organizationId, athleteId, to, actor, idempotencyKey } = input;
  await lockCommand(tx, organizationId, idempotencyKey);
  const prior = await findOutboxEvent(tx, { organizationId, eventName: EVENT, idempotencyKey });
  if (prior) {
    await managedSites(tx, input);
    assertIdempotencyPayload(prior.payload, { athleteId, to });
    return { athleteId, to, replayed: true };
  }
  const found = await plan(tx, input);
  await assertOrganizationOperationalWritable(tx, organizationId);
  for (const { id, groupId, today, over } of found.groups) {
    await transitionGroupMembership(
      {
        organizationId,
        membershipId: id,
        groupId,
        expectedStatus: to === "pause" ? "active" : "paused",
        toStatus: over ? "ended" : to === "pause" ? "paused" : "active",
        effectiveOn: today,
        reasonCode: REASON,
        idempotencyKey: keyFor(idempotencyKey, id),
        actor,
      },
      tx
    );
  }
  for (const { id, version, today, over } of found.classes) {
    await transitionEnrollmentInTransaction(tx, {
      organizationId,
      enrollmentId: id,
      expectedVersion: version,
      toStatus: over ? "completed" : to === "pause" ? "paused" : "active",
      effectiveOn: today,
      reasonCode: REASON,
      idempotencyKey: keyFor(idempotencyKey, id),
      actor,
    });
  }
  const done = { athleteId, to, memberships: found.groups.map(({ id }) => id), enrollments: found.classes.map(({ id }) => id) };
  await appendOutboxEvent(tx, { organizationId, locationId: null, eventName: EVENT, aggregateType: "athlete", aggregateId: athleteId, idempotencyKey, payload: done });
  await appendAuditEntry(tx, { organizationId, locationId: null, actorUserId: actor.userId, action: EVENT, targetType: "athlete", targetId: athleteId, idempotencyKey: `${idempotencyKey}:pause`, after: done });
  return { athleteId, to, replayed: false };
}
