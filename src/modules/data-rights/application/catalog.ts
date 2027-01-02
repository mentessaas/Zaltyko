import { CONTENT_NOTICE_SENDER_RETENTION_DAYS } from "@/modules/element-library/domain/element-library";

export interface CanonicalExportTableSpec {
  name: string;
  organizationColumn: "id" | "organization_id";
  expectedColumns: readonly string[];
  exportColumns: readonly string[];
  orderBy: readonly string[];
  /**
   * Reviewed SQL expressions that replace a plain column read. Used only for
   * structured JSON whose nested fields have an explicit classification: the
   * expression projects exactly those fields, so an unclassified nested key
   * never reaches the package.
   */
  projections?: Readonly<Record<string, string>>;
  /**
   * Columnas que una candidata posterior añade a esta tabla incluida. La tabla
   * vale con `expectedColumns` o con `expectedColumns` más todas estas, que se
   * exportan con valores al final de cada fila y en este orden
   * (`withLaterCandidateColumns`); con una parte, la exportación falla cerrada.
   */
  laterCandidateColumns?: readonly string[];
  /** Later candidate columns that stay out of the export with a classified reason. */
  laterCandidateOmittedColumns?: readonly string[];
  /**
   * Nullable columns that other candidates add to the same table, one list per
   * candidate. Each list is all or none on its own, because each candidate is
   * applied, or not, without the others (`canonicalTableShapes`).
   */
  separateCandidateColumns?: readonly (readonly string[])[];
}

export interface CanonicalExportOmission {
  table: string;
  column: string;
  reason: string;
}

export interface CanonicalExportExcludedTable {
  table: string;
  category: string;
  reason: string;
}

/** Optional reviewed module: absent or fully installed, never partially known.
 * Current staff choices are private to that member (GET product-discovery),
 * not part of the Owner's operational return. Withdrawal deletes the choice.
 */
export const OPTIONAL_DISCOVERY_EXPORT_TABLES = [
  { table: "product_discovery_interests", category: "private_member_preferences", reason: "Current voluntary staff interest is read and withdrawn by that member; it is not academy operating data.", columns: ["id", "organization_id", "member_id", "location_id", "scope_key", "feature_id", "intent", "pilot", "updated_at"] },
  { table: "product_discovery_signals", category: "academy_product_discovery", reason: "Deduplicated product-discovery stages contain no actor or operational data; counts are reported separately.", columns: ["organization_id", "feature_id", "catalog_version", "signal", "first_seen_at"] },
] as const;

/** Access credentials and internal command receipts are not operating records.
 * Their scoped counts remain explicit in this partial return; values (including
 * invited emails, credential hashes and shared Auth IDs) never enter the bundle.
 */
export const OPTIONAL_TEAM_ACCESS_EXPORT_TABLES = [
  {
    table: "organization_member_invitations",
    category: "team_access_credentials",
    reason: "Invitation identities, credential hashes and acceptance evidence require a separate protected access-data return; only this academy's count is included.",
    columns: ["id", "organization_id", "normalized_email", "role", "status", "invited_by_member_id", "token_sha256", "expires_at", "revision", "staff_profile_id", "invitee_given_name", "invitee_family_name", "accepted_by_user_id", "accepted_member_id", "accepted_at", "revoked_by_member_id", "revoked_at", "created_at", "updated_at"],
  },
  {
    table: "organization_member_invitation_scopes",
    category: "pending_team_access_scopes",
    reason: "Pending invitation scopes are access-control evidence, not effective operating assignments; only this academy's count is included.",
    columns: ["id", "organization_id", "invitation_id", "location_id", "created_at"],
  },
  {
    table: "organization_team_command_receipts",
    category: "internal_team_access_commands",
    reason: "Team-access idempotency receipts contain shared Auth identifiers and internal hashes; only this academy's count is included.",
    columns: ["id", "organization_id", "actor_user_id", "idempotency_key", "operation", "request_hash", "invitation_id", "invitation_status", "invitation_revision", "invitation_expires_at", "member_id", "created_at"],
  },
] as const;

/** Family payment-method setup attempts (cobro automático, Fase 2;
 * docs/deployment/candidates/20261116180000_family_payment_methods_candidate.sql,
 * not applied in any environment). Like family_payment_authorizations, values
 * stay out of the bundle; only this academy's count is included.
 */
export const OPTIONAL_FAMILY_PAYMENT_SETUP_EXPORT_TABLES = [
  {
    table: "family_payment_setup_attempts",
    category: "payment_authorizations",
    reason: "Payment provider references and truncated consent evidence are excluded; only this academy's count is included.",
    columns: ["id", "organization_id", "family_id", "family_payer_id", "guardian_id", "payment_provider_account_id", "payment_method_kind", "provider_customer_reference", "provider_setup_reference", "consent_version", "consent_text_sha256", "consented_at", "client_ip_prefix", "user_agent_excerpt", "status", "authorization_id", "created_at", "updated_at"],
  },
] as const;

/** Automatic collection of family fees (cobro automático, Fase 3;
 * docs/deployment/candidates/20261117120000_family_collection_candidate.sql,
 * not applied in any environment). The candidate installs the three tables in
 * one transaction, so they form one all-or-nothing group: a partial install
 * fails closed. Values stay out of the bundle (provider references, provider
 * codes and the collection-day setting); only this academy's counts are
 * included, like payment_attempts and organization_payment_provider_accounts.
 *
 * La candidata de la Fase 4
 * (docs/deployment/candidates/20261118120000_family_collection_events_candidate.sql,
 * sin aplicar) añade action_deadline_at a family_collection_attempts:
 * `laterCandidateColumns`. La tabla se acepta con las columnas de la Fase 3 o
 * con ellas más todas las añadidas, nunca con una parte: así una base con solo
 * la Fase 3 sigue exportando, y con la Fase 4 también.
 */
export const OPTIONAL_FAMILY_COLLECTION_EXPORT_TABLES = [
  {
    table: "family_collection_attempts",
    category: "payment_provider_attempts",
    reason: "Automatic collection attempts carry payment provider references and provider result codes; only this academy's count is included.",
    columns: ["id", "organization_id", "location_id", "invoice_id", "family_id", "family_payer_id", "authorization_id", "payment_provider_account_id", "attempt_number", "payment_method_kind", "amount_cents", "currency", "status", "provider_payment_intent_reference", "failure_code", "decline_code", "next_retry_at", "resume_count", "payment_id", "allocation_status", "claimed_at", "completed_at", "created_at", "updated_at"],
    laterCandidateColumns: ["action_deadline_at"],
  },
  {
    table: "family_collection_attempt_charges",
    category: "payment_provider_attempts",
    reason: "The split of each automatic collection attempt between charges is provider attempt evidence; only this academy's count is included.",
    columns: ["attempt_id", "organization_id", "charge_id", "amount_cents"],
  },
  {
    table: "organization_collection_settings",
    category: "payment_provider_configuration",
    reason: "The automatic collection day configures provider collection; only this academy's count is included.",
    columns: ["organization_id", "collection_day_of_month", "version", "updated_by_member_id", "updated_at"],
  },
] as const;

/** Disputas de los cobros automáticos (cobro automático, Fase 4;
 * docs/deployment/candidates/20261118120000_family_collection_events_candidate.sql,
 * sin aplicar en ningún entorno). Es un grupo propio y no parte del de la
 * Fase 3: se instala con otra candidata, y una base con solo la Fase 3 no
 * debe quedar «a medias». Solo el recuento de la academia: las referencias de
 * Stripe, los códigos del motivo y los plazos no salen del servidor.
 */
export const OPTIONAL_FAMILY_COLLECTION_EVENTS_EXPORT_TABLES = [
  {
    table: "family_collection_disputes",
    category: "payment_provider_attempts",
    reason: "Disputes of automatic collection attempts carry payment provider references, provider reason codes and deadlines; only this academy's count is included.",
    columns: ["id", "organization_id", "attempt_id", "payment_id", "provider_dispute_reference", "provider_charge_reference", "amount_cents", "currency", "status", "reason_code", "evidence_due_at", "funds_withdrawn", "reversed_at", "opened_at", "closed_at", "last_provider_event_id", "created_at", "updated_at"],
  },
] as const;

