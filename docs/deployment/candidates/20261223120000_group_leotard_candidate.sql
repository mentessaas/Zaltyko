-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- The leotard each group is recognised by: a colour and a cut, chosen by the director.
--
-- Two nullable columns on zaltyko.groups. No row changes, no index, no new grant: the table keeps its forced
-- RLS and its existing policy. `groups.color` exists only in the legacy table public.groups, which the panel
-- does not use.
--
-- A partial installation stops before touching anything: it needs a person to look at it, not a repair.
begin;

set local lock_timeout = '3s';

do $group_leotard_candidate_preflight$
begin
  if to_regclass('zaltyko.groups') is null then
    raise exception 'Group leotard candidate requires zaltyko.groups; inspect existing schema before promotion';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'zaltyko' and table_name = 'groups' and column_name in ('color', 'leotard_cut')
  ) then
    raise exception 'Group leotard candidate requires zaltyko.groups.color and leotard_cut absent; inspect existing schema before promotion';
  end if;
end;
$group_leotard_candidate_preflight$;

-- The cut is a code; its shape and its name in each language live in the app.
alter table zaltyko.groups
  add column color text,
  add column leotard_cut text,
  add constraint groups_color_hex check (color ~ '^#[0-9a-f]{6}$'),
  add constraint groups_leotard_cut_known
    check (leotard_cut in ('v', 'diag', 'wave', 'sun', 'gems', 'band', 'side', 'half'));

commit;
