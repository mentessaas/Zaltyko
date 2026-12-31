-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Where it is applied: README.md, next to this file.
-- A brake for robots at sign-up. Supabase asks `zaltyko_signup.before_user_created` before it creates an account
-- (Authentication > Hooks > Before User Created): nobody can go around it by calling Supabase without our page.
--
-- From one connection, ten new accounts with e-mail and password in an hour. These never count:
--   * who has an open invitation of a club: thirty families of a meeting share one wifi;
--   * who comes from Google, which keeps robots away by itself and needs no confirmation e-mail of ours.
-- An error in here lets the person in: a brake that breaks must not close the door.
--
-- Of a connection only a fingerprint is kept, and for one day. It has a schema of its own, out of `zaltyko`: it holds
-- nothing of any club, so it is no part of the data that a club takes with it or has erased.
begin;

set local lock_timeout = '3s';

do $signup_guard_preflight$
begin
  if to_regclass('zaltyko.guardian_access_invitations') is null or to_regclass('zaltyko.organization_member_invitations') is null then
    raise exception 'Signup guard candidate requires both tables of invitations; inspect existing schema before promotion';
  end if;
  if to_regnamespace('zaltyko_signup') is not null then
    raise exception 'Signup guard candidate requires the schema zaltyko_signup absent; inspect existing schema before promotion';
  end if;
end;
$signup_guard_preflight$;

create schema zaltyko_signup;
revoke all on schema zaltyko_signup from public, anon, authenticated;

create table zaltyko_signup.attempts (
  id bigint generated always as identity primary key,
  connection_sha256 bytea not null check (length(connection_sha256) = 32),
  attempted_at timestamptz not null default now()
);
create index attempts_connection_idx on zaltyko_signup.attempts (connection_sha256, attempted_at);
create index attempts_attempted_at_idx on zaltyko_signup.attempts (attempted_at);
alter table zaltyko_signup.attempts enable row level security;
alter table zaltyko_signup.attempts force row level security;
revoke all on table zaltyko_signup.attempts from public, anon, authenticated;

create function zaltyko_signup.before_user_created(event jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $before_user_created$
declare
  address inet;
  fingerprint bytea;
  who text := lower(btrim(event -> 'user' ->> 'email'));
begin
  if coalesce(event -> 'user' -> 'app_metadata' ->> 'provider', 'email') <> 'email' then
    return '{}'::jsonb;
  end if;
  if exists (select 1 from zaltyko.guardian_access_invitations as i
              where i.normalized_email = who and i.status = 'pending' and i.expires_at > now())
     or exists (select 1 from zaltyko.organization_member_invitations as i
              where i.normalized_email = who and i.status = 'pending' and i.expires_at > now()) then
    return '{}'::jsonb;
  end if;

  address := (event -> 'metadata' ->> 'ip_address')::inet;
  if address is null then
    return '{}'::jsonb;
  end if;
  -- A house has a whole /64 of IPv6: it counts as one connection.
  if family(address) = 6 then
    address := network(set_masklen(address, 64));
  end if;
  fingerprint := sha256(convert_to(address::text, 'UTF8'));

  -- One at a time for each connection: a hundred at once do not all read «nine».
  perform pg_advisory_xact_lock(hashtextextended(encode(fingerprint, 'hex'), 0));
  delete from zaltyko_signup.attempts where attempted_at < now() - interval '1 day';
  if (select count(*) from zaltyko_signup.attempts
       where connection_sha256 = fingerprint and attempted_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'signup_limit_reached'));
  end if;
  insert into zaltyko_signup.attempts (connection_sha256) values (fingerprint);
  return '{}'::jsonb;
exception when others then
  raise warning 'before_user_created let somebody in: %', sqlstate;
  return '{}'::jsonb;
end;
$before_user_created$;

revoke all on function zaltyko_signup.before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema zaltyko_signup to supabase_auth_admin;
grant execute on function zaltyko_signup.before_user_created(jsonb) to supabase_auth_admin;

commit;
