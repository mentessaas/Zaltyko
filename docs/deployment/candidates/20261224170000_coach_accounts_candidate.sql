-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- A coach with an account of her own (ADR-0036, slice A): her account and her class plans.
--
-- Two new tables. Nothing that exists changes. Both belong to a person and never to a club: there is no
-- organization, gymnast, family, group or class here, on purpose, and no column where one could be put.
begin;

set local lock_timeout = '3s';

do $coach_accounts_candidate_preflight$
begin
  if to_regnamespace('zaltyko') is null or to_regclass('auth.users') is null then
    raise exception 'Coach accounts candidate requires the zaltyko schema and auth.users; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.coach_accounts') is not null or to_regclass('zaltyko.coach_plans') is not null then
    raise exception 'Coach accounts candidate requires zaltyko.coach_accounts and zaltyko.coach_plans absent; inspect existing schema before promotion';
  end if;
end;
$coach_accounts_candidate_preflight$;

create table zaltyko.coach_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (display_name = btrim(display_name) and length(display_name) between 1 and 120),
  -- The keys of the class plans (PLAN_DISCIPLINES).
  disciplines text[] not null check (
    cardinality(disciplines) between 1 and 3
    and disciplines <@ array['gaf','gam','gr']::text[]
    and array_position(disciplines, null) is null
  ),
  -- For the words of the gym (ADR-0030).
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  -- A town or a province, never an address.
  zone text check (zone is null or (zone = btrim(zone) and length(zone) between 1 and 80)),
  -- What she accepted and when: the version of the terms and that she is of age.
  terms_version text not null check (terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  accepted_at timestamptz not null default now(),
  -- Zaltyko can stop an account without deleting it. Only by hand in the database for now.
  suspended_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table zaltyko.coach_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references zaltyko.coach_accounts(user_id) on delete cascade,
  title text not null check (title = btrim(title) and length(title) between 1 and 120),
  focus text check (focus is null or length(focus) between 1 and 200),
  note text check (note is null or length(note) between 1 and 1000),
  -- The shape of a class plan template: src/modules/session-plans/domain/session-plan.ts.
  blocks jsonb not null default '[]'::jsonb check (
    jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 20 and pg_column_size(blocks) <= 65536
  ),
  revision integer not null default 1 check (revision > 0),
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_request_id)
);
create index coach_plans_user_updated_idx
  on zaltyko.coach_plans(user_id, updated_at desc, id);

alter table zaltyko.coach_accounts enable row level security;
alter table zaltyko.coach_accounts force row level security;
alter table zaltyko.coach_plans enable row level security;
alter table zaltyko.coach_plans force row level security;
revoke all on table zaltyko.coach_accounts, zaltyko.coach_plans from public, anon, authenticated;
-- No direct-client policy or grant: the server is the only reader and writer.

commit;