/** The 3D gymnast a family makes for its girl
 * (docs/deployment/candidates/20261224150000_athlete_avatars_candidate.sql, not
 * applied in any environment). It belongs to the family, and most parents do
 * not show it to the club: the club gets a count and never what she looks like.
 */
export const OPTIONAL_ATHLETE_AVATAR_EXPORT_TABLES = [
  {
    table: "athlete_avatars",
    category: "family_private_preferences",
    reason: "The drawn gymnast of each girl belongs to her family, which decides whether the club sees it; only this academy's count is included.",
    columns: ["organization_id", "athlete_id", "hair", "hair_color", "skin", "glasses", "bow", "saved_by_user_id", "shown_to_club_at", "shown_to_club_by_user_id", "created_at", "updated_at"],
  },
] as const;

/** The bell (docs/deployment/candidates/20261224120000_user_notices_candidate.sql,
 * not applied in any environment). A notice belongs to the person it was sent
 * to, not to the academy: it goes with the account when that is erased, and the
 * academy's bundle says only how many there are.
 */
export const OPTIONAL_USER_NOTICES_EXPORT_TABLES = [
  {
    table: "user_notices",
    category: "personal_notices",
    reason: "Notices belong to the account that received them and carry its shared Auth identifier; only this academy's count is included.",
    columns: ["id", "user_id", "organization_id", "location_id", "kind", "title", "body", "href", "dedupe_key", "created_at", "read_at"],
  },
] as const;

/** That Zaltyko looked at who runs this academy (ADR-0036;
 * docs/deployment/candidates/20261224200000_coach_profile_candidate.sql, not
 * applied in any environment). It is a mark of ours, so the bundle only
 * says whether there is one.
 */
export const OPTIONAL_CLUB_CHECK_EXPORT_TABLES = [
  {
    table: "club_checks",
    category: "platform_marks",
    reason: "Zaltyko's own mark that it checked who runs this academy; only this academy's count is included.",
    columns: ["organization_id", "checked_name", "checked_at"],
  },
] as const;

/** Events between clubs (ADR-0038;
 * docs/deployment/candidates/20261228180000_club_events_candidate.sql, not
 * applied in any environment). `organization_id` is the academy that organises
 * in the first three and the one that joined in the last three, so the count of an
 * academy never says anything of another. No name of a gymnast leaves here.
 */
export const OPTIONAL_CLUB_EVENTS_EXPORT_TABLES = [
  {
    table: "club_events",
    category: "events_between_clubs",
    reason: "The events this academy organises for other clubs, with the secret of their link; only this academy's count is included.",
    columns: ["id", "organization_id", "kind", "discipline", "title", "starts_on", "ends_on", "starts_at", "time_zone", "place", "closes_on", "price_cents", "team_price_cents", "currency", "places", "club_places", "details", "contact", "asks_judge", "team_counts", "status", "link_token", "revision", "order_published_at", "results_published_at", "names_erased_at", "client_request_id", "created_at", "updated_at"],
    // Open events (ADR-0042, candidate 20261231200000, not applied).
    laterCandidateColumns: ["owner_user_id", "owner_name", "seen_by", "for_clubs", "for_people", "hidden_at", "reviewed_at", "files_erased_at"],
  },
  {
    table: "club_event_categories",
    category: "events_between_clubs",
    reason: "Part of an event between clubs; only this academy's count is included.",
    columns: ["id", "organization_id", "event_id", "name", "born_from", "born_to", "places", "programme", "ranked", "groups", "pass_of", "passes_on", "passes_at", "position"],
  },
  {
    table: "club_event_changes",
    category: "events_between_clubs",
    reason: "Part of an event between clubs; only this academy's count is included.",
    columns: ["id", "organization_id", "event_id", "changes", "created_at"],
  },
  {
    table: "club_event_clubs",
    category: "events_between_clubs",
    reason: "That this academy joined the event of another club; only this academy's count is included.",
    columns: ["id", "organization_id", "event_id", "confirmed_by_member_id", "confirmed_at", "confirmed_version", "confirmed_organiser", "paid_at", "judge", "created_at"],
  },
  {
    table: "club_event_entries",
    category: "events_between_clubs",
    reason: "Copies of the gymnasts it sent to an event, emptied thirty days after it; they are in the bundle as gymnasts of this academy, so only the count is included.",
    columns: ["id", "organization_id", "event_id", "event_club_id", "category_id", "athlete_id", "given_name", "family_name", "birth_year", "coach_name", "team", "pass_order", "status", "revision", "created_at", "updated_at"],
  },
  {
    table: "club_event_scores",
    category: "events_between_clubs",
    reason: "What its gymnasts were given in an event, deleted thirty days after it; only this academy's count is included.",
    columns: ["organization_id", "event_id", "entry_id", "line", "score", "created_at", "updated_at"],
  },
] as const;

/** What an academy tells of itself in its public page (ADR-0042; docs/deployment/candidates/20261231210000_club_pages_candidate.sql, not applied). */
export const OPTIONAL_CLUB_PAGE_EXPORT_TABLES = [
  {
    table: "club_pages",
    category: "public_page",
    reason: "The page this academy wrote about itself, which its direction reads and changes in Zaltyko; only its count is included.",
    columns: ["organization_id", "slug", "city", "region", "about", "website", "instagram", "phone", "email", "shows_phone", "shows_email", "found_by", "written_by", "revision", "hidden_at", "created_at", "updated_at"],
  },
] as const;

export const OPTIONAL_EXPORT_MODULE_GROUPS: readonly (readonly (CanonicalExportExcludedTable & {
  columns: readonly string[];
  /**
   * Columnas que añade a esta tabla una candidata posterior. La tabla vale con
   * `columns` o con `columns` más todas estas; con una parte, falla cerrada.
   */
  laterCandidateColumns?: readonly string[];
})[])[] = [
  OPTIONAL_DISCOVERY_EXPORT_TABLES,
  OPTIONAL_TEAM_ACCESS_EXPORT_TABLES,
  OPTIONAL_FAMILY_PAYMENT_SETUP_EXPORT_TABLES,
  OPTIONAL_FAMILY_COLLECTION_EXPORT_TABLES,
  OPTIONAL_FAMILY_COLLECTION_EVENTS_EXPORT_TABLES,
  OPTIONAL_ATHLETE_AVATAR_EXPORT_TABLES,
  OPTIONAL_USER_NOTICES_EXPORT_TABLES,
  OPTIONAL_CLUB_CHECK_EXPORT_TABLES,
  OPTIONAL_CLUB_EVENTS_EXPORT_TABLES,
  OPTIONAL_CLUB_PAGE_EXPORT_TABLES,
];

/** Biblioteca de elementos (ADR-0029 §1.4 y §8.2;
 * docs/deployment/candidates/20261119120000_element_library_candidate.sql, sin
 * aplicar en ningún entorno). Tablas globales, sin organization_id: no son de
 * ninguna academia y por eso no se cuentan (como sport_profiles). La candidata
 * las instala juntas: todas o ninguna, con sus columnas exactas. Presentes,
 * aparecen en las tablas excluidas del paquete sin recuento; ausentes, el
 * paquete es idéntico al de antes de la biblioteca.
 *
 * content_notices es el registro interno de avisos de terceros (Reglamento de
 * Servicios Digitales, art. 16): guarda nombre y correo de quien avisa, que
 * nunca salen en el paquete de una academia y se borran
 * CONTENT_NOTICE_SENDER_RETENTION_DAYS días después del cierre del aviso.
 */
/**
 * What belongs to a person and to no academy (ADR-0036, candidate
 * 20261224170000, not applied): it has no organization_id. The bundle of an
 * academy neither exports nor counts nor names it; the export only checks that
 * the tables are the reviewed ones. It goes with the account when that is erased.
 */
export const PERSONAL_ACCOUNT_TABLES = [
  {
    table: "coach_accounts",
    columns: ["user_id", "display_name", "disciplines", "country_code", "zone", "terms_version", "accepted_at", "suspended_at", "revision", "created_at", "updated_at"],
  },
  {
    table: "coach_plans",
    columns: ["id", "user_id", "title", "focus", "note", "blocks", "revision", "client_request_id", "created_at", "updated_at"],
  },
] as const;

/**
 * Her profile (ADR-0036, slice B, candidate 20261224200000, not applied). Also
 * hers: `organization_id` only says which club she asked to confirm a job, and
 * it is emptied when that club goes. What the club did, asked and answered, is
 * in its own audit log. As above, the bundle of an academy does not name it.
 */
