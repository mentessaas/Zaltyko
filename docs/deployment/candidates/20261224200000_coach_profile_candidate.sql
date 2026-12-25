-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment. Goes after 20261224170000_coach_accounts_candidate.sql.
-- The profile of a coach (ADR-0036, slice B): what she writes about herself, the jobs a club says yes to, and
-- which clubs Zaltyko has checked.
--
-- Two new tables. Nothing that exists changes. An entry belongs to a person: it may say which club was asked, and
-- losing that club leaves the entry with her. There is no gymnast, family, group or class, and no text of a club
-- except its own name.
begin;

set local lock_timeout = '3s';

do $coach_profile_candidate_preflight$
begin
  if to_regclass('zaltyko.coach_accounts') is null or to_regclass('zaltyko.organizations') is null then
    raise exception 'Coach profile candidate requires zaltyko.coach_accounts and zaltyko.organizations; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.coach_profile_entries') is not null or to_regclass('zaltyko.club_checks') is not null then
    raise exception 'Coach profile candidate requires zaltyko.coach_profile_entries and zaltyko.club_checks absent; inspect existing schema before promotion';
  end if;
end;
$coach_profile_candidate_preflight$;

-- Zaltyko has looked at who is behind this club, with the name it had that day: under another name it is not checked.
-- Who did it and when it was taken back is in the audit log.
create table zaltyko.club_checks (
  organization_id uuid primary key references zaltyko.organizations(id) on delete cascade,
  checked_name text not null check (length(checked_name) >= 1),
  checked_at timestamptz not null default now()
);

create table zaltyko.coach_profile_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references zaltyko.coach_accounts(user_id) on delete cascade,
  kind text not null check (kind in ('job','qualification','course','event')),
  -- What she did or got. In a job a club was asked about, the name of the club.
  title text not null check (title = btrim(title) and length(title) between 1 and 200),
  place text check (place is null or (place = btrim(place) and length(place) between 1 and 120)),
  -- A year, or a year and its month: nobody remembers the day.
  started_on text check (started_on ~ '^(19[4-9][0-9]|20[0-9]{2})(-(0[1-9]|1[0-2]))?$'),
  ended_on text check (ended_on ~ '^(19[4-9][0-9]|20[0-9]{2})(-(0[1-9]|1[0-2]))?$'),
  -- Only in a job that a club of Zaltyko was asked about.
  organization_id uuid references zaltyko.organizations(id) on delete set null,
  club_answer text check (club_answer in ('waiting','yes','no')),
  asked_at timestamptz,
  answered_at timestamptz,
  -- Whom the club said yes to, with the name it has for her: she can change hers later.
  confirmed_name text check (length(confirmed_name) >= 1),
  revision integer not null default 1 check (revision > 0),
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_request_id),
  check (kind = 'job' or (ended_on is null and club_answer is null)),
  check (ended_on is null or (started_on is not null
    and left(ended_on, least(length(started_on), length(ended_on))) >= left(started_on, least(length(started_on), length(ended_on))))),
  check (organization_id is null or club_answer is not null),
  check ((club_answer is null) = (asked_at is null)),
  check (club_answer is null or started_on is not null),
  check (confirmed_name is null or club_answer = 'yes'),
  check ((answered_at is not null) = coalesce(club_answer in ('yes','no'), false))
);
-- Each time she has been in a club is one job, told apart by when it began.
create unique index coach_profile_entries_club_uq
  on zaltyko.coach_profile_entries(user_id, organization_id, started_on) where organization_id is not null;
create index coach_profile_entries_organization_idx
  on zaltyko.coach_profile_entries(organization_id) where organization_id is not null;

alter table zaltyko.club_checks enable row level security;
alter table zaltyko.club_checks force row level security;
alter table zaltyko.coach_profile_entries enable row level security;
alter table zaltyko.coach_profile_entries force row level security;
revoke all on table zaltyko.club_checks, zaltyko.coach_profile_entries from public, anon, authenticated;
-- No direct-client policy or grant: the server is the only reader and writer.

commit;
