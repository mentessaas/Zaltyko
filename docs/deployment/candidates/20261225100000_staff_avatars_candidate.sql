-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The 3D drawing that whoever coaches or runs a club makes of themself (docs/producto/tu-avatar.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. Eight short codes say what
-- it looks like and which tracksuit it wears; there is no picture and no free text. It belongs to a person and not
-- to a club: there is no organization, gymnast or family here. It goes with the account when that is erased.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it
-- does not know.
begin;

set local lock_timeout = '3s';

do $staff_avatars_candidate_preflight$
begin
  if to_regnamespace('zaltyko') is null or to_regclass('auth.users') is null then
    raise exception 'Staff avatars candidate requires the zaltyko schema and auth.users; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.staff_avatars') is not null then
    raise exception 'Staff avatars candidate requires zaltyko.staff_avatars absent; inspect existing schema before promotion';
  end if;
end;
$staff_avatars_candidate_preflight$;

-- The codes are the ones of the app (src/lib/gymnast-avatar/look.ts and src/lib/club-ui/design.ts), which drops
-- the ones it does not know: a new hairstyle needs no change here.
create table zaltyko.staff_avatars (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- The drawing of a woman or of a man.
  body text not null check (body ~ '^[a-z0-9-]{1,20}$'),
  hair text not null check (hair ~ '^[a-z0-9-]{1,20}$'),
  hair_color text not null check (hair_color ~ '^[a-z0-9-]{1,20}$'),
  skin text not null check (skin ~ '^[a-z0-9-]{1,20}$'),
  glasses text not null check (glasses ~ '^[a-z0-9-]{1,20}$'),
  face text not null check (face ~ '^[a-z0-9-]{1,20}$'),
  color text not null check (color ~ '^[a-z0-9-]{1,20}$'),
  cut text not null check (cut ~ '^[a-z0-9-]{1,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.staff_avatars enable row level security;
alter table zaltyko.staff_avatars force row level security;
revoke all on table zaltyko.staff_avatars from public, anon, authenticated, service_role;

commit;
