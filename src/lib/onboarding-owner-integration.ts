/**
 * The welcome emails of a club owner: when the club is created, two days later
 * and seven days later. What is still to do is read from what the club has.
 */
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { buildHttpsUrlInAllowlist } from "@/lib/email/allowlist";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import {
  OnboardingOwnerTemplate,
  getOnboardingOwnerSubject,
  onboardingOwnerText,
  type OnboardingOwnerStep,
} from "@/lib/email/templates/onboarding-owner";
import { isTest } from "@/lib/env";
import { logger } from "@/lib/logger";
import { buildSignedEmailLinkUrl } from "@/lib/onboarding/email-link-token";

export type NextPendingKey = "gymnasts" | "group" | "timetable" | "list" | "team";

export const ONBOARDING_OWNER_THRESHOLDS = {
  d2: { target: 48 * 60 * 60 * 1000, tolerance: 2 * 60 * 60 * 1000 },
  d7: { target: 7 * 24 * 60 * 60 * 1000, tolerance: 6 * 60 * 60 * 1000 },
} as const;

interface OwnerContext {
  clubName: string;
  email: string;
  name: string | null;
  hasGymnasts: boolean;
  hasGroups: boolean;
  hasTimetable: boolean;
  hasList: boolean;
  hasTeam: boolean;
}

/** Null when the club is closed or has no active owner with an address. */
export async function readOwnerContext(organizationId: string): Promise<OwnerContext | null> {
  const result = await db.execute(sql`
    select club.name as "clubName", u.email,
      coalesce(to_jsonb(u) -> 'raw_user_meta_data' ->> 'full_name', to_jsonb(u) -> 'raw_user_meta_data' ->> 'name') as name,
      exists (select 1 from zaltyko.athletes where organization_id = club.id) as "hasGymnasts",
      exists (select 1 from zaltyko.groups where organization_id = club.id and status = 'active') as "hasGroups",
      exists (select 1 from zaltyko.class_templates where organization_id = club.id and status = 'active') as "hasTimetable",
      exists (select 1 from zaltyko.attendance_records where organization_id = club.id and recorded_by_member_id is not null) as "hasList",
      (select count(*) from zaltyko.organization_members where organization_id = club.id and status = 'active') > 1 as "hasTeam"
    from zaltyko.organizations as club
    join zaltyko.organization_members as owner
      on owner.organization_id = club.id and owner.role = 'owner' and owner.status = 'active'
    join auth.users as u on u.id = owner.user_id
    where club.id = ${organizationId}::uuid and club.status in ('trial', 'active') and u.email is not null
    order by owner.created_at
    limit 1
  `);
  return (result.rows[0] as unknown as OwnerContext | undefined) ?? null;
}

/** One thing at a time, in the order a club is set up. Null when the basics are there. */
export function nextPending(club: OwnerContext, organizationId: string): { key: NextPendingKey; path: string } | null {
  const setup = (step: string) => `/owner/setup?${new URLSearchParams({ organizationId, paso: step })}`;
  if (!club.hasGymnasts) return { key: "gymnasts", path: setup("lista") };
  if (!club.hasGroups) return { key: "group", path: setup("lista") };
  if (!club.hasTimetable) return { key: "timetable", path: setup("horario") };
  if (!club.hasList) return { key: "list", path: "/owner" };
  if (!club.hasTeam) return { key: "team", path: "/owner/club" };
  return null;
}

export interface SendOnboardingOwnerStepResult {
  outcome: "sent" | "skipped" | "disabled" | "test_mode";
  reason?: string;
  nextStepKey?: NextPendingKey | "done";
}

