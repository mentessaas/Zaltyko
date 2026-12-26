-- CANDIDATE ONLY. Semilla de la biblioteca de elementos: edición fig-rg-2025-2028, tanda 2.
-- No aplicado en ningún entorno. Requiere autorización de Elvis para cada entorno
-- (sandbox, staging o producción) antes de aplicarse.
-- Generado por scripts/element-library/build-seed.ts desde
-- src/modules/element-library/data/editions.json y data/fig-rg-2025-2028/*.json.
-- No editar a mano: tests/element-library-data-files.test.ts exige que coincida
-- con lo que genera el script.
-- Contenido: la edición y 36 elementos (body).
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
  ('rgb_passe', 'body', '2', null, 0.10, '2.101', 'Equilibrio en passé', 'Equilibrio en passé', 'Pierna libre doblada en passé, delante o en lateral, con el muslo a la horizontal. Los hombros y la parte alta de la espalda pueden flexionarse atrás, y cuenta igual que sin hacerlo.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_leg_front_bent', 'body', '2', null, 0.10, '2.201', 'Equilibrio con la pierna adelante un poco doblada', 'Equilibrio pierna adelante doblada', 'La rodilla marca la diferencia con el equilibrio de pierna estirada: aquí se dobla un poco, 30°. La altura se mira en el muslo, que va delante, a la horizontal o más alto, con el cuerpo lo más vertical posible.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_leg_front', 'body', '2', null, 0.20, '2.202', 'Equilibrio con la pierna estirada adelante', 'Equilibrio pierna adelante estirada', 'La pierna libre va delante, estirada, a la horizontal o por encima. El cuerpo busca la vertical todo lo que puede; si el tronco baja atrás hasta la horizontal, es otro equilibrio.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_leg_front_trunk_back', 'body', '2', null, 0.30, '2.203', 'Equilibrio con la pierna adelante y el tronco atrás a la horizontal', 'Equilibrio pierna adelante, tronco atrás', 'La gimnasta se tumba hacia atrás, con la espalda recta, hasta quedar en línea con la pierna estirada que tiene delante. Todo va a la horizontal, aunque a la pierna se le admite ir un poco más alta.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_front_split_help', 'body', '2', null, 0.30, '2.303', 'Equilibrio en espagat frontal con ayuda de la mano', 'Espagat frontal con ayuda', 'Espagat completo con la pierna libre delante, estirada, y una mano que la ayuda. Si la pierna está ahí sin esa mano, ya es el espagat frontal sin ayuda.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_front_split', 'body', '2', null, 0.50, '2.305', 'Equilibrio en espagat frontal sin ayuda', 'Espagat frontal sin ayuda', 'Sin mano que la ayude, la pierna libre llega por delante a la apertura completa de espagat. Eso lo separa de los equilibrios de pierna adelante, en los que basta con la horizontal.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_front_split_trunk_back_help', 'body', '2', null, 0.40, '2.404', 'Equilibrio en espagat frontal con tronco atrás a la horizontal, con ayuda de la mano', 'Espagat frontal tronco atrás con ayuda', 'Al espagat frontal se le suma el tronco, que va atrás hasta la horizontal, recto y sin arquear. La mano ayuda a la pierna de delante, y la apertura sigue siendo completa.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_front_split_trunk_back', 'body', '2', null, 0.60, '2.406', 'Equilibrio en espagat frontal con tronco atrás a la horizontal, sin ayuda', 'Espagat frontal tronco atrás sin ayuda', 'Aquí la mano no ayuda: la pierna aguanta delante, en espagat completo, con la espalda atrás, recta, a la horizontal. Si el tronco baja más allá, ya es el equilibrio de tronco por debajo de la horizontal.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_front_split_trunk_low', 'body', '2', null, 0.60, '2.506', 'Equilibrio en espagat frontal con tronco atrás por debajo de la horizontal, sin ayuda', 'Espagat frontal tronco atrás y bajo', 'De los espagats frontales, es el que lleva el tronco más abajo: atrás y por debajo de la horizontal, sin mano que ayude a la pierna libre. Da igual empezar de pie que desde sentada, y la gimnasta puede tocar o sujetar la pierna de apoyo si quiere.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_leg_side', 'body', '2', null, 0.20, '2.602', 'Equilibrio con la pierna en lateral a la horizontal', 'Equilibrio pierna lateral', 'No se pide espagat: la pierna libre se abre en lateral y se queda a la horizontal. El cuerpo no se inclina con ella, va lo más vertical posible.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_leg_side_trunk_side', 'body', '2', null, 0.30, '2.603', 'Equilibrio con la pierna en lateral y el tronco inclinado al otro lado a la horizontal', 'Equilibrio pierna lateral tronco lateral', 'La pierna libre va hacia un lado y el tronco hacia el contrario, los dos a la horizontal, con la espalda recta y la cabeza en la misma línea. Si el cuerpo se queda lo más vertical posible, ya es el equilibrio de pierna lateral.', 88, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_side_split_help', 'body', '2', null, 0.30, '2.703', 'Equilibrio en espagat lateral con ayuda de la mano', 'Espagat lateral con ayuda', 'Con ayuda de la mano, la pierna libre se abre en lateral, estirada, hasta el espagat completo. En el equilibrio de pierna lateral se queda a la horizontal; aquí sigue subiendo.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_side_split', 'body', '2', null, 0.50, '2.705', 'Equilibrio en espagat lateral sin ayuda', 'Espagat lateral sin ayuda', 'Por sí sola, la pierna libre sube en lateral hasta completar el espagat. Del equilibrio de pierna lateral lo separa la apertura; del otro espagat lateral, que aquí la mano no ayuda.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_side_split_trunk_side_help', 'body', '2', null, 0.40, '2.804', 'Equilibrio en espagat lateral con tronco lateral a la horizontal, con ayuda de la mano', 'Espagat lateral tronco lateral con ayuda', 'Mientras la mano ayuda a la pierna a completar el espagat lateral, el tronco se inclina hacia el lado contrario. Llega recto a la horizontal, y el cuello y la cabeza van como quiera la gimnasta.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_side_split_trunk_side', 'body', '2', null, 0.60, '2.806', 'Equilibrio en espagat lateral con tronco lateral a la horizontal, sin ayuda', 'Espagat lateral tronco lateral sin ayuda', 'Del mismo equilibrio con ayuda solo lo separa la mano, que aquí no interviene. La pierna abre ella sola el espagat lateral completo y el tronco, recto, va al lado contrario, a la horizontal; cuello y cabeza, libres.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_arabesque', 'body', '2', null, 0.20, '2.902', 'Equilibrio en arabesque', 'Equilibrio en arabesque', 'La pierna libre va atrás, a la horizontal, y el cuerpo se queda lo más vertical posible. Si el tronco pasa adelante, a la horizontal, ya es el arabesque con tronco adelante.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_arabesque_trunk_front', 'body', '2', null, 0.30, '2.903', 'Equilibrio en arabesque con tronco adelante a la horizontal', 'Arabesque con tronco adelante', 'Al contrario que en el arabesque simple, aquí el tronco baja adelante hasta la horizontal, con la espalda recta. La cabeza sigue esa línea y la pierna estirada de atrás la prolonga, o queda un poco más alta.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_arabesque_backbend', 'body', '2', null, 0.40, '2.904', 'Equilibrio en arabesque con flexión de tronco atrás', 'Arabesque con flexión de tronco atrás', 'Es la cabeza la que va a buscar la pierna, y no al revés: el tronco se flexiona atrás hasta que la toca. La pierna libre sigue atrás, a la horizontal.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_back_split_help', 'body', '2', null, 0.30, '2.1003', 'Equilibrio en espagat atrás con ayuda de la mano', 'Espagat atrás con ayuda', 'Lo que cuenta es abrir el espagat completo por detrás, con la mano ayudando a la pierna libre. No hay que confundirlo con el círculo: aquí la pierna no tiene que tocar la cabeza.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_foot_high_back', 'body', '2', null, 0.50, '2.1005', 'Equilibrio con la pierna atrás y todo el pie por encima de la cabeza, sin ayuda', 'Equilibrio pierna atrás muy alta', 'Sin mano que la ayude, la pierna libre sube por detrás hasta que el pie entero rebasa la cabeza. Se parece al círculo, pero aquí no hace falta tocar la cabeza, ni tampoco llegar al espagat.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_back_split_trunk_front_help', 'body', '2', null, 0.40, '2.1104', 'Equilibrio en espagat atrás con tronco adelante a la horizontal, con ayuda de la mano', 'Espagat atrás tronco adelante con ayuda', 'Mientras el tronco está adelante, a la horizontal, la pierna libre se abre por detrás en espagat completo con ayuda de la mano. Esa posición del tronco es lo que lo distingue del espagat atrás con ayuda.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_back_split_trunk_front', 'body', '2', null, 0.60, '2.1106', 'Equilibrio en espagat atrás sin ayuda, con tronco adelante o en círculo', 'Espagat atrás tronco adelante o círculo', 'Sin mano, la gimnasta elige entre tres formas que cuentan igual: tronco adelante a la horizontal, tronco adelante por debajo de ella, o círculo, con el pie o la pierna tocando la cabeza. El espagat atrás completo es lo que lo distingue del círculo sin ayuda.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_attitude', 'body', '2', null, 0.20, '2.1202', 'Equilibrio en attitude', 'Equilibrio en attitude', 'La altura se mira en el muslo, que está a la horizontal con la pierna libre atrás y doblada. El cuerpo va lo más vertical posible, al contrario que en la attitude con flexión de tronco atrás.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_ring_help', 'body', '2', null, 0.30, '2.1203', 'Equilibrio en círculo con ayuda de la mano o con la pierna apoyada en el hombro', 'Equilibrio en círculo con ayuda', 'Hay dos maneras de llevar el pie o la pierna a tocar la cabeza, y cuentan igual. En una ayuda la mano; en la otra, la pierna se apoya en el hombro, con o sin ayuda del brazo.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_ring_or_attitude_backbend', 'body', '2', null, 0.40, '2.1204', 'Equilibrio en círculo sin ayuda o en attitude con flexión de tronco atrás', 'Equilibrio en círculo sin ayuda', 'Cambia quién busca a quién, pero cuenta igual: en el círculo, el pie o la pierna toca la cabeza sin ayuda; en la attitude, el tronco se flexiona atrás y la cabeza toca la pierna. Si el círculo lleva además espagat completo, ya es el espagat atrás sin ayuda.', 89, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_cossack', 'body', '2', null, 0.10, '2.1301', 'Cosaco en equilibrio con la pierna a la horizontal, delante o en lateral', 'Cosaco en equilibrio', 'En cuclillas, con la pierna de apoyo muy flexionada, la gimnasta estira la otra a la horizontal. Da igual que la lleve delante o en lateral.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_cossack_high_help', 'body', '2', null, 0.20, '2.1402', 'Cosaco en equilibrio con la pierna alta delante, con ayuda de la mano', 'Cosaco alto en equilibrio con ayuda', 'Del cosaco a la horizontal lo distingue el pie, que por delante queda más alto que la cabeza con ayuda de la mano. Lo demás no cambia: pierna libre estirada y pierna de apoyo muy flexionada, en cuclillas.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_cossack_high', 'body', '2', null, 0.30, '2.1403', 'Cosaco en equilibrio con la pierna alta delante, sin ayuda', 'Cosaco alto en equilibrio sin ayuda', 'Aquí la mano no interviene: la pierna libre, estirada por delante, tiene ella sola el pie más alto que la cabeza. Y todo en cuclillas, con la de apoyo muy flexionada.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_prone_trunk_up', 'body', '2', null, 0.10, '2.1501', 'Equilibrio en el suelo: tumbada boca abajo con el tronco elevado', 'Boca abajo con tronco elevado', 'No todos los equilibrios son de pie: en este la gimnasta está tumbada boca abajo en el suelo, y lo que tiene que verse es el tronco elevado.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_kabaeva_help', 'body', '2', null, 0.30, '2.1503', 'Kabaeva: equilibrio sobre el pecho con ayuda de la mano', 'Kabaeva sobre el pecho con ayuda', 'No hay que confundirlo con el salto Kabaeva: este se hace en el suelo, sobre el pecho y sin apoyar los hombros, con la mano ayudando a las piernas estiradas hacia arriba. Van juntas o separadas, como mucho al ancho de los hombros.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_kabaeva', 'body', '2', null, 0.40, '2.1504', 'Kabaeva: equilibrio sobre el pecho sin ayuda', 'Kabaeva sobre el pecho sin ayuda', 'Las dos piernas apuntan hacia arriba, estiradas, sin mano que las ayude y con la gimnasta sobre el pecho. Los hombros no tocan el suelo, y su ancho es la separación máxima de las piernas, que también pueden ir juntas.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_prone_to_chest', 'body', '2', null, 0.40, '2.1604', 'Equilibrio dinámico: de tumbada boca abajo a quedar sobre el pecho', 'Equilibrio dinámico boca abajo a pecho', 'Equilibrio dinámico que arranca con la gimnasta tumbada boca abajo, el tronco ya elevado, y acaba sobre el pecho. Se ve como un solo movimiento, fluido y seguido.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_kneeling_to_standing', 'body', '2', null, 0.30, '2.1703', 'Equilibrio dinámico: de rodillas a de pie, con los dedos de los pies en el suelo', 'Equilibrio dinámico de rodillas a de pie', 'Los dedos de los pies siguen en el suelo y el peso pasa por ellos mientras la gimnasta sube de rodillas a de pie. Es un equilibrio dinámico, fluido y seguido; con flexión de tronco atrás o sin ella, cuenta igual.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_fouette_horizontal', 'body', '2', null, 0.30, '2.1803', 'Equilibrio fouetté con la pierna a la horizontal', 'Equilibrio fouetté a la horizontal', 'En algún cambio de forma se gira 90°, 180° o 270°, y las formas son tres o más, repetidas o distintas, todas en relevé y con la pierna a la horizontal en dos al menos. El talón baja entre ellas, pero nada de saltos, desplazamientos ni pierna libre al suelo.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_fouette_high', 'body', '2', null, 0.50, '2.1805', 'Equilibrio fouetté con la pierna por encima de la horizontal', 'Equilibrio fouetté alto', 'Como el equilibrio fouetté a la horizontal, pero con la pierna por encima de la horizontal en dos formas al menos, de tres o más en relevé. Al pasar de una a otra baja el talón, no la pierna libre, que no toca el suelo, y en algún cambio se gira 90°, 180° o 270°.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date),
  ('rgb_utyascheva', 'body', '2', null, 0.40, '2.1904', 'Utyascheva: de espagat atrás con ayuda a espagat frontal con flexión de tronco atrás', 'Utyascheva', 'En relevé o en pie plano cuenta igual. Es un equilibrio dinámico, fluido y seguido, con un espagat sobre cada pie: atrás con ayuda y frontal con flexión de tronco atrás, en cualquier orden. Se puede volver al primer espagat, girar 180° o más, o las dos cosas, con la pierna de apoyo siempre estirada.', 90, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 2, 'reviewed', '2026-12-26'::date);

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
