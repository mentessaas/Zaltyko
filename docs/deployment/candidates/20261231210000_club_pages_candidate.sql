-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The page of a club (docs/architecture/adr/0042-open-events-and-the-page-of-a-club.md): what it tells of itself, who finds it and who writes to it.
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. Facts of a club and never of a person, unless the direction writes
-- its own telephone or email. It goes with the club.
begin;

set local lock_timeout = '3s';

do $club_pages_candidate_preflight$
begin
  if to_regclass('zaltyko.organizations') is null then
    raise exception 'Club pages candidate requires zaltyko.organizations; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.club_pages') is not null then
    raise exception 'Club pages candidate requires zaltyko.club_pages absent; inspect existing schema before promotion';
  end if;
end;
$club_pages_candidate_preflight$;

create table zaltyko.club_pages (
  organization_id uuid primary key references zaltyko.organizations(id) on delete cascade,
  -- Its address. It does not change with the name of the club: somebody has it on a poster.
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 80),
  city text not null check (city = btrim(city) and length(city) between 1 and 80),
  region text check (region = btrim(region) and length(region) between 1 and 80),
  about text check (length(about) between 1 and 400),
  website text check (website ~ '^https://' and length(website) <= 200),
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  phone text check (length(phone) between 6 and 30),
  email text check (email like '%_@_%' and length(email) <= 254),
  shows_phone boolean not null default false,
  shows_email boolean not null default false,
  found_by text not null default 'nobody' check (found_by in ('nobody','clubs','everybody')),
  written_by text not null default 'nobody' check (written_by in ('nobody','clubs','everybody')),
  revision integer not null default 1 check (revision > 0),
  -- Zaltyko took it away.
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.club_pages enable row level security;
alter table zaltyko.club_pages force row level security;
revoke all on table zaltyko.club_pages from public, anon, authenticated, service_role;

commit;
