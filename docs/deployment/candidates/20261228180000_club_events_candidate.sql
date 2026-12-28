-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment. Goes after 20261224200000_coach_profile_candidate.sql, which brings club_checks:
-- only a club that Zaltyko has checked can open an event.
-- Events between clubs (docs/architecture/adr/0038-events-between-clubs.md, slice A) and what a competition needs on top of them:
-- programme, judges, order of passing and results (0039-competitions-between-clubs.md).
--
-- Six new tables and nothing else: no change to existing tables, rows, roles or grants. They are the first ones where
-- one club reads something that another one wrote. `organization_id` is the club that organises in the event, its
-- categories and its changes, and the club that JOINED in the participations and the entries. No other column names a
-- club: closing one deletes by that column (20261228120000_club_closure_candidate.sql).
--
-- Of a gymnast only her name, surnames, year of birth, category, team, coach, order and scores are written. Thirty days after
-- the event the names are emptied and the scores are deleted. Deploy the code that knows these tables before applying it: the return of data of an academy stops
-- at a table it does not know.
begin;

set local lock_timeout = '3s';

do $club_events_candidate_preflight$
begin
  if to_regclass('zaltyko.athletes') is null or to_regclass('zaltyko.organization_members') is null
     or to_regclass('zaltyko.club_checks') is null then
    raise exception 'Club events candidate requires zaltyko.athletes, zaltyko.organization_members and zaltyko.club_checks; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.club_events') is not null or to_regclass('zaltyko.club_event_categories') is not null
     or to_regclass('zaltyko.club_event_changes') is not null or to_regclass('zaltyko.club_event_clubs') is not null
     or to_regclass('zaltyko.club_event_entries') is not null or to_regclass('zaltyko.club_event_scores') is not null then
    raise exception 'Club events candidate requires its six tables absent; inspect existing schema before promotion';
  end if;
end;
$club_events_candidate_preflight$;

create table zaltyko.club_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  kind text not null check (kind in ('friendly','competition','show','camp','course')),
  -- Artistic women, artistic men or rhythmic: the order, the teams and the results are not the same. Null: a show, a course.
  discipline text check (discipline in ('gaf','gam','gr')),
  title text not null check (title = btrim(title) and length(title) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  starts_at time,
  -- Of the club that organises: the closing day ends at its midnight.
  time_zone text not null check (length(time_zone) between 1 and 64),
  place text not null check (place = btrim(place) and length(place) between 1 and 200),
  closes_on date not null,
  price_cents integer check (price_cents between 1 and 10000000),
  -- Rhythmic: what a group pays, instead of each of its gymnasts.
  team_price_cents integer check (team_price_cents between 1 and 10000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  places integer check (places between 1 and 2000),
  -- Of each club that goes.
  club_places integer check (club_places between 1 and 200),
  details text check (length(details) between 1 and 1500),
  contact text check (length(contact) between 1 and 120),
  -- Each club brings a judge: which ones have not said who is shown to the organiser.
  asks_judge boolean not null default false,
  -- Artistic: how many scores of a team count in each apparatus.
  team_counts smallint not null default 3 check (team_counts between 1 and 6),
  status text not null default 'open' check (status in ('open','closed','cancelled')),
  -- The secret of the link, as it is: the organiser has to see it again, and it opens a poster and the door to join,
  -- never a name. Null: the event has no link.
  link_token text unique check (link_token ~ '^[A-Za-z0-9_-]{43}$'),
  revision integer not null default 1 check (revision > 0),
  -- From then on each club reads when its own gymnasts pass, and how they did.
  order_published_at timestamptz,
  results_published_at timestamptz,
  -- The daily run emptied the names of its gymnasts.
  names_erased_at timestamptz,
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, client_request_id),
  check (ends_on >= starts_on),
  check (closes_on <= starts_on)
);
create index club_events_erase_idx on zaltyko.club_events (ends_on) where names_erased_at is null;

create table zaltyko.club_event_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  event_id uuid not null,
  name text not null check (name = btrim(name) and length(name) between 1 and 80),
  born_from smallint check (born_from between 1930 and 2100),
  born_to smallint check (born_to between 1930 and 2100),
  places integer check (places between 1 and 2000),
  -- What is scored: «Suelo», «Salto»; «Manos libres», «Aro». Empty: there are no scores.
  programme text[] not null default '{}' check (cardinality(programme) <= 8 and array_position(programme, null) is null and octet_length(array_to_string(programme, ',')) <= 700),
  -- Places are given. Without it, the little ones only get their scores.
  ranked boolean not null default true,
  -- Artistic: they rotate in so many groups, each from another apparatus.
  groups smallint not null default 1 check (groups between 1 and 8),
  -- How many passed when the order was shown: the groups of who has read hers do not move when somebody leaves or arrives.
  pass_of smallint check (pass_of between 1 and 9999),
  passes_on date,
  passes_at time,
  position smallint not null check (position between 0 and 99),
  unique (event_id, id),
  foreign key (organization_id, event_id) references zaltyko.club_events(organization_id, id) on delete cascade,
  check (born_from is null or born_to is null or born_from <= born_to)
);
create index club_event_categories_event_idx on zaltyko.club_event_categories (organization_id, event_id);

