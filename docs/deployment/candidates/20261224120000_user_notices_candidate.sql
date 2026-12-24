-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The bell: what an account has to know, one row per person (docs/producto/campana.md).
--
-- One new table. Nothing that exists changes. A row belongs to an account, not to a club: `organization_id` is
-- null for what concerns the person alone (a course she joined, a job a club confirmed). No text names a
-- gymnast or a family: the notice says what happened and `href` leads to the screen that checks who may see it.
begin;

set local lock_timeout = '3s';

do $user_notices_candidate_preflight$
begin
  if to_regclass('zaltyko.organizations') is null or to_regclass('zaltyko.locations') is null or to_regclass('auth.users') is null then
    raise exception 'User notices candidate requires zaltyko.organizations, zaltyko.locations and auth.users; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.user_notices') is not null then
    raise exception 'User notices candidate requires zaltyko.user_notices absent; inspect existing schema before promotion';
  end if;
end;
$user_notices_candidate_preflight$;

create table zaltyko.user_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references zaltyko.organizations(id) on delete cascade,
  -- The site it is about: whoever loses that site stops seeing it.
  location_id uuid,
  kind text not null check (kind ~ '^[a-z][a-z_]{2,39}$'),
  title text not null check (length(btrim(title)) >= 1 and length(title) <= 140),
  body text not null check (length(btrim(body)) >= 1 and length(body) <= 2000),
  -- A path of this site, never another address.
  href text not null check (href ~ '^/[A-Za-z0-9]' and length(href) <= 300),
  dedupe_key text not null check (dedupe_key ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, dedupe_key),
  foreign key (organization_id, location_id) references zaltyko.locations(organization_id, id) on delete cascade,
  check (location_id is null or organization_id is not null)
);
create index user_notices_user_created_idx
  on zaltyko.user_notices(user_id, created_at desc, id);
create index user_notices_organization_idx
  on zaltyko.user_notices(organization_id, location_id);

alter table zaltyko.user_notices enable row level security;
alter table zaltyko.user_notices force row level security;
revoke all on table zaltyko.user_notices from public, anon, authenticated;
-- No direct-client policy or grant: the server is the only reader and writer.

commit;
