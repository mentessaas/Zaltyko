-- CANDIDATE ONLY. Not applied anywhere: it needs Elvis's authorization, and before it the table 20261231150000 and the switch
-- ZALTYKO_TRIAL_BOOKING_ENABLED (docs/producto/reservar-prueba.md).
-- Every fifteen minutes it calls /api/cron/trial-bookings: the places that pass to the next family, the reminders of the day before and the
-- messages that did not go out. Only for production: call_cron has the address of zaltyko.com and takes its secret from Vault.
-- To undo it: select cron.unschedule('zaltyko-trial-bookings');
begin;
do $preflight$
begin
  if to_regprocedure('zaltyko_scheduler.call_cron(text)') is null then
    raise exception 'zaltyko_scheduler.call_cron is missing: apply 20261115_pg_cron_avisos.sql first';
  end if;
  if to_regclass('zaltyko.trial_bookings') is null then
    raise exception 'zaltyko.trial_bookings is missing: apply 20261231150000_trial_bookings_candidate.sql first';
  end if;
end;
$preflight$;
select cron.schedule('zaltyko-trial-bookings', '*/15 * * * *', $$select zaltyko_scheduler.call_cron('trial-bookings')$$);
commit;
