-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment. Goes after 20261228210000_club_event_saves_candidate.sql.
-- Open events (docs/architecture/adr/0042-open-events-and-the-page-of-a-club.md): an event may be of a coach, its organiser says who sees it and who may
-- go, people sign up, and it has documents.
--
-- Eight columns in zaltyko.club_events, where organization_id stops being compulsory, one in club_event_changes that does too, three new tables and a
-- private bucket. Every event that is there stays as it is: only with the link, and only for clubs. Publish the code that knows them first: the one
-- before it does not find the events with these columns.
begin;

set local lock_timeout = '3s';

do $open_events_candidate_preflight$
begin
  if to_regclass('zaltyko.club_events') is null or to_regclass('zaltyko.club_event_saves') is null then
    raise exception 'Open events candidate requires zaltyko.club_events and zaltyko.club_event_saves; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.club_event_people') is not null or to_regclass('zaltyko.club_event_files') is not null
     or to_regclass('zaltyko.club_event_trash') is not null
     or exists (select 1 from information_schema.columns where table_schema='zaltyko' and table_name='club_events' and column_name='owner_user_id') then
    raise exception 'Open events candidate requires its columns and tables absent; inspect existing schema before promotion';
  end if;
end;
$open_events_candidate_preflight$;

alter table zaltyko.club_events
  alter column organization_id drop not null,
  -- A coach by herself: the event goes with her account.
  add column owner_user_id uuid references auth.users(id) on delete cascade,
  add column owner_name text check (owner_name = btrim(owner_name) and length(owner_name) between 1 and 120),
  add column seen_by text not null default 'link' check (seen_by in ('link','inside','everybody')),
  add column for_clubs boolean not null default true,
  add column for_people boolean not null default false,
  -- Zaltyko took it away, or looked at it and it is fine.
  add column hidden_at timestamptz,
  add column reviewed_at timestamptz,
  add column files_erased_at timestamptz,
  add constraint club_events_one_owner_ck check ((organization_id is null) <> (owner_user_id is null) and (owner_user_id is null) = (owner_name is null)),
  -- Without a club there is nobody who answers for the names of gymnasts.
  add constraint club_events_coach_ck check (owner_user_id is null or (kind in ('course','show') and not for_clubs)),
  add constraint club_events_somebody_ck check (for_clubs or for_people);
create unique index club_events_owner_request_uq on zaltyko.club_events (owner_user_id, client_request_id) where owner_user_id is not null;
create index club_events_seen_idx on zaltyko.club_events (starts_on) where seen_by <> 'link' and status <> 'cancelled' and hidden_at is null;

-- What changed in the event of a coach has no club either.
alter table zaltyko.club_event_changes
  alter column organization_id drop not null,
  add constraint club_event_changes_event_fk foreign key (event_id) references zaltyko.club_events(id) on delete cascade;

-- A person of age who goes by herself. Only the organiser reads her name, until thirty days after.
create table zaltyko.club_event_people (
  event_id uuid not null references zaltyko.club_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index club_event_people_user_idx on zaltyko.club_event_people (user_id);

create table zaltyko.club_event_files (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references zaltyko.club_events(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 80),
  content_type text not null check (content_type in ('application/pdf','audio/mpeg')),
  bytes integer not null check (bytes between 1 and 5242880),
  -- Only for whoever goes: a list, an order of passing.
  only_going boolean not null default false,
  created_at timestamptz not null default now()
);
create index club_event_files_event_idx on zaltyko.club_event_files (event_id);

-- The row of a file may go before the file: with its club, its coach or the daily run. What is left in the storage is written here and deleted after.
create table zaltyko.club_event_trash (
  path text primary key check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|mp3)$'),
  created_at timestamptz not null default now()
);
create function zaltyko.club_event_file_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into zaltyko.club_event_trash (path)
    values (old.event_id::text || '/' || old.id::text || case old.content_type when 'application/pdf' then '.pdf' else '.mp3' end)
    on conflict do nothing;
  return old;
end;
$$;
revoke all on function zaltyko.club_event_file_gone() from public, anon, authenticated, service_role;
create trigger club_event_file_gone after delete on zaltyko.club_event_files for each row execute function zaltyko.club_event_file_gone();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-files', 'event-files', false, 5242880, array['application/pdf', 'audio/mpeg'])
on conflict (id) do update
set name = excluded.name, public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists event_files_server_only on storage.objects;
create policy event_files_server_only on storage.objects as restrictive for all to public
  using (bucket_id <> 'event-files') with check (bucket_id <> 'event-files');

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.club_event_people enable row level security;
alter table zaltyko.club_event_people force row level security;
alter table zaltyko.club_event_files enable row level security;
alter table zaltyko.club_event_files force row level security;
alter table zaltyko.club_event_trash enable row level security;
alter table zaltyko.club_event_trash force row level security;
revoke all on table zaltyko.club_event_people, zaltyko.club_event_files, zaltyko.club_event_trash from public, anon, authenticated, service_role;

commit;
