-- CANDIDATE ONLY. Needs Elvis's authorization for each hosted database (staging
-- first, then production). Closing a club and erasing its data
-- (docs/privacy/cerrar-un-club.md).
--
-- Adds:
--   zaltyko_domain_private.organization_closures: one row for each club that
--     asked to close. It has no foreign key on purpose: it outlives the club.
--   zaltyko_domain_private.erase_closed_organization(uuid): deletes every row of
--     one club, only when its closure is due, all or nothing.
--   zaltyko_domain_private.is_account_needed(uuid): whether an account is good
--     for something in Zaltyko apart from a club that is gone.
-- Changes:
--   The four histories that nobody can edit (audit_log, insight_status_history,
--   organization_entitlement_changes, invoice_line_enrollments) let their rows
--   go with the club, and only while that function is erasing it. Any other
--   DELETE, and every UPDATE, is refused as before.
-- No row changes when it is applied, and it can be repeated.
begin;

set local lock_timeout = '5s';

create table if not exists zaltyko_domain_private.organization_closures (
  organization_id uuid primary key,
  club_name text not null check (btrim(club_name) <> ''),
  requested_by_user_id uuid,
  requested_at timestamptz not null default now(),
  erase_on timestamptz not null,
  erased_at timestamptz,
  finished_at timestamptz,
  -- What is left for the server once the rows are gone. Both end empty.
  pending_accounts uuid[] not null default '{}',
  owner_emails text[] not null default '{}',
  -- What was contracted with Zaltyko, without names of people.
  evidence jsonb not null default '{}'::jsonb,
  -- The contract promises 30 days to take the data away and change one's mind.
  constraint organization_closures_thirty_days_ck check (erase_on >= requested_at + interval '30 days'),
  constraint organization_closures_erased_when_due_ck check (erased_at is null or erased_at >= erase_on),
  constraint organization_closures_finished_ck
    check (finished_at is null or (erased_at is not null and pending_accounts = '{}' and owner_emails = '{}'))
);
alter table zaltyko_domain_private.organization_closures enable row level security;
alter table zaltyko_domain_private.organization_closures force row level security;
revoke all on zaltyko_domain_private.organization_closures from public, anon, authenticated, service_role;

