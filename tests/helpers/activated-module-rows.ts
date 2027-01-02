import {
  OPTIONAL_INCLUDED_EXPORT_MODULES,
  type CanonicalExportTableSpec,
  type OptionalIncludedExportModule,
} from "@/modules/data-rights/application/catalog";

/**
 * Filas sintéticas de las funciones activadas el 12-11-2026, con las columnas
 * en el orden exacto de la proyección exportada (como las devuelve el SELECT).
 */
const TIMESTAMP = "2026-11-12 10:00:00.123456+00";
const id = (n: number) => `a0000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export const ACTIVATED_IDS = {
  athlete: id(1),
  location: id(2),
  member: id(3),
  objective: id(4),
  session: id(5),
  classTemplate: id(6),
  staffProfile: id(7),
  plan: id(8),
  link: id(9),
  guardian: id(10),
  notice: id(11),
  catalogElement: id(12),
} as const;

const VALUES: Record<string, Record<string, unknown>> = {
  athlete_objectives: {
    id: ACTIVATED_IDS.objective, title: "Synthetic objective", discipline: "gaf", apparatus: "beam",
    target_date: "2026-12-01", status: "in_progress", revision: 1,
  },
  athlete_objective_status_history: { id: id(20), objective_id: ACTIVATED_IDS.objective, revision: 1, from_status: null, to_status: "in_progress" },
  athlete_observations: {
    id: id(21), body: "Synthetic observation", visibility: "team", observed_on: "2026-11-12",
    session_id: null, objective_id: ACTIVATED_IDS.objective, revision: 1,
  },
  class_template_staff: { id: id(22), staff_profile_id: ACTIVATED_IDS.staffProfile, assigned_by_member_id: null },
  session_staff_overrides: { id: id(23), reason: "absence" },
  session_plans: { id: ACTIVATED_IDS.plan, focus: "Synthetic focus", note: null, from_template_revision: null, revision: 1 },
  session_plan_blocks: {
    id: id(24), plan_id: ACTIVATED_IDS.plan, position: 1, kind: "warmup", discipline: "gaf", apparatus: "floor",
    content: "Synthetic block", duration_minutes: 10, done_at: null, done_by_member_id: null,
  },
  session_plan_objectives: { plan_id: ACTIVATED_IDS.plan, objective_id: ACTIVATED_IDS.objective },
  class_plan_templates: {
    id: id(25), focus: null, note: "Synthetic template note", revision: 2,
    // Orden de claves de jsonb (longitud y bytes), como lo devuelve PostgreSQL.
    blocks: [
      { kind: "warmup", content: "Synthetic warm-up", apparatus: null, discipline: null, durationMinutes: 15 },
      { kind: "technique", content: "Synthetic beam", apparatus: "beam", discipline: "gaf", durationMinutes: null },
    ],
  },
  // Niveles y progresión (candidato 20261114121000, aún sin aplicar en ningún entorno).
  skill_templates: {
    id: id(30), discipline: "artistic_female", name: "Synthetic template", description: null,
    source: "blank", starter_key: null, revision: 1,
  },
  skill_levels: { id: id(31), template_id: id(30), position: 1, name: "Synthetic level", description: null },
  skill_elements: {
    id: id(32), template_id: id(30), level_id: id(31), position: 1, apparatus: "beam",
    name: "Synthetic element", description: null, is_required: true,
  },
  athlete_skill_progress: {
    id: id(33), template_id: id(30), element_id: id(32), status: "achieved", achieved_on: "2026-11-12", revision: 1,
  },
  athlete_level_passes: { id: id(34), template_id: id(30), level_id: id(31), passed_on: "2026-11-12" },
  admission_links: { id: ACTIVATED_IDS.link, enabled: true, revoked_at: null },
  payment_reminder_settings: {
    subject_template: null, body_template: "Synthetic reminder body", payment_instructions: "Synthetic payment instructions",
    reply_to_email: "club@example.invalid", min_interval_days: 7, is_auto_enabled: false, auto_after_days: 3, version: 1,
    updated_by_member_id: null,
  },
  payment_reminders: {
    id: id(27), charge_id: id(28), guardian_id: id(29), email_group_id: id(30), origin: "manual", status: "sent",
    outstanding_cents: "4500", currency: "EUR", requested_by_member_id: null,
  },
  admission_requests: {
    id: id(26), link_id: ACTIVATED_IDS.link, status: "new", contact_name: "Synthetic family",
    contact_email: "family@example.invalid", contact_phone: null, athlete_given_name: "Synthetic",
    athlete_birth_year: 2016, message: null, privacy_consent_version: "2026-11-10",
    converted_athlete_id: null, waitlist_entry_id: null, handled_by_member_id: null,
    handled_at: null, anonymized_at: null, revision: 1,
  },
  guardian_access_invitations: {
    id: id(40), guardian_id: ACTIVATED_IDS.guardian, normalized_email: "family@example.invalid", status: "accepted",
    grant_view_athletes: true, revision: 2, last_sent_at: null, revoked_by_member_id: null, revoked_at: null,
  },
  family_notices: {
    id: ACTIVATED_IDS.notice, kind: "session_cancelled", class_template_id: ACTIVATED_IDS.classTemplate, group_id: null,
    title: "Sesión cancelada: Base", body: "Se cancela la sesión.",
  },
  family_notice_recipients: { id: id(41), notice_id: ACTIVATED_IDS.notice, guardian_id: ACTIVATED_IDS.guardian, email_status: "sent", email_attempts: 1, read_at: null },
  guardian_notification_preferences: { guardian_id: ACTIVATED_IDS.guardian, email_session_changes: true, email_manual_notices: false },
  family_notice_questions: { notice_id: ACTIVATED_IDS.notice, reminded_at: null },
  family_notice_athletes: { notice_id: ACTIVATED_IDS.notice, answer: "yes", answered_by_guardian_id: ACTIVATED_IDS.guardian },
  assistant_settings: { accepted_version: "2026-12-24:anthropic", suspended_at: null, month: "2026-12-01", uses: 3, cost_micros: "9900" },
  group_seasons: {
    group_id: id(42), rules: 2, revision: 2,
    answers: {
      who: "iniciacion", from: "2026-09-14", to: "2027-06-18", main: null, off: [{ from: "2026-12-23", to: "2027-01-07", name: "Navidad" }],
      days: [2, 4], minutes: 60, girls: 12, youngest: 7, known: ["rod-balancin"], wish: ["rue-lateral"], out: {}, more: {}, since: null,
    },
  },
  extra_charges: { invoice_line_id: id(43), kind: "licence", name: "Licencia 2027", federation_cents: 5000 },
  federation_licences: {
    id: id(44), year: 2027, holder: "athlete", staff_profile_id: null, kind: "Autonómica", charge_name: "Licencia 2027", family_cents: 6500, federation_cents: 6000,
    state: "missing", lacks: ["photo"], told_on: "2027-01-10", requested_on: null, held_on: null,
  },
  camps: {
    id: id(46), client_request_id: id(47), sport: "gr", name: "Campus", place: null, starts_on: "2027-03-22", ends_on: "2027-03-26", opens_at_local: "09:00:00", closes_at_local: "14:00:00", decide_on: "2027-03-12",
    price_cents: 7500, cost_cents: null, currency: "EUR", places: 20, minimum: 10, age_from: 5, age_to: 14, bring: null, outsiders: true, shows_plan: true, day: [{ at: "09:00", what: "Ballet" }], week: ["Pelota"],
    status: "open", names_erased_at: null, version: 1,
  },
  camp_signups: {
    id: id(48), camp_id: id(46), submission_id: id(49), state: "in", given_name: "Synthetic", birth_year: 2017, contact_name: "Synthetic Family", contact_email: "camp@example.invalid", contact_phone: null, ours: false,
    privacy_consent_version: "2026-12-31", paid_on: null, version: 1,
  },
  trial_bookings: {
    id: id(45), request_id: id(26), group_id: null, session_id: null, sport: null, experience: "none", state: "talk", offered_until: null, reminded_at: null, version: 1,
  },
  // Biblioteca de elementos (candidato 20261119120500, sin aplicar): nota de la academia.
  academy_element_notes: {
    id: id(50), catalog_element_id: ACTIVATED_IDS.catalogElement, note: "Synthetic coaching note", revision: 1,
    updated_by_member_id: null,
  },
};

function defaultValue(column: string, organizationId: string): unknown {
  if (column === "organization_id") return organizationId;
  if (column === "athlete_id") return ACTIVATED_IDS.athlete;
  if (column === "location_id") return ACTIVATED_IDS.location;
  if (column === "session_id") return ACTIVATED_IDS.session;
  if (column === "class_template_id") return ACTIVATED_IDS.classTemplate;
  if (column.endsWith("member_id")) return ACTIVATED_IDS.member;
  if (column.endsWith("_at")) return TIMESTAMP;
  throw new Error(`No synthetic value for ${column}`);
}

export function activatedRow(table: CanonicalExportTableSpec, organizationId: string): Record<string, unknown> {
  const values = VALUES[table.name] ?? {};
  return Object.fromEntries(table.exportColumns.map((column) => [
    column,
    Object.prototype.hasOwnProperty.call(values, column) ? values[column] : defaultValue(column, organizationId),
  ]));
}

export function activatedRowsByTable(
  organizationId: string,
  modules: readonly OptionalIncludedExportModule[] = OPTIONAL_INCLUDED_EXPORT_MODULES
): Record<string, Array<Record<string, unknown>>> {
  return Object.fromEntries(modules.flatMap((module) => module.tables.map((table) => [table.name, [activatedRow(table, organizationId)]])));
}

/** information_schema rows for installed modules (all SQL columns, omitted ones included). */
export function activatedCatalogRows(
  modules: readonly OptionalIncludedExportModule[] = OPTIONAL_INCLUDED_EXPORT_MODULES
) {
  return modules.flatMap((module) => module.tables.flatMap((table) => table.expectedColumns.map((column_name) => ({
    table_name: table.name,
    column_name,
    data_type: ["target_date", "observed_on", "achieved_on", "passed_on"].includes(column_name) ? "date" : "text",
  }))));
}
