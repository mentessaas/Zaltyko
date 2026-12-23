-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The monthly plan a gymnast who pays nothing yet gets when she joins a group (ADR-0033).
--
-- One nullable column on zaltyko.groups. No row changes and no new grant: the table keeps its forced RLS and
-- its existing policy. It points to a plan and holds no amount: prices live only in zaltyko.price_plans.
-- `groups.monthly_fee_cents` exists only in the legacy table public.groups, which the panel does not use.
-- Independent of 20261223120000_group_leotard_candidate.sql: either can be applied without the other.
--
-- A partial installation stops before touching anything: it needs a person to look at it, not a repair.
begin;

set local lock_timeout = '3s';

do $group_monthly_fee_candidate_preflight$
begin
  if to_regclass('zaltyko.groups') is null or to_regclass('zaltyko.price_plans') is null then
    raise exception 'Group monthly fee candidate requires zaltyko.groups and zaltyko.price_plans; inspect existing schema before promotion';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'zaltyko' and table_name = 'groups' and column_name = 'monthly_price_plan_id'
  ) then
    raise exception 'Group monthly fee candidate requires zaltyko.groups.monthly_price_plan_id absent; inspect existing schema before promotion';
  end if;
end;
$group_monthly_fee_candidate_preflight$;

-- The key carries the academy, so a group can never point to another academy's plan.
alter table zaltyko.groups
  add column monthly_price_plan_id uuid,
  add constraint groups_monthly_price_plan_fk
    foreign key (organization_id, monthly_price_plan_id)
    references zaltyko.price_plans (organization_id, id)
    on delete set null (monthly_price_plan_id);

create index groups_monthly_price_plan_idx
  on zaltyko.groups (organization_id, monthly_price_plan_id)
  where monthly_price_plan_id is not null;

commit;
