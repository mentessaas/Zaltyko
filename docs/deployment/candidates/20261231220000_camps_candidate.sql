-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The camp of a club, and who signs up for it from its public page (docs/producto/campus.md).
--
-- Two new tables and nothing else: no change to existing tables, rows, roles or grants. Whoever signs up may not be of the club, so nothing is
-- written in people, families or athletes. The names go away thirty days after the camp, or after it is called off, with the daily run of
-- /api/cron/lead-retention.
--
-- Deploy the code that knows these tables before applying it: the return of data of an academy stops at a table it does not know.
begin;

set local lock_timeout = '3s';

do $camps_candidate_preflight$
begin
  if to_regclass('zaltyko.organizations') is null then
    raise exception 'Camps candidate requires zaltyko.organizations';
  end if;
  if to_regclass('zaltyko.camps') is not null or to_regclass('zaltyko.camp_signups') is not null then
    raise exception 'Camps candidate requires its tables absent; inspect existing schema before promotion';
  end if;
end;
$camps_candidate_preflight$;

create table zaltyko.camps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  client_request_id uuid not null,
  sport text not null check (sport in ('gaf', 'gam', 'gr')),
  name text not null check (length(name) between 3 and 60),
  place text check (length(place) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  opens_at_local time not null,
  closes_at_local time not null,
  -- The day the club says if it goes ahead.
  decide_on date not null,
  price_cents integer not null check (price_cents between 0 and 100000000),
  -- What it costs the club. Only for the club: it never leaves its screens.
  cost_cents integer check (cost_cents between 0 and 1000000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  places integer not null check (places between 1 and 200),
  minimum integer not null,
  age_from integer not null check (age_from between 2 and 99),
  age_to integer not null check (age_to between 2 and 99),
  bring text check (length(bring) between 1 and 400),
  outsiders boolean not null,
  shows_plan boolean not null,
  -- One day, by its hours: [{"at": "09:00", "what": "…"}]. And what there is each day: ["…"].
  day jsonb not null check (jsonb_typeof(day) = 'array'),
  week jsonb not null check (jsonb_typeof(week) = 'array'),
  status text not null default 'open' check (status in ('open', 'going', 'cancelled')),
  -- What opens its public page. Everybody the club gives it to may see it.
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  names_erased_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, client_request_id),
  constraint camps_days_check check (ends_on >= starts_on and ends_on - starts_on <= 13 and decide_on <= starts_on),
  constraint camps_hours_check check (closes_at_local > opens_at_local),
  constraint camps_minimum_check check (minimum between 1 and places),
  constraint camps_ages_check check (age_to >= age_from)
);
create index camps_organization_idx on zaltyko.camps (organization_id, starts_on);
create index camps_names_idx on zaltyko.camps (ends_on) where names_erased_at is null;

create table zaltyko.camp_signups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  camp_id uuid not null,
  submission_id uuid not null,
  -- sent: written, and it holds nothing until somebody presses in the email that it is theirs. in: has a place. waiting: in the line.
  -- out: does not come, because the family or the club said so.
  state text not null check (state in ('sent', 'in', 'waiting', 'out')),
  -- Null once erased, all of them at the same time.
  given_name text check (length(given_name) between 1 and 60),
  birth_year integer check (birth_year between 1900 and 2100),
  contact_name text check (length(contact_name) between 2 and 100),
  contact_email text check (length(contact_email) between 3 and 254),
  contact_phone text check (length(contact_phone) between 3 and 40),
  -- Whether they said that she trains in this club.
  ours boolean not null,
  privacy_consent_version text not null,
  privacy_consent_at timestamptz not null,
  -- What opens the page of this place, and only it. Whoever has it can give the place up.
  key text not null unique check (key ~ '^[0-9a-f]{32}$'),
  turn_at timestamptz not null default now(),
  -- The club writes down that they have paid. Zaltyko charges nothing here.
  paid_on date,
  -- The message that has to go out. Null when there is none.
  mail text check (mail in ('prove', 'place', 'going', 'changed', 'off', 'removed')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (camp_id, submission_id),
  foreign key (organization_id, camp_id) references zaltyko.camps(organization_id, id) on delete cascade,
  constraint camp_signups_names_check check (
    (given_name is null and birth_year is null and contact_name is null and contact_email is null and contact_phone is null and mail is null)
    or (given_name is not null and birth_year is not null and contact_name is not null and contact_email is not null))
);
create index camp_signups_camp_idx on zaltyko.camp_signups (organization_id, camp_id, state, turn_at);
create index camp_signups_mail_idx on zaltyko.camp_signups (updated_at) where mail is not null;

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.camps enable row level security;
alter table zaltyko.camps force row level security;
alter table zaltyko.camp_signups enable row level security;
alter table zaltyko.camp_signups force row level security;
revoke all on table zaltyko.camps, zaltyko.camp_signups from public, anon, authenticated, service_role;

commit;