export async function sendOnboardingOwnerStep({
  organizationId,
  step,
  force = false,
  now = new Date(),
}: {
  organizationId: string;
  step: OnboardingOwnerStep;
  force?: boolean;
  now?: Date;
}): Promise<SendOnboardingOwnerStepResult> {
  if (!force && process.env.ONBOARDING_OWNER_SEQUENCE_ENABLED !== "true")
    return { outcome: "disabled", reason: "SEQUENCE_DISABLED_BY_ENV" };
  if (!force && isTest()) return { outcome: "test_mode", reason: "TEST_ENV" };
  try {
    const club = await readOwnerContext(organizationId);
    if (!club) return { outcome: "skipped", reason: "NO_OPEN_CLUB_OR_OWNER" };
    const left = await db.execute(sql`
      select 1 from email_logs
      where lower(to_email) = ${club.email.trim().toLowerCase()} and template = 'onboarding_unsubscribe' and status = 'sent'
      limit 1
    `);
    if (left.rows.length) return { outcome: "skipped", reason: "LEFT_THIS_SEQUENCE" };
    const next = nextPending(club, organizationId);
    // A reminder to a club that has nothing left to do only gets in the way.
    // Who coaches alone has nobody to invite: the team is never a reason to remind.
    if (step !== "d0" && (!next || next.key === "team")) return { outcome: "skipped", reason: "ALREADY_SET_UP" };
    const has: Record<NextPendingKey, boolean> = {
      gymnasts: club.hasGymnasts, group: club.hasGroups, timetable: club.hasTimetable, list: club.hasList, team: club.hasTeam,
    };
    const link = (purpose: "preferences" | "unsubscribe_onboarding", path: string) => {
      const signed = new URL(
        buildSignedEmailLinkUrl({
          email: club.email,
          purpose,
          appUrl: "https://zaltyko.com",
          path,
          nowMs: now.getTime(),
        }).url
      );
      return buildHttpsUrlInAllowlist(signed.pathname + signed.search) ?? signed.toString();
    };
    const mail = {
      step,
      ownerFirstName: club.name?.trim().split(/\s+/)[0] ?? "",
      academyName: club.clubName,
      nextStepKey: next?.key,
      done: (Object.keys(has) as NextPendingKey[]).filter((key) => has[key]),
      nextStepUrl: next ? buildHttpsUrlInAllowlist(next.path) : null,
      preferencesUrl: link("preferences", "/preferences"),
      unsubscribeUrl: link("unsubscribe_onboarding", "/unsubscribe"),
    };
    const sent = await sendEmailWithLogging({
      to: club.email,
      subject: getOnboardingOwnerSubject(step, null, next?.key),
      html: OnboardingOwnerTemplate(mail),
      text: onboardingOwnerText(mail),
      template: "onboarding-owner",
      dedupeKey: `onboarding-owner:${organizationId}:${step}`,
      metadata: { step, organizationId, stepKey: next?.key ?? "done" },
    });
    return sent
      ? { outcome: "sent", nextStepKey: next?.key ?? "done" }
      : { outcome: "skipped", reason: "DUPLICATE_OR_GATE_REJECTED" };
  } catch (error) {
    logger.error(`onboarding-owner ${step} failed closed`, error, { organizationId });
    return { outcome: "skipped", reason: "DELIVERY_FAILED" };
  }
}

export function enqueueOnboardingOwnerD0(args: { organizationId: string; force?: boolean }) {
  return sendOnboardingOwnerStep({ ...args, step: "d0" });
}

export async function processOnboardingOwnerStep(step: "d2" | "d7") {
  if (process.env.ONBOARDING_OWNER_SEQUENCE_ENABLED !== "true")
    return { scanned: 0, sent: 0, skipped: 0, disabled: true };
  const now = new Date();
  const { target, tolerance } = ONBOARDING_OWNER_THRESHOLDS[step];
  const at = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const { rows } = await db.execute(sql`
    select id from zaltyko.organizations
    where status in ('trial', 'active')
      and created_at between ${at(target + tolerance)}::timestamptz and ${at(target - tolerance)}::timestamptz
    limit 500
  `);
  let sent = 0;
  let skipped = 0;
  for (const row of rows) {
    const result = await sendOnboardingOwnerStep({ organizationId: String(row.id), step, now });
    if (result.outcome === "sent") sent += 1;
    if (result.outcome === "skipped") skipped += 1;
  }
  return { scanned: rows.length, sent, skipped, disabled: false };
}

export const processOnboardingOwnerD2 = () => processOnboardingOwnerStep("d2");
export const processOnboardingOwnerD7 = () => processOnboardingOwnerStep("d7");
