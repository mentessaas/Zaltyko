-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The season of each group (docs/producto/temporada-del-grupo.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. One row for each group that
-- has a season, with the answers of whoever coaches it: level, days, dates, holidays, how many gymnasts there are, the
-- age of the youngest and which exercises come out to nearly all of them. The year itself is not kept: it is made
-- again from the answers. No gymnast is named. It goes with the group and with the academy.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it
-- does not know.
begin;

set local lock_timeout = '3s';

do $group_seasons_candidate_preflight$
begin
  if to_regclass('zaltyko.groups') is null or to_regclass('zaltyko.organization_members') is null then
    raise exception 'Group seasons candidate requires zaltyko.groups and zaltyko.organization_members; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.group_seasons') is not null then
    raise exception 'Group seasons candidate requires zaltyko.group_seasons absent; inspect existing schema before promotion';
  end if;
end;
$group_seasons_candidate_preflight$;

create table zaltyko.group_seasons (
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  group_id uuid not null,
  -- What she answered. Its shape is checked by the app when it is written and when it is read.
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 16000),
  -- The version of those answers: with one the app no longer reads, the season is prepared again.
  rules smallint not null check (rules > 0),
  revision integer not null default 1 check (revision > 0),
  updated_by_member_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, group_id),
  foreign key (organization_id, group_id) references zaltyko.groups(organization_id, id) on delete cascade,
  foreign key (organization_id, updated_by_member_id) references zaltyko.organization_members(organization_id, id)
);
create index group_seasons_member_idx on zaltyko.group_seasons (organization_id, updated_by_member_id);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.group_seasons enable row level security;
alter table zaltyko.group_seasons force row level security;
revoke all on table zaltyko.group_seasons from public, anon, authenticated, service_role;

commit;
