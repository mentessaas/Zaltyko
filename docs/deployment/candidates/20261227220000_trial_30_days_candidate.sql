-- The free trial of Club lasts 30 days, as the public site and the code say.
--
-- Why: the guard of the trials table does not trust the dates it is given and
-- writes its own. It was written in October, when the trial was 7 days, and the
-- price change of November did not touch it: a club that starts today gets 7.
--
-- It changes that number and nothing else: the rest of the function, its owner
-- and its grants stay. No row changes; a trial already started keeps its dates.
-- It can be repeated. To go back: the same with the two numbers swapped.
begin;

do $$
declare
  guard constant regprocedure := 'zaltyko.guard_organization_saas_trial()'::regprocedure;
  body constant text := pg_get_functiondef(guard);
  seven constant text := 'interval ''7 days''';
  thirty constant text := 'interval ''30 days''';
begin
  if position(thirty in body) > 0 and position(seven in body) = 0 then
    return;
  end if;
  if (length(body) - length(replace(body, seven, ''))) / length(seven) <> 1 or position(thirty in body) > 0 then
    raise exception 'trial_30_days: the guard is not the expected one';
  end if;
  execute replace(body, seven, thirty);
end $$;

commit;
