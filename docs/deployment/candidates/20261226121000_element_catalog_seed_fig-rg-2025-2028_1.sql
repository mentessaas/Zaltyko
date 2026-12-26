-- CANDIDATE ONLY. Semilla de la biblioteca de elementos: edición fig-rg-2025-2028, tanda 1.
-- No aplicado en ningún entorno. Requiere autorización de Elvis para cada entorno
-- (sandbox, staging o producción) antes de aplicarse.
-- Generado por scripts/element-library/build-seed.ts desde
-- src/modules/element-library/data/editions.json y data/fig-rg-2025-2028/*.json.
-- No editar a mano: tests/element-library-data-files.test.ts exige que coincida
-- con lo que genera el script.
-- Contenido: la edición y 70 elementos (body).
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
  ('rgj_tuck_360', 'body', '1', null, 0.10, '1.101', 'Salto agrupado con un giro', 'Agrupado 1 giro', 'Impulso con los dos pies y rodillas al pecho mientras el cuerpo da una vuelta completa en el aire.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cat_360', 'body', '1', null, 0.10, '1.201', 'Salto del gato con un giro', 'Gato 1 giro', 'Primero una pierna y después la otra pasan por delante con la rodilla doblada: el cambio se hace en el aire, a la vez que se completa una vuelta entera.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_vertical_360', 'body', '1', null, 0.10, '1.301', 'Salto vertical con un giro', 'Salto vertical 1 giro', 'Cuerpo vertical y piernas estiradas: se sale de los dos pies y se da una sola vuelta en el aire.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_vertical_720', 'body', '1', null, 0.30, '1.303', 'Salto vertical con dos giros', 'Salto vertical 2 giros', 'Hay que dar dos vueltas completas en un solo vuelo, sin doblar las piernas y con el cuerpo vertical. El impulso es con los dos pies.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_passe_360', 'body', '1', null, 0.10, '1.401', 'Salto vertical en passé con un giro', 'Salto en passé 1 giro', 'Una pierna se coloca doblada en passé y el cuerpo, vertical, da una vuelta en el aire.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_passe_720', 'body', '1', null, 0.30, '1.403', 'Salto vertical en passé con dos giros', 'Salto en passé 2 giros', 'Vertical y con una pierna doblada en passé, la gimnasta da dos vueltas en el mismo salto. La segunda vuelta es lo que lo separa del salto en passé con un giro.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_front_180', 'body', '1', null, 0.20, '1.502', 'Salto vertical con la pierna estirada adelante y medio giro', 'Salto pierna adelante ½ giro', 'Pierna libre estirada adelante, a la horizontal, y cuerpo vertical. En el aire se gira media vuelta.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_front_360', 'body', '1', null, 0.30, '1.503', 'Salto vertical con la pierna estirada adelante y un giro', 'Salto pierna adelante 1 giro', 'La vuelta es completa y se hace en vuelo, con el cuerpo vertical y la pierna libre por delante, estirada y a la altura de la horizontal.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_side_180', 'body', '1', null, 0.20, '1.602', 'Salto vertical con la pierna estirada en lateral y medio giro', 'Salto pierna lateral ½ giro', 'Media vuelta en el aire con la pierna libre en lateral, estirada y a la horizontal. El cuerpo va vertical.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_side_360', 'body', '1', null, 0.30, '1.603', 'Salto vertical con la pierna estirada en lateral y un giro', 'Salto pierna lateral 1 giro', 'Para reconocerlo hacen falta dos cosas: la pierna libre estirada en lateral, a la horizontal, y una vuelta completa en vuelo con el cuerpo vertical.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_back_180', 'body', '1', null, 0.20, '1.702', 'Salto vertical con la pierna estirada atrás y medio giro', 'Salto pierna atrás ½ giro', 'Aquí la pierna libre va atrás, estirada y a la horizontal, con el cuerpo vertical. El giro en vuelo es de media vuelta.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_leg_back_360', 'body', '1', null, 0.40, '1.704', 'Salto vertical con la pierna estirada atrás y un giro', 'Salto pierna atrás 1 giro', 'Una vuelta entera en el aire, cuerpo vertical y pierna libre atrás, a la horizontal. Esa pierna va estirada; si se dobla, el salto es el de attitude.', 76, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_attitude_180', 'body', '1', null, 0.20, '1.802', 'Salto vertical en attitude con medio giro', 'Salto en attitude ½ giro', 'La pierna libre se dobla atrás en attitude, a la altura de la horizontal, y el cuerpo, vertical, gira media vuelta en el aire.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_attitude_360', 'body', '1', null, 0.40, '1.804', 'Salto vertical en attitude con un giro', 'Salto en attitude 1 giro', 'Con el cuerpo vertical y la pierna de atrás doblada en attitude, a la horizontal, se da una vuelta completa en el mismo salto.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cabriole_front', 'body', '1', null, 0.10, '1.901', 'Cabriola adelante', 'Cabriola adelante', 'Se tiene que ver el golpe por delante del cuerpo: la pierna de impulso sube a buscar a la que ya está arriba, al menos a 45°, y choca con ella. Después, la recepción es sobre esa misma pierna de impulso.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cabriole_side', 'body', '1', null, 0.10, '1.1001', 'Cabriola lateral', 'Cabriola lateral', 'El golpe de piernas se hace en lateral: la primera se abre al menos a 45° y la de impulso sube a golpearla. La recepción es sobre la pierna de impulso.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cabriole_back', 'body', '1', null, 0.10, '1.1101', 'Cabriola atrás', 'Cabriola atrás', 'Sin golpe no hay cabriola: por detrás del cuerpo, la pierna de impulso tiene que alcanzar a la otra, que ha subido antes a 45° o más. La recepción es sobre la de impulso.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_scissors_front', 'body', '1', null, 0.10, '1.1201', 'Tijeras adelante', 'Tijeras adelante', 'Las piernas se cambian en el aire por delante, estiradas: sube una, después la otra, y las dos llegan a la horizontal.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_scissors_back', 'body', '1', null, 0.10, '1.1301', 'Tijeras atrás', 'Tijeras atrás', 'Cambio de piernas en el aire por detrás, con las piernas a 45°. No hace falta tocar la cabeza: eso ya son las tijeras atrás con círculo.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_scissors_back_ring', 'body', '1', null, 0.20, '1.1302', 'Tijeras atrás con círculo', 'Tijeras atrás con círculo', 'Son unas tijeras atrás en las que las dos piernas llegan a la cabeza: con impulso de un pie, primero hace el círculo una y, tras el cambio en el aire, lo hace la otra. Si lo hacen las dos a la vez, es el salto Kabaeva.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_pike', 'body', '1', null, 0.30, '1.1403', 'Salto carpado con piernas juntas o separadas', 'Carpado juntas o separadas', 'Hay dos maneras de hacerlo, con las piernas juntas o con las piernas separadas, y cuentan igual. Lo que no cambia es el tronco, que en el aire se flexiona adelante hasta quedar sobre las piernas o entre ellas; el impulso, con un pie o con dos.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_front', 'body', '1', null, 0.10, '1.1501', 'Cosaco adelante con la pierna a la horizontal', 'Cosaco adelante', 'A diferencia del cosaco alto, aquí la pierna estirada se queda delante, a la horizontal. La doblada lleva la rodilla a esa altura o más arriba, y el pie, casi a la altura de la cadera. El tronco puede ir recto o flexionado adelante, que cuenta igual.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_front_180', 'body', '1', null, 0.30, '1.1503', 'Cosaco adelante con la pierna a la horizontal y medio giro', 'Cosaco adelante ½ giro', 'En vuelo se gira media vuelta con la pierna estirada delante, a la horizontal. La rodilla doblada está a esa altura o más arriba, con el pie casi a la altura de la cadera; da igual el tronco recto que flexionado adelante.', 77, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_front_help', 'body', '1', null, 0.20, '1.1602', 'Cosaco alto adelante con ayuda de la mano', 'Cosaco alto adelante con ayuda', 'Con ayuda de la mano, la pierna estirada sube adelante hasta dejar todo el pie por encima de la cabeza. La otra va doblada, con la rodilla a la horizontal o más alta y el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_front_help_180', 'body', '1', null, 0.40, '1.1604', 'Cosaco alto adelante con ayuda de la mano y medio giro', 'Cosaco alto adelante con ayuda ½ giro', 'Media vuelta en el aire con todo el pie de la pierna estirada delante y más alto que la cabeza; la mano ayuda. La rodilla doblada llega a la horizontal o la pasa, y su pie queda casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_front', 'body', '1', null, 0.30, '1.1703', 'Cosaco alto adelante sin ayuda', 'Cosaco alto adelante sin ayuda', 'Sin manos: la pierna de delante sube estirada por sí sola hasta que el pie entero supera la altura de la cabeza. En la otra, doblada, la rodilla está a la horizontal o más arriba y el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_front_180', 'body', '1', null, 0.50, '1.1705', 'Cosaco alto adelante sin ayuda y con medio giro', 'Cosaco alto adelante sin ayuda ½ giro', 'Dos exigencias a la vez: girar media vuelta en vuelo y tener la pierna estirada delante, con todo el pie sobre la cabeza, sin ayuda de la mano. La otra va doblada, con la rodilla al menos a la horizontal y el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_side_help', 'body', '1', null, 0.20, '1.1802', 'Cosaco alto lateral con ayuda de la mano del mismo lado', 'Cosaco alto lateral con ayuda', 'La pierna estirada se abre en lateral y la mano de ese mismo lado la ayuda a llegar con todo el pie por encima de la cabeza. Rodilla doblada a la horizontal o más alta, con el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_side_help_180', 'body', '1', null, 0.40, '1.1804', 'Cosaco alto lateral con ayuda de la mano del mismo lado y medio giro', 'Cosaco alto lateral con ayuda ½ giro', 'Se gira media vuelta en el aire con una pierna estirada en lateral, el pie entero más alto que la cabeza y ayuda de la mano de ese lado. La pierna doblada lleva la rodilla a la horizontal o por encima y el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_zhukova_360', 'body', '1', null, 0.50, '1.1805', 'Zhukova: cosaco alto lateral con ayuda de la mano contraria y un giro', 'Zhukova 1 giro', 'Dos pistas lo separan de los otros cosacos laterales: ayuda la mano contraria a la pierna estirada y se da una vuelta entera, hacia el lado opuesto a ella. Todo el pie queda sobre la cabeza; la rodilla doblada, a la horizontal o más alta, con el pie casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_side', 'body', '1', null, 0.30, '1.1903', 'Cosaco alto lateral sin ayuda', 'Cosaco alto lateral sin ayuda', 'En lateral y sin mano: la pierna estirada tiene que llegar ella sola con todo el pie por encima de la cabeza. La doblada lleva la rodilla a la horizontal o más arriba, y el pie, casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_cossack_high_side_180', 'body', '1', null, 0.50, '1.1905', 'Cosaco alto lateral sin ayuda y con medio giro', 'Cosaco alto lateral sin ayuda ½ giro', 'Ninguna mano ayuda a la pierna estirada, que está en lateral con el pie entero sobre la cabeza mientras el cuerpo gira media vuelta. La rodilla doblada queda a la horizontal o por encima, y su pie, casi a la altura de la cadera.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_ring_one_leg', 'body', '1', null, 0.20, '1.2002', 'Salto en círculo con una pierna', 'Círculo con una pierna', 'Una sola pierna hace el círculo y toca la cabeza, con el pie o con la propia pierna; la otra queda estirada. Vale salir de un pie o de los dos.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_ring_two_legs_kabaeva', 'body', '1', null, 0.30, '1.2003', 'Kabaeva: salto en círculo con las dos piernas a la vez', 'Kabaeva, círculo con dos piernas', 'Las dos piernas hacen el círculo a la vez, y el pie o la pierna llega a tocar la cabeza. El impulso puede ser con un pie o con los dos.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_split', 'body', '1', null, 0.30, '1.2103', 'Zancada simple en espagat de 180°', 'Zancada', 'Se mira en el punto más alto: ahí tiene que verse el espagat de 180°. No importa que una pierna quede por encima de la horizontal y la otra por debajo, mientras la apertura no se cierre, ni que la gimnasta salga de un pie o de los dos.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_zaripova', 'body', '1', null, 0.40, '1.2104', 'Zaripova: zancada con círculo, impulso y recepción sobre la pierna de atrás', 'Zaripova', 'La pierna de atrás lo hace todo: da el impulso, forma el círculo hasta tocar la cabeza y la recepción es sobre ella. En el punto más alto las piernas están en espagat de 180°.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_split_ring_or_backbend', 'body', '1', null, 0.50, '1.2105', 'Zancada con círculo o flexión de tronco atrás', 'Zancada con círculo o flexión', 'En pleno espagat de 180° se elige: círculo, con el pie o la pierna de atrás tocando la cabeza, o flexión de tronco atrás, con la cabeza tocando la pierna. Las dos formas cuentan igual y se sale de uno o de dos pies.', 78, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_split_x2', 'body', '1', null, 0.50, '1.2205', 'Dos zancadas seguidas, cada una con impulso del otro pie', '2 zancadas seguidas', 'Dos espagats de 180° encadenados: la segunda zancada sale del otro pie. La pareja entera se cuenta como una sola dificultad.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_split_x3', 'body', '1', null, 0.70, '1.2207', 'Tres zancadas seguidas, cada una con impulso del otro pie', '3 zancadas seguidas', 'Serie de tres zancadas en la que el pie de impulso cambia cada vez y todas llegan al espagat de 180° en el punto más alto. Se anota como una dificultad, no como tres.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_split', 'body', '1', null, 0.50, '1.2305', 'Zancada con cambio de piernas (piernas estiradas)', 'Zancada cambio estirado', 'Si la pierna se dobla al pasar, ya es otro salto: aquí el cambio se ve con las dos estiradas. Una sale por delante, a 45° como mínimo, y en el aire se cambia con la otra hasta abrir un espagat de 180° en el punto más alto.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_split_ring_or_backbend', 'body', '1', null, 0.70, '1.2307', 'Zancada con cambio de piernas (piernas estiradas), con círculo o flexión de tronco atrás', 'Cambio estirado con círculo o flexión', 'Al espagat de 180° se llega cambiando en el aire las piernas estiradas, tras subir la primera a 45° o más. Además, una de dos: el pie o la pierna de atrás toca la cabeza, en círculo, o la cabeza toca la pierna, con flexión de tronco atrás.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_split_bent', 'body', '1', null, 0.40, '1.2404', 'Zancada con cambio de piernas (pierna doblada)', 'Zancada cambio doblado', 'La pista está en la rodilla de delante, que sube doblada, en passé, hasta la horizontal; solo entonces se cambian las piernas. De ese passé se pasa, en el aire, a un espagat de 180° que tiene que verse en el punto más alto.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_split_bent_ring_or_backbend', 'body', '1', null, 0.60, '1.2406', 'Zancada con cambio de piernas (pierna doblada), con círculo o flexión de tronco atrás', 'Cambio doblado con círculo o flexión', 'Tiene tres momentos: rodilla de delante doblada a la horizontal (passé), cambio en el aire y espagat de 180°. Es en ese espagat donde el pie o la pierna de atrás toca la cabeza, en círculo, o la cabeza toca la pierna, con flexión de tronco atrás.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_side_split', 'body', '1', null, 0.30, '1.2503', 'Zancada lateral en espagat de 180°', 'Zancada lateral', 'Las piernas se abren a los lados en un espagat de 180°, a la horizontal en el punto más alto. Se admite el tronco recto o flexionado adelante, y el impulso con uno o dos pies.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_side_split_180', 'body', '1', null, 0.50, '1.2505', 'Zancada lateral con medio giro', 'Zancada lateral ½ giro', 'Además de abrir el espagat lateral de 180° a la horizontal, el cuerpo gira media vuelta en vuelo. Sirve igual con el tronco recto que flexionado adelante, saliendo de un pie o de los dos.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_side_split_bent', 'body', '1', null, 0.40, '1.2604', 'Zancada lateral con cambio de piernas (pierna doblada) y un cuarto de giro', 'Zancada lateral cambio doblado', 'Con la pierna doblada se hace el cambio en el aire, el cuerpo gira un cuarto de vuelta y se abre el espagat lateral de 180°, a la horizontal en el punto más alto.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_side_split', 'body', '1', null, 0.50, '1.2605', 'Zancada lateral con cambio de piernas (piernas estiradas) y un cuarto de giro', 'Zancada lateral cambio estirado', 'Las dos piernas siguen estiradas al cambiarse en el aire; ninguna se dobla al pasar. Tras un cuarto de vuelta en vuelo, el punto más alto es un espagat lateral de 180° a la horizontal.', 79, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_stag', 'body', '1', null, 0.20, '1.2702', 'Corza simple, sin giro ni cambio de piernas', 'Corza', 'Es como una zancada a 180° con la pierna de delante doblada al máximo: el pie se acerca al muslo, aunque no hace falta que lo toque. Se sale de un pie o de los dos.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_stag_ring_or_backbend', 'body', '1', null, 0.40, '1.2704', 'Corza con círculo o flexión de tronco atrás', 'Corza con círculo o flexión', 'Desde la corza, con la pierna de delante doblada al máximo y el pie cerca del muslo, hay dos caminos que cuentan igual: el pie o la pierna de atrás toca la cabeza, en círculo, o la cabeza toca la pierna, con flexión de tronco atrás. Apertura de 180° y salida de uno o dos pies.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_stag_180', 'body', '1', null, 0.40, '1.2804', 'Corza con medio giro (Bessonova si sale de un pie)', 'Corza ½ giro', 'Media vuelta en el aire en posición de corza: piernas a 180° y la de delante doblada al máximo, con el pie cerca del muslo, aunque no lo toque. Se sale de uno o de dos pies; cuando es de uno, se llama Bessonova.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_stag_180_ring_or_backbend', 'body', '1', null, 0.60, '1.2806', 'Corza con medio giro, con círculo o flexión de tronco atrás (Bessonova si sale de un pie)', 'Corza ½ giro con círculo o flexión', 'Corza a 180° que gira media vuelta en vuelo, con el pie de delante cerca del muslo. Lleva además círculo (el pie o la pierna de atrás toca la cabeza) o flexión de tronco atrás (la cabeza toca la pierna); se sale de uno o dos pies y, si es de uno, también se llama Bessonova.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_stag', 'body', '1', null, 0.40, '1.2904', 'Corza con cambio de piernas', 'Corza con cambio', 'La pierna pasa estirada, se hace el cambio en el aire y se acaba en corza: apertura de 180°, con la pierna de delante doblada al máximo y el pie cerca del muslo, sin que tenga que tocarlo.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_switch_stag_ring_or_backbend', 'body', '1', null, 0.60, '1.2906', 'Corza con cambio de piernas, con círculo o flexión de tronco atrás', 'Corza con cambio, círculo o flexión', 'Se cambia en el aire pasando con la pierna estirada y se abre la corza a 180°, con el pie de delante cerca del muslo. Además, el pie o la pierna de atrás toca la cabeza, en círculo, o la cabeza toca la pierna, con flexión de tronco atrás; cuentan igual.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_fouette', 'body', '1', null, 0.20, '1.3002', 'Fouetté con la pierna libre a la horizontal o más alta', 'Fouetté', 'El cuerpo gira media vuelta en el aire alrededor de la pierna de impulso, y la recepción es sobre esa misma pierna. La pierna libre está a la horizontal o más alta y no hay cambio de piernas.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_fouette_ring_or_backbend', 'body', '1', null, 0.30, '1.3003', 'Fouetté con círculo o flexión de tronco atrás', 'Fouetté con círculo o flexión', 'Media vuelta en vuelo sobre la pierna de impulso, sin cambio y con la libre a la horizontal o más alta; la recepción es sobre la de impulso. Lleva círculo (pie o pierna de atrás a la cabeza) o flexión de tronco atrás (cabeza a la pierna), pero no llega a corza: ese es otro salto.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_fouette_cabriole', 'body', '1', null, 0.20, '1.3102', 'Fouetté terminado en cabriola atrás', 'Fouetté a cabriola', 'Después de girar media vuelta en el aire sobre la pierna de impulso, una pierna golpea a la otra atrás, en cabriola. Sin cambio de piernas: la recepción es sobre la misma del impulso.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_fouette_stag', 'body', '1', null, 0.30, '1.3103', 'Fouetté terminado en corza', 'Fouetté a corza', 'La media vuelta en vuelo acaba en corza, con la pierna de delante doblada. Como en todo fouetté, se gira sobre la pierna de impulso, no hay cambio de piernas y la recepción es sobre esa misma pierna.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_fouette_stag_ring_or_backbend', 'body', '1', null, 0.50, '1.3105', 'Fouetté terminado en corza, con círculo o flexión de tronco atrás', 'Fouetté a corza, círculo o flexión', 'Media vuelta sobre la pierna de impulso, sin cambio, hasta una corza con la pierna de delante doblada; la recepción es sobre la de impulso. En esa corza, el pie o la pierna de atrás toca la cabeza (círculo) o la cabeza toca la pierna (flexión de tronco atrás).', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_entrelace', 'body', '1', null, 0.30, '1.3203', 'Entrelacé (volada)', 'Entrelacé', 'Media vuelta en el aire sobre la pierna de impulso, con cambio de piernas, que llegan a la horizontal o más arriba. A diferencia del fouetté, la recepción es sobre la otra pierna, la que se lanzó primero.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_entrelace_ring_or_backbend', 'body', '1', null, 0.50, '1.3205', 'Entrelacé (volada) con círculo o flexión de tronco atrás', 'Entrelacé con círculo o flexión', 'Tras girar media vuelta sobre la pierna de impulso y cambiar las piernas, a la horizontal o más altas, la recepción es sobre la que se lanzó primero. A la volada se le suma el círculo, pie o pierna de atrás a la cabeza, o la flexión de tronco atrás, cabeza a la pierna.', 80, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_stag', 'body', '1', null, 0.30, '1.3303', 'Corza girando, con el giro empezado en el suelo', 'Corza girando', 'El giro arranca en el suelo, justo antes del impulso. Arriba, piernas a 180° y la de delante doblada al máximo, con el pie cerca del muslo, aunque no llegue a tocarlo.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_stag_ring_or_backbend', 'body', '1', null, 0.50, '1.3305', 'Corza girando, con círculo o flexión de tronco atrás', 'Corza girando con círculo o flexión', 'Se empieza a girar en el suelo, justo antes del impulso, y se salta a una corza de 180° con el pie de delante cerca del muslo. En vuelo, círculo con el pie o la pierna de atrás en la cabeza, o flexión de tronco atrás hasta que la cabeza toca la pierna.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_switch_stag', 'body', '1', null, 0.50, '1.3405', 'Corza girando con cambio de piernas', 'Corza girando con cambio', 'A la corza girando se le suma un cambio en el aire, pasando con la pierna estirada. El giro empieza en el suelo, justo antes del impulso, y las piernas se abren a 180°, la de delante doblada al máximo y con el pie cerca del muslo.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_switch_stag_ring_or_backbend', 'body', '1', null, 0.70, '1.3407', 'Corza girando con cambio de piernas, con círculo o flexión de tronco atrás', 'Corza girando cambio, círculo o flexión', 'Por orden: giro que empieza en el suelo, impulso, cambio pasando con la pierna estirada y corza de 180° con el pie de delante cerca del muslo. Se remata en círculo (pie o pierna de atrás a la cabeza) o con flexión de tronco atrás (cabeza a la pierna).', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_split', 'body', '1', null, 0.40, '1.3504', 'Zancada girando (jeté en tournant)', 'Zancada girando', 'Lo que la distingue de la zancada simple es la entrada: el giro empieza en el suelo, justo antes del impulso. En el punto más alto, espagat de 180°.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_agiurgiuculese', 'body', '1', null, 0.50, '1.3505', 'Agiurgiuculese: zancada girando con círculo, impulso y recepción sobre la pierna de atrás', 'Agiurgiuculese', 'Con el giro ya empezado en el suelo, justo antes del impulso, la pierna de atrás empuja y toca la cabeza en círculo; la recepción es sobre esa misma pierna. Arriba, espagat de 180°.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_split_ring_or_backbend', 'body', '1', null, 0.60, '1.3506', 'Zancada girando (jeté en tournant), con círculo o flexión de tronco atrás', 'Zancada girando con círculo o flexión', 'Un giro que nace en el suelo, justo antes del impulso, lleva al espagat de 180°. Ahí hace falta contacto: el pie o la pierna de atrás en la cabeza si es en círculo, la cabeza en la pierna si es con flexión de tronco atrás.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_switch_split', 'body', '1', null, 0.60, '1.3606', 'Zancada girando con cambio de piernas', 'Zancada girando con cambio', 'Las piernas se cambian en el aire, estiradas, después de empezar el giro en el suelo justo antes del impulso. El salto tiene que llegar al espagat de 180° en el punto más alto.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_turning_switch_split_ring_or_backbend', 'body', '1', null, 0.80, '1.3608', 'Zancada girando con cambio de piernas, con círculo o flexión de tronco atrás', 'Zancada girando cambio, círculo/flexión', 'Reúne cuatro cosas: giro empezado en el suelo antes del impulso, cambio en el aire con las piernas estiradas, espagat de 180° y contacto con la cabeza. Vale el círculo, con el pie o la pierna de atrás, y vale la flexión de tronco atrás, con la cabeza en la pierna.', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date),
  ('rgj_butterfly', 'body', '1', null, 0.50, '1.3705', 'Mariposa', 'Mariposa', 'El cuerpo va tumbado y da al menos media vuelta del impulso a la recepción, con las piernas pasando en arco, por turnos. Dos fallos la estropean: piernas que no suben hasta la horizontal y tronco colgando hacia el suelo (bajarlo un poco de la horizontal sí vale).', 81, '2026-12-26'::date, 'Claude', '2026-12-26'::date, 1, 'reviewed', '2026-12-26'::date);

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
