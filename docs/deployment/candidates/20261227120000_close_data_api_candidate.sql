-- Closes the old tables of `public` to whoever talks straight to the data API
-- with the public key and an ordinary session.
--
-- Why: the server connects as `postgres` and checks every permission in code, so
-- it needs none of these grants. But the browser key is public, and 54 tables had
-- a policy that only asks «is it the same club?»: a parent could read the contacts
-- of every other family and a member could write to the plan of the club. And a
-- visitor without an account got every column of a public club, also the ones for
-- Stripe keys, tax id and notes about fraud (all of them empty on 2026-12-27).
--
-- What stays: the few tables that the bell of the old panel listens to, whose
-- policies do look at the role. Read only, and nothing without a session.
-- No row, column or policy changes. It can be repeated.
begin;

do $$
begin
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'close_data_api: run it as the owner of the tables';
  end if;
  if to_regrole('anon') is null or to_regrole('authenticated') is null then
    raise exception 'close_data_api: anon and authenticated expected';
  end if;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- A table created tomorrow starts closed too.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;

-- `revoke all on table` does not take back what was granted column by column.
do $$
declare
  c record;
begin
  for c in
    select a.attrelid::regclass as tab, quote_ident(a.attname) as col, x.privilege_type as privilege, x.grantee::regrole as grantee
    from pg_attribute a
    join pg_class t on t.oid = a.attrelid and t.relnamespace = 'public'::regnamespace
    cross join lateral aclexplode(a.attacl) x
    where x.grantee in ('anon'::regrole, 'authenticated'::regrole)
  loop
    execute format('revoke %s (%s) on %s from %s', c.privilege, c.col, c.tab, c.grantee);
  end loop;
end $$;

-- The bell of the old panel. Its policies ask who the person is, not only of which
-- club; `memberships` is there because the policy of `profiles` reads it.
grant select (id, name, owner_id, tenant_id, is_public, is_suspended, status) on public.academies to authenticated;
grant select on
  public.profiles, public.memberships, public.classes, public.billing_invoices, public.plans, public.notifications
to authenticated;

commit;
