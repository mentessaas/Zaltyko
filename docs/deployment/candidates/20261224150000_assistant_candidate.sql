-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The included assistant (docs/architecture/adr/0035-ai-layer-in-three-doors.md): who accepted it and what it has cost.
--
-- Two new tables. Nothing that exists changes. Neither holds a prompt, an answer, a name or the id of a gymnast.
-- - zaltyko.assistant_settings: one row per academy that has ever accepted. `suspended_at` is Zaltyko's own stop for one
--   academy. `uses` and `cost_micros` belong to `month`.
-- - zaltyko_domain_private.assistant_budget: what everybody together has spent in a month, in millionths of a dollar.
--   Clubs that pay and clubs that do not have separate purses. It belongs to no academy, so it is not next to theirs.
-- Each use also writes two lines in zaltyko.audit_log, which already exists.
begin;

set local lock_timeout = '3s';

do $assistant_candidate_preflight$
begin
  if current_setting('server_version_num')::integer < 150000 then
    raise exception 'Assistant candidate requires PostgreSQL 15 or later';
  end if;
  if to_regclass('zaltyko.organizations') is null or to_regclass('zaltyko.organization_members') is null or to_regclass('zaltyko.audit_log') is null
     or to_regnamespace('zaltyko_domain_private') is null then
    raise exception 'Assistant candidate requires zaltyko.organizations, organization_members, audit_log and the schema zaltyko_domain_private; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.assistant_settings') is not null or to_regclass('zaltyko_domain_private.assistant_budget') is not null then
    raise exception 'Assistant candidate requires its tables absent; inspect existing schema before promotion';
  end if;
end;
$assistant_candidate_preflight$;

create table zaltyko.assistant_settings (
  organization_id uuid primary key references zaltyko.organizations(id) on delete cascade,
  accepted_at timestamptz,
  accepted_by_member_id uuid,
  -- The date of the text, who gets what is written and whether photos go too: «2026-12-24:bedrock-eu+photo».
  accepted_version text check (accepted_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}:[a-z+-]{3,30}$'),
  suspended_at timestamptz,
  month date not null default date_trunc('month', now() at time zone 'UTC')::date check (extract(day from month) = 1),
  uses integer not null default 0 check (uses >= 0),
  cost_micros bigint not null default 0 check (cost_micros >= 0),
  updated_at timestamptz not null default now(),
  -- Who accepted may leave the academy; that it was accepted stays.
  constraint assistant_settings_accepted_by_fk foreign key (organization_id, accepted_by_member_id)
    references zaltyko.organization_members(organization_id, id) on delete set null (accepted_by_member_id),
  constraint assistant_settings_accepted_check check ((accepted_at is null) = (accepted_version is null))
);
create index assistant_settings_accepted_by_idx on zaltyko.assistant_settings(organization_id, accepted_by_member_id);

create table zaltyko_domain_private.assistant_budget (
  month date not null check (extract(day from month) = 1),
  pool text not null check (pool in ('paid', 'free')),
  cost_micros bigint not null default 0 check (cost_micros >= 0),
  primary key (month, pool)
);

alter table zaltyko.assistant_settings enable row level security;
alter table zaltyko.assistant_settings force row level security;
alter table zaltyko_domain_private.assistant_budget enable row level security;
alter table zaltyko_domain_private.assistant_budget force row level security;
revoke all on table zaltyko.assistant_settings, zaltyko_domain_private.assistant_budget from public, anon, authenticated;
-- No direct-client policy or grant: the server is the only reader and writer.

commit;

-- To undo it (what was accepted and spent is lost; the lines of the audit log stay):
-- drop table zaltyko.assistant_settings, zaltyko_domain_private.assistant_budget;
