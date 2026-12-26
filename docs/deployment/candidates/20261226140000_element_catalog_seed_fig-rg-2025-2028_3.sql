-- CANDIDATE ONLY. Semilla de la biblioteca de elementos: edición fig-rg-2025-2028, tanda 3.
-- No aplicado en ningún entorno. Requiere autorización de Elvis para cada entorno
-- (sandbox, staging o producción) antes de aplicarse.
-- Generado por scripts/element-library/build-seed.ts desde
-- src/modules/element-library/data/editions.json y data/fig-rg-2025-2028/*.json.
-- No editar a mano: tests/element-library-data-files.test.ts exige que coincida
-- con lo que genera el script.
-- Contenido: la edición y 33 elementos (body).
-- Semántica: crea o actualiza la edición por code sin bajar nunca una edición
-- retirada, y crea o actualiza los elementos de la tanda por (edition_id,
-- element_key). Nunca escribe withdrawn_at ni withdrawn_reason (una retirada
-- sobrevive a cualquier semilla), nunca devuelve un elemento revisado a
-- borrador y aborta sin cambiar nada si un elemento revisado cambiaría sin un
-- reviewed_on posterior al guardado. Repetirla con los mismos datos no cambia
-- ninguna fila. Requiere 20261119120000_element_library_candidate.sql.
-- Y, por ser de rítmica, 20261226120000_element_library_rhythmic_candidate.sql.

begin;

do $element_catalog_seed_preflight$
begin
  if to_regclass('zaltyko.catalog_element_editions') is null
     or to_regclass('zaltyko.catalog_elements') is null then
    raise exception 'Element catalog seed requires zaltyko.catalog_element_editions and zaltyko.catalog_elements; apply 20261119120000_element_library_candidate.sql first';
  end if;
end;
$element_catalog_seed_preflight$;

insert into zaltyko.catalog_element_editions
  (code, discipline, cycle_start, cycle_end, title, document_url, cover_date, status)
values
  ('fig-rg-2025-2028', 'rhythmic', 2025, 2028, 'Código de Puntuación de Gimnasia Rítmica 2025-2028', 'https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20RG%20Code%20of%20Points%202025-2028%20-%20valid%20from%201st%20April%202025.pdf', '2025-02-06'::date, 'published')
on conflict (code) do update set
  discipline = excluded.discipline,
  cycle_start = excluded.cycle_start,
  cycle_end = excluded.cycle_end,
  title = excluded.title,
  document_url = excluded.document_url,
  cover_date = excluded.cover_date,
  status = case when catalog_element_editions.status = 'retired' then 'retired' else excluded.status end,
  updated_at = now()
where (catalog_element_editions.discipline, catalog_element_editions.cycle_start,
       catalog_element_editions.cycle_end, catalog_element_editions.title,
       catalog_element_editions.document_url, catalog_element_editions.cover_date,
       catalog_element_editions.status)
  is distinct from (excluded.discipline, excluded.cycle_start, excluded.cycle_end,
       excluded.title, excluded.document_url, excluded.cover_date,
       case when catalog_element_editions.status = 'retired' then 'retired' else excluded.status end);

create temporary table element_catalog_seed_rows (
  element_key text primary key,
  apparatus text not null,
  element_group text not null,
  value_letter text,
  value_points numeric(4,2),
  fig_reference text,
  name text not null,
  short_name text not null,
  description text,
  source_page integer not null,
  source_checked_on date not null,
  drafted_by text not null,
  drafted_on date not null,
  batch integer not null,
  review_status text not null,
  reviewed_on date
) on commit drop;

insert into pg_temp.element_catalog_seed_rows
  (element_key, apparatus, element_group, value_letter, value_points, fig_reference, name, short_name, description, source_page, source_checked_on, drafted_by, drafted_on, batch, review_status, reviewed_on)
values
  ('rgr_passe', 'body', '3', null, 0.10, '3.101', 'Giro en passé', 'Giro en passé', 'La gimnasta gira en relevé con la pierna libre en passé, delante o en lateral, y el muslo a la horizontal. Esa pierna no se abre en todo el giro; en el fouetté en passé, en cambio, sale estirada en lateral, con plié, entre una repetición y la siguiente.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_spiral', 'body', '3', null, 0.30, '3.203', 'Giro en espiral (tonneau)', 'Giro en espiral (tonneau)', 'Aquí el cuerpo no guarda una sola forma: girando en relevé, se flexiona atrás, cabeza incluida, y enseguida se recoge adelante, una vez por vuelta, y el conjunto parece una espiral. El pie de la pierna libre va donde quiera, cerca de la rodilla o más abajo.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_leg_front_bent', 'body', '3', null, 0.10, '3.301', 'Giro con la pierna adelante un poco doblada', 'Giro pierna adelante doblada', 'Se reconoce por la rodilla de la pierna libre, un poco doblada, 30°. Esa pierna va delante, a la horizontal o más alta, mientras la gimnasta gira en relevé.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_leg_front', 'body', '3', null, 0.30, '3.303', 'Giro con la pierna estirada adelante a la horizontal', 'Giro pierna adelante estirada', 'Pierna libre delante, estirada y a la horizontal, y giro en relevé. Con la apertura completa ya es el giro en espagat frontal.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_front_split_help', 'body', '3', null, 0.30, '3.403', 'Giro en espagat frontal con ayuda de la mano', 'Giro en espagat frontal con ayuda', 'Con la pierna libre delante y la mano ayudándola, la gimnasta gira en relevé sin que el espagat completo se cierre.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_front_split', 'body', '3', null, 0.50, '3.405', 'Giro en espagat frontal sin ayuda', 'Giro en espagat frontal sin ayuda', 'Aquí la pierna libre se sostiene ella sola por delante, en espagat completo durante todo el giro, que es en relevé. Si además el tronco va atrás, a la horizontal, es el Elkatib.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_elkatib', 'body', '3', null, 0.50, '3.505', 'Elkatib: giro en espagat frontal con tronco atrás a la horizontal, sin ayuda', 'Giro Elkatib', 'Tronco atrás, a la horizontal, y pierna libre delante, sin mano que la ayude: se gira en relevé y el espagat completo se mantiene hasta el final. Con el tronco por debajo de la horizontal ya es el giro Kabaeva.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_leg_side', 'body', '3', null, 0.30, '3.603', 'Giro con la pierna en lateral a la horizontal', 'Giro pierna lateral', 'Mientras se gira en relevé, la pierna libre está en lateral, a la horizontal. Si se abre hasta el espagat completo, ya es el giro en espagat lateral.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_leg_side_trunk_side', 'body', '3', null, 0.40, '3.604', 'Giro con la pierna en lateral y el tronco inclinado al lado contrario a la horizontal', 'Giro pierna lateral tronco lateral', 'El cuerpo se abre hacia los dos lados: la pierna libre a uno y el tronco al contrario, ambos a la horizontal. En esa posición se gira en relevé.', 98, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_side_split_help', 'body', '3', null, 0.30, '3.703', 'Giro en espagat lateral con ayuda de la mano', 'Giro en espagat lateral con ayuda', 'Con la mano ayudando, la pierna libre llega en lateral al espagat completo y ahí sigue mientras dura el giro, en relevé.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_side_split', 'body', '3', null, 0.50, '3.705', 'Giro en espagat lateral sin ayuda', 'Giro en espagat lateral sin ayuda', 'No hay mano que ayude: la pierna libre mantiene por sí sola el espagat lateral completo mientras la gimnasta gira en relevé. Con el tronco inclinado al lado contrario, a la horizontal, ya es otro giro.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_side_split_trunk_side_help', 'body', '3', null, 0.40, '3.804', 'Giro en espagat lateral con tronco lateral a la horizontal, con ayuda de la mano', 'Giro espagat y tronco lateral con ayuda', 'El tronco va recto y a la horizontal hacia un lado; la pierna libre, hacia el otro, en espagat lateral completo y con ayuda de la mano. Así se gira en relevé, manteniendo la apertura y con el cuello y la cabeza libres.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_side_split_trunk_side', 'body', '3', null, 0.50, '3.805', 'Giro en espagat lateral con tronco lateral a la horizontal, sin ayuda, o Raffaeli', 'Giro espagat y tronco lateral sin ayuda', 'Espagat lateral completo, sin ayuda y en relevé, con el tronco recto al lado contrario, a la horizontal, y el cuello y la cabeza libres. El Raffaeli cuenta igual y solo cambia un detalle: con la misma apertura completa, se dobla la rodilla de la pierna libre.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_arabesque', 'body', '3', null, 0.30, '3.903', 'Giro en arabesque', 'Giro en arabesque', 'Pierna libre atrás, a la horizontal, y giro en relevé. De los otros dos arabesques lo distingue el tronco, que en uno va adelante y en el otro se flexiona atrás.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_arabesque_trunk_front', 'body', '3', null, 0.40, '3.904', 'Giro en arabesque con tronco adelante a la horizontal', 'Giro en arabesque tronco adelante', 'Tronco adelante y pierna libre atrás, los dos a la horizontal, y con el cuerpo así la gimnasta gira en relevé.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_arabesque_backbend', 'body', '3', null, 0.50, '3.905', 'Giro en arabesque con flexión de tronco atrás', 'Giro en arabesque con flexión atrás', 'La cabeza toca la pierna libre mientras se gira en relevé: es el tronco el que se flexiona atrás para llegar a ella. La pierna está atrás, a la horizontal, como en el arabesque simple.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_back_split_help', 'body', '3', null, 0.30, '3.1003', 'Giro en espagat atrás con ayuda de la mano', 'Giro en espagat atrás con ayuda', 'Tocar la cabeza con la pierna no hace falta. Lo propio de este giro en relevé es el espagat atrás completo, con ayuda de la mano, que se mantiene mientras la gimnasta gira.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_foot_high_back', 'body', '3', null, 0.50, '3.1005', 'Giro con la pierna atrás y el pie por encima de la cabeza, sin ayuda', 'Giro pierna atrás muy alta', 'Sin ayuda de la mano, la pierna libre va atrás, tan alta que el pie queda por encima de la cabeza. El giro es en relevé.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_back_split_trunk_front_help', 'body', '3', null, 0.40, '3.1104', 'Giro en espagat atrás con tronco adelante a la horizontal, con ayuda de la mano', 'Giro espagat atrás y tronco con ayuda', 'Al giro en espagat atrás con ayuda se le suma el tronco adelante, a la horizontal. La mano sigue ayudando a la pierna libre, y el espagat completo se mantiene durante el giro, en relevé.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_back_split_trunk_front', 'body', '3', null, 0.50, '3.1105', 'Giro en penché (espagat atrás con tronco adelante) o Sakura (en círculo), sin ayuda', 'Giro en penché o Sakura', 'El tronco no sube de la horizontal en todo el giro. El penché lo lleva adelante; el Sakura cierra además el círculo, con el pie en la cabeza. Cuentan igual, los dos sin ayuda y sin perder el espagat atrás completo, y da lo mismo girar en relevé, en pie plano o mezclándolos.', 99, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_attitude', 'body', '3', null, 0.30, '3.1203', 'Giro en attitude', 'Giro en attitude', 'La pierna libre va atrás y doblada, con el muslo a la horizontal, y el giro es en relevé. Cuando el tronco se flexiona atrás y la cabeza toca la pierna, ya es otro giro.', 100, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_ring_or_attitude_backbend', 'body', '3', null, 0.50, '3.1205', 'Giro en círculo sin ayuda o en attitude con flexión de tronco atrás', 'Giro en círculo sin ayuda', 'En relevé hay dos opciones que cuentan igual. Una es el círculo sin ayuda, con el pie o la pierna tocando la cabeza; la otra, la attitude con flexión de tronco atrás, en la que la cabeza toca la pierna.', 100, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_ring_help', 'body', '3', null, 0.30, '3.1303', 'Giro en círculo con ayuda de la mano o con la pierna apoyada en el hombro', 'Giro en círculo con ayuda', 'El pie o la pierna toca la cabeza mientras la gimnasta gira en relevé. El círculo se hace con ayuda de la mano o con la pierna apoyada en el hombro, y cuenta igual.', 100, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_kabaeva_or_kramarenko', 'body', '3', null, 0.50, '3.1405', 'Kabaeva o Kramarenko: giro en espagat frontal con flexión de tronco atrás', 'Giro Kabaeva o Kramarenko', 'Se parece al Elkatib, pero con el tronco más abajo: flexionado atrás, por debajo de la horizontal, y el espagat frontal completo todo el giro, en relevé. Con la pierna libre estirada es el Kabaeva; un poco doblada, 30°, todo el giro, el Kramarenko, que cuenta igual, como empezar de pie o sentada.', 100, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_cossack', 'body', '3', null, 0.10, '3.1501', 'Giro en cosaco con la pierna a la horizontal, delante o en lateral', 'Giro en cosaco', 'Sentada o no sobre el talón levantado, la gimnasta gira en cuclillas, con la pierna de apoyo muy flexionada y la libre estirada, delante o en lateral. Cuenta cuando esa pierna está ya a la horizontal y no queda ninguna mano en el suelo, que se puede empujar para arrancar.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_fouette_passe', 'body', '3', null, 0.10, '3.1601', 'Giro fouetté en passé', 'Giro fouetté en passé', 'La pierna libre cierra en passé para girar en relevé y abre estirada en lateral, a 90°, con plié; tras la última repetición, abrirla es opcional. Se repite igual, rápido, en dehors, en el sitio y bajando el talón: hasta diez repeticiones, de una vuelta o más, son una sola dificultad.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_fouette_straight', 'body', '3', null, 0.20, '3.1602', 'Giro fouetté con la pierna estirada a la horizontal, delante o en lateral', 'Giro fouetté pierna estirada', 'Un fouetté sin passé: la pierna libre sigue estirada a la horizontal, delante o en lateral, y lo que baja entre repeticiones es el talón, con plié, opcional en la última. Van iguales, rápidas, en relevé, en dehors y en el sitio; hasta diez, de una vuelta o más, son una sola dificultad.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_illusion_back', 'body', '3', null, 0.40, '3.1704', 'Ilusión atrás', 'Ilusión atrás', 'Por el espagat basta con pasar: la pierna libre lo cruza estirada mientras el tronco va atrás, a la horizontal o más abajo, en una vuelta entera sobre la otra pierna. Las manos no se apoyan en el suelo y, en una serie, cada vuelta es una dificultad.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_ralenkova', 'body', '3', null, 0.10, '3.1801', 'Ralenkova: rotación tumbada sobre la espalda con las piernas levantadas', 'Rotación Ralenkova', 'Tumbada sobre la espalda, la gimnasta gira en el suelo con las dos piernas levantadas por encima del cuerpo. Lo habitual es verlas separadas, con una más hacia la cabeza.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_stomach_ring', 'body', '3', null, 0.20, '3.1902', 'Rotación sobre el abdomen con las piernas dobladas hacia la cabeza', 'Rotación abdomen, piernas dobladas', 'Cabeza y piernas quedan cerca, casi en círculo, porque las piernas van dobladas hacia ella. Así gira la gimnasta sobre el abdomen, en el suelo, después de impulsarse con las manos; en Ashram y Kanaeva, en cambio, las piernas van en corza o en espagat.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_ashram_or_kanaeva', 'body', '3', null, 0.30, '3.2003', 'Ashram o Kanaeva: rotación sobre el abdomen o el pecho con las piernas altas', 'Rotación Ashram o Kanaeva', 'Dos rotaciones en una ficha, y cuentan igual: Ashram, con las piernas en corza y la mano ayudando, y Kanaeva, en espagat, sin ayuda y con los brazos en lateral o arriba. En las dos se gira sobre el abdomen o el pecho, piernas por encima del cuerpo, tras empujar el suelo con las manos.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_split_roll_front', 'body', '3', null, 0.10, '3.2101', 'Rotación en espagat en el suelo con tronco adelante, con ayuda de la mano', 'Rotación espagat suelo, tronco adelante', 'En espagat en el suelo, la gimnasta rueda sobre sí misma, con la línea de las piernas como eje. El tronco va flexionado adelante, sobre la pierna de delante, y la mano ayuda.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date),
  ('rgr_split_roll_back', 'body', '3', null, 0.20, '3.2202', 'Rotación en espagat en el suelo con tronco atrás, con ayuda de la mano', 'Rotación espagat suelo, tronco atrás', 'Es el mismo rodar en espagat por el suelo, alrededor de la línea de las piernas y con ayuda de la mano. Cambia el tronco, que aquí se flexiona atrás en vez de ir sobre la pierna de delante.', 101, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 3, 'reviewed', '2026-12-26'::date);

do $element_catalog_seed_reviewed_guard$
declare
  changed_keys text;
begin
  select string_agg(e.element_key, ', ' order by e.element_key)
    into changed_keys
  from zaltyko.catalog_elements e
  join zaltyko.catalog_element_editions ed on ed.id = e.edition_id
  join pg_temp.element_catalog_seed_rows s on s.element_key = e.element_key
  where ed.code = 'fig-rg-2025-2028'
    and e.review_status = 'reviewed'
    and (e.apparatus, e.element_group, e.value_letter, e.value_points, e.fig_reference, e.name, e.short_name, e.description)
        is distinct from (s.apparatus, s.element_group, s.value_letter, s.value_points, s.fig_reference, s.name, s.short_name, s.description)
    and (s.reviewed_on is null or e.reviewed_on is null or s.reviewed_on <= e.reviewed_on);
  if changed_keys is not null then
    raise exception 'Element catalog seed would change reviewed elements without a newer reviewed_on: %', changed_keys;
  end if;
end;
$element_catalog_seed_reviewed_guard$;

insert into zaltyko.catalog_elements
  (edition_id, element_key, discipline, apparatus, element_group, value_letter, value_points, fig_reference, name, short_name, description, source_page, source_checked_on, drafted_by, drafted_on, batch, review_status, reviewed_on)
select ed.id, s.element_key, ed.discipline, s.apparatus, s.element_group, s.value_letter, s.value_points, s.fig_reference, s.name, s.short_name, s.description, s.source_page, s.source_checked_on, s.drafted_by, s.drafted_on, s.batch, s.review_status, s.reviewed_on
from pg_temp.element_catalog_seed_rows s
cross join zaltyko.catalog_element_editions ed
where ed.code = 'fig-rg-2025-2028'
on conflict (edition_id, element_key) do update set
  discipline = excluded.discipline,
  apparatus = excluded.apparatus,
  element_group = excluded.element_group,
  value_letter = excluded.value_letter,
  value_points = excluded.value_points,
  fig_reference = excluded.fig_reference,
  name = excluded.name,
  short_name = excluded.short_name,
  description = excluded.description,
  source_page = excluded.source_page,
  source_checked_on = excluded.source_checked_on,
  drafted_by = excluded.drafted_by,
  drafted_on = excluded.drafted_on,
  batch = excluded.batch,
  review_status = case when catalog_elements.review_status = 'reviewed' then 'reviewed' else excluded.review_status end,
  reviewed_on = case when catalog_elements.review_status = 'reviewed' then greatest(catalog_elements.reviewed_on, excluded.reviewed_on) else excluded.reviewed_on end,
  updated_at = now()
where (catalog_elements.discipline, catalog_elements.apparatus, catalog_elements.element_group, catalog_elements.value_letter, catalog_elements.value_points, catalog_elements.fig_reference, catalog_elements.name, catalog_elements.short_name, catalog_elements.description, catalog_elements.source_page, catalog_elements.source_checked_on, catalog_elements.drafted_by, catalog_elements.drafted_on, catalog_elements.batch, catalog_elements.review_status, catalog_elements.reviewed_on)
  is distinct from (excluded.discipline, excluded.apparatus, excluded.element_group, excluded.value_letter, excluded.value_points, excluded.fig_reference, excluded.name, excluded.short_name, excluded.description, excluded.source_page, excluded.source_checked_on, excluded.drafted_by, excluded.drafted_on, excluded.batch, case when catalog_elements.review_status = 'reviewed' then 'reviewed' else excluded.review_status end, case when catalog_elements.review_status = 'reviewed' then greatest(catalog_elements.reviewed_on, excluded.reviewed_on) else excluded.reviewed_on end);

commit;
