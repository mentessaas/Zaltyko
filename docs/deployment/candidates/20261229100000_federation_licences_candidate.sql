-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The federation licences of a club, year by year: who needs one, what is missing to ask for it, and whether it has arrived
-- (docs/producto/licencias.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. What the family owes for a licence is not
-- here: it is an extra charge of its own (zaltyko.extra_charges, kind 'licence'), found by the gymnast and the name of the charge.
--
-- No paper ever comes in: not the photograph, nor the identity document, nor their numbers. Only whether one is missing.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it
-- does not know.
begin;

set local lock_timeout = '3s';

do $federation_licences_candidate_preflight$
begin
  if to_regclass('zaltyko.athletes') is null or to_regclass('zaltyko.staff_profiles') is null or to_regclass('zaltyko.organization_members') is null then
    raise exception 'Federation licences candidate requires zaltyko.athletes, zaltyko.staff_profiles and zaltyko.organization_members; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.extra_charges') is null then
    raise exception 'Federation licences candidate requires zaltyko.extra_charges (20261228180000): it is where the family owes it';
  end if;
  if to_regclass('zaltyko.federation_licences') is not null then
    raise exception 'Federation licences candidate requires zaltyko.federation_licences absent; inspect existing schema before promotion';
  end if;
end;
$federation_licences_candidate_preflight$;

create table zaltyko.federation_licences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  -- A licence is worth until 31 December, whenever it is asked for.
  year integer not null check (year between 2020 and 2100),
  holder text not null check (holder in ('athlete', 'coach', 'club')),
  athlete_id uuid,
  staff_profile_id uuid,
  -- As its federation calls it: «Autonómica», «Preferente». Only for a gymnast.
  kind text check (kind = btrim(kind) and length(kind) between 1 and 40 and kind !~ '[[:cntrl:]]'),
  -- The name of the extra charge of the family. Null: the club pays for it, and nobody is asked for anything.
  charge_name text check (charge_name = btrim(charge_name) and length(charge_name) between 1 and 80 and charge_name !~ '[[:cntrl:]]'),
  family_cents integer not null default 0 check (family_cents >= 0),
  federation_cents integer not null default 0 check (federation_cents >= 0),
  state text not null default 'missing' check (state in ('missing', 'requested', 'held')),
  -- What has to be chased before asking for it.
  lacks text[] not null default '{}' check (lacks <@ array['photo', 'identity', 'consent', 'certificate']::text[]),
  -- The last day her family was told what is missing.
  told_on date,
  requested_on date,
  held_on date,
  created_by_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, athlete_id) references zaltyko.athletes(organization_id, id) on delete cascade,
  foreign key (organization_id, staff_profile_id) references zaltyko.staff_profiles(organization_id, id) on delete cascade,
  foreign key (organization_id, created_by_member_id) references zaltyko.organization_members(organization_id, id) on delete set null (created_by_member_id),
  constraint federation_licences_who_check check (
    (holder = 'athlete' and athlete_id is not null and staff_profile_id is null and kind is not null)
    or (holder = 'coach' and athlete_id is null and staff_profile_id is not null and kind is null and charge_name is null and family_cents = 0)
    or (holder = 'club' and athlete_id is null and staff_profile_id is null and kind is null and charge_name is null and family_cents = 0)
  ),
  constraint federation_licences_debt_check check ((charge_name is null) = (family_cents = 0)),
  constraint federation_licences_steps_check check (
    (state = 'missing' and requested_on is null and held_on is null)
    or (state = 'requested' and requested_on is not null and held_on is null and lacks = '{}')
    or (state = 'held' and requested_on is not null and held_on is not null and lacks = '{}')
  )
);
-- One for each year: nobody is asked for twice.
create unique index federation_licences_athlete_uq on zaltyko.federation_licences (organization_id, year, athlete_id) where athlete_id is not null;
create unique index federation_licences_coach_uq on zaltyko.federation_licences (organization_id, year, staff_profile_id) where staff_profile_id is not null;
create unique index federation_licences_club_uq on zaltyko.federation_licences (organization_id, year) where holder = 'club';
create index federation_licences_athlete_idx on zaltyko.federation_licences (organization_id, athlete_id);
create index federation_licences_coach_idx on zaltyko.federation_licences (organization_id, staff_profile_id);
create index federation_licences_member_idx on zaltyko.federation_licences (organization_id, created_by_member_id);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.federation_licences enable row level security;
alter table zaltyko.federation_licences force row level security;
revoke all on table zaltyko.federation_licences from public, anon, authenticated, service_role;

commit;
