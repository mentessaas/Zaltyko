-- APLICADO en producción el 23-12-2026 con permiso de Elvis; en staging, no.
-- Cambiarlo o aplicarlo en staging requiere autorización expresa de Elvis.
--
-- Trabajo de pg_cron que alarga el calendario: una vez al día, a las 02:45 UTC
-- (03:45 en Madrid en invierno, 04:45 en verano; 20:45 del día anterior en
-- Ciudad de México), llama a /api/cron/session-horizon. Una clase nace con 120
-- días de sesiones; la ruta genera más cuando quedan menos de 60. Sin este
-- trabajo, un club se queda sin clases en el calendario a los cuatro meses y no
-- puede pasar lista. No envía nada a nadie y responde solo contadores.
--
-- Este archivo es SOLO para producción: usa zaltyko_scheduler.call_cron de
-- 20261115_pg_cron_avisos.sql, que tiene fija la URL https://zaltyko.com. En
-- staging se programa con la función propia de staging que describe
-- docs/deployment/scheduler/README.md, con el mismo nombre de ruta.
--
-- Sin secretos: el token lo pone call_cron desde Vault (zaltyko_cron_secret).
-- Se puede volver a ejecutar: cron.schedule con el mismo nombre actualiza el
-- trabajo existente en vez de crear otro.
-- Vuelta atrás: select cron.unschedule('zaltyko-session-horizon');
begin;
do $preflight$
begin
  if to_regprocedure('zaltyko_scheduler.call_cron(text)') is null then
    raise exception 'falta zaltyko_scheduler.call_cron: aplicar antes 20261115_pg_cron_avisos.sql';
  end if;
end;
$preflight$;
select cron.schedule('zaltyko-session-horizon', '45 2 * * *', $$select zaltyko_scheduler.call_cron('session-horizon')$$);
commit;
