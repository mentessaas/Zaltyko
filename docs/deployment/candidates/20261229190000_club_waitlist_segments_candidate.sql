-- CANDIDATE. What kind of club each one of the waiting list is, and how many there are (Elvis, 2026-12-29).
-- The number is the real one: nobody can read anything else of the list from outside.
-- Undo: drop function public.club_waitlist_count(); drop function public.join_club_waitlist(text, text, text, text[], text, text, text);
--       alter table public.club_waitlist drop column sports, drop column country, drop column need;
begin;

alter table public.club_waitlist
  add column sports text[] not null default '{}' check (sports <@ array['femenina', 'masculina', 'ritmica', 'otra']),
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column need text check (need in ('cobros', 'listas', 'familias', 'temporada', 'captar', 'otra'));

create function public.join_club_waitlist(p_email text, p_club text, p_gymnasts text, p_sports text[], p_country text, p_need text, p_website text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.join_club_waitlist(p_email, p_club, p_gymnasts, p_website) then return false; end if;
  -- Only the first time: whoever knows an address does not change what its club said.
  update public.club_waitlist set
    sports = array(select distinct one from unnest(coalesce(p_sports, '{}')) one where one in ('femenina', 'masculina', 'ritmica', 'otra')),
    country = case when p_country ~ '^[A-Z]{2}$' then p_country end,
    need = case when p_need in ('cobros', 'listas', 'familias', 'temporada', 'captar', 'otra') then p_need end
  where lower(email) = v_email and created_at = now();
  return true;
end $$;
revoke all on function public.join_club_waitlist(text, text, text, text[], text, text, text) from public, authenticated;
grant execute on function public.join_club_waitlist(text, text, text, text[], text, text, text) to anon;

create function public.club_waitlist_count() returns integer language sql stable security definer set search_path = '' as
  $$ select count(*)::integer from public.club_waitlist $$;
revoke all on function public.club_waitlist_count() from public, authenticated;
grant execute on function public.club_waitlist_count() to anon;

commit;
