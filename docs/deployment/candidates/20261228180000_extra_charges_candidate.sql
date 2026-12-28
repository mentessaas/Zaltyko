-- CANDIDATE ONLY. Do not apply to staging or production without Elvis's explicit authorization.
-- Not applied in any environment.
-- What a club charges besides the month: enrolment, federation licence, competition, leotard (docs/producto/otros-cobros.md).
--
-- One new table and nothing else: no change to existing tables, rows, roles or grants. The money stays where it was: each
-- of these is an ordinary invoice line with its charge (line_type 'extra_charge'). Here is only what that line is and whose:
-- the gymnast, its kind and its name, and for a licence what the federation charges the club.
--
-- The unique index is the rule of the club: nobody pays the same thing twice. When one that was a mistake is taken back,
-- its row goes and its invoice stays, voided.
--
-- Deploy the code that knows this table before applying it: the return of data of an academy stops at a table it
-- does not know.
begin;

set local lock_timeout = '3s';

do $extra_charges_candidate_preflight$
begin
  if to_regclass('zaltyko.invoice_lines') is null or to_regclass('zaltyko.athletes') is null or to_regclass('zaltyko.organization_members') is null then
    raise exception 'Extra charges candidate requires zaltyko.invoice_lines, zaltyko.athletes and zaltyko.organization_members; inspect existing schema before promotion';
  end if;
  if to_regclass('zaltyko.extra_charges') is not null then
    raise exception 'Extra charges candidate requires zaltyko.extra_charges absent; inspect existing schema before promotion';
  end if;
end;
$extra_charges_candidate_preflight$;

create table zaltyko.extra_charges (
  organization_id uuid not null references zaltyko.organizations(id) on delete cascade,
  invoice_line_id uuid not null,
  athlete_id uuid not null,
  kind text not null check (kind in ('enrolment', 'licence', 'competition', 'kit', 'other')),
  -- As the club and the family read it: «Matrícula 2026-27».
  name text not null check (name = btrim(name) and length(name) between 1 and 80 and name !~ '[[:cntrl:]]'),
  -- What the federation charges the club for this licence, in the currency of its line. Null: not written down.
  federation_cents integer check (federation_cents is null or (federation_cents >= 0 and kind = 'licence')),
  created_by_member_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, invoice_line_id),
  foreign key (organization_id, invoice_line_id) references zaltyko.invoice_lines(organization_id, id) on delete cascade,
  foreign key (organization_id, athlete_id) references zaltyko.athletes(organization_id, id),
  foreign key (organization_id, created_by_member_id) references zaltyko.organization_members(organization_id, id)
);
create unique index extra_charges_once_uq on zaltyko.extra_charges (organization_id, kind, lower(name), athlete_id);
create index extra_charges_athlete_idx on zaltyko.extra_charges (organization_id, athlete_id);
create index extra_charges_member_idx on zaltyko.extra_charges (organization_id, created_by_member_id);

-- No direct-client policy or grant: verified server requests are the only reader and writer.
alter table zaltyko.extra_charges enable row level security;
alter table zaltyko.extra_charges force row level security;
revoke all on table zaltyko.extra_charges from public, anon, authenticated, service_role;

commit;
