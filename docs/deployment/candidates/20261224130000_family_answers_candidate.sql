-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- Families answer yes or no to a notice of their club, and hear when a level is passed
-- (docs/producto/avisos-con-respuesta.md). Requires 20261114121500_family_access_notices_candidate.sql.
--
-- Two new tables. On zaltyko.family_notices only two checks change, and they only allow more: a manual notice for a
-- whole site, and the kind `level_passed`. No column changes and no row is touched, so the code from before keeps
-- working with this applied.
begin;

set local lock_timeout = '3s';

do $family_answers_candidate_preflight$
begin
  if to_regclass('zaltyko.family_notices') is null or to_regclass('zaltyko.family_notice_recipients') is null then
    raise exception 'Family answers candidate requires the family notices tables; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.family_notice_questions') is not null or to_regclass('zaltyko.family_notice_athletes') is not null then
    raise exception 'Family answers candidate requires its two relations absent; inspect existing schema before promotion';
  end if;
  if (select count(*) from pg_constraint where conrelid = 'zaltyko.family_notices'::regclass
      and conname in ('family_notices_kind_check', 'family_notices_check')) <> 2 then
    raise exception 'Family answers candidate requires the two checks of zaltyko.family_notices by their known names; inspect existing schema before promotion';
  end if;
end;
$family_answers_candidate_preflight$;

alter table zaltyko.family_notices
  drop constraint family_notices_kind_check,
  drop constraint family_notices_check,
  add constraint family_notices_kind_check
    check (kind in ('session_cancelled', 'session_rescheduled', 'session_substitution', 'manual', 'level_passed')),
  add constraint family_notices_check check (
    -- To one class, to one group, or to the whole site when both are empty.
    (kind = 'manual' and session_id is null and (class_template_id is null or group_id is null))
    or (kind = 'level_passed' and session_id is null and class_template_id is null and group_id is null)
    or (kind in ('session_cancelled', 'session_rescheduled', 'session_substitution')
      and session_id is not null and class_template_id is not null and group_id is null)
  );

-- A notice that asks something. One row per question; without it the notice only tells.
create table zaltyko.family_notice_questions (
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  notice_id uuid not null,
  closes_at timestamptz not null,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (organization_id, notice_id),
  foreign key (organization_id, notice_id) references zaltyko.family_notices(organization_id, id) on delete cascade,
  check (closes_at > created_at)
);

-- Whose notice it is: the gymnasts a question is about, with what their family said, or the one who passed a level.
-- The question is for each gymnast, not for each adult: two parents give one answer.
create table zaltyko.family_notice_athletes (
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  notice_id uuid not null,
  athlete_id uuid not null,
  answer text check (answer in ('yes', 'no')),
  answered_by_guardian_id uuid,
  answered_at timestamptz,
  primary key (organization_id, notice_id, athlete_id),
  foreign key (organization_id, notice_id) references zaltyko.family_notices(organization_id, id) on delete cascade,
  foreign key (organization_id, athlete_id) references zaltyko.athletes(organization_id, id) on delete cascade,
  foreign key (organization_id, answered_by_guardian_id) references zaltyko.guardians(organization_id, id) on delete set null (answered_by_guardian_id),
  check ((answer is null) = (answered_at is null)),
  check (answer is not null or answered_by_guardian_id is null)
);
create index family_notice_athletes_athlete_idx
  on zaltyko.family_notice_athletes(organization_id, athlete_id);

alter table zaltyko.family_notice_questions enable row level security;
alter table zaltyko.family_notice_questions force row level security;
alter table zaltyko.family_notice_athletes enable row level security;
alter table zaltyko.family_notice_athletes force row level security;
revoke all on table zaltyko.family_notice_questions, zaltyko.family_notice_athletes from public, anon, authenticated;
-- No direct-client policy or grant: the server is the only reader and writer.

commit;