create or replace function zaltyko_domain_private.is_organization_being_erased(target uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(current_setting('zaltyko.erasing_organization', true), '') = target::text
    and exists (
      select 1 from zaltyko_domain_private.organization_closures c
      where c.organization_id = target and c.erase_on <= now() and c.erased_at is null
    )
$function$;
revoke all on function zaltyko_domain_private.is_organization_being_erased(uuid) from public, anon, authenticated, service_role;
grant execute on function zaltyko_domain_private.is_organization_being_erased(uuid) to postgres;

create or replace function zaltyko_domain_private.reject_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    if zaltyko_domain_private.is_organization_being_erased(old.organization_id) then
      return old;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if old.actor_user_id is not null and new.actor_user_id is null
       and (to_jsonb(new) - 'actor_user_id') = (to_jsonb(old) - 'actor_user_id')
       and not exists (select 1 from auth.users where id = old.actor_user_id) then
      return new;
    end if;
  end if;
  raise exception 'zaltyko.audit_log is append-only' using errcode = '55000';
end
$function$;

create or replace function zaltyko_domain_private.reject_insight_history_mutation()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    if zaltyko_domain_private.is_organization_being_erased(old.organization_id) then
      return old;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if old.actor_user_id is not null and new.actor_user_id is null
       and (to_jsonb(new) - 'actor_user_id') = (to_jsonb(old) - 'actor_user_id')
       and not exists (select 1 from auth.users where id = old.actor_user_id) then
      return new;
    end if;
  end if;
  raise exception 'zaltyko.insight_status_history is append-only' using errcode = '55000';
end
$function$;

create or replace function zaltyko.reject_entitlement_history_mutation()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'zaltyko'
as $function$
begin
  if tg_op = 'DELETE' then
    if zaltyko_domain_private.is_organization_being_erased(old.organization_id) then
      return old;
    end if;
  end if;
  raise exception 'organization_entitlement_changes is append-only'
    using errcode = '55000';
end;
$function$;

create or replace function zaltyko_domain_private.prevent_invoice_line_enrollment_mutation()
returns trigger
language plpgsql
set search_path to 'pg_catalog'
as $function$
begin
  if tg_op = 'DELETE' then
    if zaltyko_domain_private.is_organization_being_erased(old.organization_id) then
      return old;
    end if;
  end if;
  raise exception using
    errcode = '55000',
    message = 'invoice line enrollment history is immutable';
end
$function$;

-- Another club, a coach space of her own, an old academy, a page of the
-- directory, or somebody of Zaltyko. Used for the mail log and for the account.
create or replace function zaltyko_domain_private.is_account_needed(account uuid)
returns boolean
language plpgsql
stable
set search_path to ''
as $function$
declare
  needed boolean;
begin
  select exists (select 1 from zaltyko.organization_members m where m.user_id = account and m.status <> 'revoked')
    or exists (select 1 from zaltyko.guardians g where g.auth_user_id = account)
    or exists (select 1 from public.memberships m where m.user_id = account)
    or exists (select 1 from public.directory_grants d where d.user_id = account)
    or exists (
      select 1 from public.profiles p where p.user_id = account
        and (p.role::text = 'super_admin' or exists (select 1 from public.academies a where a.owner_id = p.id)))
    into needed;
  if not needed and to_regclass('zaltyko.coach_accounts') is not null then
    execute 'select exists (select 1 from zaltyko.coach_accounts c where c.user_id = $1)' into needed using account;
  end if;
  return needed;
end
$function$;
revoke all on function zaltyko_domain_private.is_account_needed(uuid) from public, anon, authenticated, service_role;

-- Every row of one club, or none. The order is not written down: a table whose
-- rows something else still needs is left for the next pass, so a table added
-- later is erased too, and one that cannot be stops everything and is named.
create or replace function zaltyko_domain_private.erase_closed_organization(target uuid)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  closure zaltyko_domain_private.organization_closures%rowtype;
  waiting text[];
  stuck text[];
  item text;
  holder text[];
  found_emails text[];
  affected bigint;
  progress boolean;
  counts jsonb := '{}'::jsonb;
  people uuid[];
  emails text[];
  owners text[];
  written uuid[];
  kept jsonb;
  -- Where the addresses of families, candidates and team are written.
  addresses constant text[] := array[
    ['zaltyko.guardian_contacts', 'value'],
    ['zaltyko.admission_requests', 'contact_email'],
    ['zaltyko.guardian_access_invitations', 'normalized_email'],
    ['zaltyko.organization_member_invitations', 'normalized_email']
  ];
begin
  -- Same order as every other change of a club: nobody writes in it meanwhile.
  perform 1 from zaltyko.organizations where id = target for update;
  select * into closure from zaltyko_domain_private.organization_closures where organization_id = target for update;
  if not found or closure.erase_on > now() then
    raise exception 'organization_closure_not_due' using errcode = '55000';
  end if;
  if closure.erased_at is not null then
    return jsonb_build_object('already', true);
  end if;
  -- Money of families through Stripe, decisions about charges signed by Zaltyko,
  -- or money of the club that has not been given back: a person looks first.
  if exists (select 1 from zaltyko.organization_payment_provider_accounts where organization_id = target)
     or exists (select 1 from zaltyko.organization_saas_webhook_reconciliation_decisions where organization_id = target)
     or exists (
       select 1 from zaltyko.audit_log asked where asked.organization_id = target and asked.action = 'saas_contract.withdrawn'
         and not exists (
           select 1 from zaltyko.audit_log settled
           where settled.organization_id = target and settled.idempotency_key = asked.idempotency_key || ':settled')) then
    raise exception 'organization_erasure_needs_a_person' using errcode = '55000';
  end if;
  perform set_config('zaltyko.erasing_organization', target::text, true);

  select coalesce(array_agg(distinct id), '{}') into people from (
    select user_id as id from zaltyko.organization_members where organization_id = target
    union select auth_user_id from zaltyko.guardians where organization_id = target
  ) of_the_club where id is not null;
  -- Who accepted an invitation and lost the access later has nothing else pointing here.
  foreach item in array array['zaltyko.guardian_access_invitations', 'zaltyko.organization_member_invitations'] loop
    if to_regclass(item) is not null then
      execute format('select coalesce(array_agg(distinct accepted_by_user_id), ''{}'') from %s
        where organization_id = $1 and accepted_by_user_id is not null', item) into written using target;
      people := array(select unnest(people) union select unnest(written));
    end if;
  end loop;
  select coalesce(array_agg(distinct lower(btrim(u.email))), '{}') into owners
  from zaltyko.organization_members m join auth.users u on u.id = m.user_id
  where m.organization_id = target and m.role = 'owner' and m.status = 'active' and position('@' in coalesce(u.email, '')) > 1;
  select coalesce(array_agg(distinct lower(btrim(email))), '{}') into emails
  from auth.users where id = any (people) and position('@' in coalesce(email, '')) > 1;
  -- A table of a part that this database does not have yet is not looked at.
  foreach holder slice 1 in array addresses loop
    if to_regclass(holder[1]) is not null then
      execute format('select coalesce(array_agg(distinct lower(btrim(%1$I))), ''{}'') from %2$s
        where organization_id = $1 and position(''@'' in coalesce(%1$I, '''')) > 1', holder[2], holder[1])
        into found_emails using target;
      emails := emails || found_emails;
    end if;
  end loop;

  -- Notices and invitations: their mail says only which one it was.
  written := '{}';
  foreach item in array array['zaltyko.family_notices', 'zaltyko.guardian_access_invitations', 'zaltyko.organization_member_invitations'] loop
    if to_regclass(item) is not null then
      execute format('select $2 || coalesce(array_agg(id), ''{}'') from %s where organization_id = $1', item) into written using target, written;
    end if;
  end loop;

  -- What the club contracted with Zaltyko, what it declared about it, and what
  -- the server needs to end it in Stripe.
  select jsonb_strip_nulls(jsonb_build_object(
    'purchases', (
      select jsonb_agg(jsonb_build_object('plan', plan_code, 'interval', billing_interval, 'sites', extra_location_quantity,
        'environment', environment, 'completedAt', completed_at, 'session', checkout_session_reference) order by completed_at)
      from zaltyko.organization_saas_checkout_operations where organization_id = target and status = 'completed'),
    'subscription', (
      select jsonb_build_object('reference', subscription_reference, 'customer', customer_reference, 'environment', environment,
        'status', provider_status, 'paidUntil', current_period_ends_at)
      from zaltyko.organization_saas_subscriptions where organization_id = target limit 1),
    'customers', (
      select jsonb_agg(jsonb_build_object('reference', customer_reference, 'environment', environment))
      from zaltyko.organization_saas_customers where organization_id = target and customer_reference is not null),
    'openSessions', (
      select jsonb_agg(jsonb_build_object('reference', checkout_session_reference, 'environment', environment))
      from zaltyko.organization_saas_checkout_operations
      where organization_id = target and status not in ('completed', 'failed', 'expired') and checkout_session_reference is not null),
    'declarations', (
      select jsonb_agg(jsonb_build_object('action', action, 'at', created_at, 'metadata', metadata) order by created_at)
      from zaltyko.audit_log where organization_id = target and action like 'saas\_contract.%')
  )) into kept;

  -- An event of Stripe that is over refuses to forget its club, so it goes with
  -- it. A late one finds no customer and is set apart, as any that is not ours.
  delete from zaltyko.organization_saas_webhook_payload_conflicts
  where webhook_event_id in (select id from zaltyko.organization_saas_webhook_events where organization_id = target);
  delete from zaltyko.organization_saas_webhook_events where organization_id = target;

  -- Every table that hangs from the club. One that only mentions it (a line in
  -- the profile of a coach) keeps its row and forgets which.
  select array_agg(distinct k.conrelid::regclass::text order by k.conrelid::regclass::text) into waiting
  from pg_catalog.pg_constraint k
  where k.contype = 'f' and k.confrelid = 'zaltyko.organizations'::regclass and k.confdeltype in ('a', 'c', 'r');
  while cardinality(waiting) > 0 loop
    progress := false;
    stuck := '{}';
    foreach item in array waiting loop
      begin
        execute format('delete from %s where organization_id = $1', item) using target;
        get diagnostics affected = row_count;
        progress := true;
        if affected > 0 then
          counts := counts || jsonb_build_object(item, affected);
        end if;
      exception when integrity_constraint_violation or object_not_in_prerequisite_state then
        stuck := stuck || item;
      end;
    end loop;
    if not progress then
      raise exception 'organization_erasure_blocked' using errcode = '55000', detail = array_to_string(stuck, ', ');
    end if;
    waiting := stuck;
  end loop;
  delete from zaltyko.organizations where id = target;

  -- Nothing that names the club may be left, not even in a table without a key.
  for item in
    select c.oid::regclass::text
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
    where n.nspname in ('zaltyko', 'public') and c.relkind in ('r', 'p')
  loop
    execute format('select count(*) from %s where organization_id::text = $1', item) into affected using target::text;
    if affected > 0 then
      raise exception 'organization_erasure_incomplete' using errcode = '55000', detail = item;
    end if;
  end loop;

  -- The mail that was sent, except to who is still in another club, and except
  -- that somebody asked for no more news.
  foreach holder slice 1 in array addresses loop
    if to_regclass(holder[1]) is not null then
      execute format('select coalesce(array_agg(distinct lower(btrim(%1$I))), ''{}'') from %2$s where lower(btrim(%1$I)) = any ($1)', holder[2], holder[1])
        into found_emails using emails;
      emails := array(select unnest(emails) except select unnest(found_emails));
    end if;
  end loop;
  emails := array(
    select unnest(emails) except select lower(btrim(u.email)) from auth.users u
    where lower(btrim(u.email)) = any (emails) and zaltyko_domain_private.is_account_needed(u.id)
  );
  delete from public.email_logs l
  where coalesce(l.template, '') not in ('unsubscribe_confirmation', 'preferences_update', 'habitual_use_preference')
    and (l.tenant_id = target
      or l.metadata ->> 'organizationId' = target::text
      or l.metadata ->> 'noticeId' = any (written::text[])
      or l.metadata ->> 'invitationId' = any (written::text[])
      or lower(btrim(l.to_email)) = any (emails));
  get diagnostics affected = row_count;
  if affected > 0 then
    counts := counts || jsonb_build_object('public.email_logs', affected);
  end if;

  update zaltyko_domain_private.organization_closures
  set erased_at = clock_timestamp(), requested_by_user_id = null, pending_accounts = people, owner_emails = owners, evidence = kept
  where organization_id = target;
  return counts;
end
$function$;
revoke all on function zaltyko_domain_private.erase_closed_organization(uuid) from public, anon, authenticated, service_role;

commit;