export const PERSONAL_PROFILE_TABLES = [
  {
    table: "coach_profile_entries",
    columns: ["id", "user_id", "kind", "title", "place", "started_on", "ended_on", "organization_id", "club_answer", "asked_at", "answered_at", "confirmed_name", "revision", "client_request_id", "created_at", "updated_at"],
  },
] as const;

/**
 * How whoever coaches or runs a club draws themself (docs/producto/tu-avatar.md,
 * candidate 20261225100000, not applied): eight codes of the account, with no
 * academy in them. As above, the bundle of an academy does not name it.
 */
export const PERSONAL_AVATAR_TABLES = [
  {
    table: "staff_avatars",
    columns: ["user_id", "body", "hair", "hair_color", "skin", "glasses", "face", "color", "cut", "created_at", "updated_at"],
  },
] as const;

/**
 * Which events between clubs somebody follows (ADR-0041, candidate 20261228210000, not applied): of the account, whatever club it is in. As
 * above, the bundle of an academy does not name it, and whoever organises the event never reads it.
 */
export const PERSONAL_EVENT_SAVES_TABLES = [
  {
    table: "club_event_saves",
    columns: ["user_id", "event_id", "cut_at", "created_at"],
  },
] as const;

/**
 * Open events (ADR-0042, candidate 20261231200000, not applied): who goes by herself, of her account; the documents of an event; and the list of
 * files left to delete. None says which academy it is of, and the bundle does not name them.
 */
export const PERSONAL_OPEN_EVENTS_TABLES = [
  { table: "club_event_people", columns: ["event_id", "user_id", "name", "created_at"] },
  { table: "club_event_files", columns: ["id", "event_id", "name", "content_type", "bytes", "only_going", "created_at"] },
  { table: "club_event_trash", columns: ["path", "created_at"] },
] as const;

export const OPTIONAL_SHARED_CATALOG_TABLES = [
  {
    table: "catalog_element_editions",
    category: "shared_catalogs",
    reason: "This shared catalog of scoring code editions holds no academy data; it is reference data common to every tenant.",
    columns: ["id", "code", "discipline", "cycle_start", "cycle_end", "title", "document_url", "cover_date", "status", "created_at", "updated_at"],
  },
  {
    table: "catalog_elements",
    category: "shared_catalogs",
    reason: "This shared element catalog holds no academy data; it is reference data common to every tenant.",
    columns: ["id", "edition_id", "element_key", "discipline", "apparatus", "element_group", "value_letter", "value_points", "fig_reference", "name", "short_name", "description", "source_page", "source_checked_on", "drafted_by", "drafted_on", "batch", "review_status", "reviewed_on", "withdrawn_at", "withdrawn_reason", "created_at", "updated_at"],
  },
  {
    table: "content_notices",
    category: "internal_content_notices",
    reason: `Internal register of third-party content notices with the sender's name and email; it is not academy data and stays out of the package. The sender's name and email are erased ${CONTENT_NOTICE_SENDER_RETENTION_DAYS} days (two years) after the notice is closed.`,
    columns: ["id", "received_at", "sender_name", "sender_email", "content_url", "content_kind", "content_key", "reason", "good_faith_confirmed", "status", "response", "closed_at", "sender_erased_at", "submission_hash", "created_at", "updated_at"],
  },
  {
    table: "content_withdrawals",
    category: "shared_catalogs",
    reason: "This shared list of withdrawn federation templates holds no academy data; it is reference data common to every tenant.",
    columns: ["id", "kind", "key", "withdrawn_at", "reason", "notice_id", "created_at"],
  },
] as const satisfies readonly (CanonicalExportExcludedTable & { columns: readonly string[] })[];

