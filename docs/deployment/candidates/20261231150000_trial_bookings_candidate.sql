-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The trial that a family books by itself, and its place in the line when a group is full (docs/producto/reservar-prueba.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. Who asks is in zaltyko.admission_requests and goes
-- with it: here there is no name, no address and no telephone. Whoever tries a class is not a gymnast of the club yet, so nothing is
-- written in athletes, trials or waitlist_entries.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it does not know.
begin;

set local lock_timeout = '3s';

do $trial_bookings_candidate_preflight$
begin
  if to_regclass('zaltyko.admission_requests') is null then
    raise exception 'Trial bookings candidate requires zaltyko.admission_requests (20261110120000)';
  end if;
  if to_regclass('zaltyko.trial_bookings') is not null then
    raise exception 'Trial bookings candidate requires zaltyko.trial_bookings absent; inspect existing schema before promotion';
  end if;
end;
$trial_bookings_candidate_preflight$;

create table zaltyko.trial_bookings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  request_id uuid not null,
  -- Null only when there is nothing to book: the club has to talk with them first.
  group_id uuid,
  session_id uuid,
  sport text check (sport in ('gaf', 'gam', 'gr')),
  experience text not null check (experience in ('none', 'some', 'competed')),
  -- sent: written, and it holds nothing until somebody presses in the email that it is theirs. talk: the club writes. asked: waits for the yes of the club. booked: comes that day. waiting: in the line. offered: a place is kept for
  -- them. accepted: they want it. passed: they did not answer in time. cancelled: they said no. dropped: the club said no, or the class is off.
  state text not null check (state in ('sent', 'talk', 'asked', 'booked', 'waiting', 'offered', 'accepted', 'passed', 'cancelled', 'dropped')),
  -- What opens the page of this booking, and only it. Whoever has it can cancel.
  key text not null unique check (key ~ '^[0-9a-f]{32}$'),
  -- Its turn in the line, and when they said yes to a place.
  turn_at timestamptz not null default now(),
  offered_until timestamptz,
  -- The message that has to go out. Null when there is none.
  mail text check (mail in ('prove', 'booked', 'offered', 'class_off', 'dropped', 'reminder')),
  reminded_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, request_id),
  foreign key (organization_id, request_id) references zaltyko.admission_requests(organization_id, id) on delete cascade,
  foreign key (organization_id, group_id) references zaltyko.groups(organization_id, id) on delete cascade,
  foreign key (organization_id, session_id) references zaltyko.sessions(organization_id, id) on delete set null (session_id),
  constraint trial_bookings_group_check check (state in ('talk', 'dropped') or group_id is not null),
  constraint trial_bookings_offer_check check ((state = 'offered') = (offered_until is not null))
);
create index trial_bookings_group_idx on zaltyko.trial_bookings (organization_id, group_id, state, turn_at);
create index trial_bookings_session_idx on zaltyko.trial_bookings (organization_id, session_id) where session_id is not null;
create index trial_bookings_mail_idx on zaltyko.trial_bookings (updated_at) where mail is not null;

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.trial_bookings enable row level security;
alter table zaltyko.trial_bookings force row level security;
revoke all on table zaltyko.trial_bookings from public, anon, authenticated, service_role;

commit;
