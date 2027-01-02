-- CANDIDATE ONLY. Not applied anywhere: it needs Elvis's authorization, and before it the tables 20261231220000 and the switch
-- ZALTYKO_CAMPS_ENABLED (docs/producto/campus.md).
-- Every fifteen minutes it calls /api/cron/camps: the messages that did not go out. Only for production: call_cron has the address of zaltyko.com
-- and takes its secret from Vault. To undo it: select cron.unschedule('zaltyko-camps');
begin;
do $preflight$
begin
  if to_regprocedure('zaltyko_scheduler.call_cron(text)') is null then
    raise exception 'zaltyko_scheduler.call_cron is missing: apply 20261115_pg_cron_avisos.sql first';
  end if;
  if to_regclass('zaltyko.camp_signups') is null then
    raise exception 'zaltyko.camp_signups is missing: apply 20261231220000_camps_candidate.sql first';
  end if;
end;
$preflight$;
select cron.schedule('zaltyko-camps', '*/15 * * * *', $$select zaltyko_scheduler.call_cron('camps')$$);
commit;