-- What the clubs had already read and is no longer so: values of the poster, never a club or a person.
create table zaltyko.club_event_changes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  event_id uuid not null,
  changes jsonb not null check (jsonb_typeof(changes) = 'array' and octet_length(changes::text) <= 4000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, event_id) references zaltyko.club_events(organization_id, id) on delete cascade
);
create index club_event_changes_event_idx on zaltyko.club_event_changes (organization_id, event_id, created_at);

-- A club that joined. The one that organises may join too, with its own gymnasts.
create table zaltyko.club_event_clubs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  event_id uuid not null references zaltyko.club_events(id) on delete cascade,
  -- Its direction read which data are sent and to whom, and said that it may. Asked again when any of these changes.
  confirmed_by_member_id uuid,
  confirmed_at timestamptz,
  confirmed_version text,
  confirmed_organiser text,
  paid_at timestamptz,
  -- Name and level of the judge that it brings. An adult, and emptied with the rest.
  judge text check (length(judge) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (event_id, organization_id),
  unique (organization_id, event_id, id),
  foreign key (organization_id, confirmed_by_member_id) references zaltyko.organization_members(organization_id, id),
  check ((confirmed_at is null) = (confirmed_by_member_id is null)
    and (confirmed_at is null) = (confirmed_version is null)
    and (confirmed_at is null) = (confirmed_organiser is null))
);
create index club_event_clubs_member_idx on zaltyko.club_event_clubs (organization_id, confirmed_by_member_id);

create table zaltyko.club_event_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  event_id uuid not null,
  event_club_id uuid not null,
  category_id uuid not null,
  -- Her file in her club. Only her club reads it, and erasing it erases her from the event.
  athlete_id uuid,
  given_name text check (length(given_name) between 1 and 200),
  family_name text check (length(family_name) between 1 and 200),
  birth_year smallint check (birth_year between 1930 and 2100),
  coach_name text check (length(coach_name) between 1 and 401),
  -- The group of rhythmic, which passes and is scored as one, or the team of artistic, which adds the best scores of its gymnasts.
  team text check (team = btrim(team) and length(team) between 1 and 60),
  pass_order smallint check (pass_order between 1 and 9999),
  status text not null default 'sent' check (status in ('sent','accepted','refused','withdrawn')),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, event_id, id),
  -- All of her or nothing: emptied, only the club, the category and what happened are left.
  constraint club_event_entries_names_ck check (
    (given_name is not null and family_name is not null and birth_year is not null)
    or (given_name is null and family_name is null and birth_year is null and coach_name is null and athlete_id is null)
  ),
  foreign key (organization_id, event_id, event_club_id)
    references zaltyko.club_event_clubs(organization_id, event_id, id) on delete cascade,
  foreign key (event_id, category_id) references zaltyko.club_event_categories(event_id, id) on delete cascade,
  foreign key (organization_id, athlete_id) references zaltyko.athletes(organization_id, id) on delete cascade
);
-- One score of a gymnast in one line of the programme of her category, in thousandths.
create table zaltyko.club_event_scores (
  organization_id uuid not null,
  event_id uuid not null,
  entry_id uuid not null,
  line smallint not null check (line between 0 and 7),
  score integer not null check (score between 0 and 999999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (entry_id, line),
  foreign key (organization_id, event_id, entry_id) references zaltyko.club_event_entries(organization_id, event_id, id) on delete cascade
);
create index club_event_scores_event_idx on zaltyko.club_event_scores (organization_id, event_id, entry_id);

create unique index club_event_entries_athlete_uq
  on zaltyko.club_event_entries (event_id, category_id, athlete_id) where athlete_id is not null;
create index club_event_entries_club_idx on zaltyko.club_event_entries (organization_id, event_id, event_club_id);
create index club_event_entries_athlete_idx on zaltyko.club_event_entries (organization_id, athlete_id) where athlete_id is not null;

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.club_events enable row level security;
alter table zaltyko.club_events force row level security;
alter table zaltyko.club_event_categories enable row level security;
alter table zaltyko.club_event_categories force row level security;
alter table zaltyko.club_event_changes enable row level security;
alter table zaltyko.club_event_changes force row level security;
alter table zaltyko.club_event_clubs enable row level security;
alter table zaltyko.club_event_clubs force row level security;
alter table zaltyko.club_event_entries enable row level security;
alter table zaltyko.club_event_entries force row level security;
alter table zaltyko.club_event_scores enable row level security;
alter table zaltyko.club_event_scores force row level security;
revoke all on table zaltyko.club_events, zaltyko.club_event_categories, zaltyko.club_event_changes,
  zaltyko.club_event_clubs, zaltyko.club_event_entries, zaltyko.club_event_scores from public, anon, authenticated, service_role;

commit;
