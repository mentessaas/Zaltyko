-- Candidate, not applied anywhere: the element library also takes rhythmic
-- gymnastics (ADR-0029 §12). Needs Elvis's authorization, one environment at a
-- time, and 20261119120000_element_library_candidate.sql installed first.
--
-- It only widens six CHECK constraints: a third edition (fig-rg-2025-2028), a
-- third discipline (rhythmic) with its six apparatus, and points instead of a
-- letter, which is how that Code values an element. No column, no row and no
-- privilege changes, and what is stored is valid before and after.
--
-- Way back, only while there is no rhythmic row: the same two statements with
-- the expressions of 20261119120000_element_library_candidate.sql.
begin;

do $element_library_rhythmic_candidate_preflight$
begin
  if to_regclass('zaltyko.catalog_element_editions') is null or to_regclass('zaltyko.catalog_elements') is null then
    raise exception 'The rhythmic candidate requires 20261119120000_element_library_candidate.sql installed first';
  end if;
  if (select count(*) from pg_constraint
       where contype = 'c'
         and (conrelid, conname) in (
           ('zaltyko.catalog_element_editions'::regclass, 'catalog_element_editions_code_check'),
           ('zaltyko.catalog_element_editions'::regclass, 'catalog_element_editions_discipline_check'),
           ('zaltyko.catalog_element_editions'::regclass, 'catalog_element_editions_code_discipline_check'),
           ('zaltyko.catalog_elements'::regclass, 'catalog_elements_discipline_check'),
           ('zaltyko.catalog_elements'::regclass, 'catalog_elements_apparatus_check'),
           ('zaltyko.catalog_elements'::regclass, 'catalog_elements_value_points_vault_check')
         )) <> 6 then
    raise exception 'The rhythmic candidate expects the six CHECK constraints of the element library; inspect the installed schema';
  end if;
end;
$element_library_rhythmic_candidate_preflight$;

alter table zaltyko.catalog_element_editions
  drop constraint catalog_element_editions_code_check,
  drop constraint catalog_element_editions_discipline_check,
  drop constraint catalog_element_editions_code_discipline_check,
  add constraint catalog_element_editions_code_check
    check (code in ('fig-wag-2025-2028', 'fig-mag-2025-2028', 'fig-rg-2025-2028')),
  add constraint catalog_element_editions_discipline_check
    check (discipline in ('artistic_female', 'artistic_male', 'rhythmic')),
  add constraint catalog_element_editions_code_discipline_check
    check ((code = 'fig-wag-2025-2028' and discipline = 'artistic_female') or (code = 'fig-mag-2025-2028' and discipline = 'artistic_male') or (code = 'fig-rg-2025-2028' and discipline = 'rhythmic'));

alter table zaltyko.catalog_elements
  drop constraint catalog_elements_discipline_check,
  drop constraint catalog_elements_apparatus_check,
  drop constraint catalog_elements_value_points_vault_check,
  add constraint catalog_elements_discipline_check
    check (discipline in ('artistic_female', 'artistic_male', 'rhythmic')),
  add constraint catalog_elements_apparatus_check
    check ((discipline = 'artistic_female' and apparatus in ('vault', 'uneven_bars', 'beam', 'floor')) or (discipline = 'artistic_male' and apparatus in ('floor', 'pommel_horse', 'rings', 'vault', 'parallel_bars', 'high_bar')) or (discipline = 'rhythmic' and apparatus in ('body', 'rope', 'hoop', 'ball', 'clubs', 'ribbon'))),
  add constraint catalog_elements_value_points_vault_check
    check (value_points is null or apparatus = 'vault' or discipline = 'rhythmic');

commit;