function columns(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

const omittedColumnReasons: Record<string, string> = {
  "organizations.logo_path":
    "This private Storage object locator is operational metadata; the JSON package neither exposes the path nor includes the logo file bytes.",
  "organization_members.user_id":
    "Supabase Auth user IDs identify accounts shared across academies and are outside this tenant export.",
  "guardians.auth_user_id":
    "Supabase Auth user IDs identify accounts shared across academies and are outside this tenant export.",
  "guardian_contacts.normalized_value":
    "This normalized duplicate of the contact value is an internal matching aid; the original contact value is included.",
  "organization_sports.sport_profile_id":
    "This points to a shared global sport catalog that is excluded from the package.",
  "group_membership_history.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the membership history.",
  "enrollment_status_history.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the enrollment history.",
  "trial_status_history.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the trial history.",
  "trial_followups.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the follow-up.",
  "waitlist_entries.preferences":
    "This is arbitrary JSON and is excluded until every nested field has an explicit privacy classification.",
  "waitlist_offers.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the offer.",
  "invoices.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the invoice.",
  "charges.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the charge.",
  "payments.processor":
    "Provider routing metadata is excluded from this operational package.",
  "payments.environment":
    "Provider environment metadata is excluded from this operational package.",
  "payments.provider_payment_id":
    "Provider payment references are excluded from this operational package.",
  "payments.recorded_by_user_id":
    "Supabase Auth user IDs identify accounts shared across academies and are outside this tenant export.",
  "payments.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the payment.",
  "payment_allocations.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the allocation.",
  "refunds.processor":
    "Provider routing metadata is excluded from this operational package.",
  "refunds.environment":
    "Provider environment metadata is excluded from this operational package.",
  "refunds.provider_refund_id":
    "Provider refund references are excluded from this operational package.",
  "refunds.provider_event_id":
    "Provider event references are excluded from this operational package.",
  "refunds.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the refund.",
  "financial_reconciliation_runs.source_watermark":
    "This internal source watermark is implementation metadata; the reconciled totals and period are included.",
  "financial_reconciliation_runs.idempotency_key":
    "This server-side command key is operational metadata and is not needed to interpret the reconciliation.",
  "athlete_objectives.client_request_id":
    "This client retry key is operational metadata and is not needed to interpret the objective.",
  "athlete_observations.client_request_id":
    "This client retry key is operational metadata and is not needed to interpret the observation.",
  "skill_templates.client_request_id":
    "This client retry key is operational metadata and is not needed to interpret the level template.",
  "athlete_level_passes.client_request_id":
    "This client retry key is operational metadata and is not needed to interpret the level pass.",
  "session_plans.client_request_id":
    "This client retry key is operational metadata and is not needed to interpret the session plan.",
  "session_plans.last_request_id":
    "This client retry key is operational metadata and is not needed to interpret the session plan.",
  "admission_links.token":
    "The public link token is a live access credential; the link's site, state and dates are included.",
  "admission_requests.submission_id":
    "This client retry key is operational metadata and is not needed to interpret the request.",
  "camps.client_request_id": "The number of a request is operational metadata.",
  "camps.token": "What opens the public page of a camp is a live link; the camp itself is included.",
  "camp_signups.submission_id": "The number of a request is operational metadata.",
  "camp_signups.key": "What opens the page of a place is a live access credential; the place itself is included.",
  "camp_signups.mail": "The message that is about to go out is operational metadata; the state of the place is included.",
  "trial_bookings.key":
    "What opens the page of a booking is a live access credential; the booking itself is included.",
  "trial_bookings.mail":
    "The message that is about to go out is operational metadata; the state of the booking is included.",
  "guardian_access_invitations.token_sha256":
    "The hash of a family portal invitation link is access-control material; the invitation's guardian, email, state and dates are included.",
  "guardian_access_invitations.accepted_by_user_id":
    "Supabase Auth user IDs identify accounts shared across academies and are outside this tenant export; the acceptance date is included.",
  "guardian_access_invitations.grant_links":
    "This internal snapshot of family-guardian link versions only guards the permission granted on acceptance; the links themselves are exported in family_guardians.",
  "family_notices.dedupe_key":
    "This server-side deduplication key is operational metadata and is not needed to interpret the notice.",
};

/**
 * docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql
 * (not applied anywhere) adds the monthly plan of a group.
 */
const SEPARATE_CANDIDATE_COLUMNS: Readonly<Record<string, readonly (readonly string[])[]>> = {
  groups: [["monthly_price_plan_id"]],
};

function includedTable(input: {
  name: string;
  organizationColumn?: "id" | "organization_id";
  expectedColumns: string;
  omit?: readonly string[];
  orderBy?: readonly string[];
  projections?: Readonly<Record<string, string>>;
  laterCandidateColumns?: readonly string[];
  laterCandidateOmittedColumns?: readonly string[];
}): CanonicalExportTableSpec {
  const expectedColumns = columns(input.expectedColumns);
  const omitted = new Set(input.omit ?? []);
  const organizationColumn = input.organizationColumn ?? "organization_id";
  const orderBy = input.orderBy ?? ["id"];
  const laterCandidateColumns = input.laterCandidateColumns ?? [];

  if (
    !expectedColumns.includes(organizationColumn) ||
    orderBy.some((column) => !expectedColumns.includes(column))
  ) {
    throw new Error(`Invalid canonical export keys for ${input.name}`);
  }
  if (
    new Set(laterCandidateColumns).size !== laterCandidateColumns.length ||
    laterCandidateColumns.some((column) => !/^[a-z][a-z0-9_]*$/.test(column) || expectedColumns.includes(column))
  ) {
    throw new Error(`Invalid later candidate columns for ${input.name}`);
  }

  for (const column of omitted) {
    if (!expectedColumns.includes(column) && !laterCandidateColumns.includes(column)) {
      throw new Error(`Unknown omitted column ${input.name}.${column}`);
    }
    if (!omittedColumnReasons[`${input.name}.${column}`]) {
      throw new Error(`Missing export omission reason for ${input.name}.${column}`);
    }
  }

  const exportColumns = expectedColumns.filter((column) => !omitted.has(column));
  if (exportColumns.length === 0) {
    throw new Error(`Canonical export table ${input.name} has no columns`);
  }
  for (const column of Object.keys(input.projections ?? {})) {
    if (!exportColumns.includes(column) || column === organizationColumn || orderBy.includes(column)) {
      throw new Error(`Invalid projected export column ${input.name}.${column}`);
    }
  }

  return {
    name: input.name,
    organizationColumn,
    expectedColumns,
    exportColumns,
    orderBy,
    ...(input.projections ? { projections: input.projections } : {}),
    ...(laterCandidateColumns.length > 0 ? { laterCandidateColumns } : {}),
    ...(input.laterCandidateOmittedColumns ? { laterCandidateOmittedColumns: input.laterCandidateOmittedColumns } : {}),
    ...(SEPARATE_CANDIDATE_COLUMNS[input.name] ? { separateCandidateColumns: SEPARATE_CANDIDATE_COLUMNS[input.name] } : {}),
  };
}

/**
 * La misma tabla con las columnas de su candidata posterior: se esperan y se
 * exportan, con valores, después de las demás y en el orden declarado. Sin
 * columnas posteriores devuelve la tabla tal cual.
 */
export function withLaterCandidateColumns(table: CanonicalExportTableSpec): CanonicalExportTableSpec {
  const { laterCandidateColumns, laterCandidateOmittedColumns, ...base } = table;
  if (!laterCandidateColumns || laterCandidateColumns.length === 0) return table;
  const omitted = new Set(laterCandidateOmittedColumns ?? []);
  return {
    ...base,
    expectedColumns: [...base.expectedColumns, ...laterCandidateColumns],
    exportColumns: [...base.exportColumns, ...laterCandidateColumns.filter((column) => !omitted.has(column))],
  };
}

/**
 * Every shape the table may have: its own columns, those plus its later
 * candidate's, and either of them plus each separate candidate's. Any other
 * set of columns fails closed.
 */
export function canonicalTableShapes(table: CanonicalExportTableSpec): CanonicalExportTableSpec[] {
  const later = withLaterCandidateColumns(table);
  return (table.separateCandidateColumns ?? []).reduce(
    (shapes, added) => [
      ...shapes,
      ...shapes.map((shape) => ({
        ...shape,
        expectedColumns: [...shape.expectedColumns, ...added],
        exportColumns: [...shape.exportColumns, ...added],
      })),
    ],
    later === table ? [table] : [table, later]
  );
}

export const CANONICAL_EXPORT_TABLES: readonly CanonicalExportTableSpec[] = [
  includedTable({
    name: "organizations",
    organizationColumn: "id",
    expectedColumns:
      "id name legal_name status country_code default_currency default_timezone created_at updated_at",
    laterCandidateColumns: ["logo_path"],
    omit: ["logo_path"],
    laterCandidateOmittedColumns: ["logo_path"],
  }),
  includedTable({
    name: "locations",
    expectedColumns:
      "id organization_id code name timezone is_active created_at updated_at",
  }),
  includedTable({
    name: "facilities",
    expectedColumns:
      "id organization_id location_id name is_active created_at updated_at",
  }),
  includedTable({
    name: "spaces",
    expectedColumns:
      "id organization_id location_id facility_id name capacity is_active created_at updated_at",
  }),
  includedTable({
    name: "organization_members",
    expectedColumns:
      "id organization_id user_id role status location_scope_mode created_at updated_at",
    omit: ["user_id"],
  }),
  includedTable({
    name: "member_location_scopes",
    expectedColumns: "id organization_id member_id location_id created_at",
  }),
  includedTable({
    name: "people",
    expectedColumns:
      "id organization_id given_name family_name preferred_name date_of_birth created_at updated_at",
  }),
  includedTable({
    name: "athletes",
    expectedColumns:
      "id organization_id person_id external_reference is_active created_at updated_at",
  }),
  includedTable({
    name: "families",
    expectedColumns:
      "id organization_id external_reference is_active created_at updated_at",
  }),
  includedTable({
    name: "guardians",
    expectedColumns:
      "id organization_id person_id auth_user_id is_active created_at updated_at",
    omit: ["auth_user_id"],
  }),
  includedTable({
    name: "guardian_contacts",
    expectedColumns:
      "id organization_id guardian_id kind value normalized_value is_primary verified_at created_at updated_at",
    omit: ["normalized_value"],
  }),
  includedTable({
    name: "family_guardians",
    expectedColumns:
      "id organization_id family_id guardian_id relationship can_view_athletes can_manage_enrollments is_active created_at updated_at",
  }),
  includedTable({
    name: "family_members",
    expectedColumns:
      "id organization_id family_id athlete_id relationship starts_on ends_on created_at updated_at",
  }),
  includedTable({
    name: "family_payers",
    expectedColumns:
      "id organization_id family_id guardian_id is_primary starts_on ends_on created_at updated_at",
  }),
  includedTable({
    name: "family_collection_preferences",
    expectedColumns:
      "organization_id family_id requested_mode version entitlement_revision updated_by_member_id created_at updated_at",
    orderBy: ["family_id"],
  }),
  includedTable({
    name: "staff_profiles",
    expectedColumns:
      "id organization_id person_id member_id is_active created_at updated_at",
  }),
  includedTable({
    name: "organization_sports",
    expectedColumns:
      "id organization_id country_code sport_profile_id role status starts_on ends_on created_at updated_at",
    omit: ["sport_profile_id"],
  }),
  includedTable({
    name: "programs",
    expectedColumns:
      "id organization_id name kind organization_sport_id activity_key status created_at updated_at",
  }),
  includedTable({
    name: "groups",
    expectedColumns:
      "id organization_id location_id program_id name capacity status created_at updated_at",
    laterCandidateColumns: ["color", "leotard_cut"],
  }),
  includedTable({
    name: "group_memberships",
    expectedColumns:
      "id organization_id group_id athlete_id status starts_on ends_on created_at updated_at",
  }),
  includedTable({
    name: "group_membership_history",
    expectedColumns:
      "id organization_id membership_id from_status to_status reason_code changed_by_member_id idempotency_key effective_on changed_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "class_templates",
    expectedColumns:
      "id organization_id location_id program_id default_space_id name capacity status effective_from effective_to created_at updated_at",
  }),
  includedTable({
    name: "class_template_groups",
    expectedColumns: "id organization_id class_template_id group_id",
  }),
  includedTable({
    name: "class_template_weekdays",
    expectedColumns:
      "id organization_id class_template_id iso_weekday starts_at_local ends_at_local",
  }),
  includedTable({
    name: "sessions",
    expectedColumns:
      "id organization_id location_id class_template_id space_id status starts_at ends_at capacity_override cancellation_reason created_at updated_at",
  }),
  includedTable({
    name: "session_staff",
    expectedColumns:
      "id organization_id session_id staff_profile_id assignment_role",
  }),
  includedTable({
    name: "price_plans",
    expectedColumns:
      "id organization_id name cadence amount_cents currency is_active created_at updated_at",
  }),
  includedTable({
    name: "enrollments",
    expectedColumns:
      "id organization_id location_id athlete_id class_template_id price_plan_id status starts_on ends_on source source_entity_id version created_at updated_at",
  }),
  includedTable({
    name: "enrollment_status_history",
    expectedColumns:
      "id organization_id enrollment_id from_status to_status reason_code changed_by_member_id idempotency_key effective_on changed_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "enrollment_pauses",
    expectedColumns:
      "id organization_id enrollment_id starts_on ends_on reason_code created_at",
  }),
  includedTable({
    name: "attendance_records",
    expectedColumns:
      "id organization_id location_id session_id enrollment_id athlete_id status recorded_by_member_id recorded_at",
  }),
  includedTable({
    name: "trials",
    expectedColumns:
      "id organization_id location_id athlete_id session_id trial_enrollment_id converted_enrollment_id status version booked_at attended_at completed_at converted_at created_at updated_at",
  }),
  includedTable({
    name: "trial_status_history",
    expectedColumns:
      "id organization_id location_id trial_id from_status to_status effective_at changed_by_member_id idempotency_key changed_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "trial_followups",
    expectedColumns:
      "id organization_id location_id trial_id channel outcome completed_by_member_id completed_at idempotency_key created_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "waitlist_entries",
    expectedColumns:
      "id organization_id location_id athlete_id class_template_id program_id source_trial_id contact_guardian_id contactable contact_consent_status contact_consent_recorded_at priority preferences status converted_enrollment_id joined_at version created_at updated_at",
    omit: ["preferences"],
  }),
  includedTable({
    name: "waitlist_offers",
    expectedColumns:
      "id organization_id location_id waitlist_entry_id class_template_id reserved_enrollment_id status sent_at expires_at responded_at idempotency_key version created_at updated_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "price_plan_class_template_coverage",
    expectedColumns:
      "id organization_id location_id price_plan_id class_template_id starts_on ends_on created_at",
  }),
  includedTable({
    name: "enrollment_price_assignments",
    expectedColumns:
      "id organization_id location_id enrollment_id price_plan_id unit_amount_cents currency starts_on ends_on created_at updated_at",
  }),
  includedTable({
    name: "invoices",
    expectedColumns:
      "id organization_id location_id family_id family_payer_id reference status currency total_amount_cents issued_at due_at voided_at idempotency_key version created_at updated_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "invoice_lines",
    expectedColumns:
      "id organization_id invoice_id location_id athlete_id enrollment_id price_plan_id line_type quantity unit_amount_cents amount_cents currency service_period_start service_period_end created_at",
  }),
  includedTable({
    name: "invoice_line_enrollments",
    expectedColumns:
      "organization_id location_id athlete_id invoice_line_id price_plan_id enrollment_id class_template_id price_assignment_id class_name_snapshot created_at",
    orderBy: ["invoice_line_id", "enrollment_id"],
  }),
  includedTable({
    name: "charges",
    expectedColumns:
      "id organization_id location_id invoice_id invoice_line_id family_id family_payer_id enrollment_id collection_mode status amount_cents currency due_at service_period_start service_period_end idempotency_key version created_at updated_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "payments",
    expectedColumns:
      "id organization_id location_id family_id family_payer_id source status amount_cents currency processor environment provider_payment_id manual_method manual_reference recorded_by_user_id received_at idempotency_key version created_at updated_at",
    omit: [
      "processor",
      "environment",
      "provider_payment_id",
      "recorded_by_user_id",
      "idempotency_key",
    ],
  }),
  includedTable({
    name: "payment_allocations",
    expectedColumns:
      "id organization_id payment_id charge_id amount_cents currency allocated_at idempotency_key created_at",
    omit: ["idempotency_key"],
  }),
  includedTable({
    name: "refunds",
    expectedColumns:
      "id organization_id payment_id payment_allocation_id status amount_cents currency processor environment provider_refund_id reason_code refunded_at provider_event_id idempotency_key created_at",
    omit: [
      "processor",
      "environment",
      "provider_refund_id",
      "provider_event_id",
      "idempotency_key",
    ],
  }),
  includedTable({
    name: "financial_reconciliation_runs",
    expectedColumns:
      "id organization_id currency period_start period_end expected_cents allocated_cents refunded_cents net_collected_cents outstanding_cents status formula_version source_watermark idempotency_key computed_at",
    omit: ["source_watermark", "idempotency_key"],
  }),
];

export function exportOmissionsFor(
  tables: readonly CanonicalExportTableSpec[]
): CanonicalExportOmission[] {
  return tables.flatMap((table) =>
    table.expectedColumns
      .filter((column) => !table.exportColumns.includes(column))
      .map((column) => ({
        table: table.name,
        column,
        reason: omittedColumnReasons[`${table.name}.${column}`],
      }))
  );
}

export const CANONICAL_EXPORT_OMISSIONS: readonly CanonicalExportOmission[] =
  exportOmissionsFor(CANONICAL_EXPORT_TABLES.map(withLaterCandidateColumns));

/**
 * Fields of each block of a class plan template, classified as academy
 * training content (the same fields as zaltyko.session_plan_blocks, written
 * through templateBlockSchema): kind, discipline, apparatus, free content up
 * to 300 characters and duration in minutes. No personal data.
 */
export const CLASS_PLAN_TEMPLATE_BLOCK_FIELDS = [
  "kind",
  "discipline",
  "apparatus",
  "content",
  "durationMinutes",
] as const;

/**
 * Campo opcional clasificado de un bloque (ADR-0029 §3.3): el enlace a un
 * elemento de la biblioteca global, un uuid o nulo. Los bloques guardados
 * antes de la biblioteca no lo tienen y la exportación solo lo añade cuando el
 * bloque guardado lo trae como texto o nulo, así que esos bloques conservan
 * exactamente los cinco campos de arriba.
 */
export const CLASS_PLAN_TEMPLATE_BLOCK_OPTIONAL_FIELDS = ["catalogElementId"] as const;

/**
 * Exports the jsonb array with exactly the classified fields of each object
 * element, in stored order. Any other nested key is dropped in SQL, before
 * the value leaves the database. Text fields become JSON strings or null;
 * durationMinutes is kept only when it is a JSON number. catalogElementId
 * solo se añade si el bloque guardado lo trae como texto o nulo de JSON, y
 * sale como texto o nulo; si falta o es de otro tipo, `|| '{}'` deja el objeto
 * igual que antes de la biblioteca.
 */
const CLASS_PLAN_TEMPLATE_BLOCKS_PROJECTION = `coalesce((
  select jsonb_agg(jsonb_build_object(
    'kind', element.value ->> 'kind',
    'discipline', element.value ->> 'discipline',
    'apparatus', element.value ->> 'apparatus',
    'content', element.value ->> 'content',
    'durationMinutes', case when jsonb_typeof(element.value -> 'durationMinutes') = 'number'
      then element.value -> 'durationMinutes' end
  ) || case when jsonb_typeof(element.value -> 'catalogElementId') in ('string', 'null')
    then jsonb_build_object('catalogElementId', element.value ->> 'catalogElementId')
    else '{}'::jsonb end
  order by element.ordinality)
  from jsonb_array_elements(case when jsonb_typeof("blocks") = 'array' then "blocks" else '[]'::jsonb end)
    with ordinality as element(value, ordinality)
  where jsonb_typeof(element.value) = 'object'
), '[]'::jsonb)`;

/**
 * What whoever coaches a group answered about its season (group_seasons.answers): days, dates, exercises, competitions, routines
 * and what nearly all of them do. Nobody's name. The two kinds of season, together: each one has its own.
 */
export const GROUP_SEASON_ANSWER_FIELDS = [
  "who", "from", "to", "main", "off", "days", "minutes", "girls", "youngest", "known", "wish", "out", "more", "since",
  "programme", "name", "meets", "picks", "exercises", "own", "asks", "controls", "past", "routines", "mainEvent",
] as const;

/** Only the classified fields, and of each holiday only its dates and its name. Any other key is dropped in SQL. */
const GROUP_SEASON_ANSWERS_PROJECTION = `(
  select coalesce(jsonb_object_agg(field.key, case when field.key = 'off' then coalesce((
    select jsonb_agg(jsonb_build_object('from', item.value ->> 'from', 'to', item.value ->> 'to', 'name', item.value ->> 'name') order by item.ordinality)
    from jsonb_array_elements(case when jsonb_typeof(field.value) = 'array' then field.value else '[]'::jsonb end) with ordinality as item(value, ordinality)
    where jsonb_typeof(item.value) = 'object'
  ), '[]'::jsonb) else field.value end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof("answers") = 'object' then "answers" else '{}'::jsonb end) as field(key, value)
  where field.key in (${GROUP_SEASON_ANSWER_FIELDS.map((field) => `'${field}'`).join(", ")})
)`;

/**
 * Academy operating modules installed from reviewed candidates (activated in
 * production on 2026-11-12). Each module is absent or fully installed, never
 * partially known: when present its rows are exported with values, checksums
 * and the same fail-closed column check as the core tables; when absent the
 * package is byte-identical to one generated before the module existed.
 * Sources: docs/deployment/candidates/20261111120000_athlete_progress_candidate.sql,
 * 20261111180000_coach_assignment_candidate.sql,
 * 20261111200000_session_plans_candidate.sql,
 * 20261110120000_admission_requests_candidate.sql,
 * 20261114121000_skill_levels_candidate.sql (not applied anywhere yet),
 * 20261114120500_payment_reminders_candidate.sql (pending Elvis' authorization)
 * and 20261119120500_element_library_notes_candidate.sql (not applied anywhere).
 * skill_elements y session_plan_blocks aceptan además la columna
 * catalog_element_id que añade 20261119120000_element_library_candidate.sql
 * (`laterCandidateColumns`): el paquete la lleva solo donde existe.
 */
export interface OptionalIncludedExportModule {
  module: "athlete_progress" | "coach_assignment" | "session_plans" | "admissions" | "skill_levels" | "payment_reminders" | "family_access" | "family_answers" | "assistant" | "group_season" | "extra_charges" | "licences" | "trial_booking" | "camps" | "element_library";
  tables: readonly CanonicalExportTableSpec[];
}

export const OPTIONAL_INCLUDED_EXPORT_MODULES: readonly OptionalIncludedExportModule[] = [
  {
    module: "athlete_progress",
    tables: [
      includedTable({
        name: "athlete_objectives",
        expectedColumns:
          "id organization_id athlete_id location_id client_request_id title discipline apparatus target_date status created_by_member_id created_at status_changed_by_member_id status_changed_at revision updated_at",
        omit: ["client_request_id"],
      }),
      includedTable({
        name: "athlete_objective_status_history",
        expectedColumns:
          "id organization_id objective_id revision from_status to_status changed_by_member_id changed_at",
      }),
      includedTable({
        name: "athlete_observations",
        expectedColumns:
          "id organization_id athlete_id location_id client_request_id body visibility observed_on session_id objective_id author_member_id created_at updated_by_member_id updated_at revision",
        omit: ["client_request_id"],
      }),
    ],
  },
  {
    module: "coach_assignment",
    tables: [
      includedTable({
        name: "class_template_staff",
        expectedColumns:
          "id organization_id class_template_id staff_profile_id assigned_by_member_id assigned_at",
      }),
      includedTable({
        name: "session_staff_overrides",
        expectedColumns:
          "id organization_id session_id reason changed_by_member_id changed_at",
      }),
    ],
  },
  {
    module: "session_plans",
    tables: [
      includedTable({
        name: "session_plans",
        expectedColumns:
          "id organization_id location_id session_id client_request_id last_request_id focus note from_template_revision revision created_by_member_id created_at updated_by_member_id updated_at",
        omit: ["client_request_id", "last_request_id"],
      }),
      includedTable({
        name: "session_plan_blocks",
        expectedColumns:
          "id organization_id plan_id position kind discipline apparatus content duration_minutes done_at done_by_member_id created_at",
        // Enlace opcional a la biblioteca (ADR-0029 §3.2, candidata 20261119120000).
        laterCandidateColumns: ["catalog_element_id"],
      }),
      includedTable({
        name: "session_plan_objectives",
        expectedColumns: "organization_id plan_id athlete_id objective_id created_at",
        orderBy: ["plan_id", "objective_id"],
      }),
      includedTable({
        name: "class_plan_templates",
        expectedColumns:
          "id organization_id location_id class_template_id focus note blocks revision updated_by_member_id updated_at",
        projections: { blocks: CLASS_PLAN_TEMPLATE_BLOCKS_PROJECTION },
      }),
    ],
  },
  {
    module: "admissions",
    tables: [
      includedTable({
        name: "admission_links",
        expectedColumns:
          "id organization_id location_id token enabled created_by_member_id created_at revoked_at",
        omit: ["token"],
      }),
      includedTable({
        name: "admission_requests",
        expectedColumns:
          "id organization_id location_id link_id submission_id status contact_name contact_email contact_phone athlete_given_name athlete_birth_year message privacy_consent_version privacy_consent_at converted_athlete_id waitlist_entry_id handled_by_member_id handled_at anonymized_at revision created_at updated_at",
        omit: ["submission_id"],
      }),
    ],
  },
  {
    module: "skill_levels",
    tables: [
      includedTable({
        name: "skill_templates",
        expectedColumns:
          "id organization_id client_request_id discipline name description source starter_key archived_at revision created_by_member_id created_at updated_by_member_id updated_at",
        omit: ["client_request_id"],
      }),
      includedTable({
        name: "skill_levels",
        expectedColumns: "id organization_id template_id position name description archived_at created_at updated_at",
      }),
      includedTable({
        name: "skill_elements",
        expectedColumns:
          "id organization_id template_id level_id position apparatus name description is_required archived_at created_at updated_at",
        // Enlace opcional a la biblioteca (ADR-0029 §3.1, candidata 20261119120000).
        laterCandidateColumns: ["catalog_element_id"],
      }),
      includedTable({
        name: "athlete_skill_progress",
        expectedColumns:
          "id organization_id athlete_id template_id element_id location_id status achieved_on evaluated_by_member_id evaluated_at revision created_at updated_at",
      }),
      includedTable({
        name: "athlete_level_passes",
        expectedColumns:
          "id organization_id athlete_id template_id level_id location_id client_request_id passed_on passed_by_member_id created_at",
        omit: ["client_request_id"],
      }),
    ],
  },
  {
    module: "payment_reminders",
    tables: [
      // Una fila por academia: la clave es organization_id, sin columna id.
      includedTable({
        name: "payment_reminder_settings",
        expectedColumns:
          "organization_id subject_template body_template payment_instructions reply_to_email min_interval_days is_auto_enabled auto_after_days version updated_by_member_id created_at updated_at",
        orderBy: ["organization_id"],
      }),
      // Sin correo ni nombre del destinatario: solo el id del tutor pagador.
      includedTable({
        name: "payment_reminders",
        expectedColumns:
          "id organization_id charge_id guardian_id email_group_id origin status outstanding_cents currency requested_by_member_id created_at sent_at",
      }),
    ],
  },
  {
    // Familias: invitaciones al portal y avisos (candidato 20261114121500, sin
    // aplicar). Con valores para que la academia pueda atender el derecho de
    // acceso de un tutor: qué se le envió, cuándo lo leyó y sus preferencias.
    module: "family_access",
    tables: [
      includedTable({
        name: "guardian_access_invitations",
        expectedColumns:
          "id organization_id guardian_id normalized_email status grant_view_athletes grant_links invited_by_member_id token_sha256 expires_at revision last_sent_at accepted_by_user_id accepted_at revoked_by_member_id revoked_at created_at updated_at",
        omit: ["token_sha256", "accepted_by_user_id", "grant_links"],
      }),
      includedTable({
        name: "family_notices",
        expectedColumns:
          "id organization_id location_id kind session_id class_template_id group_id title body dedupe_key created_by_member_id created_at",
        omit: ["dedupe_key"],
      }),
      includedTable({
        name: "family_notice_recipients",
        expectedColumns:
          "id organization_id notice_id guardian_id email_status email_attempts email_attempted_at read_at created_at",
      }),
      includedTable({
        name: "guardian_notification_preferences",
        expectedColumns: "organization_id guardian_id email_session_changes email_manual_notices updated_at",
        orderBy: ["guardian_id"],
      }),
    ],
  },
  {
    // What a club asks its families and what each one said (candidate 20261224130000, not applied).
    // With values: they are the academy's records, and a guardian may ask for their own answers.
    module: "family_answers",
    tables: [
      includedTable({
        name: "family_notice_questions",
        expectedColumns: "organization_id notice_id closes_at reminded_at created_at",
        orderBy: ["notice_id"],
      }),
      includedTable({
        name: "family_notice_athletes",
        expectedColumns: "organization_id notice_id athlete_id answer answered_by_guardian_id answered_at",
        orderBy: ["notice_id", "athlete_id"],
      }),
    ],
  },
  {
    // The included assistant (candidate 20261224160000, not applied): one row per academy, without any text. What all the
    // academies spend together is in zaltyko_domain_private.assistant_budget, which belongs to none of them.
    module: "assistant",
    tables: [
      includedTable({
        name: "assistant_settings",
        expectedColumns:
          "organization_id accepted_at accepted_by_member_id accepted_version suspended_at month uses cost_micros updated_at",
        orderBy: ["organization_id"],
      }),
    ],
  },
  {
    // The season of each group (candidate 20261227160000, only in staging): one row per group with what its coach answered.
    module: "group_season",
    tables: [
      includedTable({
        name: "group_seasons",
        expectedColumns: "organization_id group_id answers rules revision updated_by_member_id created_at updated_at",
        orderBy: ["group_id"],
        projections: { answers: GROUP_SEASON_ANSWERS_PROJECTION },
      }),
    ],
  },
  {
    // What a club charges besides the month (candidate 20261228180000, not applied): what each of those invoice lines is and whose.
    // The money itself is in invoices, charges and payments.
    module: "extra_charges",
    tables: [
      includedTable({
        name: "extra_charges",
        expectedColumns: "organization_id invoice_line_id athlete_id kind name federation_cents created_by_member_id created_at",
        orderBy: ["invoice_line_id"],
      }),
    ],
  },
  {
    // The federation licences of each year (candidate 20261229100000, not applied): whose, of which kind, what was missing and whether it
    // came. The papers themselves never come in.
    module: "licences",
    tables: [
      includedTable({
        name: "federation_licences",
        expectedColumns:
          "id organization_id year holder athlete_id staff_profile_id kind charge_name family_cents federation_cents state lacks told_on requested_on held_on created_by_member_id created_at updated_at",
        // A list of four known words.
        projections: { lacks: "to_jsonb(lacks)" },
        orderBy: ["id"],
      }),
    ],
  },
  {
    // The camps and who signs up for them (candidate 20261231220000, not applied).
    module: "camps",
    tables: [
      includedTable({
        name: "camps",
        expectedColumns: "id organization_id client_request_id sport name place starts_on ends_on opens_at_local closes_at_local decide_on price_cents cost_cents currency places minimum age_from age_to bring outsiders shows_plan day week status token names_erased_at version created_at updated_at",
        omit: ["client_request_id", "token"],
        orderBy: ["id"],
        // Only the hour and what there is: any other key is dropped here.
        projections: {
          day: `(select coalesce(jsonb_agg(jsonb_build_object('at', line.value ->> 'at', 'what', line.value ->> 'what') order by line.ordinality), '[]'::jsonb) from jsonb_array_elements("day") with ordinality as line(value, ordinality) where jsonb_typeof(line.value) = 'object')`,
          week: `(select coalesce(jsonb_agg(line.value order by line.ordinality), '[]'::jsonb) from jsonb_array_elements("week") with ordinality as line(value, ordinality) where jsonb_typeof(line.value) = 'string')`,
        },
      }),
      includedTable({
        name: "camp_signups",
        expectedColumns: "id organization_id camp_id submission_id state given_name birth_year contact_name contact_email contact_phone ours privacy_consent_version privacy_consent_at key turn_at paid_on mail version created_at updated_at",
        omit: ["submission_id", "key", "mail"],
        orderBy: ["id"],
      }),
    ],
  },
  {
    // The trials that families book by themselves (candidate 20261231150000, not applied). Who asked is in admission_requests.
    module: "trial_booking",
    tables: [
      includedTable({
        name: "trial_bookings",
        expectedColumns: "id organization_id request_id group_id session_id sport experience state key turn_at offered_until mail reminded_at version created_at updated_at",
        omit: ["key", "mail"],
        orderBy: ["id"],
      }),
    ],
  },
  {
    // Biblioteca de elementos: la nota de cada academia sobre un elemento del
    // catálogo (ADR-0029 §2.4, candidata 20261119120500, sin aplicar). Con
    // valores: es contenido de la academia. El elemento del catálogo es global
    // y no sale en el paquete; solo su id.
    module: "element_library",
    tables: [
      includedTable({
        name: "academy_element_notes",
        expectedColumns:
          "id organization_id catalog_element_id note revision created_by_member_id updated_by_member_id created_at updated_at",
      }),
    ],
  },
];

export const OPTIONAL_INCLUDED_EXPORT_TABLES: readonly CanonicalExportTableSpec[] =
  OPTIONAL_INCLUDED_EXPORT_MODULES.flatMap((module) => module.tables);

export const EXCLUDED_CANONICAL_TABLES: readonly CanonicalExportExcludedTable[] = [
  {
    table: "organization_bootstrap_commands",
    category: "internal_commands",
    reason: "Bootstrap idempotency records include shared Auth IDs and request hashes, not academy operating records.",
  },
  {
    table: "organization_payment_provider_accounts",
    category: "payment_provider_configuration",
    reason: "Provider account references, capabilities, and reconciliation state are excluded.",
  },
  {
    table: "family_payment_authorizations",
    category: "payment_authorizations",
    reason: "Payment method, mandate, and consent evidence references are excluded.",
  },
  {
    table: "sport_profiles",
    category: "shared_catalogs",
    reason: "This shared catalog includes configuration and source metadata rather than tenant-owned records.",
  },
  {
    table: "outbox_events",
    category: "internal_event_payloads",
    reason: "Outbox payloads are arbitrary JSON and may contain fields without an export classification.",
  },
  {
    table: "audit_log",
    category: "internal_audit_payloads",
    reason: "Audit before, after, and metadata fields are arbitrary JSON and may include shared Auth identifiers.",
  },
  {
    table: "owner_dashboard_layouts",
    category: "user_preferences",
    reason: "Dashboard layout is a user preference and may be shared with an Auth identity across academies.",
  },
  {
    table: "payment_provider_events",
    category: "payment_provider_events",
    reason: "Provider event payloads and references are excluded.",
  },
  {
    table: "payment_attempts",
    category: "payment_provider_attempts",
    reason: "Provider attempt and event references are excluded.",
  },
  {
    table: "metric_definitions",
    category: "analytics_and_internal_configuration",
    reason: "Shared metric definitions and formulas are not academy operating records.",
  },
  {
    table: "metric_runs",
    category: "analytics_and_internal_configuration",
    reason: "Metric runs contain analytics parameters, watermarks, and internal processing state.",
  },
  {
    table: "metric_run_values",
    category: "analytics_and_internal_configuration",
    reason: "Metric run values are derived analytics outputs and are outside this operational package.",
  },
  {
    table: "metric_values",
    category: "analytics_and_internal_configuration",
    reason: "Metric values are derived analytics outputs and are outside this operational package.",
  },
  {
    table: "metric_event_consumptions",
    category: "analytics_and_internal_configuration",
    reason: "Event consumption records are internal analytics processing state.",
  },
  {
    table: "metric_invalidations",
    category: "analytics_and_internal_configuration",
    reason: "Metric invalidation records are internal analytics processing state.",
  },
  {
    table: "retention_cohort_projection_runs",
    category: "analytics_and_internal_configuration",
    reason: "Retention projection runs are derived analytics processing state.",
  },
  {
    table: "retention_cohort_projections",
    category: "analytics_and_internal_configuration",
    reason: "Retention cohort projections are derived analytics outputs.",
  },
  {
    table: "data_quality_issues",
    category: "analytics_and_internal_configuration",
    reason: "Data quality issue evidence is internal analytics metadata.",
  },
  {
    table: "benchmark_profiles",
    category: "health_score_and_benchmarks",
    reason: "Benchmark methodology and source records are shared reference data.",
  },
  {
    table: "benchmark_metric_targets",
    category: "health_score_and_benchmarks",
    reason: "Benchmark targets are shared reference data.",
  },
  {
    table: "health_score_versions",
    category: "health_score_and_benchmarks",
    reason: "Health score definitions and versioning are internal product configuration.",
  },
  {
    table: "health_score_dimension_weights",
    category: "health_score_and_benchmarks",
    reason: "Health score weights are internal product configuration.",
  },
  {
    table: "health_score_metric_weights",
    category: "health_score_and_benchmarks",
    reason: "Health score weights are internal product configuration.",
  },
  {
    table: "health_score_snapshots",
    category: "health_score_and_benchmarks",
    reason: "Health score snapshots are derived analytics and may contain free-form explanations.",
  },
  {
    table: "health_score_dimension_snapshots",
    category: "health_score_and_benchmarks",
    reason: "Health score snapshots are derived analytics and may contain free-form explanations.",
  },
  {
    table: "health_score_metric_contributions",
    category: "health_score_and_benchmarks",
    reason: "Health score contributions are derived analytics and may contain free-form explanations.",
  },
  {
    table: "insight_rule_versions",
    category: "insights_and_recommendations",
    reason: "Insight rules and configuration are internal product logic.",
  },
  {
    table: "insight_rule_runs",
    category: "insights_and_recommendations",
    reason: "Insight run results and free-form error details are derived product data.",
  },
  {
    table: "insights",
    category: "insights_and_recommendations",
    reason: "Insight details, evidence, assumptions, and action payloads are free-form derived content.",
  },
  {
    table: "insight_run_observations",
    category: "insights_and_recommendations",
    reason: "Insight observation links are derived product data.",
  },
  {
    table: "insight_status_history",
    category: "insights_and_recommendations",
    reason: "Insight history includes shared Auth IDs and arbitrary metadata.",
  },
  {
    table: "insight_actions",
    category: "insights_and_recommendations",
    reason: "Insight action values and outcomes are free-form derived content.",
  },
  {
    table: "insight_notifications",
    category: "insights_and_recommendations",
    reason: "Insight notification delivery state is derived product data.",
  },
  {
    table: "organization_saas_customers",
    category: "saas_billing_and_provider_data",
    reason: "SaaS customer, provider account, and idempotency references are excluded.",
  },
  {
    table: "organization_saas_checkout_operations",
    category: "saas_billing_and_provider_data",
    reason: "Checkout operations contain provider references, leases, and idempotency data.",
  },
  {
    table: "organization_saas_trials",
    category: "saas_billing_and_provider_data",
    reason: "SaaS subscription trial records are outside academy operating data.",
  },
  {
    table: "organization_saas_subscriptions",
    category: "saas_billing_and_provider_data",
    reason: "SaaS subscription and provider references are excluded.",
  },
  {
    table: "organization_entitlements",
    category: "saas_billing_and_provider_data",
    reason: "Product entitlements and plan state are excluded from the academy data package.",
  },
  {
    table: "organization_entitlement_changes",
    category: "saas_billing_and_provider_data",
    reason: "Product entitlement history is excluded from the academy data package.",
  },
  {
    table: "organization_saas_webhook_events",
    category: "saas_billing_and_provider_data",
    reason: "Webhook records contain provider references and processing metadata.",
  },
  {
    table: "organization_saas_webhook_payload_conflicts",
    category: "saas_billing_and_provider_data",
    reason: "Webhook payload conflict records are excluded.",
  },
  {
    table: "organization_saas_webhook_reconciliation_decisions",
    category: "saas_billing_and_provider_data",
    reason: "Webhook reconciliation decisions contain provider references and evidence fingerprints.",
  },
  {
    table: "organization_saas_webhook_reconciliation_results",
    category: "saas_billing_and_provider_data",
    reason: "Webhook reconciliation results are internal billing control records.",
  },
  {
    table: "owner_signup_consent_policy",
    category: "identity_and_consent",
    reason: "Signup consent policy is associated with shared Auth identity, not an academy tenant.",
  },
  {
    table: "owner_signup_consents",
    category: "identity_and_consent",
    reason: "Signup consent records are associated with shared Auth identity, not an academy tenant.",
  },
  {
    table: "owner_signup_consent_audits",
    category: "identity_and_consent",
    reason: "Signup consent audit records are associated with shared Auth identity, not an academy tenant.",
  },
];

export const EXCLUDED_CANONICAL_SOURCES = [
  {
    source: "Supabase Auth identities and credentials",
    reason:
      "Auth accounts are shared across academy tenants; account credentials, sessions, and identity records are not included.",
  },
  {
    source: "Supabase Storage objects and metadata",
    reason:
      "The academy's private logo path is classified but excluded; this package includes no Storage object bytes and does not establish that other stored files are absent or covered.",
  },
  {
    source: "Legacy public schema",
    reason:
      "The package is canonical zaltyko data only; legacy public tables are outside the approved scope.",
  },
];

/** These excluded tables expose counts only, always filtered by this tenant's organization_id. */
export const EXCLUDED_CANONICAL_SCOPED_TABLES = [
  "organization_bootstrap_commands",
  "organization_payment_provider_accounts",
  "family_payment_authorizations",
  "outbox_events",
  "audit_log",
  "owner_dashboard_layouts",
  "payment_provider_events",
  "payment_attempts",
  "metric_runs",
  "metric_run_values",
  "metric_values",
  "metric_event_consumptions",
  "metric_invalidations",
  "retention_cohort_projection_runs",
  "retention_cohort_projections",
  "data_quality_issues",
  "benchmark_profiles",
  "health_score_snapshots",
  "health_score_dimension_snapshots",
  "health_score_metric_contributions",
  "insight_rule_runs",
  "insights",
  "insight_run_observations",
  "insight_status_history",
  "insight_actions",
  "insight_notifications",
  "organization_saas_customers",
  "organization_saas_checkout_operations",
  "organization_saas_trials",
  "organization_saas_subscriptions",
  "organization_entitlements",
  "organization_entitlement_changes",
  "organization_saas_webhook_events",
  "organization_saas_webhook_reconciliation_decisions",
] as const;

/**
 * Internal super-admin market catalog in the public schema
 * (docs/deployment/candidates/20261110180000_competitive_intelligence_candidate.sql).
 * Public information about software companies only: no academy, family,
 * minor or member data (only public.profiles references to the super-admin
 * who edited a record). Outside the zaltyko schema and the academy package;
 * no academy or athlete erasure touches it.
 */
export const INTERNAL_NON_CUSTOMER_TABLES = [
  "ci_competitors",
  "ci_sources",
  "ci_competitor_sections",
  "ci_flows",
  "ci_competitor_flows",
  "ci_pricing_plans",
  "ci_opportunities",
  "ci_change_events",
].map((table) => ({
  schema: "public" as const,
  table,
  category: "internal_market_catalog" as const,
  reason:
    "Internal super-admin catalog of public market information; it holds no academy, family, minor or member data, only references to the internal staff profile that edited it.",
}));

export const ALL_KNOWN_CANONICAL_TABLE_NAMES: readonly string[] = [
  ...CANONICAL_EXPORT_TABLES.map((table) => table.name),
  ...EXCLUDED_CANONICAL_TABLES.map((table) => table.table),
];

const duplicateNames = [
  ...ALL_KNOWN_CANONICAL_TABLE_NAMES,
  ...OPTIONAL_EXPORT_MODULE_GROUPS.flat().map((table) => table.table),
  ...OPTIONAL_SHARED_CATALOG_TABLES.map((table) => table.table),
  ...OPTIONAL_INCLUDED_EXPORT_TABLES.map((table) => table.name),
].filter(
  (name, index, names) => names.indexOf(name) !== index
);
if (duplicateNames.length > 0) {
  throw new Error(`Duplicate canonical export table classification: ${duplicateNames.join(", ")}`);
}

if (
  EXCLUDED_CANONICAL_SCOPED_TABLES.some(
    (name) => !EXCLUDED_CANONICAL_TABLES.some((table) => table.table === name)
  )
) {
  throw new Error("Scoped canonical export count refers to an unclassified table");
}

if (
  new Set(EXCLUDED_CANONICAL_SCOPED_TABLES).size !==
  EXCLUDED_CANONICAL_SCOPED_TABLES.length
) {
  throw new Error("Duplicate scoped canonical export count classification");
}
