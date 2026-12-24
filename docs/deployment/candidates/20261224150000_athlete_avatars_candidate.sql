-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The 3D gymnast a girl makes for her profile, kept in the account of her family (docs/producto/mi-gimnasta.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. Five short codes say what
-- she looks like; there is no picture and no free text. One row for each gymnast, and only where a family saved it.
--
-- She leaves with the gymnast, with the academy and with the account that saved her, because that account is the
-- one that agreed. The two `shown_to_club` columns say who let the club see her and when: without that account, or
-- once it may not see the gymnast any more, the club does not see her either.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it
-- does not know.
--
-- A partial installation stops before touching anything: it needs a person to look at it, not a repair.
begin;

set local lock_timeout = '3s';

do $athlete_avatars_candidate_preflight$
begin
  if to_regclass('zaltyko.athletes') is null or to_regclass('zaltyko.organizations') is null then
    raise exception 'Athlete avatars candidate requires zaltyko.athletes and zaltyko.organizations; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.athlete_avatars') is not null then
    raise exception 'Athlete avatars candidate requires zaltyko.athlete_avatars absent; inspect existing schema before promotion';
  end if;
end;
$athlete_avatars_candidate_preflight$;

-- The codes are the ones of the app (src/lib/gymnast-avatar/look.ts), which drops the ones it does not know:
-- a new hairstyle needs no change here.
create table zaltyko.athlete_avatars (
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  athlete_id uuid not null,
  hair text not null check (hair ~ '^[a-z0-9-]{1,20}$'),
  hair_color text not null check (hair_color ~ '^[a-z0-9-]{1,20}$'),
  skin text not null check (skin ~ '^[a-z0-9-]{1,20}$'),
  glasses text not null check (glasses ~ '^[a-z0-9-]{1,20}$'),
  bow text not null check (bow ~ '^[a-z0-9-]{1,20}$'),
  saved_by_user_id uuid not null references auth.users(id) on delete cascade,
  shown_to_club_at timestamptz,
  shown_to_club_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (shown_to_club_by_user_id is null or shown_to_club_at is not null),
  primary key (organization_id, athlete_id),
  foreign key (organization_id, athlete_id) references zaltyko.athletes(organization_id, id) on delete cascade
);

create index athlete_avatars_saved_by_idx on zaltyko.athlete_avatars (saved_by_user_id);
create index athlete_avatars_shown_by_idx on zaltyko.athlete_avatars (shown_to_club_by_user_id);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.athlete_avatars enable row level security;
alter table zaltyko.athlete_avatars force row level security;
revoke all on table zaltyko.athlete_avatars from public, anon, authenticated, service_role;

commit;
