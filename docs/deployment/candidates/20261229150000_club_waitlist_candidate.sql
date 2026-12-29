-- CANDIDATE. The list of clubs that want to know when the application opens again, while it is paused (Elvis, 2026-12-29).
-- The static page has no server: whoever visits it can only call join_club_waitlist(). Nobody can read the table from outside.
-- Undo: drop function public.join_club_waitlist(text, text, text, text); drop table public.club_waitlist;
begin;

create table public.club_waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 5 and 254),
  club text not null check (char_length(club) between 1 and 120),
  gymnasts text check (gymnasts in ('hasta-30', '31-100', 'mas-de-100')),
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index club_waitlist_email on public.club_waitlist (lower(email));
alter table public.club_waitlist enable row level security;
revoke all on public.club_waitlist from public, anon, authenticated;

-- True when it is on the list, also if it already was: nobody learns whether an address is there.
create function public.join_club_waitlist(p_email text, p_club text, p_gymnasts text, p_website text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_club text := btrim(regexp_replace(coalesce(p_club, ''), '[[:cntrl:]]', ' ', 'g'));
begin
  -- A field that no person sees.
  if coalesce(p_website, '') <> '' then return true; end if;
  if char_length(v_email) > 254 or v_email !~ '^[^\s@<>",;:]+@[^\s@<>",;:]+\.[^\s@<>",;:]{2,}$' or char_length(v_club) not between 1 and 120 then return false; end if;
  -- Six months, as the privacy page says.
  delete from public.club_waitlist where created_at < now() - interval '6 months';
  if (select count(*) from public.club_waitlist where created_at > now() - interval '1 day') >= 300 then return false; end if;
  insert into public.club_waitlist (email, club, gymnasts)
  values (v_email, v_club, case when p_gymnasts in ('hasta-30', '31-100', 'mas-de-100') then p_gymnasts end)
  on conflict (lower(email)) do nothing;
  return true;
end $$;
revoke all on function public.join_club_waitlist(text, text, text, text) from public, authenticated;
grant execute on function public.join_club_waitlist(text, text, text, text) to anon;

commit;
