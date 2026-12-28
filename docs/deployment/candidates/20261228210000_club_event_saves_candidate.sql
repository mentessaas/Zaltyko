-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment. Goes after 20261228180000_club_events_candidate.sql.
-- Who follows an event between clubs without going to it (docs/architecture/adr/0041-following-an-event.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. A row belongs to a person and not
-- to a club, so it has no organization_id: whoever organises never reads it, and it goes with her account or with the event.
begin;

set local lock_timeout = '3s';

do $club_event_saves_candidate_preflight$
begin
  if to_regclass('zaltyko.club_events') is null then
    raise exception 'Club event saves candidate requires zaltyko.club_events; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.club_event_saves') is not null then
    raise exception 'Club event saves candidate requires zaltyko.club_event_saves absent; inspect existing schema before promotion';
  end if;
end;
$club_event_saves_candidate_preflight$;

create table zaltyko.club_event_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references zaltyko.club_events(id) on delete cascade,
  -- The organiser changed or took away the link after that: she stops reading the event until she opens the new one.
  cut_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index club_event_saves_event_idx on zaltyko.club_event_saves (event_id);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.club_event_saves enable row level security;
alter table zaltyko.club_event_saves force row level security;
revoke all on table zaltyko.club_event_saves from public, anon, authenticated, service_role;

commit;
