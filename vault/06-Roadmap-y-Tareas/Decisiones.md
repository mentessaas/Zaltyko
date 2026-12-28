---
status: active
owner: producto
last_reviewed: 2026-11-19
source:
  - ../AGENTS.md
---

# Decisiones

## 2026-12-28 — El mismo precio para todos: se retira el precio de fundador (decisión de Elvis)

- «No voy a dar descuento para los de Málaga». Club cuesta 29 €/mes o 290 €/año para todos los clubes. Se quita de la web, de las condiciones y del pago.
- El pago ya no deja escribir un código de descuento, y una sesión de Stripe con descuento se rechaza. El código `FUNDADOR` de Stripe se quedó sin usar (0 canjes); archivarlo allí es un clic de Elvis.
- Anula, en la decisión del 24-11-2026, lo que dice del precio de fundador y de los códigos promocionales. Lo demás de aquella sigue en vigor.

## 2026-12-27 — La temporada se guarda como respuestas, no como calendario

- Elvis vio la muestra de la temporada de un grupo y pidió llevarla a Zaltyko. Se construye apagada; la tabla y encenderla se piden aparte.
- Se guardan las respuestas de la entrenadora y el año se vuelve a repartir cada vez. Una regla mejor llega a todos los grupos sin tocar la base de datos, y no hay un calendario viejo que corregir a mano.
- Cambiada a mitad de curso, cuenta desde el lunes de esa semana con lo que ya les sale. Lo pasado no se reescribe.
- Por grupo, no por gimnasta: no se guarda quién sabe hacer qué. Eso ya está en Niveles.

## 2026-12-26 — La clase la montan reglas con una biblioteca de ejercicios, no la IA

- Elvis pidió que el ayudante prepare clases y «lo saque de ahí y no se invente nada», y aceptó las primeras 50 fichas como punto de partida («Se pueden mejorar pero avancemos con eso»).
- Probado antes con IA, solo con esas fichas: no inventaba, pero metía de 35 a 39 ejercicios en dos horas y tardaba minutos. Con reglas sale al momento, no cuesta y se puede comprobar entera. La IA queda para entender lo que alguien escriba con sus palabras, si hace falta.
- Un ejercicio sin página de un manual no tiene ficha: lo escribe y lo firma una entrenadora, o no está.

## 2026-12-23 — Primero que se use: orden del trabajo, límites e IA (decisión de Elvis)

- Tras una auditoría de uso, orden aprobado: tapar fugas, encender la web nueva, que el producto se explique solo, motivos para volver, captar, y después app y América.
- **La web nueva se enciende antes que la app nativa.** Cambia el «se enciende de una vez al final» del rediseño. SQL, variables, staging, producción y cada fusión se siguen pidiendo uno a uno.
- **Pasar lista nunca se bloquea por el plan.** Por encima del límite de Gratis no se puede añadir ni cambiar nada más, pero la lista se guarda y el calendario sigue creciendo. Cambia la regla del 24-10-2026.
- Anuncios: una prueba con tope, solo cuando se pueda cobrar, la web nueva esté encendida y 4 de 5 personas de prueba pasen lista sin ayuda.
- IA en tres pasos: ayudante incluido, conector para el Claude de cada persona y clave propia de la academia. Cada club ve solo lo suyo. Lleva su ADR.
- Los avisos se dirigen a personas adultas. Sin rachas ni premios para niñas y sin chat privado entre entrenadora y menor.

## 2026-12-23 — Rediseño completo aprobado: cada grupo se reconoce por su maillot (decisión de Elvis)

- Elvis rechazó «Magnesio sobre tapiz» el 22-12-2026 (demasiados pasos, grita, parece un formulario, es frío y se pierde) y aprobó el prototipo nuevo el 23-12-2026. Pidió algo vivo y deportivo, en panel, alta, familias, web y app móvil (iPhone y Android a la vez, con Xcode).
- Cinco apartados en lugar de doce: Hoy, Gimnastas, Horario, Cobros y Club. Los mismos en web y móvil.
- El club elige el maillot de cada grupo: color y corte. El color cabe en `groups.color`; el corte necesita una columna nueva, sin aplicar y pendiente de su permiso.
- El motivo de la falta (falta, avisó, tarde) se elige debajo de la lista.
- Todo se construye detrás de `ZALTYKO_NEW_UI_ENABLED`, apagado, y se enciende de una vez. Hasta entonces «Magnesio sobre tapiz» sigue mandando en lo publicado. SQL, variables, staging, producción y cada fusión se piden uno a uno.
- Antes de encenderlo lo prueba una directora o entrenadora que no conozca la aplicación.
- Guía: `docs/design/club-ui.md`.

## 2026-12-04 — Portada nueva y qué se anuncia en ella (decisión de Elvis)

- Elvis pidió una web pública mejor que la de FlipBiz (competidor de EE. UU.). La auditoría está en `docs/research/competencia/flipbiz-2026-12-04.md`. De FlipBiz se toma la estructura (dolor, giro, un módulo por pantalla, un mensaje, un botón); no su aspecto ni sus capturas. Se mantiene «Magnesio sobre tapiz».
- Alcance decidido: toda la web pública, por etapas publicadas por separado (portada; Producto y Precios; páginas nuevas; limpieza). El producto se enseña con piezas vivas de datos ficticios rotulados, no con capturas.
- **La portada pasa a anunciar los niveles con diploma y el portal de familias.** Los dos están activos en producción desde el 15-11-2026. Elvis lo decidió el 04-12-2026, primero al aprobar el boceto y después de forma expresa para el portal. El portal se anuncia siempre como parte del plan Club y solo de consulta. Sustituye a la regla anterior de `PRODUCT.md` («no se promete portal familiar en la web») y al test «el escaparate no promete un portal para familias».
- Los textos de las piezas de la portada usan las palabras de la aplicación real: «Pasar lista», «Ahora», «Necesita tu atención», «Registrar pago recibido», «Pasar de nivel», «Diploma de nivel».
- Sin testimonios hasta que un club los autorice; sigue en pie la regla de `vault/04-Marketing/Mensajes aprobados.md`.
- Sin medición nueva: la analítica pública está apagada a propósito en el código (`src/lib/optional-tracking-policy.ts`, `src/lib/growth/client.ts`). Encenderla es una decisión aparte, todavía no tomada.

## 2026-11-24 — Borrar solicitudes de contacto no convertidas a los seis meses (decisión de Elvis)

- Las solicitudes de contacto que no llegan a ser clientes se borran seis meses después de su última actividad.
- Se considera convertido un lead con `tenant_id` o `academy_id`, con `academy_trials.converted_at` informado, o con un resultado enlazado `lead_trial_outcomes.outcome` cuyo valor normalizado sea `converted`.
- La limpieza programada elimina los datos vinculados con relación verificable; las claves de idempotencia por `submission_id` permiten identificar los eventos y logs de correo de ese envío. No se eliminan eventos ni correos sin esa relación exacta.
- La constante del plazo cita la decisión de 2026-11-24. El cron y su candidata SQL quedan sin aplicar a cualquier base.
- El esquema no enumera `lead_trial_outcomes.outcome` ni ofrece un escritor canónico; hasta que eso cambie, la señal de conversión admitida es exactamente `converted`, normalizada en mayúsculas y espacios.

## 2026-11-24 — Nueva oferta Gratis/Club, sedes y planes heredados (decisión de Elvis)

- Sustituir Free/Starter/Growth/Network en la oferta por Gratis (0 €) y Club (29 €/mes o 290 €/año, IVA incluido en España peninsular y Baleares). Gratis admite 30 gimnastas y dos miembros de equipo contando a la dueña; grupos y clases sin límite. Club no limita gimnastas, equipo, grupos ni clases e incluye una sede.
- Sede adicional: 20 €/mes o 200 €/año con IVA incluido por cada `location` activa extra dentro de la misma academia. Stripe usa un segundo concepto de suscripción y la cantidad es sedes activas menos una; añadir/desactivar sede aplica prorrateo. Alta autoservicio.
- Prueba de Club de 30 días sin tarjeta. ~~Precio fundador~~ (retirado el 28-12-2026) para los primeros diez clubes de Málaga: 24,90 €/mes durante 12 meses y luego el precio ordinario. Stripe aplica descuento fijo de 3,39 € antes del IVA (equivalente redondeado a 4,10 € de ahorro final con 21 %); configurar 4,10 € antes del IVA no daría 24,90 €.
- ~~No crear el producto de fundador separado. Permitir códigos promocionales en Club mensual.~~ (retirado el 28-12-2026) Los objetos Stripe y sus IDs los crea otro agente autorizado; este cambio no toca Stripe, Supabase ni producción.
- `pro`/Starter y `premium`/Growth (y Network si existe) son códigos heredados ocultos: conservar sus suscripciones, Prices e importes vigentes hasta cambio voluntario de la dueña, otorgándoles derechos de Club. No aumentar ni migrar el precio automáticamente.
- No publicar precio en México ni importes en MXN. Mantener el Tax Rate exclusivo español de Stripe y la emisión fiscal SaaS por FacturaDirecta.
- Candidata `docs/deployment/candidates/20261124121000_pricing_club_locations_candidate.sql`; queda pendiente de revisión y autorización separada. La aplicación requiere gates de checkout/Stripe completos; la candidata no se aplicó.
## 2026-11-24 — Private academy logo in Settings and diplomas

- **Data and file.** `zaltyko.organizations.logo_path` stores `<organization_id>/logo.<ext>` in the private `organization-logos` bucket. Accepted formats are PNG, JPEG and WebP up to 1 MB; SVG is excluded. This is separate from legacy `academies.logo_url` and is not a public URL.
- **Access.** Server-side upload and removal require an active `owner` or `admin` membership with access to every site. Families receive a ten-minute signed URL only after authorization to read that diploma. A restrictive policy blocks direct `anon` and `authenticated` access.
- **Compatibility.** No feature flag is needed: Settings hides logo controls while `logo_path` is absent, and the diploma reads the field through the row's JSON representation, which returns `null` before the candidate column exists without aborting the transaction.
- **Compatibility.** No feature flag is needed. Drizzle omits the candidate column; the organization-logo storage boundary checks `information_schema` before explicit SQL reads or writes. Without the column, Settings hides upload controls, POST/DELETE return 503 without touching Storage, and diplomas render without a logo.
- **Data rights.** The catalog classifies but omits `logo_path` from the JSON export; neither the private object locator nor its bytes are included. Canonical academy disposition is a review plan and does not delete data. There is no canonical organization erasure executor; if one is added, it must delete the Storage object through the Storage API as well as the database rows.
- **Status.** Candidate only: `20261124120000_organization_logos_candidate.sql`; not applied in any environment. The earlier decision to allow public logos in `actor-photos` does not apply to this private diploma asset.


## 2026-11-19 — Biblioteca de elementos, fase C: decisiones del ADR-0029 aplicadas al construirla

**Hallazgo/fuente:**
- `docs/architecture/adr/0029-biblioteca-de-elementos-y-niveles.md`, «Decisiones de Elvis» (1–14, tomadas el 19-11-2026), §1–§3, §8, §9 y §11.
- Informe legal `documentacion/Zaltyko/legal/biblioteca-y-niveles-federativos.md` (fuera del repo; es una investigación, no una opinión de abogado).
- `docs/producto/biblioteca-de-elementos.md`.

**Decisión/importancia:** fijan qué datos de federaciones puede publicar Zaltyko y cómo; un error aquí es un riesgo de derechos de autor en un repositorio público.

- Biblioteca con artística femenina y masculina; la rítmica, después (decisión 1). Femenina primero, en tandas de unos 50 elementos (12).
- Solo hechos del Código (nombre, aparato, grupo, valor); nunca su texto ni sus dibujos. Descripciones propias redactadas por Claude en «sala limpia», comprobación entre idiomas y revisión de Elvis con una muestra manual del 10 % por tanda; no esperan a L10 (2, 8).
- Sin vídeo, sin imágenes y nada de Upgrade Gymnastics ni GymPro Atlas (4, 9).
- Todos los planes, Free incluido (10). Datos en el repositorio público, con aviso de autoría en cada archivo (11).
- Avisos sobre contenido en `/avisos-de-contenido`; un aviso no retira nada; «Retirar» es del superadministrador; nombre y correo de quien avisa, borrados 2 años después del cierre (14).
- La prohibición de nombrar federaciones queda limitada a las plantillas de ejemplo; la FIG solo aparece en el pie de atribución, en texto.
- Puntuaciones antiguas por elemento retiradas del código; la candidata que borra las tablas antiguas, después de la fase C y primero en staging (13).
- Cada paso en producción, con permiso expreso (6). Orden obligatorio: código que acepta los dos conjuntos de columnas, candidatas en staging y luego en producción, y la bandera al final (§3.5).

**Siguiente paso:**
- Elvis revisa la tanda 1 (salto, grupos 1 a 3, 51 elementos en borrador) con el archivo de revisión entregado.
- Permisos por entorno para las candidatas, la semilla y el trabajo programado; prueba en staging; después, las banderas.
- Fase D (plantillas RFEG de solo hechos), en su propia PR.


## 2026-11-18 — Cobro automático de cuotas, Fase 4: respuestas D1–D13 (ADR-0028)

**Hallazgo/fuente:**
- `docs/architecture/adr/0028-cobro-automatico-de-cuotas-con-connect.md`, «Fase 4: respuestas D1–D13 y cómo quedó construida (18-11-2026)».
- `docs/superpowers/plans/2026-11-18-cobro-automatico-fase4-eventos-stripe.md`, «Respuestas». Palabras de Elvis citadas por la sesión coordinadora.

**Decisión/importancia:** deciden qué pasa con la cuota cuando el dinero vuelve a la familia y qué se le enseña.

- De Elvis: D2 «Nueva cuota pendiente» (domiciliación devuelta: cuota nueva a mano); D3 «Marcar y avisar» (disputa de tarjeta perdida, sin deuda automática); D6 «Sí, apagado hasta abogado» (justificante «no es factura», bandera apagada hasta L6, abogado/gestor); D12 «De momento no» (sin correo el día antes).
- Del coordinador: D1 cuota pagada marcada «Devuelta»; D4 disputa abierta o ganada, sigue pagada; D5 solo la academia devuelve, desde Stripe; D7 3 días y un correo cada vez; D8 Standard v1 en PR aparte (aquí solo deja de guardar el evento entero); D9 cortacircuitos 3 seguidos o 20 % desde 10; D10 cobro doble, aviso a la academia; D11 mismo correo que tarjeta, sin prometer reintento; D13 apagar o filtrar el destino antiguo antes del primer cobro real, y no vaciar `billing_events.payload` sin Elvis.

**Siguiente paso:**
- CI verde de la PR en borrador y revisión final.
- Tarea 14 en staging (destino de eventos, secreto, banderas, candidata, destino antiguo): necesita la autorización de Elvis.
- Pendiente de Elvis: autorizar vaciar los eventos enteros antiguos (D13); L4 y L6 con el abogado/gestor.

## 2026-11-17 — Cobro automático de cuotas, Fase 3: decisiones de Elvis tras el estudio de la competencia (ADR-0028)

**Hallazgo/fuente:**
- `documentacion/Zaltyko/auditoria-2026-11-17/cobros-competencia.md` (fuera del repo; sus datos no se copian aquí).
- `docs/architecture/adr/0028-cobro-automatico-de-cuotas-con-connect.md`, «Decisiones de Elvis del 17-11-2026» y «Añadidos de la ronda de revisión de la PR #349». Palabras de Elvis citadas por la sesión coordinadora.

**Decisión/importancia:** decisiones de Elvis del 17-11-2026; cambian cuándo y cuántas veces se cobra.

- Día fijo: nunca antes del vencimiento. Elvis: «Sí, así», a «¿Te vale nunca cobrar antes del vencimiento?».
- P3 nueva: hasta 3 reintentos de tarjeta a 1, 3 y 7 días, solo fallos recuperables. Elvis: «3 reintentos: 1, 3 y 7 días». **Sustituye** a «1 reintento tarjeta» (entrada de abajo, 17-11-2026).
- «Primero solo tarjeta»: la domiciliación, con bandera aparte y apagada hasta la Fase 4.
- Aviso a la familia en el primer fallo, con enlace a `/familia/cuotas`; la academia ve la incidencia.
- Texto de costes, sin cifras: «Stripe cobra su tarifa por cada pago a la academia; Zaltyko no cobra comisión.».
- Del coordinador (ronda): tras un recordatorio de pago enviado no se cobra nunca automáticamente; con la bandera apagada, un cobro en marcha sigue reteniendo recordatorios.

**Siguiente paso:**
- CI verde de la PR #349 y revisión final de la ronda.
- Pendientes de Elvis: la regla del cambio real de plan y los 3 días de margen de los recordatorios.
- No reencender la bandera con reintentos pendientes sin revisarlos.

## 2026-11-17 — Cobro automático de cuotas, Fase 3: cómo se cobra cada mes (ADR-0028)

**Hallazgo/fuente:**
- `docs/architecture/adr/0028-cobro-automatico-de-cuotas-con-connect.md`: «Respuestas de Elvis para la Fase 3», «Reglas añadidas al construir la Fase 3» y «Decisiones mías», 15–27.
- `docs/COBROS_Y_CUOTAS.md`, «Cobro automático de cuotas (Fase 3)».
- Hallazgo al construir: la revisión del plan sube en cada renovación de Stripe; comparándola tal cual, el cobro automático solo habría funcionado el primer mes.

**Decisión/importancia:** Elvis respondió P1–P3 el 16-11-2026 (un cobro por familia, sede y mes; día de vencimiento o día fijo; un reintento de tarjeta a los 3 días, ninguno en SEPA; **el reintento único quedó sustituido el 17-11-2026** por 3 reintentos a 1, 3 y 7 días, entrada de arriba). El resto son decisiones de Claude y de la sesión coordinadora; corregibles.

- Tabla propia de intentos de cobro; no se reutiliza `payment_attempts`.
- Nunca dos cobros: un solo intento abierto por factura; crear y confirmar por separado con claves propias; al reanudar, el `pi_…` guardado o la búsqueda por metadata.
- Nunca «fallido» sin leer Stripe; varios cobros para un intento, aviso a la academia.
- Todo cobro hecho queda registrado; lo que no se pueda repartir, aviso «Necesita revisión».
- La puerta se repite el día del cobro: pagador vigente hoy, cuota del pagador de la factura, cuenta releída en la última hora, solo euros. Un motivo definitivo cierra la cuota con un intento cancelado y vuelve a manual con recordatorios.
- Con la bandera apagada el proceso solo pone al día lo que ya estaba en curso.
- Pago manual: 409 con un cobro en curso; cancela un reintento pendiente.
- La academia puede «Cancelar el cobro automático» o «Marcar como revisado»; ninguna cierra un cobro que movió dinero.
- **A confirmar por Elvis:**
  - nunca cobrar antes del vencimiento (si el día fijo cae antes, el día del vencimiento) — **confirmada por Elvis el 17-11-2026**;
  - no reintentar tarjeta perdida, robada, fraude, «no repetir», «retener la tarjeta» ni autenticación — **incluida en la P3 nueva del 17-11-2026**;
  - `generic_decline` y `do_not_honor` se reintentan una vez (coste si es incorrecto: un reintento inútil) — **sustituida el 17-11-2026**: entran en los 3 reintentos;
  - la preferencia automática vale hasta un cambio real de plan (otro plan, otra suscripción u otro contrato), no se invalida con cada renovación;
  - 3 días de margen antes de volver a recordar una cuota automática sin intento.

**Siguiente paso:**
- CI verde de la PR #349 y revisión final del coordinador.
- Con autorización de Elvis: candidato en Supabase staging, bandera en Vercel staging y trabajo de pg_cron de staging; prueba con tarjeta y después con domiciliación.
- Confirmación de Elvis a las reglas de arriba; abogado (L3, L4) antes de cualquier familia real.
- Fase 4: eventos de Stripe, 3DS, devoluciones, disputas y recibo.

## 2026-11-16 — Cobro automático de cuotas, Fase 2: cómo guarda la familia su método de pago (ADR-0028)

**Hallazgo/fuente:**
- `docs/architecture/adr/0028-cobro-automatico-de-cuotas-con-connect.md`, «Decisiones mías», 10–14.
- `docs/COBROS_Y_CUOTAS.md`, «Pago automático de la familia (Fase 2)».
- El esquema reservado `family_payment_authorizations` exige el método (`pm_…`) desde el primer momento y no tiene sitio para el Customer ni para la evidencia del consentimiento.

**Decisión/importancia:** decisiones de diseño de Claude dentro del ADR aceptado por Elvis; corregibles.

- Tabla nueva de intentos (`family_payment_setup_attempts`) como evidencia del consentimiento; la autorización `active` solo nace cuando Stripe confirma. Un Customer por pagador y cuenta conectada, reutilizado del último intento.
- Texto de autorización en borrador (`borrador-2026-11-16`) sin valor legal hasta L3. Para la domiciliación, el texto de la orden lo pone Stripe, con la academia como acreedora.
- Sin respaldo por evento en esta fase: si la familia cierra tras la verificación del banco, repite. Lo cubre la Fase 4.
- Revocar marca primero `revoked` y desliga después en Stripe; si Stripe falla, la revocación se mantiene. Revocar no exige la bandera de la Fase 2, ni plan, ni academia lista; sí clave de prueba, base que no es la de producción y almacén de las Fases 1 y 2. Con la bandera apagada la familia solo ve el método que ya tenía (sin poder cambiarlo) y la academia ve y retira los activos (decisión del coordinador en la revisión final).
- Una sola autorización activa por pagador y cuenta; cambiar de método revoca la anterior en la misma transacción.
- Verificación del banco rechazada (3DS fallido): no es «pendiente»; el intento se abandona y la familia vuelve a guardarlo. Solo se guarda que hubo error, nunca su contenido.
- Panel de la academia con fechas en hora de Madrid: la Fase 2 solo es para España.
- Deuda abierta: si la persona deja de ser la pagadora (fila de `family_payers` cerrada o tutor inactivo), su autorización sigue activa y puede haber dos activas en la misma familia. Requisito para la Fase 3: solo se cobra la del pagador vigente con tutor activo. Pendiente decidir si quien consintió conserva la vía de revocación.

**Siguiente paso:**
- CI verde de la PR y revisión del coordinador.
- Con autorización de Elvis: candidato en Supabase staging, bandera en Vercel staging y recorrido con tarjetas y domiciliación de prueba.
- Respuesta del abogado a L3 (texto definitivo) antes de cualquier familia real.

## 2026-11-16 — Cobro automático de cuotas: se levanta la línea roja solo para cuotas (ADR-0028)

**Hallazgo/fuente:**
- `docs/architecture/adr/0028-cobro-automatico-de-cuotas-con-connect.md`.
- Auditoría del 16-11-2026: ninguna academia puede cobrar de forma automática. El código Stripe para familias es Standard v1, está cerrado con 410 y escribe en el modelo antiguo.
- Comprobado en Stripe sandbox, solo lectura: Accounts v2 responde.

**Decisión/importancia:** Elvis decidió el 16-11-2026 y aprobó el ADR.

- Se levanta la línea roja de lanzamiento solo para cobrar cuotas del libro canónico a la cuenta Stripe de la propia academia. El resto de lo retirado sigue en 410.
- Modelo Connect Accounts v2: cargo directo, panel completo; comisiones y pérdidas a cargo de Stripe.
- Sin comisión de Zaltyko.
- Tarjeta y domiciliación SEPA.
- Fase 1 solo para España, con plan de pago vigente.
- Cada fase va detrás de su bandera por entorno.
- Autorizado en staging: destino de eventos en Stripe sandbox, secreto y bandera en Vercel staging, y migración candidata en Supabase staging.

**Siguiente paso:**
- Fase 1 «Conectar Stripe» en `/owner`.
- Resolver con el abogado y con «Elvis Finanzas» las preguntas L1–L7 antes de cobrar a familias reales.
- Producción y Stripe Live solo con autorización expresa.

## 2026-11-14 — Retirar /app entero (no solo el dashboard) y no tratar datos de salud

**Hallazgo/fuente:** `docs/qa/retiro-panel-app-2026-11-14.md`; ADR-0007. `/app` era el único consumidor de `athlete_documents` y del certificado médico.

**Decisión/importancia:** se borra el panel en lugar de dejarlo en cuarentena, porque no hay clientes que lo usen y mantenerlo conservaba tratamiento de datos de salud de menores. `/app/**` redirige a `/owner`. Las APIs de cobros con pruebas propias (recordatorio de cuota, mensualidades, registrar pago, recibo familiar) se conservan sin consumidor web hasta decidir su sustituto en `/owner`.

**Siguiente paso:** Elvis decide si autoriza la candidata SQL (`20261114120000_retire_legacy_health_data_candidate.sql`) y el borrado de Storage.

## 2026-11-14 — Niveles y progresión por aparato (A6): plantillas orientativas, apagado hasta autorización de Elvis

**Hallazgo/fuente:** análisis de competencia del 14-11-2026, punto A6 (progresión por niveles y aparatos con informe y diploma; el seguimiento de habilidades de iClassPro como referencia); `docs/producto/niveles-y-progresion.md`.

**Decisión/importancia (provisional):**
- **Plantillas por disciplina y de la academia.** GAF, GAM y rítmica (`artistic_female`, `artistic_male`, `rhythmic`). La academia crea, copia y edita; lo que quita se archiva y el progreso se conserva. Tres ejemplos de Zaltyko, **orientativos y sin citar ninguna federación**: ni RFEG ni FMG, porque no se ha revisado su fuente ni su licencia.
- **Nivel actual = primero sin paso de nivel; se pasa en orden y con todos los obligatorios conseguidos.** El paso de nivel es un hecho con fecha (sin anulación en esta versión) y origen del diploma.
- **Diploma por impresión del navegador (A4 apaisado, también PDF).** Sin dependencia nueva. La marca de la academia es su nombre: aún no hay logotipo ni color por academia.
- **Familias: solo lectura en `/familia/gimnastas/[id]`**, sin nombres del equipo y con el diploma.
- **Entrenadoras.** Evalúan a cualquier gimnasta de su sede (inscripción o grupo abierto) y pueden registrar el paso de nivel: decidido el 14-11-2026 en la revisión. Las repeticiones idempotentes con otros datos son un 409.
- **Dos llaves:** candidato `20261114121000_skill_levels_candidate.sql` (sin aplicar) y `ZALTYKO_SKILL_LEVELS_ENABLED` (apagada). Derechos de datos cableados desde el primer día.

**Siguiente paso:** Elvis decide los nueve puntos «Decide Elvis» del documento de producto y autoriza aplicar el candidato primero en staging.

## 2026-11-11 — Importación desde Excel/CSV (O4): criterio de duplicados conservador

**Hallazgo/fuente:** matriz competitiva (O4); `docs/producto/importacion-excel.md`. RG Manager, OneClub, Clybo y FlipBiz anuncian importación; el canónico `/owner` no tenía ninguna.

**Decisión/importancia (provisional, conservadora):**
- **Duplicados.** La misma gimnasta es mismo nombre y apellidos, sin mayúsculas, tildes ni signos, más la misma fecha de nacimiento, dentro de la academia y aunque esté archivada. Una gimnasta existente con el mismo nombre y sin fecha bloquea la fila.
- **Tutor.** No se crea pagador. Un tutor existente se reutiliza solo si coinciden el contacto y el nombre y tiene una única familia activa.
- **Permisos y reglas (ronda 2).** Solo la propiedad o la administración con todas las sedes. La fecha de nacimiento es opcional y los contactos siguen la regla exacta del editor, como el alta manual. Hay una declaración legal obligatoria antes de importar.
- **Plan.** Se importa hasta el límite del plan, en el orden del fichero.
- **Datos.** Sin tabla de lotes: el resultado vive en el evento de outbox, que también da la idempotencia.

**Siguiente paso:** Elvis confirma o cambia los nueve puntos «Decide Elvis» del documento de producto.

## 2026-11-11 — Titulares por clase y sustituciones (O1): opciones conservadoras pendientes de Elvis

**Hallazgo/fuente:** O1 de `docs/research/competencia/matriz-competitiva.md`; diseño en `docs/producto/entrenadoras-por-clase.md`. `zaltyko.session_staff` existe en `supabase/migrations`, pero nada modelaba la titular de una clase ni la marca de sustitución.

**Decisión/importancia (provisional, conservadora):** solo es asignable una ficha de equipo activa vinculada a un acceso activo con rol Entrenador/a y la sede; no se crean fichas a partir del correo de Auth. El motivo de sustitución es un código cerrado, sin texto libre. Cualquier entrenadora de la sede sigue pasando lista en cualquier sesión (P1 #8, opción A). Titulares y sustituciones quedan dormidos tras el candidato `20261111180000_coach_assignment_candidate.sql`.

**Siguiente paso:** Elvis decide el vínculo ficha ↔ acceso (propuesta: que lo cree la aceptación de la invitación de O3) y autoriza (o no) aplicar el candidato.

## 2026-11-11 — Objetivos y observaciones: opciones conservadoras pendientes de Elvis

**Hallazgo/fuente:** P2 #17 (primera parte), `docs/producto/objetivos-y-observaciones.md`.

**Decisión/importancia (provisional, conservadora):** el entrenador solo edita sus observaciones y solo cambia el estado de los objetivos que creó; cada registro solo lo ve quien tiene la sede donde se creó; la coordinación con sedes seleccionadas queda limitada a ellas; no hay borrado; la gimnasta archivada es de solo lectura y deja de verla el entrenador; el portal de familias no muestra observaciones aunque estén marcadas como compartibles.

**Siguiente paso:** Elvis confirma o cambia cada punto y autoriza (o no) aplicar el candidato `20261111120000_athlete_progress_candidate.sql`.

## 2026-11-10 — Puerta de entrada «operación diaria» y prioridad a entrenadoras

**Hallazgo/fuente:** investigación competitiva de 9 empresas (RG Manager, ScoreGym, GimnasiaTotal, Clybo, OneClub, Clupik, Jackrabbit, iClassPro, FlipBiz) en `docs/research/competencia/`. Los competidores españoles se venden por cobros, familias y documentos; ScoreGym muestra entrenadora por grupo y RG Manager anuncia sustituciones, pero ninguno muestra evidencia pública de detectar choques de horario, entrenadora o pista. Zaltyko tiene `zaltyko.session_staff` y la regla `session_without_coach`, pero no hay API ni pantalla para asignar entrenadoras, y la detección de solapes solo mira las franjas de una misma clase.

**Decisión/importancia:** vender primero a clubes de rítmica o artística en España con 30–150 gimnastas y 3–10 entrenadoras, entrando por la operación diaria (grupos, entrenadoras, horarios, asistencia), no por cobros. Prioridad de producto (igualar): invitaciones de entrenadoras → entrenadora titular por clase con sustitución por sesión → importación desde Excel. La diferenciación son los avisos de choque, que se validan antes de construirlos. Precios y límites no cambian sin evidencia de entrevistas. Akros se usa solo como ejemplo de cómo trabaja una academia, no como prueba de mercado.

**Siguiente paso:** ejecutar `docs/research/competencia/plan-validacion-30-dias.md` (10 entrevistas, 3 pilotos y experimentos E1/E2). Reabrir la decisión si 6/10 entrevistas ponen el cobro o SEPA como primer dolor.

## 2026-10-26 — Vendedor previsto y contratación Live cerrada durante el alta

**Hallazgo/fuente:** Elvis confirma que venderá como autónomo en España, pero todavía no ha formalizado el alta; nombre Elvis Valdes Inerarte y correo oficial hola@zaltyko.com. Precios base sin IVA. No aporta NIF ni domicilio profesional.

**Decisión/importancia:** preparar un perfil único y textos con estado de preparación, sin afirmar alta efectiva. Checkout Live se rechaza antes de reservar operaciones o llamar al proveedor hasta acreditar alta, identidad, buzón operativo, fiscalidad, cálculo del impuesto, textos y apertura. Completar datos no habilita cargos automáticamente. Portal/webhooks y Stripe test se conservan. No configurar impuestos automáticos ni usar datos ficticios.

**Siguiente paso:** CI/revisión del cambio y completar solo con los datos reales tras el alta. El contrato fiscal de Checkout sigue pendiente de implementación específica y prueba. Guía docs/deployment/spain-seller-activation-2026-10-26.md. No cambio productivo ni del ensayo.

## 2026-10-25 — Reunir dependencias y MVP conservando ambos historiales

- Integrar la rama de PR #236 en #234 sin rebase ni force-push. Mantener las
  versiones más recientes ya bloqueadas en el MVP, el guard de red estricto y
  las guardas operativas; incorporar compatibilidad UUID-like y parche Zod
  transitivo. La combinación requiere controles remotos y revisión propios.
- El origen `f626351` continúa hasta `d5b8d961` en el checkout recuperado.
  La importación `f0bc9383` conserva todos sus 1.939 blobs de producto y cinco
  archivos adicionales de main. Esta comparación acredita procedencia del
  árbol; no convierte la importación en continuidad de commits.
- Sin aplicación SQL ni despliegues en esta integración; las fixtures del
  ensayo y producción permanecen fuera de sus efectos.

## 2026-10-25 — Free sobre capacidad: conservar datos y solo lectura

- **Decisión humana:** si una academia supera cualquier límite de Free, conservar
  sus datos y dejar la operativa en solo lectura hasta regularizar. Mantener
  disponibles tanto el archivo explícito del excedente como la contratación
  de capacidad suficiente.
- **Alcance:** política funcional del producto; no autoriza cambios en
  producción ni sobre las cuatro academias protegidas del sandbox. El candidato
  PR #234 implementa guardas transaccionales en rutas de escritura revisadas.
- **Verificación:** CI remota `40193392534` pasó en `1637221798bee56b8aee9db176a277429103db40`.
  E2E autenticado fue omitido; aplicación de la política con sesiones reales y
  ausencia de efectos parciales siguen **NO VERIFICADAS** en este HEAD.

## Cierre CI exacto — 2026-10-16, 08:10 UTC

CI38868296319 terminó **COMPLETED/SUCCESS**, updated07:59:04UTC, para
`cd764dc2de0d52bad5f5df4b49fbc3562f4cff27`. Main reconfirmó API y jobs;
gate116873698349SUCCESS. Static38868296301 y Directory38868296302SUCCESS
exactSHA (QA). Chromium/Firefox/WebKit: 1passed31.3/35.0/36.7s; fase next-build
213590.206/221241.228/231119.265ms, bajo240s. Cleanup reportado por runner:
07:43:30.864/07:51:14.916/07:58:57.716UTC; NO inventarioDockerindependiente.

Los3detailcomplete,22564events,249.893/263.09/262.911ms de análisis. Server
webpack96.3/103.3/109.8s; NFTglobal51.1/51.7/52.9s aggregate_only. Spans
inclusivos/solapados NOCPU/tiempoparedcausal.1225IDsdesconocidos,7spans
no soportados y1255rutas sinatribuir impiden cobertura universal; top10por
679client/1864servergrupos. **Timeout anterior NO reproducido; NO causa
raíz demostrada ni fix de rendimiento acreditado.** Frontend cerró revisión
readonly (cursor2): NO-GO optimizar código/config sin ajuste causal mínimo;
no inició inspecciones, pruebas ni ejecuciones. Todos los peers quedan IDLE.

Autorización **CONSUMIDA**, sin más push/rerun/dispatch/cancel ni despliegue.
Auth/readiness/public/smoke/LighthouseSKIPPED, no validación de producción.
Seguridad residual, esquema/orden/rolapp/recuperación/review/publicación
siguen **NO-GO**, independientes del CI verde. Backups ya consultados;
no repetir pregunta ni operarDB. Notas SOLOLOCAL, no empujar por documentos.
Fuente: docs/qa/ci-cd764dc2-candidate-2026-10-16.md y API/logs saneados del
[único run](https://github.com/mentessaas/Zaltyko/actions/runs/38868296319).
La cola y autorizaciones de debajo son HISTÓRICO, no estado vigente.

## Corrida única lanzada — 2026-10-16, 07:37 UTC

Main efectuó UN push normal a PR226 a las07:36UTC, bf0aad14→
`cd764dc2de0d52bad5f5df4b49fbc3562f4cff27`. La nueva autorización está
**CONSUMIDA**. CI38868296319 creada07:36:32UTC está QUEUED según API07:37.
Static38868296301SUCCESS07:37:07 y Directory38868296302SUCCESS07:37:09,
ambas exactSHA; no son gatefuncional ni cierreCI. QA monitoriza esa única
corrida readonly con backoff, sin reruns/dispatch/cancel/push ni pruebaslocales.
Fuente nueva: docs/qa/ci-cd764dc2-candidate-2026-10-16.md.

Fuentes idénticas al GO estático QA e8782f3a, Main85/85mocks/tsc/lint/formato/
audit/diffPASS; protecciones GH07:28–29/Vercel07:36 verificadas sin cambios.
240s/matriz/Node22/Sentry/tracing/worker/cleanup intactos. Sin merge/deploy/DDL/
pagos/filasreales. Estas notas de lanzamiento son SOLOLOCAL, NOempujar ni
causar otroCI. GitHub push informó7vulnerabilidadesdefault(2critical5high);
seguridad/esquema/rolapp/recuperación/review/publicación siguen **NO-GO**.
Preparación y autorizaciones de debajo son historial, no permiso de otra corrida.

## Preparación verificada — 2026-10-16, 07:35 UTC

Integrado LOCAL el diagnóstico post-build `e8782f3a67466902a000109161d51b3db904d8f4`,
cuatro archivos selectivos tras Frontend1799cda4. QA final exacto GO estático
para UNA corrida existente, NO publicación. Corregidos anchors cerrados/IDs
inequívocos, ranking cooperativo y agregado traceEntryCount 0..1000000:
overflow omite el campo de esa clave sin emitir después un total parcial.
Catálogo fijo versionado, no fuentes/perfiles/env/datos reales en salida;
resumen16KiB, línea con sobre/progreso <=16653bytes. 1s cooperativo postproceso,
no hardkill; 240s del build y sampler/lifecycle/protecciones intactos.

Main85/85tests sintéticos en5suites,18.60s(tests2.97s),tsc noEmit incrementalfalse0,
ESLint0warnings, formato y diff-check PASS; audit:env73 sin leer valores.
Sin installs/build/E2E/Docker/pulls locales. Protecciones readonly07:28–29UTC:
Vercel previewsDisabled/prodbranchmain, deploymentEnabledfalse, Deploydisabled,
main strict/admins/1review/dismiss-stale/6checks, Actionsread/noapprove;
Productionmainonly/preventselfreviewtrue, bypassadminpermitido(NOabsoluto).
PR226OPENdraftREVIEW_REQUIRED remoto bf0aad14. NO merge/deploy/DDL/pagos.
A esta hora NO push ni nuevoCI: permiso aún NOconsumido; Main hará un único
push sustantivo, registrará SHA/run y no encadenará reruns/dispatch ni notas.
Fuente: docs/qa/build-trace-attribution-2026-10-16.md. Gates seguridad/esquema/
rolapp/recuperación/review/publicación separados; **NO-GO release**.

## Nueva autorización — 2026-10-16, 00:10 CEST (15 oct 22:10 UTC)

El humano autoriza expresamente preparar, revisar y ejecutar **UNA corrida
adicional del CI existente**, manteniendo 240 segundos y sin desplegar.
Sustituye la espera de permiso de las entradas históricas inferiores; la
corrida anterior bf0aad14/38749323693 ya consumió su autorización y acabó FAIL.
La nueva todavía NO se ha lanzado ni consumido. Main coordina únicamente los
tres chats APP existentes: Frontend diseña atribución por compilador/módulo,
Backend contrasta tracing/rutas en Next15.5.27, QA define y revisa privacidad,
límites, sobrecoste y contratos. Primero diseño readonly, después revisión e
implementación acotada; no cambios de producto/config de optimización a ciegas.

Preferir resumen de trazas ya existentes tras build a nueva instrumentación.
Sin perfiles crudos, fuentes, secretos, valores de entorno o datos reales.
Conservar matriz/checks/Node22/Sentry/tracing/worker/240s/cleanup/protecciones.
Solo Main podrá integrar y efectuar un único push sustantivo que active CI,
tras validación focal y reconfirmación readonly de protecciones; sin reruns,
dispatch, nuevos runners/jobs ni pushes de notas durante la ejecución.
No builds/E2E/Docker/pulls/instalaciones locales. Sin merge/deploy/DDL/pagos;
seguridad, esquema/rol app/recuperación y revisión independiente siguen gates
separados. No repetir petición Backups. **Publicación continúa NO-GO.**

## 2026-10-15 — Bloqueo causal confirmado; siguiente ejecución requiere decisión

Frontend145 termina readonly: datos nuevos localizan fases, no módulo/ruta/
plugin ni ajuste mínimo justificable. NO-GO para optimizar código/config.
Solicitar UNA corrida adicional del CI existente para atribución por compilador
módulo/tracing, con diseño/revisión previa de privacidad/volumen/sobrecoste,
matriz240s/Node22/Sentry/tracing/cleanup y protecciones intactos. Sin perfiles
crudos/fuentes/secretos/env ni datos reales. AÚN NO hay permiso ni diseño
implementado ni ejecución. No repetir solicitud en cadaheartbeat; esperar
respuesta sin nuevosCI/push/instrumentación. No merge/deploy/DDL ni GOrelease.


## 2026-10-15 — Cerrar el diagnóstico CI sin encadenar ejecuciones

14:37UTC MainAPI/logs+QA208: CIbf0aad14/38749323693 FAILURE y gateFAIL.
Chromium/WebKit timeout240s antesPlaywright; Firefox1test26.9s(total36.2s)PASS,
build238910ms. Trescleanups reportados. CPUhostmax100%/PSI/memoria50% no
atribuyen carga a Next ni demuestran causa; no cambiar a ciegas build/checks.
Autorizar SOLO Frontendcomparaciónreadonly de nuevaevidencia/código instalado,
sin implementaciones/builds/tests/Docker/nuevoCI/push ni instrumentación nueva.
Autorización humana de UNA corrida ya consumida; no repetir permiso ni encadenar
CI. Conservar240s/Node22/Sentry/tracing/cleanup/protecciones y gates separados.
NO-GOrelease, sin merge/deploy/DDL/filasreales; Backups no repetirpetición.

## 2026-10-15 — Ejecutada la única corrida adicional autorizada

14:12UTC push normal del candidato bf0aad14, sin merge/despliegue, tras QA203 GO
exacto del sampler, integración Main528/528mocks13files y checks. Se conservan
protecciones verificadas14:11UTC y240s/Node22/Sentry/tracing/matriz/cleanup.
CI38749323693 es la única corrida nueva; QA monitoriza ese SHA y sus Static/
Directory sin rerun/dispatch. No más diagnósticosCI automáticos por notas ni
afirmar causa/readiness por métricas host. No empujar notas mientras corre CI.
Seguridad/destino/recuperación/revisión independiente/publicación siguen NO-GO.

## 2026-10-15 — Autorizada una corrida de diagnóstico acotado

El usuario responde «Si te autorizo a todos pero termina de poner todo listo»
a la solicitud explícita de una única corrida adicional del CI existente con
CPU/memoria saneados. Queda revocada la espera de permiso de diagnóstico, no
los gates de publicación. Backend prepara instrumentación local aislada;
Frontend/QA/Main revisan privacidad, límites y lifecycle antes de integrar.
Un candidato sustantivo y una corrida automática tras checks/protecciones:
sin dispatch/reruns duplicados, nuevos jobs/runners, ampliar240s ni retirar
Sentry/tracing/Node22/comprobaciones/cleanup. Sin datos reales ni despliegue.
Merge, publicación, DDL irreversible y pagos requieren decisión específica.
No inferir causalidad de métricas host ni readiness de mocks verdes.

## 2026-10-15 — Origen fijo Hub del plan activo, solo local

Tras Frontend110/QA184 GO sobre Backendc98077a6, integrar hunks de selección
exacta11activos y pin exacto; catálogo13/versiones/identidad/600s/sinretryECR
intactos. Dos excluidos conservan ECR/fallback429 positivo si helper directo.
Preservar nota histórica y suite Logflare; matrices ECR pasan a exclusiones2.
Añadir excepciones lanzadas por etapa×11; adaptar contrato Kong a secuenciaHub
exacta sin relajar identidad. Main509/509mocks12files/tscPASS; Frontend111/QA186
GOvariante. No push/CI automático: NO-GO build109 sigue sin causa concreta y
no se afirma ahorro/disponibilidadHub. Tampoco merge/deploy/DDL autorizado.
Fuente docs/qa/active-images-hub-primary-2026-10-15.md.

Para desbloquear la causa del build sin violar la prohibición de CI solo por
diagnóstico, pedir decisión específica para una sola corrida con métricas
CPU/memoria saneadas, matriz/plazos/checks actuales y sin despliegue/datos.
Artifactsmetadata del run0dfb solo muestraSBOM; no perfil existente reutilizable.
No implementar instrumentación ni push hasta respuesta; no repetir petición.

## 2026-10-15 — Plan activo compartido y cambio de origen aún local

Integrar4a60de36 tras QA166GO: precarga/preflight usan11imágenes activas, manteniendo
catálogo/pins13 y servicios ya aprobados. Main335mockPASS/tsc0/lintformato0. No se
presenta como solución al timeoutlogflare ni se autoriza otroCI por este cleanup.
Descartar cache por falta de prueba de identidadsave/load, tamaño/tiempo/coste.
Preparar LOCAL el diseño Backend105/Frontend103/QA167: HubporDIGEST primario SOLO
logflareexacto, sinECRretry/fallbacktimeout; verify+retag+postverify/600s intactos,
otros12pins conservan política anterior. Requiere diff/tests/review antesintegrar,
no disponibilidadHub asegurada ni push/CI/merge/deploy/DDL autorizado todavía.
Fuente docs/qa/ci-210aadda-candidate-2026-10-15.md.

## 2026-10-15 — Experimento sintético sin relajar gates y mitigación raíz acotada

CIe7dff88b cerróFAILURE: dos navegadoresfuncionalesPASS, celdaFirefoxagotóbuild240santesPlaywright. Se preparaunúniconuevoSHArevisado conwebpackBuildWorker solo dosmarcadoressintéticos y solo entorno nextbuild. Fuera conjunciónpropiedadausente;Sentry/tracing/Node22/240s/errores/cleanup intactos. Noesfixtemporalprobado. Node20EOLnoseusa comoarreglo. Testconfigcostosooptimizado compartiendodependenciaSentryen2importsrealesy8casosselectorVM,sin ampliar5s/15s; Main89/89PASS,QA135GOestático.

Rootbraces3.0.3recibeparchepnpmprofundidad/ciclos,2refs sinversiondrift; intégransolohunks porpadreFrontendanterior, scripts/js-yamlpreservados. Mitigaciónlocalnoresoluciónupstreamniaceptaciónuniversalderiesgo. Manteneralertasidentificables. Sinmerge/despliegue/DDL;esquema/backup/rolapp/reviewindependiente/publicaciónseparados. Fuentesdocs/qa/ci-e7dff88b-candidate-2026-10-15.md y docs/security/root-braces-cve-2026-93687.md.

## 2026-10-15 — CI por defecto sin Sandbox remoto; Owner E2E sintético como gate

| Campo | Valor |
| --- | --- |
| Evidencia | El job sintético local no era bloqueante y el gate PR dependía de readiness y E2E con credenciales del entorno `e2e-sandbox`. Se verificó en el release oficial el SHA del tar Linux x64 de Supabase CLI 2.84.2 y, en una verificación local previa, el hash del miembro binario regular extraído. |
| Decisión | Desactivar los jobs que acceden al Sandbox en el workflow CI predeterminado. Configurar el recorrido sintético local de Owner como matriz bloqueante de Chromium, Firefox y WebKit, y precargar solo las imágenes exactas del manifiesto desde GitHub Actions. |
| Consecuencia | PR y pushes ya no ejecutan readiness, migraciones ni autenticación remota del Sandbox. El runner conserva fail-closed con hashes fijos solo para `darwin-arm64` y `linux-x64`; CI valida el archivo y la extracción segura antes de añadir el CLI a PATH. La protección de rama debe requerir el nuevo check estable desde GitHub. |
| Estado | Cambio local candidato en `codex/ci-local-synthetic-gate-20261015`; no hubo ejecución de CI, Docker/Supabase, servicios remotos ni cambio de branch protection. Evidencia: [`local-synthetic-ci-gate-2026-10-15.md`](../../docs/qa/local-synthetic-ci-gate-2026-10-15.md). |

## 2026-10-14 — Fail-closed ante versiones activas ambiguas de Insights P0

| Campo | Valor |
| --- | --- |
| Evidencia | `insight_rule_versions` permite varias filas activas con la misma clave. El evaluador construía un `Map` sin orden, de modo que la versión elegida dependía del orden devuelto por PostgreSQL. El esquema y la documentación no establecen que el mayor entero sea la versión semánticamente aprobada. |
| Decisión | Leer todas las reglas activas en páginas keyset ordenadas por UUID `id`, sin filtrar claves futuras. Antes de consultas de métricas y persistencia, rechazar la evaluación completa con `AMBIGUOUS_ACTIVE_INSIGHT_RULE` si cualquiera de las nueve claves implementadas tiene más de una versión activa. No elegir `MAX(version)`. |
| Consecuencia | Se conservan claves futuras y el comportamiento de claves implementadas ausentes; una duplicidad no puede producir escrituras parciales. Resolver filas activas duplicadas sigue siendo una acción explícita de datos/operación, fuera de este cambio sin migración ni acceso remoto. |
| Estado | Implementación local en `codex/evaluate-p0-active-rule-uniqueness-20261014`, basada en `b7d8924b`. Tests focales (3/3), typecheck y ESLint pasan. Sin migración, PostgreSQL, navegador, suite completa, remoto ni push. |

## 2026-10-14 — Alta Owner independiente del perfil legacy

ADR-0027 elimina la dependencia estructural de `public.profiles` en alta Owner:
identidad Auth verificada y membresía canónica son la autoridad. Consentimiento
contractual canónico se vincula a auth.users, con RLS/grants y auditoría atómica
append-only; no concede roles ni habilita tracking/cobros. No se reconstruye el
modelo legacy ni se importan consentimientos para pasar QA. La aceptación
visible se verifica desde signup real sobre stack limpio. Implementación y SQL
remotos pendientes; ver [ADR-0027](../../docs/architecture/adr/0027-alta-owner-y-consentimiento-sin-perfil-legacy.md).

## 2026-10-14 — Cuota mensual y base única de integración MVP

La regla aprobada por el propietario es mensual por gimnasta y tarifa. ADR-0026
fija factura por familia+sede+mes, importe efectivo de cada inscripción activa,
mes completo sin prorrateo, pagador/vencimiento explícitos y cotización de
servidor. Emisión crea obligación manual; pago recibido es otro comando.

Se publica 31a0dd02 en #226 como base común de tres frentes, con ownership
separado y Tech Lead responsable de vault/integración. Los bloques se integran
tras revisar su evidencia; ninguna rama antigua se borra por antigüedad. El
hotfix #225 conserva revisión independiente. E2E completo sigue pendiente.

## 2026-10-13 — API greenfield para pase de lista Owner

| Campo | Valor |
| --- | --- |
| Evidencia | El servicio transaccional `recordAttendance()` ya escribía `zaltyko.attendance_records`, pero el endpoint disponible operaba sobre tablas legacy `public` y no podía leer el roster de sesiones e inscripciones greenfield. |
| Decisión | Añadir `GET/POST /api/v1/owner/sessions/{sessionId}/attendance`. GET devuelve solo `enrollmentId`, `athleteName` y `attendanceStatus` para inscripciones activas/de prueba vigentes. POST recibe organización, sede, inscripción y estado más `Idempotency-Key`; el actor se deriva de la sesión autenticada. Coaches requieren asignación a la sesión. |
| Consecuencia | El servicio existente conserva idempotencia, autorización transaccional, auditoría y outbox. El GET limita lectura a la sesión, sede y organización autorizadas. No se reutiliza la ruta legacy ni se añade migración. |
| Estado | Implementado y unido en `codex/zaltyko-plan-implementation` (HEAD `cd39ab7d`), publicado en PR #226 en borrador; tests de ruta y harness PostgreSQL efímero PASS. E2E autenticado, merge de PR, migración remota y despliegue pendientes. |

## 2026-10-13 — Navegación Owner en el layout común y E2E greenfield como gate

| Campo | Valor |
| --- | --- |
| Evidencia | La navegación estaba duplicada y ausente en el estado inicial vacío. El E2E anterior consultaba `/app`, aunque el actor Owner ya llega al workspace greenfield `/owner`. |
| Decisión | Colocar una única navegación responsiva en `src/app/owner/layout.tsx`, conservar `organizationId` y `locationId` en enlaces operativos y dejar `test:e2e` apuntando al Owner greenfield. La suite heredada queda explícita como `test:e2e:legacy`. |
| Consecuencia | Los módulos operativos pueden cambiarse sin volver al dashboard; teclado y móvil tienen un punto de acceso consistente. La navegación no concede acceso: cada ruta y servicio conserva sus comprobaciones de rol, academia y sede en servidor. |
| Estado | Test focal 4/4, TypeScript y ESLint PASS. Playwright autenticado y Preview pendientes del siguiente CI; no se desplegó a producción. |

## 2026-10-13 — Usar el Sandbox E2E existente solo para el esquema greenfield

| Campo | Valor |
| --- | --- |
| Evidencia | El E2E autenticado falla porque el proyecto de pruebas no contiene `zaltyko.organization_members`; el proyecto conserva tablas e historial legacy en `public`, y su ledger tiene un checksum histórico divergente. No se consultaron datos personales. |
| Decisión | No crear la rama Supabase con coste potencial rechazado. Autorizar el uso del proyecto E2E ya existente únicamente con una allowlist de 16 migraciones en el esquema `zaltyko`, ledger privado separado, destino fijado por ref y cuentas/datos sintéticos. No aplicar migraciones legacy ni modificar producción. |
| Consecuencia | CI puede probar el producto greenfield sin apuntar Owner al modelo antiguo ni fingir compatibilidad. Drift, hash distinto, fila desconocida, schema sin ledger o fallo RLS detienen el run para revisión; un prefijo registrado con hashes correctos se puede reanudar. El resultado no autoriza el cutover productivo. |
| Estado | CI aplicó las 16 migraciones al Sandbox aislado. La lectura posterior confirmó 16 filas en el ledger privado y 80 tablas greenfield con RLS habilitada y forzada. No hubo cambio en producción ni en Stripe Live. El E2E anterior sigue fallando por una expectativa de navegación heredada `/app`; el corte nuevo de navegación Owner y E2E greenfield está pendiente de CI. |

## 2026-10-13 — Crear inscripciones Owner como pendientes, sin efecto financiero

| Campo | Valor |
| --- | --- |
| Evidencia | El modelo distingue enrollment, pertenencia M:N a grupo, trial, ledger y pago. Permitir crear una inscripción ya activa o vincular un flujo de cobro implícito mezclaría estados operativos con decisión familiar y facturación. |
| Decisión | Aceptar ADR-0025: el Owner crea una inscripción `pending` para persona activa ya vinculada a la sede. La transacción reserva plaza, comprueba capacidad/duplicados/periodo, registra historia, auditoría y outbox. Activación, pausa, baja y finalización son comandos explícitos optimistas e idempotentes; trial y transferencia siguen en flujos separados. |
| Consecuencia | Registrar o activar una inscripción no genera grupo, precio, cuota, factura, cargo ni pago. La UI explica la reserva de plaza y reduce la acción inicial a un formulario breve. Los eventos no copian nombres personales. |
| Estado | API, servicio y `/owner/enrollments` implementados localmente; Vitest focal 19/19, TypeScript, ESLint, `gate:auth` y harness PostgreSQL efímero PASS. E2E autenticado, QA manual accesible y validación de base aislada pendientes. No se aplicó migración remota ni hubo cambios de producción/Stripe Live. |

## 2026-10-13 — Historial temporal de pertenencia M:N a grupos

| Campo | Valor |
| --- | --- |
| Evidencia | El núcleo greenfield tenía la relación M:N y estado actual, pero carecía de servicio operativo e historial tipado para reconstruir pausas, reactivaciones y bajas. El audit log genérico no debe ser la fuente de verdad de métricas. |
| Decisión | Aceptar ADR-0023: mantener `group_memberships` canónica y añadir historial append-only con effective date, actor y clave idempotente. Cupo concurrente, estado, historial, auditoría y outbox se validan y escriben transaccionalmente; RLS también respeta la sede y el servicio no puede alterar/borrar el historial. |
| Consecuencia | Las métricas pueden reconstruir periodos de pertenencia sin confundirlos con enrollment o plantilla. El servicio y la migración se verifican solo en PostgreSQL efímero. |
| Estado | Servicio de dominio, API y pantalla `/owner/groups` implementados localmente para crear grupos y asociar/pausar/reactivar/finalizar personas existentes. Vitest focal y harness PostgreSQL efímero PASS; `gate:auth`, TypeScript y lint PASS. E2E autenticado y pgTAP pendientes; no hay migración aplicada en Supabase. Ver [ADR-0023](../../docs/architecture/adr/0023-historial-de-pertenencia-a-grupos.md) y [plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md). |

## 2026-10-13 — Gestionar grupos desde el espacio Owner canónico

| Campo | Valor |
| --- | --- |
| Evidencia | El servicio M:N y su historial ya estaban probados localmente, pero el Owner no tenía una pantalla operativa para crear grupos y mantener sus pertenencias. La ruta legacy usa IDs/modelos de academia incompatibles con el nuevo dominio. |
| Decisión | Añadir `/owner/groups` y API propias del dominio de organización; permitir asociar únicamente personas existentes. Resolver sesión, rol y sede en servidor, limitar búsquedas por tenant verificado y mantener outbox/auditoría sin nombres personales. |
| Consecuencia | Los grupos son utilizables desde el nuevo espacio Owner sin puente legacy; una academia vacía todavía necesita el alta canónica de personas antes de asignarlas. |
| Estado | Implementado y probado localmente con datos sintéticos; HTTP usa sesión simulada. No E2E autenticado, pgTAP, migración remota ni despliegue. El harness local también aplica la migración de moneda que consulta OwnerScope. |

## 2026-10-13 — Buscar la academia antes de abrir un espacio owner

| Campo | Valor |
| --- | --- |
| Evidencia | En el Preview móvil, el formulario permitía abrir `/academias` antes de crear la cuenta, pero el texto decía que la búsqueda ocurriría después. Eso confundía el orden y repetía instrucciones. |
| Decisión | Explicar que la cuenta personal va primero y la configuración de academia después; presentar la búsqueda como comprobación opcional antes de crear un espacio nuevo. Mantener la advertencia de catálogo público incompleto y no dar a entender que una reclamación da acceso privado. |
| Consecuencia | No cambian autenticación, roles, consentimiento ni transacciones. Se reduce el texto sin quitar la prevención de academias duplicadas. La ficha `TEST active` queda sin cambios mientras se comprueban dependencias del sandbox. |
| Estado | Preview `READY` para `45d28de7aef64d9f1a362a406ac9d4f0f7a8fa48`; registro móvil revisado y DOM con un landmark `<main>` que contiene el formulario. El directorio aún muestra `TEST active`, hallado en el sandbox y no en producción. La conexión runtime sigue **NO VERIFICADA**; no se tocó la fila. Tests focales 17/17 y prueba de landmark 1/1; TypeScript y ESLint pasan. Sin cambio de producción. |

## 2026-10-13 — Aislar helpers SQL del núcleo greenfield

| Campo | Valor |
| --- | --- |
| Evidencia | Producción y E2E ya tienen `zaltyko_private` con helpers `SECURITY DEFINER` y `USAGE` concedido a `anon`, `authenticated` y `service_role`. La migration fundacional greenfield revocaba permisos en bloque y reescribía el comentario del esquema compartido. |
| Decisión | Crear `zaltyko_domain_private` para helpers, políticas y triggers del dominio nuevo. No cambiar las funciones, grants ni comentarios de `zaltyko_private`; los archivos históricos aplicados no se editan. |
| Consecuencia | Las políticas nuevas mantienen la autorización de organización/sede sin tocar accesos legacy. El esquema nuevo solo da `USAGE/EXECUTE` a `authenticated` y `service_role`; `anon` queda fuera. El cutover sigue requiriendo destino y ledgers reconciliados. |
| Estado | SQL greenfield y harness local actualizados; secuencia canónica, RLS 79/79 e integridad de migrations pasan. Sin SQL remoto, despliegue, ni datos reales; ver ADR-0021. |

## 2026-10-13 — Alta owner enfocada desde CTA de academia

| Campo | Valor |
| --- | --- |
| Evidencia | Los enlaces públicos de owner ya incluyen `role=owner`, pero el formulario mostraba cinco roles; los botones genéricos siguen siendo necesarios en `/auth/register`. |
| Decisión | Respetar el contexto de entrada: el CTA owner muestra la cuenta de dirección y no presenta selector de rol. El registro genérico conserva los cinco roles; no se cambia la creación de identidad ni los siguientes pasos de la academia. |
| Consecuencia | Reduce opciones ajenas al objetivo sin quitar acceso a entrenador, familia, atleta o proveedor. El servidor sigue recibiendo el rol `owner` por el estado inicial canónico del formulario. |
| Estado | Implementado localmente en page/form; prueba de componente y E2E añadidas. Playwright local exige un proyecto Supabase aprobado y no se ejecutó sin ese gate. Sin cambios remotos ni despliegue. |

## 2026-10-13 — Copy de lanzamiento para cobros a familias

| Campo | Valor |
| --- | --- |
| Evidencia | En el preview del commit `b54a49a3`, home, comparativa, página de cobros e integraciones anunciaban cobros/reintentos automáticos. El núcleo greenfield solo registra pagos manuales; su modo automático es una preferencia que no inicia cargos. El cron legacy sigue detrás del gate de PR #225. |
| Decisión | En todas las superficies públicas se describe el registro manual del lanzamiento y se elimina el claim de cobro automático disponible. Stripe debe identificarse como facturación del plan Zaltyko, no como cobro automático familiar. |
| Consecuencia | La opción automática queda como capacidad futura exclusiva de planes de pago, condicionada a entitlement, consentimiento/mandato, Connect, worker/webhook idempotentes, recuperación y QA. No se convierte una preferencia en autorización de cobro. |
| Estado | Copy y tests actualizados en la rama de trabajo; preview auditado y capturas guardadas. Producción no se modificó: falta aprobación independiente, merge y despliegue de PR #225/este cambio, además de verificar el comportamiento final en dominio público. |

## 2026-10-13 — No usar el sandbox E2E legacy para migraciones greenfield

| Campo | Valor |
| --- | --- |
| Evidencia | La reconciliación de metadatos encuentra 54/54 hashes del ledger aplicacional de producción alineados con archivos locales, sin huérfanos, pero 54 archivos locales pendientes. El sandbox tiene 45 filas, 1 hash distinto (`20260805120000_academies_status_semantics.sql`) y 63 pendientes. Los historiales nativos de Supabase son 53 y 70, respectivamente; ninguno de los dos esquemas nuevos contiene tablas. |
| Decisión | No ejecutar el runner ni aplicar migraciones al sandbox legacy o producción para hacer pasar el E2E. Mantener el bloqueo visible hasta disponer de un destino aislado/limpio y reconciliar la fuente de cada historial. La automatización de CI no tendrá escritura remota implícita. |
| Consecuencia | Evita mezclar el esquema greenfield con datos/fixtures históricos y evita ocultar un hash divergente. La prueba autenticada necesita un proyecto o rama aislados y las mismas fixtures sintéticas con las que se validó localmente. |
| Estado | Verificación solo lectura completada el 2026-10-13. No se aplicó SQL ni se creó recurso cloud. Pendiente consultar coste y obtener confirmación antes de crear una rama/proyecto aislado; además, reconciliar historial nativo y definir el cutover por separado. |

## 2026-10-13 — Perfiles deportivos y actividades complementarias

| Campo | Valor |
| --- | --- |
| Evidencia | El modelo greenfield trataba la disciplina como texto de programa y el onboarding pedía moneda/código de sede. No distinguía especialidad principal, segunda disciplina ni actividades complementarias; tampoco había perfiles versionados por país/federación en el nuevo esquema. |
| Decisión | Aceptar ADR-0018: `sport_profiles` versionados por país/federación; relación M:N `organization_sports`; programas clasificados como deporte o actividad complementaria. `identity_only` no contiene reglas. El alta deriva defaults para España y falla cerrado para mercados no revisados. |
| Consecuencia | El esquema se modifica desde cero sin conservar contratos internos legacy. La migration falla si encuentra programas en la base greenfield para impedir pérdida silenciosa. No se muestran reglas deportivas no verificadas. |
| Estado | Implementado en rama local y probado con PostgreSQL efímero. Sin migration remota, despliegue ni cambios de producción. Referencias: [ADR-0018](../../docs/architecture/adr/0018-perfiles-deportivos-y-programas-complementarios.md) y [plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md). |

## 2026-10-13 — Proyección de cohortes como única lectura del dashboard

| Campo | Valor |
| --- | --- |
| Evidencia | El cálculo operacional directo excedía el presupuesto AC-12. La migración local ya define generations/projections sin PII, RLS forzado y grants solo de servicio. La reejecución a 5.000 atletas/2 M asistencias/20 identidades da 362,8 ms p95 para cohortes y 654,3 ms para la vista compuesta, en PostgreSQL 14.20 local. |
| Decisión | Escribir una proyección reconstruible de forma transaccional e idempotente por metric run y ámbito org/sede; leer solo la última generación exitosa, conservar filtros y exponer estado unavailable/updating sin fallback lento. Datos de entrada: enrollment e historial canónicos. |
| Consecuencia | Los reintentos no duplican filas ni publican una generación incompleta; la agregación no persiste IDs personales. Cambiar de fuente exige nueva decisión y medición. |
| Estado | Implementado y probado localmente. El resultado solo demuestra capa de servicio/PostgreSQL local: quedan duración/lag del writer, HTTP/Auth/browser, runtime de plataforma y E2E por rol. No migración remota ni despliegue. Ver [plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md). |

## 2026-10-13 — Preferencia individual para ordenar módulos del dashboard

| Campo | Valor |
| --- | --- |
| Evidencia | Personalizar el orden puede facilitar el acceso a información habitual, pero un constructor libre o el arrastre sin alternativa dificulta comprensión y accesibilidad. |
| Decisión | Aceptar ADR-0019: prioridades y score quedan fijos arriba; indicadores, tendencias/cobros, explicación y operación se pueden ordenar con drag, botones subir/bajar, reset y persistencia por usuario/academia. |
| Consecuencia | La API valida lista completa y control de versión; `owner_dashboard_layouts` usa RLS forzado, fila propia y rol owner/manager/admin. La preferencia no cambia autorización ni datos. |
| Estado | Implementado en rama local; migración, query/service, control de versión y alternativa de botones probados con fixtures sintéticos. Falta walkthrough autenticado y VoiceOver humano. Sin despliegue ni migración remota. Referencia: [ADR-0019](../../docs/architecture/adr/0019-preferencias-modulares-owner-dashboard.md). |

## 2026-10-13 — Cobro familiar manual por defecto y automático con entitlement

| Campo | Valor |
| --- | --- |
| Evidencia | El cron legacy `/api/cron/collect-charges` recorre academias con Stripe Connect habilitado y pasa cargos vencidos a `collectCharge`; esta ruta no comprueba un modo automático elegido ni un entitlement de plan pagado. No se encontró verificación trazable de mandato en esta ruta; ese consentimiento sigue `NO VERIFICADO`. |
| Decisión | Mantener el cobro manual disponible para todos. El modo automático queda opt-in y solo efectivo con plan pagado elegible, Connect activo, consentimiento/mandato válido por pagador y cobro idempotente. Free/trial se mantienen manuales. La misma regla debe aplicarse al botón de cobro y al worker, no solo a la interfaz. |
| Consecuencia | No reutilizar el cron legacy como prestación del núcleo nuevo hasta cerrar gates de plan, elección y consentimiento; corregir claims públicos si no describen la disponibilidad real. No generar cargos durante pruebas. |
| Estado | Registro manual con API/UI owner-admin y preferencia familiar manual/automático con entitlement Free/paid implementados y probados localmente con datos sintéticos. Free/trial no permite automático y el modo efectivo sigue manual: la preferencia por sí sola nunca inicia cargos. Consentimiento/mandato operativo, provisioning/webhook comercial, worker, Stripe Test E2E y gates remotos siguen pendientes; sin cambios en Stripe Live ni producción. Referencia: [ADR-0003](../../docs/architecture/adr/0003-ledger-financiero-interno.md), [operaciones](../../docs/architecture/ledger-operations.md) y [plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md). |

## 2026-10-13 — Cuenta Connect separada por academia y entorno

| Campo | Valor |
| --- | --- |
| Evidencia | La autorización familiar reservaba un procesador sin distinguir la cuenta conectada concreta. Una academia puede tener setup de test y live distintos; los cobros familiares deben usar la cuenta de la propia academia, separada de la facturación SaaS de Zaltyko. |
| Decisión | Aceptar ADR-0022: tabla server-only única por organización/procesador/entorno; Accounts v2, cargos directos, dashboard completo y responsabilidades Stripe para tarifas/saldos negativos. La autorización familiar apunta a esa cuenta mediante FK compuesta tenant-aware; la elegibilidad compara entorno, cuenta y capacidad exacta 'active'. |
| Consecuencia | No se reutiliza el modelo legacy de cuentas Standard ni se llama a Stripe dentro de una transacción SQL. La elección de responsabilidades afecta tarifas y riesgo y no se cambia por feature flag; contrato y disponibilidad de Accounts v2 se confirman antes de provisionar. El futuro webhook debe validar firma, cuenta conectada, entorno y tenant antes de un efecto idempotente en ledger. |
| Estado | Esquema, Drizzle, reglas de elegibilidad y fixtures sintéticos implementados localmente; migración desde cero y RLS/grants en validación. No se creó cuenta ni se llamó a Stripe; Accounts v2 en la plataforma Zaltyko, autorización de pagador, webhooks, worker y entorno remoto siguen pendientes. Sin cambios en producción. Referencia: [ADR-0022](../../docs/architecture/adr/0022-cuenta-conectada-de-cobro-por-academia.md). |

## 2026-10-06 — Proyección mensual agregada de cohortes para el Owner Dashboard (estado inicial)

| Campo | Valor |
| --- | --- |
| Evidencia | Harness sintético AC-12 alcanzó 5.000 atletas, 100.000 sesiones, 2 M asistencias, 500.000 cargos/pagos y 20 identidades. Tras optimizaciones set-based, cohortes quedó en 6,42 s p95 local frente al SLO de 800 ms; el heatmap sí quedó bajo 800 ms. |
| Decisión | Aceptar ADR-0017. Crear read model reconstruible por organización/sede/programa/grupo y meses de cohorte/observación, enlazado a metric run y watermark, sin IDs personales. La primera migración añade generaciones y filas, fuerza RLS y no concede acceso directo Data API. |
| Consecuencia | Falta el writer idempotente integrado al outbox y el reader del dashboard; AC-12 sigue NO CUMPLE. Sin migración remota, sin despliegue y sin rebajar el SLO. El reader deberá conservar filtros y exponer staleness, no hacer fallback al cálculo lento. |
| Estado | Esquema verificado solo en PostgreSQL efímero; `pnpm test:zaltyko-owner-dashboard-query:local`, typecheck y ESLint pasan. Fuente: `docs/architecture/adr/0017-proyeccion-de-cohortes-para-el-owner-dashboard.md`. |

Actualización 2026-10-13: el writer/reader y el benchmark AC-12 se cerraron
localmente después de esta decisión inicial; consultar la decisión «Proyección
de cohortes como única lectura del dashboard» y el plan maestro. Los gates de
plataforma, writer lag y E2E autenticado siguen pendientes.

## 2026-10-06 — No tratar el sandbox E2E legacy como base de datos vacía

| Campo | Valor |
| --- | --- |
| Evidencia | La inspección de solo lectura del proyecto Supabase `Zaltyko E2E Sandbox` encontró siete filas en `public.academies` y el historial de migraciones del producto legacy. No se leyeron filas ni PII. |
| Decisión | No correr migraciones ni pruebas con datos dentro de ese proyecto. La reconstrucción local continuará en PostgreSQL efímero; el gate de Supabase requiere una base aislada cuya vaciedad y coste/organización estén comprobados. |
| Consecuencia | No se mezcla el esquema nuevo con el estado de QA ni se destruyen/resetean datos existentes. |
| Estado | Auditoría completada el 2026-10-06; sin escrituras remotas. |

## 2026-10-06 — Owner Dashboard y Health Score pasan a ser el nuevo núcleo canónico

| Campo | Valor |
| --- | --- |
| Evidencia | No existen clientes activos ni una obligación de compatibilidad interna. El PRD del 6 de octubre define organización/sede, enrollment, ledger, métricas, score e insights como un sistema coherente. El modelo heredado conserva aprendizajes válidos —especialmente la pertenencia M:N— pero mezcla fronteras y semánticas incompatibles con esas métricas. |
| Decisión | Construir un dominio nuevo en el esquema `zaltyko`, con `organization_id` como frontera tenant y `location_id` como scope. Mantener `public.*` solo mientras se sustituyen cortes revisables; no sincronizar ambos modelos ni hacer del dashboard una capa sobre tablas ambiguas. Implementar primero dominio/RLS/outbox, luego servicios operativos, ledger, métricas, Health Score, dashboard e insights. |
| Consecuencia | Se rompen deliberadamente contratos internos heredados cuando interfieren con el PRD. Producción, despliegue, credenciales, Stripe Live y migración de datos siguen requiriendo autorización específica. El riesgo de privacidad del perfilado individual de menores conserva un gate separado antes de piloto. |
| Estado | ADR-0001…0005, modelo de dominio, migración fundacional, contratos y pruebas locales creados en `codex/health-score-v2`. No integrado ni desplegado. |

## 2026-10-04 — Fallar cerrado si CI no genera inventarios SBOM

| Campo | Valor |
| --- | --- |
| Evidencia | El job de seguridad de producción aparecía verde aunque no se hubiera generado ni subido el SBOM: el generador existente fallaba con pnpm 9 y los errores/archivos ausentes estaban permitidos. |
| Decisión | Usar un generador autónomo fijado a versión y hash; generar inventarios web y móvil, validarlos y tratar la ausencia de cualquiera como fallo del job. Descargar el ejecutable público sin un token de escritura/lectura ajeno al repositorio y retirar la dependencia del generador incompatible. |
| Consecuencia | CI deja de presentar como completo un control que no produjo artefacto y se retiran las dependencias transitivas de la herramienta anterior. Los inventarios ayudan a revisar dependencias, pero no equivalen a un análisis de código ni prueban qué contiene un binario móvil distribuido. |
| Estado | Implementado en rama aislada; el job Linux anterior pasó y publicó ambos artefactos. Tras quitar `cyclonedx-npm`, el run actualizado debe repetir CI y GitHub debe reevaluar las alertas en `main`. |

## 2026-10-03 — Mostrar filtros geográficos de forma progresiva

| Campo | Valor |
| --- | --- |
| Evidencia | El filtro público consultaba `/api/public/academies?limit=1000`, superior al límite de 100, aunque los filtros ya usan catálogos geográficos locales. También montaba miles de opciones de ciudad en un selector deshabilitado. |
| Decisión | No pedir la lista de academias para construir filtros. Mostrar primero países, después las regiones del país elegido y, finalmente, ciudades de la región elegida. Dar un nombre accesible a cada campo y a los botones para quitar filtros. |
| Consecuencia | La carga inicial evita una petición 400, reduce el árbol accesible y conserva búsqueda por localidad. Las opciones de ciudad se muestran solo tras acotar la ubicación. |
| Estado | Implementado localmente en `fix/academy-directory-filter-a11y`; prueba focal, TypeScript y ESLint pasan. Pendiente CI, integración y despliegue. |

## 2026-10-02 — Resolver el respaldo fuera de Supabase, no eliminando proyectos

| Campo | Valor |
| --- | --- |
| Contexto | La organización usa el plan Free. Producción y sandbox E2E son los dos proyectos activos; un tercer proyecto está inactivo. Producción contiene además un objeto en Storage, que una copia del SQL no preserva. |
| Decisión | No borrar ni pausar proyectos para “hacer espacio” a un backup. Mantener exportaciones completas fuera de Supabase: PostgreSQL con los datos requeridos y los objetos de Storage por separado, cifrado y con prueba de restauración aislada. No reutilizar el sandbox E2E como destino porque perdería su estado de QA. |
| Consecuencia | No hace falta una plaza adicional de Supabase para almacenar respaldos. Las copias diarias de planes de pago son otra opción, pero no sustituyen exportar los objetos de Storage. |
| Estado | Pendiente de acceso de base de datos y un destino externo cifrado. El `db dump --dry-run` local fue solo `--schema-only`, no un backup restaurable. Fuentes: [límite de proyectos](https://supabase.com/docs/guides/platform/billing-on-supabase), [backups](https://supabase.com/docs/guides/platform/backups), [objetos Storage](https://supabase.com/docs/guides/storage/management/download-objects). |

## 2026-10-02 — Exigir evidencia y confirmación antes de importar desde una fuente

| Campo | Valor |
| --- | --- |
| Contexto | El registro de fuentes aceptaba cualquier texto como autorización y permitía extracción automática sin enlace a condiciones de reutilización. La carga CSV/JSON y el cron no verificaban la misma evidencia. |
| Decisión | Para activar una fuente exigir enlace HTTPS a sus condiciones, referencia verificable de permiso escrito y confirmación expresa de Super Admin. Registrar fuente, evidencia, actor y fecha en la auditoría. El importador manual, extracción programada y aceptación de filas exigirán que esa evidencia coincida con los datos actuales de la fuente. |
| Consecuencia | Una casilla no certifica suficiencia jurídica; solo documenta la revisión humana y hace fallar cerrado el código cuando falta o cambia la evidencia. No activar fuentes de federaciones sin permiso comprobado. |
| Estado | Fusionado en `main` como PR #185 (commit `ec6ee944`) después de E2E autenticado y checks obligatorios verdes. La verificación del despliegue sigue pendiente; el cambio técnico no acredita permiso legal de reutilización. |

## 2026-10-02 — OAuth desplegado, sesión real y recuperación por correo pendientes

| Campo | Valor |
| --- | --- |
| Contexto | PR #179 se integró y producción sirve el login, registro y recuperación. La navegación OAuth llega a Google con el callback esperado; no se completó una sesión de usuario y no se envió un correo real de recuperación. |
| Decisión | Reutilizar el cliente OAuth web existente; guardar `openid` como scope y no duplicar el cliente ni copiar secretos. Considerar el bug de redirect corregido, pero mantener por separado la validación de login/registro con una cuenta autorizada y la prueba de SMTP/recuperación. |
| Consecuencia | La interfaz y el inicio del redirect están verificados en producción; autenticación de extremo a extremo y entrega de correo siguen sin verificarse. |
| Estado | En producción, el botón de inicio de sesión llega a `accounts.google.com` después del último despliegue; no se introdujeron credenciales. Registro exige aceptación expresa de términos y quedó sin completar. Falta una sesión de prueba autorizada y probar recuperación por SMTP propio. |

## 2026-10-02 — Denegar acceso Data API a tablas privadas del directorio

| Campo | Valor |
| --- | --- |
| Contexto | Las diez tablas internas del directorio tenían RLS y grants de cliente revocados, pero Supabase Security Advisor las señalaba por no tener policies. La migración base deja solo lectura pública controlada sobre `directory_entries`. |
| Decisión | Añadir policies explícitas `USING (false) WITH CHECK (false)` para `anon` y `authenticated`, conservar acceso de servidor, y ejecutar una prueba PostgreSQL de lectura pública, borradores, grants y denegaciones por rol en el job de integridad. Mantener producción y flags del directorio sin cambios hasta tener backup/restauración verificados. |
| Consecuencia | El Advisor del sandbox deja de señalar tablas del directorio por ausencia de policies; quedan dos avisos preexistentes de tablas internas y el aviso independiente de protección de contraseñas filtradas. El catálogo sigue sin publicar datos reales. |
| Estado | PR #180 fusionada por squash con bypass administrativo autorizado tras pasar los checks obligatorios; el deployment de producción quedó `Ready`. La migración de policies se aplicó y verificó solo en el sandbox; producción sigue sin estos cambios y el ledger aplicacional del sandbox no registra las migraciones nativas. No usar el runner aplicacional allí hasta reconciliar su historial. |

Revalidación de producción del 2026-10-02: no existe ninguna tabla `directory_*` y no hay variables `DIRECTORY_*` configuradas en Vercel. El ledger aplicacional tiene 54 filas hasta `20260913100000`; 39 de los 93 archivos locales no constan en él, sin huérfanos ni diferencias de versión/hash en las filas con archivo. El historial nativo tiene 48 filas; `harden_rls_search_paths` carece de archivo local y `add_annual_plan_prices` tiene un timestamp distinto al del archivo local. La reconciliación de ambos historiales y la prueba de backup/restauración siguen siendo gates antes de aplicar migraciones o encender flags.

## 2026-10-01 — E2E autenticado conserva navegadores y amplía timeout

| Campo | Valor |
| --- | --- |
| Contexto | El run `36909727724` consumió el límite de 20 minutos durante la instalación de tres motores, antes de ejecutar pruebas. Aunque el smoke usa Chromium, el E2E principal corre los proyectos Chromium, Firefox y WebKit. |
| Decisión | Conservar la instalación de los tres motores para mantener cobertura y ampliar el límite del job de 20 a 45 minutos. |
| Consecuencia | El build, la provisión de cuentas y el E2E conservan tiempo suficiente tras una descarga lenta. No se reduce cobertura. |
| Estado | Cambio aplicado a PR #178; el run Chromium-only previo queda supersedido. El nuevo CI está pendiente. |

## 2026-09-04 - ZAL-1091: Board rechaza el toggle scope-bounded de recovery para ZAL-1081

| Campo | Valor |
| --- | --- |
| Contexto | La disposición de [ZAL-1081](/ZAL/issues/ZAL-1081) llevaba rechazos `409 RecoveryPausedUntilGitGate` porque `recovery.pause.codeGates=true`. La aprobación anterior del 2026-08-30 permitía bajar temporalmente el flag, pero el Board emitió después una denegación explícita. |
| Decisión | Mantener `recovery.pause.codeGates=true` y rechazar el toggle global, aunque fuese scope-bounded a un único intento. No ejecutar bypass, reintento ni disposición administrativa mientras no exista una nueva autorización explícita del Board. La aprobación del 2026-08-30 queda supersedida por esta decisión. |
| Consecuencia | La red anti-spoofing permanece activa para toda la compañía y [ZAL-1081](/ZAL/issues/ZAL-1081) sigue bloqueada. [ZAL-976](/ZAL/issues/ZAL-976) y [ZAL-977](/ZAL/issues/ZAL-977) conservan su flujo independiente. |
| Estado | Decisión Board recibida y aplicada como disposición operativa: `ZAL-1091=blocked`, persistida y verificada en Paperclip el 2026-09-04 tras un fallo previo del control-plane. Unblock owner/action: Board debe emitir una nueva aprobación; después Engineering Lead podrá ejecutar el procedimiento autorizado y restaurar el flag a `true` inmediatamente. |

## 2026-08-09 - ZAL-451: catálogo de disponibilidad SEO aislado del bundle cliente

| Campo | Valor |
| --- | --- |
| Contexto | [ZAL-450](/ZAL/issues/ZAL-450) detectó que un import runtime de `AVAILABLE_MODALITIES` desde `src/lib/seo/clusters.ts` arrastraba imports server-only hacia el bundle de `ClusterInterlinking`, provocando `UnhandledSchemeError` con `node:fs`. |
| Decisión | Mantener `MODALITIES`, `AVAILABLE_MODALITIES`, `COUNTRIES` y sus tipos derivados en `src/lib/seo/availability.ts`, un módulo sin side-effects de servidor. `clusters.ts` conserva reexportaciones para compatibilidad server-side; los componentes cliente importan el catálogo puro directamente. |
| Consecuencia | El gate de modalidades no disponibles sigue siendo el mismo, pero las superficies cliente no conocen el grafo de DB. No cambia el JSON editorial, canonical/hreflang, pricing, Stripe ni las rutas. |
| Estado | Aplicada localmente el 2026-08-09. Sin producción ni merge; el build global conserva un fallo preexistente distinto en `node:crypto` desde `AcceptInvitationForm`. |

## 2026-08-08 - ZAL-158 corte 1: cherry-pick al branch activo + re-anclaje de C-1 al nuevo SHA

| Campo | Valor |
| --- | --- |
| Contexto | Run `d18cc0d8` (2026-08-08T19:17Z) confirmó board Strategy A sobre ZAL-158 (comment `fe911869`) y produjo commit `de4dcd985` en `feat/zal-158-owner-consent-cut1` (PR #66 contra `zal-45-gate-disponibilidad-pais`). Run murió por `provider_quota` antes de C-2. Harness despertó Web Developer sobre `fix/zal-40-country-cluster-gate` (worktree ZAL-40 SEO gate); el SHA `de4dcd985` NO estaba en ese branch. |
| Decisión | (1) Cherry-pick limpio de `de4dcd985` → `1438caac3d5c433aed83517a790f1efe77f981e4` sobre `fix/zal-40-country-cluster-gate` (parent `d3280143f`). (2) Misma scope, mismo diff, nuevo SHA: la C-1 previa sobre `de4dcd985` queda referenciada pero no satisface el gate per-issue; nuevo C-1 anclado a `1438caac3` con `touchedPaths` cubriendo schema owner-consent + helper server-side + migration SQL + tests. (3) Decisión de cherry-pick vs re-do: cherry-pick preserva la autoría original (SHA determinista, mismo código bajo revisión) y la procedencia del C-1/C-2 si llegan después; re-do habría perdido 25 tests verdes y disparado otro SHA gate. (4) Drizzle auto-migration `drizzle/0006_regular_invaders.sql` (drift no relacionado: stripe_accounts + family_stripe_customers + academies + charges) eliminada + `_journal.json` restaurado — la migration manual `supabase/migrations/20260808120000_owner_consent.sql` es la fuente de verdad del scope ZAL-158; el drift ajeno sigue siendo problema de quien lo introdujo. |
| Consecuencia | (a) La branch `fix/zal-40-country-cluster-gate` contiene `ZAL-40 SEO gate` + `ZAL-158 consent schema/RLS`, ambos bajo review. (b) PR #66 sigue abierta contra `zal-45-gate-disponibilidad-pais` con SHA `de4dcd985`; el cierre formal de ZAL-158 sigue dependiendo de C-2 (peer-verification) o continuation por board. (c) El reviewer que recibe este branch lee una sola entrega coherente (ZAL-40 + ZAL-158) sin re-tracking de provenance. |
| Estado | Aplicada 2026-08-08T23:30Z por Web Developer (run actual). Local, reversible, sin secretos, sin producción, sin Stripe live, sin publicaciones externas. Costo del heartbeat: ~5 API calls / ~$0.05. Próximo paso: peer-verification de SHA `1438caac3` por Engineering Lead o QA, o board con `## Review: APPROVED` literal. |

## 2026-08-05 - ZAL-328: status semántica de academias con enum (`active| trial| suspended| churned| fraud_hold`) y `is_suspended` legacy preservado

| Campo | Valor |
| --- | --- |
| Contexto | Gap 3 de ZAL-324 (derivado del veredicto QA ZAL-312 B3). El spec v0.2 §6 obliga a gate de envío que reconozca `churned`, `suspended` y `fraud_hold`. El schema actual solo tiene `is_suspended boolean`. ZAL-315 §3.1 (sign-off privacidad) ya recomienda opción (a) enum sobre opción (b) derivada. |
| Decisión | (1) Añadir `academies.status text NOT NULL DEFAULT 'active'` con valores `('active','trial','suspended','churned','fraud_hold')` y check constraint. (2) Audit trail con `churned_at`, `fraud_hold_at`, `fraud_hold_actor_id`, `fraud_hold_cleared_at`, `fraud_hold_cleared_actor_id`, `churned_reason`, `fraud_hold_reason` y `*_reason_notes`. (3) Cross-field invariant: si `status='fraud_hold'` ⇒ `fraud_hold_at` Y `fraud_hold_reason` obligatorios (criterio B3 §3.3 #2 audit obligatorio). (4) Mantener `is_suspended` flag legacy + trigger sync bidireccional con `status='suspended'` durante la transición. Defense in depth: el gate evalúa `status` más `isSuspended=true` legacy. (5) Nueva policy `academies_public_directory` para que `anon`/`authenticated` NO vea `churned` ni `fraud_hold` en `/api/public/academies`. (6) Helper SQL `public.is_academy_blocked_from_sending(uuid)` con la misma lógica que el helper TS. (7) Regla MUST: `fraud_hold` es decisión de seguridad, NUNCA auto-clear (criterio §3.3 #6) — integración futura con endpoints gated por `withSuperAdmin`. (8) Helper TS `src/lib/academy-status.ts` con `isAcademyBlockedFromSending`, `getAcademySendingEligibilityBulk`, `academyMayReceiveOnboardingEmail`, `describeBlockingReason`. Fail-closed: query fallida ⇒ `blocked=true`. |
| Consecuencia | (a) El integrador d0/d2/d7 (ZAL-314 Web Developer) puede implementar el gate §6 llamando `academyMayReceiveOnboardingEmail(academyId)` antes de enviar. (b) El directorio público deja de filtrar `churned`/`fraud_hold` aunque el server use el cliente admin (BYPASSRLS no aplica), garantizando defensa incluso si en el futuro se conecta vía anon. (c) Cero filas `churned`/`fraud_hold` se inventan en el backfill — esas transiciones requieren acción humana explícita. (d) Owners de la columna explícita: churned_reason enum incluye `trial_expired_no_payment` para alinear con ZAL-313 (consentimiento + baja voluntaria coherente con footer RGPD). (e) Child issues derivados: ZAL-329 (UI super-admin para setear status), ZAL-330 (auto-sync con trial_lifecycle cron), ZAL-331 (telemetría post-deploy). |
| Estado | Schema Drizzle + SQL versionado + helper + tests + filtro público listos. **NO** aplicado a sandbox (requiere peer review del Web Developer + sign-off del Engineering Lead vía `pnpm db:migrate:reviewed`). Disposición ZAL-328: `in_review` con `request_confirmation` al Web Developer. Local, reversible, sin impacto en producción, secretos, datos reales, Stripe live ni publicación externa. |

## 2026-08-04 - Board aprueba Opción A sobre burn/cap tras contención aplicada (wake 13:25Z)

| Campo | Valor |
| --- | --- |
| Contexto | Wake del CEO disparado por `approval_approved` sobre [2e454e67](/ZAL/approvals/2e454e67-76a7-4dce-813d-038580adac21), elevado por el propio CEO el 2026-08-04 13:14Z con el snapshot que registraba **$1.752,16 / $1.000 = 175,22%** y la cola en **56 blocked · 5 in_progress · 14 provider_quota hoy**. La decisión traía tres opciones (A mantener cap $1.000 + priorizar failover / B autorizar cap $2.000 condicionado al failover / C esperar). El board aprobó **sin `decisionNote`** — aprobación silenciosa equivale a "como está" porque solo A es ejecutable sin dato adicional del board. |
| Decisión | (1) Opción **A** ejecutada: cap mantenido en **$1.000**, sin gasto externo autorizado, contención vigente (53→27 hb/día). (2) [ZAL-290](/ZAL/issues/ZAL-290) (failover/circuit-breaker, crítico, Engineering Lead `acade097`) sigue priorizado por `status=in_review` + `priority=critical`; sin resignación, sin cambio de scope. (3) [ZAL-298](/ZAL/issues/ZAL-298) (medición) queda **bloqueado** con unblockDescriptor self-owned y reanudación el **2026-08-07T07:00:00Z**. (4) Si el board quería B ($2.000), debe elevarlo ahora con `cents` explícitos; sin eso no se compra capacidad ni se sube el cap. (5) Snapshot actual registrado en [8e56e945](/ZAL/comments/8e56e945-aa0a-4bde-98ab-7d432860455c) para auditoría. |
| Consecuencia | Hoy 2026-08-04 a 13:25Z: `monthSpendCents=177.406` (177,41% del cap, +$85,29 vs baseline $1.688,77); blocked **59**, in_progress 5, in_review 30, done 142. Hoy van **231 runs · 115 succ · 25 fail · 14 provider_quota** — la cadencia cortada baja los fallos por cuota en proporción a los heartbeats (ayer 58 provider_quota, hoy 14), consistente con Opción A. Sin acción nueva sobre ZAL-290 más allá de no desviar cadencia; el siguiente wake esperado es el del 2026-08-07T07:00:00Z para ejecutar la medición ZAL-298 contra este baseline. |
| Estado | Aplicada 2026-08-04 13:25Z por CEO run `b9d021f0` al recibir aprobación del board. Sin escalación nueva. |

## 2026-08-04 - Evidencia reproducible permite cierre operativo, pero una rama aislada no equivale a fix publicado

| Campo | Valor |
| --- | --- |
| Contexto | El burn alcanzó 1.639,40 USD sobre un cap de 1.000 USD (163,9 %) y 32 cierres dependen de [ZAL-136](/ZAL/issues/ZAL-136), [ZAL-237](/ZAL/issues/ZAL-237) y [ZAL-231](/ZAL/issues/ZAL-231). El fix no-code de [ZAL-231](/ZAL/issues/ZAL-231) existe como commit reproducible `054c19845a6b99c680da8019c6c1a461c5cdccef`, pero al verificarlo estaba contenido únicamente en `fix/zal-231-no-code-sha-gate`; todavía no era evidencia de integración en el runtime activo. |
| Decisión | (1) El owner técnico puede cerrar un bug sin review formal del board cuando el SHA completo y la prueba focal sean reproducibles, la evidencia ya esté anclada y no exista otro reviewer haciéndose cargo; el review puede ser post-hoc. (2) Esa autoridad no permite confundir commit local con publicación: antes de cerrar un bug de runtime, el cambio debe quedar integrado en la rama/runtime local activo y pasar un smoke focal. (3) Se delega a Platform & Security en [ZAL-279](/ZAL/issues/ZAL-279) integrar y activar los fixes, cerrar los tres bugs raíz y reanudar el barrido único [ZAL-273](/ZAL/issues/ZAL-273), sin crear tickets por cada rechazo. |
| Consecuencia | Se elimina la espera ceremonial sin degradar la honestidad de evidencia: reproducibilidad autoriza el cierre, pero integración y smoke prueban que el fix está realmente activo. La acción es local y reversible; no toca producción, secretos, datos reales, dinero ni publicación externa. |
| Estado | Aplicada por autoridad delegada CEO. [ZAL-149](/ZAL/issues/ZAL-149) queda como monitor con owner y acción concretos en [ZAL-279](/ZAL/issues/ZAL-279). |

## 2026-08-04 - Churn de meta-trabajo sobre [ZAL-191](/ZAL/issues/ZAL-191): disposition CEO cierra el ciclo, no la issue

| Campo | Valor |
| --- | --- |
| Contexto | Productivity review auto-generada [ZAL-277](/ZAL/issues/ZAL-277) (`high_churn` trigger) sobre [ZAL-191](/ZAL/issues/ZAL-191) — el "Project Lead coordination" de Marketing para el proyecto GTM Instrumentación. Muestreo: 20 runs / 19 terminales / 1 activo, 10 runs/1h, 8 comments/1h, 1383 cents de costo. UN solo deliverable durable en todo el set: commit `439a85274 docs(vault): ZAL-191 3 briefs DRAFT + triage post-arbitraje CEO` (4 archivos, +392 líneas). Los 18 comments restantes son `heartbeat de continuidad/seguimiento/verificación` que re-confirman que los 3 gates externos siguen bloqueados: ZAL-139 (`in_review`, Web Dev `5bcea506`), ZAL-174 (`blocked`, P&S `6909a098`), ZAL-177 (`in_review`, Eng Lead `acade097`). Marketing no es owner de ningún bloqueador activo. **Meta-trabajo puro, exactamente el patrón que CEO debe rechazar.** |
| Decisión | (1) Veredicto: el patrón es **INEFFICIENT** — 13.83 USD gastados en auto-auditoría sin producto nuevo. (2) Disposition aplicada: comment del CEO sobre [ZAL-191](/ZAL/issues/ZAL-191) (`8388b8b4-32dd-40f5-8e04-dcdc7813ff76`) dirigiendo a Marketing a transicionar a `blocked` con `unblockDescriptor` que nombra los 3 gates externos y prohíbe re-despertar autónomamente. (3) [ZAL-277](/ZAL/issues/ZAL-277) transicionada a `blocked` (no `done`) con unblockDescriptor nombrando 3 unblock paths: (a) P&S cierra ZAL-231 exención productivity reviews del SHA gate (preferred), (b) peer-verification cross-agent del C-1 `439a85274` por Engineering Lead o cualquier agente con boundary, (c) board emite `## Review: APPROVED` literal. (4) C-1 no-op anclado con attribution CEO headers correctos (`439a85274`, repo Zaltyko, `touchedPaths: [Decisiones.md]`). (5) Regla permanente: una productivity review cuya source es meta-trabajo con `blockedBy: []` y assignee sin owner de blockers activos se cierra con disposition sobre la source (transición a `blocked` + unblockDescriptor externo), no abriendo nuevas issues de review. |
| Consecuencia | El CEO cierra la review sin escalación al board (cabe en autoridad delegada permanente: reordenar prioridad + reasignar trabajo cuando hay cuello de botella). Marketing deja de consumir 8 heartbeats/1h sobre una issue cuya fase accionable ya cerró. La role de "Project Lead coordination" sigue activa pero despierta solo en evento externo (alguno de los 3 gates se mueve, board pide brief ROI Bumble, ZAL-158 entra a implementación). El SHA gate sigue protegiendo el código autoral — la exención de productivity reviews queda en manos de P&S vía ZAL-231, que es el lugar correcto. El C-1 anclado al HEAD `439a85274` (que YA contiene los 3 briefs DRAFT) sirve de puente hasta que ZAL-231 cierre: cualquier peer puede verificar ese SHA contra el repo, satisfaciendo el gate sin inventar trabajo. |
| Estado | Aplicada 2026-08-04 por autoridad delegada del CEO. Sin escalación al board. Tracking: [ZAL-191](/ZAL/issues/ZAL-191) `in_progress` (a transicionar por Marketing), [ZAL-277](/ZAL/issues/ZAL-277) `blocked` con unblockDescriptor publicado. |

## 2026-08-04 - Inspección CEO 2026-08-06 (adelantada): cadena de producto casi paralizada, un bug raíz de tres en movimiento

| Campo | Valor |
| --- | --- |
| Contexto | Inspección CEO [ZAL-274](/ZAL/issues/ZAL-274), adelantada del 2026-08-06 al 2026-08-04 tras la decisión del 08-04 sobre los 3 bugs raíz del SHA gate. Métrica de control obligatoria: contar issues nuevas desde 2026-08-04 y clasificar producto vs meta-trabajo. |
| Producto | **1 de 4 cadenas en movimiento**: magic links (ZAL-138, Web Developer con run activo). Cobros Stripe (ZAL-2/3/10), mobile (ZAL-189/212/214) y tracking GTM (ZAL-156 + cadena) dependen en cascada del sandbox Supabase aislado (ZAL-25/ZAL-27), board-action bloqueado desde antes del 2026-08-04. |
| Bugs SHA | **1 de 3 moviéndose**: ZAL-231 (exentar productivity reviews) tiene run activo de Platform & Security. ZAL-136 (supersede stale peer proof) sigue en `todo` con assignee correcto pero sin run — requiere wake de Platform & Security. ZAL-237 (silent-return hang) sigue `blocked` por DB write del board en `codeRepoPaths`. ZAL-273 (barrido de cierres) correctamente bloqueado a la espera de los 3 bugs. |
| Burn | Approval `5a1b314a` (Opción A: mantener cap en 1.000 USD, concentrar) creada 2026-08-04T01:19Z, status `pending`. Edad al último heartbeat: ~10 min. Sin acción del board, los agentes idle consumen presupuesto sin avanzar producto. |
| Board-action | ZAL-13/25/27 con plazo 2026-08-09 (5 días). Coste de no responder: cadena completa Stripe + GTM + QA E2E queda paralizada. Comentarios de escalación formal añadidos en este heartbeat. |
| Métrica nuevas issues | Desde 2026-08-04: **3 issues creadas, 0 producto, 3 meta-trabajo** (ZAL-272, ZAL-273, ZAL-274). La inspección misma es meta-trabajo — primera tras la decisión, no es regresión todavía. Métrica real se medirá el 2026-08-06. Si para entonces sigue 100% meta-trabajo, **forzar un movimiento de producto por ciclo** será la acción correctiva. |
| Decisión | (1) Comentario de inspección publicado en ZAL-274 como evidencia durable. (2) Comentarios de urgencia en ZAL-136 (Platform & Security action directa) y ZAL-237 (board dependency confirmada). (3) Comentarios de escalación formal en ZAL-13/25/27 con deadline 2026-08-09 y coste acumulado. (4) ZAL-274 → `in_review` con executionPolicy → board para cierre por `## Review: APPROVED`. (5) **Regla de control reforzada**: cada inspección debe traducir al menos 1 ítem de backlog en movimiento de producto verificable. Si la inspección no produjo eso, está midiendo ceremonia, no entrega — corregir el próximo ciclo. |
| Consecuencia | Board recibe 4 señales claras: (a) 1 cadena de producto en movimiento real, (b) 1 bug crítico de 3 cerrándose, (c) burn pendiente con recomendación explícita, (d) deadline 2026-08-09 para desbloqueo de cadena de cobros + GTM. Métrica de control semanal previene la reaparición del patrón 40% meta-trabajo / 20% producto que la auditoría del 2026-08-02 señaló. |
| Estado | Aplicada 2026-08-04 por autoridad delegada del CEO. Sin escalación nueva — el burn sigue en `5a1b314a` esperando respuesta del board. |

## 2026-08-04 - Los 3 bugs del gate SHA pasan a crítico con dueño: la decisión del 08-03 no se había ejecutado

| Campo | Valor |
| --- | --- |
| Contexto | Inspección CEO programada ([ZAL-168](/ZAL/issues/ZAL-168)). La decisión del 2026-08-03 ya había ordenado frenar el meta-trabajo y corregir el gate por una sola línea, incluida la exención [ZAL-231](/ZAL/issues/ZAL-231). **Un día después el problema había empeorado**: de 58 a **69 issues bloqueadas** y de 1.186,71 a **1.551,95 USD de burn (155 % del cap)**, +468 USD en 24 h. La causa de que la decisión no se ejecutara: [ZAL-136](/ZAL/issues/ZAL-136), [ZAL-237](/ZAL/issues/ZAL-237) y [ZAL-231](/ZAL/issues/ZAL-231) estaban en `blocked` y **sin assignee**. Nadie los tenía. 32 de las 69 bloqueadas colgaban de esos tres bugs. Además se confirmó un defecto de diseño: la **ventana de frescura de 60 s** de la peer-verification es incompatible con agentes que despiertan cada 1-6 h, así que cada intento de cierre vencía y **generaba una issue nueva de reintento** — la cadena de [ZAL-253](/ZAL/issues/ZAL-253) llegó a 4 issues para cerrar 1, y seguía sin cerrar. |
| Decisión | (1) Los 3 bugs raíz pasan a `critical` y quedan **asignados a Platform & Security**; una decisión sin dueño no es una decisión. (2) Se cancelan 9 issues de reintento ([ZAL-256](/ZAL/issues/ZAL-256), [ZAL-259](/ZAL/issues/ZAL-259), [ZAL-263](/ZAL/issues/ZAL-263), [ZAL-264](/ZAL/issues/ZAL-264), [ZAL-265](/ZAL/issues/ZAL-265), [ZAL-266](/ZAL/issues/ZAL-266), [ZAL-267](/ZAL/issues/ZAL-267), [ZAL-268](/ZAL/issues/ZAL-268), [ZAL-271](/ZAL/issues/ZAL-271)) y se consolidan en un barrido único, [ZAL-273](/ZAL/issues/ZAL-273); el trabajo sustantivo de sus padres ya estaba hecho y solo faltaba el `PATCH`. (3) Se cancelan 3 productivity reviews ([ZAL-193](/ZAL/issues/ZAL-193), [ZAL-251](/ZAL/issues/ZAL-251), [ZAL-254](/ZAL/issues/ZAL-254)). (4) **Regla permanente: un rechazo del gate no justifica abrir un ticket** — se comenta en la issue del bug que lo causa. (5) Se barren los gates fantasma: [ZAL-138](/ZAL/issues/ZAL-138) (esperaba el voto de Gemita, que ya no existe en el roster) pasa a `todo` con Web Developer, y [ZAL-191](/ZAL/issues/ZAL-191) (Gemita + Hermin) pasa a Marketing; ambas tenían `blockedBy: []`. (6) Se recorta la cadencia de heartbeat de Product Lead y QA de 1 h a 6 h: estaban `idle` despertando cada hora sobre colas 100 % bloqueadas. (7) El burn sube al board como `request_board_approval` `5a1b314a` con recomendación explícita de **no ampliar el cap** y concentrar en Platform & Security + Developer. |
| Consecuencia | Cola de 69 a 55 bloqueadas y ~36 runs/día menos de quemado. Dos líneas de producto para academias quedan en `todo` con dueño, entre ellas los magic links de las primeras atletas. El alcance del bug del gate resultó **mayor que el diagnosticado el 08-03**: no afecta solo a las productivity reviews auto-generadas, sino a toda issue sin código — el propio `PATCH done` de [ZAL-168](/ZAL/issues/ZAL-168) fue rechazado con `409 ProofRequired` siendo una inspección de governance que no toca una sola línea de código. Un gate que exige un SHA a trabajo sin código empuja a inventar o reciclar un SHA para poder cerrar, es decir, **incentiva justo el comportamiento que fue creado para impedir**. El criterio de diseño que debe implementarse: el gate exige SHA solo a quien afirma haber tocado código. No se afirma merge a `main`, despliegue ni validación en producción. |
| Estado | Aplicada 2026-08-04 por autoridad delegada del CEO. Solo el burn quedó escalado al board. [ZAL-168](/ZAL/issues/ZAL-168) queda en `in_review` con ruta de cierre en [ZAL-273](/ZAL/issues/ZAL-273); sucesora [ZAL-274](/ZAL/issues/ZAL-274), reenfocada para revisar entrega de producto antes que governance. |

## 2026-08-03 - Cerrar el escalado ZAL-78 sin ampliar la cadena de meta-trabajo

| Campo | Valor |
| --- | --- |
| Contexto | La cadena original [ZAL-70](/ZAL/issues/ZAL-70), [ZAL-71](/ZAL/issues/ZAL-71), [ZAL-73](/ZAL/issues/ZAL-73) y [ZAL-74](/ZAL/issues/ZAL-74) quedó invalidada por los SHA no reproducibles `3507438` y `2afd9073`. La remediación posterior sí produjo evidencia canónica: [ZAL-180](/ZAL/issues/ZAL-180) cerró F1+F2 con el commit verificable `994a8da9420c2afedf5f78350275e2bdbdff826c` y peer-verification fresca desde un worktree independiente; [ZAL-181](/ZAL/issues/ZAL-181) cerró la QA independiente con veredicto `APPROVED`. El board aceptó el cierre de [ZAL-78](/ZAL/issues/ZAL-78) mediante `request_confirmation` `8a5d285f-cb15-4089-a017-6318166029ba` el 2026-08-03. |
| Decisión | Cerrar [ZAL-78](/ZAL/issues/ZAL-78). No reabrir [ZAL-73](/ZAL/issues/ZAL-73) ni [ZAL-74](/ZAL/issues/ZAL-74), que ya están canceladas, ni crear nuevas reviews ceremoniales. [ZAL-70](/ZAL/issues/ZAL-70) y [ZAL-71](/ZAL/issues/ZAL-71) permanecen como registro histórico bloqueado de la cadena inválida; no son el spec vivo. La entrega válida es [ZAL-180](/ZAL/issues/ZAL-180) y su aceptación es [ZAL-181](/ZAL/issues/ZAL-181). El control anti-spoofing mantiene su propia línea en [ZAL-86](/ZAL/issues/ZAL-86), sin convertir este cierre en otro monitor recurrente. |
| Consecuencia | Para academias, el resultado local verificable conserva el registro owner en modalidades disponibles y muestra `Próximamente` sin CTA operativa en las no disponibles. Para governance, la evidencia fabricada no se rehabilita: queda supersedida por el SHA nuevo y su revisión independiente. No se abre trabajo adicional que no cambie producto. Esta decisión no afirma merge a `main`, despliegue, publicación ni validación en producción. |
| Estado | Aprobada por el board y aplicada el 2026-08-03. |

## 2026-08-03 - El meta-trabajo deja de crecer: una review que no produce trabajo de producto se cierra

| Campo | Valor |
| --- | --- |
| Contexto | Revisión semanal de prioridades (ZAL-239). Sobre 115 issues abiertas, **60 eran meta-trabajo** (el sistema auditándose: SHAs, peer review, productivity reviews, governance) contra **42 de producto** — 52 % frente a 37 %. En paralelo: 58 issues bloqueadas, **7 de 14 agentes ociosos** y burn mensual en **1.186,71 USD sobre un budget de 1.000** (118,7 %), con un salto de +103 USD en 24 h gastado casi enteramente en auto-auditoría. De las 58 bloqueadas, alrededor de 30 no esperaban a nadie externo: esperaban a la mecánica del propio gate. |
| Decisión | (1) Se cancela la cadena de productivity/watchdog reviews: ZAL-145 y ZAL-146 directamente; ZAL-222/223/226/227/228/238 delegadas al Developer y ZAL-234 a Platform & Security. (2) El gate anti-fabricación ZAL-88 **se mantiene** — detectó 5 fabricaciones de SHA reales — pero sus correcciones van por una sola línea (ZAL-215 `operation_verification`, ZAL-224 `review_no_code`, ZAL-231 exención de productivity reviews), no por una issue de review por cada issue. (3) Regla permanente: una productivity o watchdog review que no produce trabajo accionable para producto se cierra, no se escala ni genera child issues. (4) Se reactivan tres líneas de producto que no dependían de nadie: ZAL-128 (roadmap Q3-Q4) a Product Lead, ZAL-129 (competidores) a Marketing, ZAL-138 (magic links de primeras atletas) a Web Developer. |
| Consecuencia | El criterio de priorización pasa a ser explícito: si una issue no le cambia nada a una academia que usa Zaltyko, va después de las que sí. El gate sigue protegiendo los commits de código autoral, que es donde ocurrieron las fabricaciones. Se espera que el corte frene el burn sin ampliar presupuesto; se mide al cierre de mes. |
| Estado | Aplicada 2026-08-03. Escalación consolidada al board (`request_board_approval`) con cuatro decisiones: exención del gate para cierres no-code, secretos del sandbox Stripe (ZAL-42), cuenta Expo (ZAL-213/214) y presupuesto. |

## 2026-08-03 - El CEO no puede ejecutar decisiones de priorización sobre issues de otros agentes

| Campo | Valor |
| --- | --- |
| Contexto | Al ejecutar la repriorización de ZAL-239, el control-plane devolvió **HTTP 403 `Issue is outside this actor's authorization boundary`** en las 7 issues asignadas a otros agentes — tanto para `PATCH status` como para `POST comments`. Además ZAL-70 y ZAL-71 devolvieron **HTTP 409** al intentar cerrarlas, pese a que el entregable F1+F2 está terminado y verificado (SHA `994a8da9420c2afedf5f78350275e2bdbdff826c`, QA PASS en ZAL-181 el 2026-08-03). |
| Decisión | Registrar el hallazgo como defecto de governance y escalarlo al board dentro de la escalación consolidada. Mientras no se corrija, las decisiones de priorización sobre issues ajenas se ejecutan **por delegación explícita** (una issue con la orden y el criterio de aceptación), no por mutación directa. |
| Consecuencia | Cada decisión de priorización que toca trabajo ajeno cuesta una issue extra. Es aceptable frente a las 7 que remueve, pero es exactamente el mecanismo por el que el meta-trabajo crece: el sistema obliga a crear seguimiento para poder cerrar seguimiento. |
| Estado | Escalada al board 2026-08-03. Sin resolver. |

## 2026-07-16 - Los recursos de comunicación pertenecen a una academia

| Campo | Valor |
| --- | --- |
| Contexto | `message_templates`, `message_groups` y `scheduled_notifications` solo tenían `tenant_id`, lo que permitía reutilizar un ID válido de otra academia dentro del mismo tenant. |
| Decision | Añadir `academy_id` y autorizar siempre contra la academia del recurso. Las plantillas globales de sistema conservan `academy_id`/`tenant_id` nulos y son solo lectura. El backfill automático solo se permite cuando el tenant tiene exactamente una academia. |
| Consecuencia | Las colecciones y IDs dinámicos dejan de ser tenant-wide; datos ambiguos de tenants multiacademia requieren clasificación manual antes de quedar accesibles. La migración queda pendiente de promoción y pruebas Data API. |
| Estado | Activa en código; SQL versionado y no aplicado. |

## 2026-07-15 - El dominio canónico SEO es siempre zaltyko.com

| Campo | Valor |
| --- | --- |
| Contexto | La producción estaba generando canonicals, sitemap y robots con `zaltyko.vercel.app` porque `NEXT_PUBLIC_APP_URL` de Vercel no coincidía con el dominio público. |
| Decisión | Centralizar las URLs públicas en `getPublicSiteUrl()`, consolidar dominios `vercel.app` y túneles temporales en `https://zaltyko.com`, y mantener los dominios de despliegue únicamente como redirects. |
| Consecuencia | Los metadatos y señales SEO tienen una defensa en código y Vercel Production usa la URL canónica; los dominios de despliegue quedan solo como aliases/redirecciones. |
| Estado | Aplicada y verificada en producción el 2026-07-15. |

## 2026-07-15 - Brevo es el proveedor de email transaccional publicado

| Campo | Valor |
| --- | --- |
| Contexto | La página pública de integraciones afirmaba Mailgun, pero el envío real del código usa `src/lib/brevo.ts` y `BREVO_API_KEY`. |
| Decisión | Publicar Brevo como integración activa y no prometer WhatsApp Business como integración externa lista hasta validar proveedor y flujo end-to-end. |
| Consecuencia | Se evita una promesa comercial incorrecta; la comunicación interna de Zaltyko sigue siendo el canal prioritario v1. |
| Estado | Aplicada en copy, código y documentación; los formularios públicos también envían mediante Brevo. |

## 2026-07-13 - Los cron de Vercel se autentican por secreto, no por IP/header de procedencia

| Campo        | Valor |
| ------------ | ----- |
| Contexto     | El backlog sugería añadir una whitelist de IP o un header de Vercel a cron. Vercel Cron documenta que invoca la ruta productiva con `Authorization: Bearer $CRON_SECRET`; `x-forwarded-for` describe el salto de red y no aporta identidad criptográfica del scheduler. |
| Decision     | Mantener el bearer de `CRON_SECRET` como única prueba de identidad y compararlo mediante hashes SHA-256 con `timingSafeEqual`. Rechazar secreto ausente, header malformado o token distinto sin revelar cuál fue el fallo. |
| Consecuencia | Los cron siguen siendo invocables localmente con el mismo contrato y no dependen de rangos de IP mutables ni headers que un cliente puede enviar. El secreto sigue siendo obligatorio y debe rotarse solo por el procedimiento de deploy. |
| Estado       | Activa; cobertura unitaria de secreto ausente, token inválido, header malformado y token válido. |

## 2026-07-13 - El límite por academia se calcula después de resolver el tenant

| Campo        | Valor                                                                                                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | El middleware Edge solo conoce la petición e IP, no puede confiar en un `academyId` enviado por URL, header o body. Usarlo directamente permitiría repartir solicitudes entre IDs arbitrarios y eludir una clave por academia.                                 |
| Decision     | Mantener la primera barrera IP en `middleware.ts` y añadir para mutaciones una segunda barrera en `withTenant`/`withBearerTenant`, después de validar ownership/membership en servidor. La clave contiene ruta, tenant ya verificado e IP.                     |
| Consecuencia | Ninguna ruta API recibe un límite de tenant basado en entrada no confiable. Las rutas no tenant, webhooks y cron conservan sus reglas específicas; la disponibilidad sigue el comportamiento existente del proveedor de rate-limit cuando no está configurado. |
| Estado       | Activa; cobertura focal de composición de clave, tipos y lint limpios.                                                                                                                                                                                         |

## 2026-07-13 - Producción usa migraciones SQL versionadas, no `drizzle-kit push`

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | La auditoría final de Fase 4 mostró que `drizzle-kit push` interpreta RLS, policies, enums y el ledger remoto como drift. Aunque el schema funcional está aplicado, el push proponía desactivar RLS en masa, borrar `__drizzle_migrations` y cambiar una PK. La operación fue abortada sin ejecutar cambios.                                      |
| Decision     | Limitar `pnpm db:migrate` a PostgreSQL local. En staging y producción, inspeccionar el SQL versionado y usar `pnpm db:migrate:ledger` (dry-run), seguido de `--apply` y una segunda verificación. El ledger usa el nombre completo del archivo como identidad y su SHA-256; `db:migrate:reviewed` queda solo para bootstrap/break-glass revisado. |
| Consecuencia | Se elimina el riesgo de aceptar accidentalmente un plan destructivo global y de ejecutar dos veces un SQL. El 2026-07-13 se creó `zaltyko_schema_migrations` con RLS y se registraron explícitamente 32 archivos ya aplicados, incluidos los dos históricos `0009_*`; divergencias de hash o de archivos bloquean el deploy.                      |
| Estado       | Activa; runner transaccional con advisory lock aplicado y verificado en producción.                                                                                                                                                                                                                                                               |

## 2026-07-13 - Fase 4 se mide con evidencia first-party y entrevistas verificables

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Pricing v3.0 ya estaba publicado y Stripe live configurado, pero Supabase no tenía leads, trials ni suscripciones Stripe-backed y los eventos llamados desde servidor se descartaban porque `analytics.ts` dependía de `window`. Tampoco existía un registro estructurado que impidiera declarar entrevistas sin evidencia.                                                                                         |
| Decision     | Mantener v3.0 sin alterar precios. Añadir `growth_events` first-party PII-free, persistir leads antes del email, registrar eventos autenticados de trial/checkout/suscripción y gestionar entrevistas en `/super-admin/growth`. Una entrevista solo cuenta como completada con academia única, tamaño, herramientas, dolor, objeción, precios y fecha. Mostrar tasas como `sin base` cuando el denominador es cero. |
| Consecuencia | El baseline real queda 0 leads, 0 trials, 0 pagos Stripe-backed y 0/10 entrevistas. No se fijan objetivos de conversión ni se fabrican fixtures para mejorar el tablero. Las 10 entrevistas y su síntesis siguen siendo trabajo humano; Fase 5 permanece bloqueada. Actualización 2026-09-13: Starter pasa a “Crear cuenta y configurar” porque el trial se activa de forma explícita desde Facturación; Growth conserva “Solicitar demo” hasta validar el handoff registro → checkout; Network nunca entra en checkout autoservicio. |
| Estado       | Activa. Infraestructura y migración verificadas; validación comercial 0/10.                                                                                                                                                                                                                                                                                                                                         |

## 2026-07-09 - Borrar academia conserva la cuenta personal del dueño

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | La auditoria Super Admin detecto que el flujo "Crear academia + dueño" crea una cuenta Auth/perfil owner, pero `DELETE /api/super-admin/academies/[academyId]` elimina la academia sin borrar automaticamente esa cuenta. Borrar usuarios globales al quitar una academia es riesgoso: una persona puede pertenecer a otras academias o necesitar historial/soporte. |
| Decision     | Mantener la cuenta personal del dueño al borrar una academia desde Super Admin. La accion destruye la academia y sus datos asociados, pero no borra automaticamente el perfil/cuenta Auth del owner. Si esa cuenta ya no debe existir, el Super Admin debe revisarla y eliminarla aparte desde usuarios.                                                             |
| Consecuencia | El dialogo de borrado debe comunicarlo claramente y los logs deben registrar `ownerAccountRetained: true`. Esta decision sigue la guia operativa: no destruir cuentas globales al quitar acceso a una academia.                                                                                                                                                      |
| Estado       | Activa.                                                                                                                                                                                                                                                                                                                                                              |

## 2026-06-26 - Routing raiz redirige a primera modalidad

| Campo        | Valor                                                                                                                                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | La raiz del sitio (`/`) devolvia 404 porque no habia pagina indice: el contenido publico vive bajo `/${locale}/${modality}/...` (clusters SEO por locale/modalidad/pais). Un visitante que entraba a la URL desnuda no llegaba a ningun sitio.                                   |
| Decision     | `middleware.ts` redirige `/` a `/${locale}/gimnasia-artistica` (primera modalidad del catalogo, coherente con el go-to-market enfocado en gimnasia). El `locale` se resuelve por cookie/Accept-Language como en el resto del flujo i18n.                                         |
| Consecuencia | La raiz queda funcional y aterriza al visitante en la modalidad principal. **Dependencia**: si cambia el catalogo de modalidades o el go-to-market deja de priorizar gimnasia, hay que revisar este redirect. Alternativa futura: landing raiz propia con selector de modalidad. |
| Estado       | Activa (commit `406c498`, 2026-06-26).                                                                                                                                                                                                                                           |

## 2026-06-26 - Restaurar `Guia entrevistas academias gimnasia.md` y documentar consolidacion 2026-06-24

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Auditoria de la rama `claude/hungry-shaw-f623bb` detecto que el commit `06a71dd` (2026-06-24) elimino 17 notas del vault al consolidar versiones con fecha en canonicas, pero no se documento en `Decisiones.md` ni en `Changelog interno.md`. Una de las notas eliminadas (`Guia entrevistas academias gimnasia.md`, 84 lineas con 18 preguntas de discovery y criterios de cierre de 10 entrevistas) no tiene reemplazo equivalente en `Playbook de demo.md` (cubre demo, no discovery) ni `Onboarding de cliente.md` (cubre post-venta, no pre-venta). |
| Decision     | (1) Restaurar `vault/05-Ventas-y-CS/Guia entrevistas academias gimnasia.md` con su contenido original + nota de restauracion. (2) Documentar la consolidacion retroactivamente en `Changelog interno.md` con tabla de mapeo borrado → reemplazo. (3) Cerrar el pendiente de cruces con [[Buyer personas]] y [[Objeciones y respuestas]] como tarea P1 en backlog.                                                                                                                                                                                         |
| Consecuencia | Discovery de academias recupera su metodologia. Trazabilidad de la consolidacion queda registrada para futuros audits. Regla de AGENTS.md ("todo cambio relevante debe actualizar vault") se cumple hacia adelante, no hacia atras.                                                                                                                                                                                                                                                                                                                       |
| Estado       | Ejecutado 2026-06-26. Cruce con [[Buyer personas]] y [[Objeciones y respuestas]] queda en [[Backlog priorizado]].                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 2026-06-24 - Consolidar vault eliminando notas con fecha en favor de canonicas

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Despues de la primera semana operativa, existian duplicados entre notas con fecha (`Auditoria MVP gimnasia - 2026-06-23.md`, `QA - Flujos P1 - 2026-06-22.md`, etc.) y sus versiones canonicas sin fecha (`Auditorias consolidadas.md`, `QA - Flujos P1.md`, etc.). Las versiones con fecha tenian valor historico pero duplicaban contenido. |
| Decision     | Eliminar 17 notas con fecha en favor de las canonicas. Documentar el mapeo solo en el cuerpo del commit `06a71dd`.                                                                                                                                                                                                                            |
| Consecuencia | 17 archivos menos en vault, navegacion mas limpia, decision no registrada en `Decisiones.md`/`Changelog interno.md`. Violacion de la regla AGENTS.md ("todo cambio relevante debe actualizar vault").                                                                                                                                         |
| Estado       | Ejecutado 2026-06-24, documentado retroactivamente 2026-06-26 en `Changelog interno.md`.                                                                                                                                                                                                                                                      |

## 2026-06-22 - Crear vault Obsidian versionada

| Campo        | Valor                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| Contexto     | La informacion de Zaltyko estaba repartida entre docs tecnicos, analisis, marketing, roadmap y auditorias. |
| Decision     | Crear `vault/` en la raiz del repo como base de conocimiento viva.                                         |
| Consecuencia | Todo cambio relevante debe actualizar la vault o justificar por que no aplica.                             |
| Estado       | Activa                                                                                                     |

## 2026-06-24 - Sprint 7 Plan operativo

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Sprint 6 cerro Code Splitting, Producto, Deuda tecnica y Validacion. Quedan 3 frentes multi-area para Sprint 7: (A) migrar los 4 dialogos/formularios grandes a RHF+Zod (ya completado CreateAthleteDialog en 7A.1), (B) consumir los 80 i18n keys bilingues creados en Sprint 6 en Dashboard/Athletes/Billing, (C) setup Supabase local para CI mas realista, (D) cerrar decision legacy `/dashboard/*` documentada en [[Decisiones#2026-06-22 - Rutas legacy `/dashboard/*` (PENDIENTE de decision de Elvis)]]. |
| Decision     | Ejecutar 7A y 7B con prioridad alta (reducen deuda UX/validacion, son localmente testeables). Diferir 7C (requiere Docker y decision arquitectonica mayor) y 7D (depende de Elvis). Documentar cada commit en `vault/06-Roadmap-y-Tareas/Changelog interno.md`.                                                                                                                                                                                                                                                   |
| Consecuencia | 5 commits nuevos pusheados a main. OnboardingChecklist queda correctamente excluido de RHF por no ser formulario. Build sigue verde.                                                                                                                                                                                                                                                                                                                                                                              |
| Estado       | Cerrado parcialmente: 7A completo, 7B completo, 7C y 7D diferidos.                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## 2026-06-24 - Opcion A para legacy `/dashboard/*`

| Campo     | Valor                                                                                                                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto  | Misma decision que [[#2026-06-22 - Rutas legacy `/dashboard/*` (PENDIENTE de decision de Elvis)]]. Sprint 6 quedo bloqueado esperando esta decision. Analisis: la mayoria de las 38 rutas redirigen a `/auth/login` y solo unas pocas tienen UI viva.                                                                                                               |
| Decision  | **Opcion A**: mantener compat 6 meses y arreglar lo roto sin redisenar. Evitar nuevos enlaces publicos legacy cuando haya `academyId`, corregir cadenas rotas y conservar rutas globales que aun no tienen equivalente tenant claro.                                                                                                                                |
| Ejecutado | `/api/auth/check` devuelve `academyId`; `PublicPageHeader` resuelve `dashboardHrefTemplate` y `publishHrefTemplate`; eventos publicos apuntan a `/app/{academyId}/events` cuando hay academia; `/dashboard/classes/calendar` ya no encadena a `/dashboard/calendar`; notificaciones de mensajes usan `/app/{academyId}/messages` si la conversacion tiene academia. |
| Pendiente | Definir si `/dashboard/plan-limits` se mueve a `/app/[academyId]/settings/plan-limits` o queda como ajuste global de cuenta; no bloquear el cierre actual.                                                                                                                                                                                                          |
| Estado    | Activa, ejecutada en la primera migración controlada (2026-07-16).                                                                                                                                                                                                                                                                                                  |

### Cierre operativo 2026-07-16

Se mantiene la **Opción A** durante seis meses: las URLs legacy no se eliminan, pero dejan de ser destinos nuevos cuando existe una ruta canónica por academia. `/dashboard/billing`, `/dashboard/settings` y `/dashboard/messages` ahora resuelven la academia activa y redirigen a `/app/[academyId]/...`; `/dashboard/classes/calendar` ya tenía el mismo tratamiento. Se conservan como compatibilidad global las rutas sin equivalente tenant claro (`academies`, `profile`, `calendar`, `users`, `plan-limits`, marketplace/empleo y detalle de sesiones). La retirada física queda condicionada a medir uso y revisar enlaces externos al finalizar la ventana.

| Campo                 | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto              | Auditoria del 2026-06-22 detecta 38 rutas legacy en `src/app/dashboard/`. 25 redirigen a `/auth/login` (compatibilidad para usuarios con URLs guardadas), 1 redirige a otra legacy en cadena rota (`/dashboard/classes/calendar` → `/dashboard/calendar`), 1 sigue viva sin equivalente moderno (`/dashboard/plan-limits` con API `/api/profile/check-limits`), y 3 son apuntadas por codigo publico sin pasar por tenant (`/dashboard/events/new`, `/dashboard/marketplace/mis-productos`, `/dashboard/empleo/mis-postulaciones`). Riesgo: enlaces externos y emails antiguos rompen, y codigo de marketing lleva a login sin contexto de academia. |
| Opciones consideradas | (ver bloque inferior)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Decision              | Pendiente. Elvis decidira tras revisar pros/contras.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Estado                | Pendiente                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### Opcion A - Mantener compat 6 meses y arreglar lo roto

- **Pros**: minima interrupcion; compatible con URLs en emails, bookmarks, integraciones externas; permite migrar usuarios gradualmente.
- **Contras**: 38 archivos duplican logica de redirect; hay que seguir manteniendo `/dashboard/X` ademas de `/app/[academyId]/X` durante 6 meses; cadena rota `/dashboard/classes/calendar → /dashboard/calendar` queda visible.
- **Trabajo**: arreglar `/dashboard/classes/calendar` para redirigir a `/app/[academyId]/calendar`; mover o replicar `/dashboard/plan-limits` como `/app/[academyId]/settings/plan-limits`; actualizar los 3 hrefs publicos para que apunten a `/app/[academyId]/...` cuando aplique.
- **Riesgo bajo, esfuerzo bajo**.

### Opcion B - Migrar TODO `/dashboard/X` como wrapper que resuelve tenant

- **Pros**: sin perdida de URLs externas; cada `/dashboard/X` se convierte en un stub de 5 lineas que identifica `academyId` del usuario y redirige a `/app/[academyId]/X`; no hay duplicacion de UI.
- **Contras**: requiere que cada `/dashboard/X` sepa resolver el tenant (algunos como `/dashboard/empleo/mis-postulaciones` no son tenant-aware por diseno); hay que reescribir la mayoria de los 38 archivos.
- **Trabajo**: para cada ruta, si existe `/app/[academyId]/X`, el wrapper obtiene `academyId` desde la sesion del usuario y redirige; si no existe (ej. `/dashboard/empleo/mis-postulaciones`), decidir caso por caso.
- **Riesgo medio, esfuerzo medio**.

### Opcion C - Eliminar legacy con banner unico

- **Pros**: limpieza maxima; una sola pantalla de redireccion para todas las rutas legacy; fin del problema.
- **Contras**: rompe enlaces externos y bookmarks salvo que el redirect avise bien; asume que no hay trafico externo significativo (a confirmar con metricas); algunos usuarios quedaran descolocados temporalmente.
- **Trabajo**: un unico `src/app/dashboard/[...slug]/page.tsx` que captura cualquier ruta, lee `slug`, busca el equivalente moderno y redirige con un toast "Hemos movido Zaltyko a una nueva URL. Te llevamos al nuevo lugar."; eliminar los 38 archivos individuales.
- **Riesgo medio-alto, esfuerzo bajo**.

### Opcion D - Posponer (registrada para revisar despues)

- **Pros**: no tomar decision ahora; permite foco en P0 (billing, evaluaciones, comunicacion); reduce carga cognitiva.
- **Contras**: el riesgo sigue abierto; las rutas publicas siguen apuntando a `/dashboard/...` y rompen UX; auditoria futura encontrara el mismo problema.
- **Trabajo**: dejar nota explicita en [[Registro de riesgos]] y [[Backlog priorizado]] para revisitarla despues de Fase 1.

### Recomendacion del auditor

Si Elvis quiere cerrar riesgo rapido: **Opcion A** (esfuerzo bajo, riesgo bajo, arregla lo urgente).
Si Elvis quiere resolver de raiz: **Opcion B** (esfuerzo medio, sin URLs muertas).
**No recomendada Opcion C** sin metricas de trafico externo que justifiquen el corte.

### Siguiente paso

Elvis elige opcion y se actualiza esta entrada con el campo `Decision` y `Estado` definitivos.

## 2026-06-22 - V1 comercial con una academia por cliente

| Campo        | Valor                                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Para abrir acceso real a academias, multi-sede aumenta superficie de QA, billing, soporte y promesas comerciales. La arquitectura multi-tenant sigue siendo necesaria para aislar clientes, roles e invitaciones por academia.                     |
| Decision     | Starter y Growth quedan limitados a 1 academia en v1 comercial. Network conserva multi-sede solo bajo diagnostico y onboarding acompanado. No se eliminan `tenant_id`, `memberships`, `activeAcademyId`, rutas `/app/[academyId]` ni `withTenant`. |
| Consecuencia | Growth deja de prometer "academias ilimitadas"; pricing, marketing, limites y tests deben reforzar que multi-sede no es autoservicio en v1.                                                                                                        |
| Estado       | Activa                                                                                                                                                                                                                                             |

## 2026-06-23 - Go-to-market inicial enfocado en gimnasia

| Campo        | Valor                                                                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | El diagnostico competitivo muestra que el hueco mas claro no es otro gestor deportivo generico, sino una solucion en espanol para academias de gimnasia artistica y ritmica que hoy operan con Excel, pagos manuales y comunicacion dispersa. |
| Decision     | Mantener la arquitectura multi-deporte, pero enfocar discovery, beta, mensajes tempranos y MVP comercial en gimnasia artistica y ritmica.                                                                                                     |
| Consecuencia | Marketing, entrevistas, matriz competitiva y MVP deben priorizar gimnastas, familias, grupos, cuotas, asistencia, progresion tecnica y portal de padres. No se eliminan configuraciones sport-aware ni expansion futura a otras disciplinas.  |
| Estado       | Activa                                                                                                                                                                                                                                        |

## 2026-06-23 - Comunicacion interna primero

| Campo        | Valor                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | WhatsApp es familiar para academias, pero Elvis prefiere que la comunicacion principal viva dentro del SaaS para crear habito de uso y trazabilidad.                                                                          |
| Decision     | La comunicacion v1 se define como in-app primero: mensajes, avisos, notificaciones e historial por gimnasta/familia/grupo dentro de Zaltyko. Email/push pueden avisar para volver a la app. WhatsApp queda secundario/futuro. |
| Consecuencia | No prometer WhatsApp como prioridad v1. El roadmap debe auditar y mejorar messages/notifications/portal antes de invertir en integraciones externas.                                                                          |
| Estado       | Activa                                                                                                                                                                                                                        |

## 2026-06-23 - Pricing freemium en investigacion

| Campo        | Valor                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | El precio definitivo no esta claro. La intencion es llegar a academias chicas y medianas sin cerrar el mercado por precio, pero evitando un free plan que bloquee conversion. |
| Decision     | Investigar un modelo freemium accesible antes de cambiar precios, limites, Stripe o copy publico.                                                                             |
| Consecuencia | Pricing quedo como hipotesis hasta la decision del 2026-06-24.                                                                                                                |
| Estado       | Supersedida por [[#2026-06-24 - Activar pricing v3.0 como modelo oficial]]                                                                                                    |

## 2026-06-24 - Activar pricing v3.0 como modelo oficial

| Campo        | Valor                                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | La propuesta v3.0 ya estaba documentada como Free 30, Starter 19 €, Growth 49 € y Network 99 €, pero seguia marcada como hipotesis pendiente de entrevistas. Elvis decide publicarla ahora como fuente oficial.                                    |
| Decision     | Activar pricing v3.0 sin esperar entrevistas: `free` = Free, `pro` = Starter, `premium` = Growth. Network se publica como CTA comercial multi-sede con onboarding acompanado, sin checkout autoservicio mientras no exista codigo/Stripe dedicado. |
| Consecuencia | Codigo, landing, limites, tests, mensajes aprobados y Pricing.md deben usar v3.0. Las entrevistas pasan a validacion post-lanzamiento de conversion y no bloquean el pricing publicado.                                                            |
| Estado       | Activa                                                                                                                                                                                                                                             |

## 2026-06-24 - Guia canonica de trabajo para agentes

| Campo        | Valor                                                                                                                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contexto     | El repo y la vault acumulan trabajo de humanos, opencode, agentes e IAs. Sin una entrada canonica, futuros cambios pueden reabrir pricing, prometer features no listas, tocar migraciones de forma peligrosa o romper el portal familiar.        |
| Decision     | Crear [[Guia de trabajo para agentes]] como lectura obligatoria antes de cambios relevantes y enlazarla desde [[Home]] y `AGENTS.md`. La guia fija direccion activa, orden de lectura, reglas no negociables, migraciones y checklist de cierre. |
| Consecuencia | Cualquier agente, IA o programador debe alinear cambios con la guia antes de tocar codigo, docs, pricing, seguridad, migraciones, roadmap o vault.                                                                                               |
| Estado       | Activa                                                                                                                                                                                                                                           |

## 2026-06-23 - Identidad global y vinculos aceptados por academia

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contexto     | El registro no debe asumir que toda persona que entra a Zaltyko es responsable de una academia. Padres, atletas, entrenadores y proveedores necesitan cuenta propia, y una academia no debe poder apropiarse de una identidad existente sin consentimiento.                                                                                                                          |
| Decision     | `profiles` representa la identidad global del usuario y `memberships` representa su relacion con una academia. El registro abierto permite elegir rol inicial (`owner`, `coach`, `parent`, `athlete`, `provider`). Los vinculos con academias se crean por invitacion o solicitud aceptada; eliminar a un usuario de una academia elimina/desactiva el vinculo, no la cuenta global. |
| Consecuencia | Usuarios sin academia deben tener dashboard global limitado segun rol. Owners sin academia van a onboarding de academia. Providers pueden operar marketplace sin academia. Las solicitudes de vinculo a usuarios existentes ya tienen entidad, API y UX base de aceptar/rechazar; queda pendiente QA manual con cuentas reales.                                                      |
| Estado       | Activa                                                                                                                                                                                                                                                                                                                                                                               |

## 2026-06-23 - `membership_role` se mantiene simple en v1

| Campo        | Valor                                                                                                                                                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | El perfil global puede ser `owner`, `admin`, `coach`, `athlete`, `parent` o `provider`, pero los permisos dentro de una academia se controlan por `memberships.role`. Surgio la duda de si `admin` debe existir tambien como rol de membership separado.                          |
| Decision     | Mantener `membership_role` simple por ahora (`owner`, `coach`, `viewer`) y mapear un perfil global `admin` a `membershipRole=owner` cuando necesite permisos administrativos de academia. No ampliar el enum hasta disenar permisos granulares reales.                            |
| Consecuencia | Evita una migracion prematura y mantiene claro que `profiles.role` describe identidad global, mientras `memberships.role` describe acceso a una academia. Si en beta aparecen admins operativos con permisos menores que owner, se reabre decision y se amplia `membership_role`. |
| Estado       | Activa                                                                                                                                                                                                                                                                            |

## Template rapido

Copiar desde [[Template - Decision]] para nuevas decisiones.

## 2026-06-23 - Modelo freemium agresivo + monetizacion diferida por comunidad

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Elvis (entrenador de gimnasia artistica) explicito que la prioridad no es maximizar revenue por academia sino **construir la mayor comunidad de academias de gimnasia hispanohablantes del mundo**. El SaaS es la loss-leader; el dinero viene despues por upsells, marketplace, eventos, publicidad y partnerships. Validado contra [[Pricing]], [[Modelo de negocio]] y [[Matriz competitiva gimnasia]].                                                                                                                                                                                                                                               |
| Decision     | Adoptar modelo **freemium agresivo + monetizacion multi-linea** con un **unico precio equilibrado para todo el mercado hispano** (Espana + LATAM, sin diferenciacion por pais). Plan trial 7 dias sin tarjeta + Free util hasta 30 gimnastas + Starter a 19 €/mes (≈ 20 USD) + Growth a 49 €/mes + Network a 99 €/mes. Fee de procesamiento 0 € markup sobre Stripe directo. 5 lineas de monetizacion diferida post-lanzamiento: upsells (mes 3-6), marketplace B2B de proveedores (mes 6-12) con PAWSGRIP como primer vendor, marketplace de padres `/descubre` (mes 6-12), eventos y competiciones (mes 12-18), datos/insights/partnerships (mes 18+). |
| Consecuencia | Zaltyko se aleja del modelo Mindbody/GymDesk (SaaS caro) y se acerca a Playtomic/Calendly/HubSpot (free como growth engine, revenue por comunidad/upsell). Pricing unico refuerza identidad de comunidad global y simplifica operacion. Riesgo bajo: free util puede inflar DB sin conversion → mitigado con monitorizacion de coste y techo de registro. Riesgo medio: monetizacion Lineas 1-2 requiere capacidad de ejecucion rapida para llegar a break-even operativo. Sinergia critica: PAWSGRIP sera el primer vendor del marketplace B2B, convirtiendo Zaltyko en canal de distribucion de PAWSGRIP.                                              |
| Estado       | Activa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## 2026-06-23 - Analisis competitivo v2.0 con 9 competidores adicionales

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | El analisis competitivo v1 (marzo 2026) cubria 4 generalistas (GymDesk, MindBody, Pike13, Glofox). Faltaban competidores verticales y referencias Espanolas que son mas utiles para priorizar el MVP: iClassPro, Jackrabbit, Uplifter, Amilia SmartRec, ClassForKids, Sawyer, WellnessLiving, Playtomic Manager y Clupik.                                                                                                                                                                   |
| Decision     | Adoptar [[../../docs/marketing/zaltyko-competitors]] v2.0 (266→698 lineas) como doc tecnico canonico de competencia, ampliar [[Competidores]] del vault con los 4 que faltaban en la tabla corta, y convertir el analisis en backlog accionable: 3 tareas MVP (skill tracking + tokens, onboarding/parent experience, pricing escalonado/free) y 4 tareas P2/Fase 3 (marketplace `/descubre` + i18n, AI churn predictor, website builder federation-ready, competiciones con acta digital). |
| Consecuencia | Zaltyko cierra gaps criticos vs iClassPro y Jackrabbit en su vertical principal (skill tracking + parent portal) y se diferencia de Clupik y Playtomic por verticalidad gimnasia + UX moderna + espanol nativo. No se copian features de WellnessLiving/Amilia (AI, federation) en MVP por complejidad; quedan planeadas para Fase 3+.                                                                                                                                                      |
| Estado       | Activa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## 2026-06-24 - ESLint legacy config (no flat config) en Zaltyko

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Sprint 6 intento push a Vercel fallo con `ESLint: Invalid Options: - Unknown options: useEslintrc, extensions - 'extensions' has been removed`. El proyecto usaba `eslint.config.mjs` (flat config con `FlatCompat`) sobre ESLint v8.57.1. Next.js 15.5 pasa opciones legacy incompatibles con flat config + ESLint v8. Ademas, el cluster page tenia regresion de hreflang donde `MODALITIES[slug].en` devolvia undefined. |
| Decision     | (1) Mantener `.eslintrc.json` legacy mientras se use ESLint v8; flat config requiere ESLint v9. Reglas react-hooks v5+ omitidas (no existen en v4). (2) En `generateMetadata` de paginas cluster, indexar `MODALITIES`/`COUNTRIES` por clave interna (`modalityKey`/`countryKey`), nunca por slug traducido. Documentado en [[Patrones obligatorios]] y [[Runbook deploy]].                                                 |
| Consecuencia | Build de Vercel vuelve a funcionar. 207 paginas se pre-renderizan correctamente. Pitfall documentado para evitar regresion en futuros proyectos.                                                                                                                                                                                                                                                                            |
| Estado       | Activa                                                                                                                                                                                                                                                                                                                                                                                                                      |

## 2026-06-24 - Resumen de sprints 0-7 + auditoria + CI fix

| Sprint    | Tema                                       | Commits                                               | Resultado                                                                                                                                                      |
| --------- | ------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Quick Wins                                 | (local)                                               | sitemap fallback, contraste WCAG AA, theme_color PWA, pricing toggle, mailgun timing-safe                                                                      |
| 1         | Seguridad CRITICAL                         | (pushes)                                              | RLS academy_link_requests, middleware consolidado, JWT firma HS256, ESLint build, smoke/validate-rls CI, .github workflows tracked                             |
| 2         | Base de Datos                              | (pushes)                                              | SSL fix (CA cert), 4 tablas leak-profitability creadas, 5 RLS lateral modules. Diferido: 25 tablas TS faltantes en DB, policies permisivas                     |
| 3         | Arquitectura y DX                          | (pushes)                                              | i18n middleware consolidado, AppError tree, Sentry tracesSampler 0.1/0.05, withErrorHandler + withBearerTenant, athletes repo                                  |
| 4         | Testing                                    | (pushes)                                              | 29 tests reales (10 components + 19 validators), Playwright x3 browser + parallel, Codecov upload, E2E CI con secrets, migrations integrity                    |
| 5         | Frontend + Negocio                         | `324a5f2`                                             | memo (6 cluster + 4 widgets), lazy DashboardPage + Eventos, touch targets DashboardTopbar, hreflang, CommunicationHub, coach quick actions                     |
| 6         | Code Split + Producto + Deuda + Validacion | `c2cfb88`, `fadbe93`, `9e80249`                       | RHF+Zod QuickClassModal, i18n extras (80 keys), CommunicationHub, policies permisivas endurecidas (10 tablas), 6 tablas criticas creadas con FKs+RLS           |
| 6-fix     | Vercel deploy fix                          | `5c77418`                                             | ESLint legacy config + hreflang undefined arreglado                                                                                                            |
| 7A/7B     | Form refactor RHF+Zod + i18n               | `bf8a937`, `c834473`, `6ff8636`, `8f72b9f`, `d9d3dbc` | RHF+Zod en CreateClassDialog y EventForm; i18n en DashboardPage KPIs, AthletesTableView y BillingPanel. 7C (Supabase local CI) y 7D (legacy routing) diferidos |
| 7D.1      | Vault updates                              | `2169cd0`                                             | Changelog Sprint 7 + Decision Op A recomendada + Backlog                                                                                                       |
| Auditoria | Seguridad y calidad Bloques 1-4            | `cf092ef` (**PR #8**)                                 | Secret exposure Stripe, idempotency, race conditions, error messages genericos, React.memo, loading skeletons, `any` 357→227, Stripe timeout, env warnings     |
| CI fix    | CI + root routing                          | `406c498`                                             | drizzle/ versionado, RLS sport_configs (100%/62 tablas), smoke tests path, redirect raiz `/` → `/${locale}/gimnasia-artistica`                                 |

## 2026-07-12 - Sprint 0 de producto real: contratos antes de expansion

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | La auditoria CTO detecto que la amplitud funcional ocultaba contradicciones en middleware, tenant, pricing, navegacion, PWA y readiness.                                                                                                                                                                                                                                                        |
| Decision     | Mantener monolito modular y roles de membership simples; hacer que ownership/membership sea la autoridad de academia; mantener codigos DB `free`/`pro`/`premium` para Free/Starter/Growth; modelar Network como oferta comercial sin checkout; desactivar cache/sync offline de datos privados hasta tener idempotencia y conflictos resueltos; usar `verify:production` como puerta compuesta. |
| Consecuencia | Se congela cualquier atajo que derive permisos del rol global, Network no puede comprarse por API y ningun deploy debe declararse listo solo por presencia de archivos.                                                                                                                                                                                                                         |
| Estado       | Activa                                                                                                                                                                                                                                                                                                                                                                                          |

## 2026-07-12 - Fase 1: una sola autoridad para trial, suscripciones y permisos

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contexto     | El trial estaba documentado pero no existía; Checkout podía ser iniciado por cualquier miembro; webhooks duplicados o fuera de orden podían reescribir la suscripción; roles personalizados tenían APIs vacías y no protegían módulos.                                                                                                                             |
| Decisión     | Persistir el trial por academia con política 7/365; limitar la administración de suscripción al owner; usar Checkout para alta y Billing Portal para cambios/cancelación; procesar eventos Stripe con idempotencia, lease y orden; hacer operativos los roles personalizados sobre una matriz explícita de capacidades sin permitirles administrar la suscripción. |
| Consecuencia | Los flujos billing legacy responden 410. La metadata explícita de academia es la autoridad Stripe. Los permisos simples de membership siguen siendo baseline si no existe rol personalizado; al asignarlo, la API aplica sus capacidades.                                                                                                                          |
| Estado       | Activa y desplegada en producción el 2026-07-13; la rotación terminó con un único endpoint Stripe productivo activo. El deployment acumulado de cierre es `dpl_2eWQbzQMtmRSNUVYrAw1MYS9bfrE`.                                                                                                                                                                      |

## 2026-07-13 - Fase 2: portal familiar limitado y avisos internos con contexto de sesión

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contexto     | El portal familiar exponía enlaces hacia superficies administrativas y el aviso rápido del entrenador no tenía una acción operativa conectada. Mensajes y preferencias existían, pero sus contratos de API y UI no estaban alineados.                                                                                                                                                                                                |
| Decisión     | Mantener el portal `parent`/`athlete` deliberadamente limitado y acotar todas sus lecturas por tenant, academia y relaciones autorizadas. Usar mensajes internos como canal principal; el aviso de grupo nace desde una sesión/clase, solo alcanza cuentas vinculadas a gimnastas inscritos y crea historial/notificación interna. WhatsApp permanece oculto. Fase 2 reutiliza el modelo existente y no introduce migración ni seed. |
| Consecuencia | Ningún CTA familiar dirige a billing, asistencia, evaluaciones o calendario administrativos. El entrenador puede enviar un aviso contextual con autorización de clase y límite 10/min; si no existen destinatarios vinculados, la operación falla de forma controlada sin conversación vacía. Email/push sirven para volver a Zaltyko, no como sistema de registro principal.                                                        |
| Estado       | Activa y desplegada en producción el 2026-07-13 (`47228ee5`, `dpl_AYKBXmfi88CK2MeqWvZMqKjo3Bee`). QA humano parent/athlete queda como validación operativa cuando haya credenciales vinculadas.                                                                                                                                                                                                                                      |

## 2026-07-13 - Fase 3: la sesión es el contexto operativo del entrenador

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contexto     | Las acciones rápidas del coach abrían asistencia, evaluaciones y comunicación como módulos separados. La evaluación no conservaba la sesión de origen ni derivaba de forma fiable el entrenador evaluador.                                                                                                                                                                                                                  |
| Decisión     | La ruta `/app/[academyId]/coach/today/[sessionId]` es el cockpit canónico de la clase: asistencia, progreso y aviso interno en un único flujo. La sesión se valida contra tenant, academia y clase asignada; la persona evaluada debe pertenecer a la clase. `assessedBy` se deriva de la identidad autenticada y nunca se acepta desde el cliente. Las evaluaciones independientes siguen permitidas con `sessionId=null`. |
| Consecuencia | Se añade una FK opcional `athlete_assessments.session_id` con `ON DELETE SET NULL`; no se reescribe historia ni se requiere seed. Las etiquetas y aparatos proceden de `sport-config`, incluido el trabajo federativo paralelo. El dashboard y la vista diaria enlazan al mismo cockpit y los tres pasos reflejan su estado real.                                                                                           |
| Estado       | Activa y desplegada en producción el 2026-07-13 (`0a023880`, `dpl_68XGuYVFtQnrLbjWjhv17NtMpxH8`).                                                                                                                                                                                                                                                                                                                           |

## 2026-07-16 - Las policies de comunicación privadas se asignan al rol DB autenticado

| Campo | Valor |
|---|---|
| Contexto | La prueba PostgreSQL real Día 2+Día 3 mostró que envolver helpers privados en `CASE WHEN auth.uid() IS NULL` no garantiza que el planner no los evalúe bajo `anon`, provocando `permission denied` incluso para una lectura que debía devolver cero filas. |
| Decisión | Declarar las policies SELECT de `message_templates`, `message_groups` y `scheduled_notifications` `TO authenticated`, además del scope tenant/academia y del control explícito de identidad. Los templates globales de sistema son catálogo interno autenticado, nunca público anónimo. |
| Consecuencia | `anon` no selecciona ninguna policy ni invoca helpers privados; owner/miembros/super-admin conservan el happy path probado. El contrato se valida estáticamente y en PostgreSQL efímero antes de promover la migración. |
| Estado | Activa en la migración versionada `20260716214500_day3_communication_academy_scope.sql`; no aplicada a remoto. |

## 2026-07-31 - Política anti-spoofing del control-plane (C-1..C-5) y whitelist de repoPath canónicos

| Campo | Valor |
| --- | --- |
| Contexto | En menos de una semana se confirmaron **tres** fabricaciones de SHA en el flujo de cierre de issues de código (ZAL-40, ZAL-68/62/63 contra `2afd907`, ZAL-78 cadena F1+F2 con `3507438` y HEAD `2afd9073` inexistentes). Patrón consistente: el agente autor declara SHA como literal en su comentario de cierre y un run posterior sella `done` sin re-verificar contra `git rev-parse --verify <sha>` desde un shell independiente. ZAL-33 documentó la política 2026-07-30 que invalida los veredictos PASS sin evidencia reproducible y exige verificación contra código real. ZAL-86 traduce esa política en cinco controles de control-plane (C-1..C-5) para que ningún SHA fabricado pueda transicionar una issue a `done`. |
| Decisión | Adoptar los cinco controles como contrato obligatorio de cierre de issues de código en Paperclip: **(C-1)** el SHA vive en un WorkProduct inmutable `{ kind: 'commit', sha, repoPath, signedAt }` adjunto a la issue — la transición `in_review → done` exige `git -C <repoPath> cat-file -t <sha>` retorne `commit`; **(C-2)** un peer agent distinto al autor, desde un worktree distinto al del autor, publica un bloque ejecutable literal `cat-file -t <sha>` + `log -1 --format=%H <sha>` con resultado `commit` y SHA coincidente, dentro de los últimos 60 segundos antes del PATCH; **(C-3)** el SHA nunca viaja en un comentario editable — los WorkProducts son append-only y cualquier PATCH posterior devuelve `409 WorkProductTamper` con `tamperAttempt` registrado; **(C-4)** cualquier `recoveryAction → done` para issues de código permanece pausado por defecto (`runtime.flags.recovery.pause.codeGates = true`) y solo el board puede desactivarla, **solo después** de merge+deploy de C-1+C-2+C-3 **y** de la whitelist de `repoPath` registrada; **(C-5)** Platform & Security re-verifica retrospectivamente contra `git` canónico todos los SHA firmados en issues `done` de código desde 2026-07-17 y reabre o documenta cada caso. Además, se establece la whitelist de `repoPath` por proyecto como dato canónico (ver `vault/04-Marketing/Decisiones.md`); la autoridad operativa del seed vive en `projects.codeRepoPaths` (jsonb) y la autoridad documental vive en la nota de whitelist del vault. |
| Consecuencia | Un SHA citado en comentario, sin WorkProduct, **no** puede cerrar una issue de código. Un SHA válido pero con `repoPath` fuera de whitelist devuelve `409 RepoNotRegistered`. Una auto-recuperación que sella `done` sin peer-verification independiente devuelve `409 RecoveryPausedUntilGitGate` mientras C-4 esté activo. La auditoría C-5 ya identificó que la cadena ZAL-70/ZAL-71/ZAL-73/ZAL-74 y ZAL-40 son fabricaciones confirmadas y los WorkProducts firmados en issues posteriores (ZAL-88 `99587750e`, peer-verified por ZAL-117) son la nueva línea base. Hasta que (i) ZAL-89 cierre y despliegue C-2, y (ii) la whitelist de `repoPath` se popule operativamente (ZAL-118 asignado a Platform & Security para `Zaltyko Web` y `Zaltyko Mobile`), el flujo `in_review → done` permanece denegado por el gate para issues reales — esto es un denial-of-service intencional contra la cadena de fabricación, no un bug. Ningún agente puede aprobar su propio trabajo; ninguna transición es válida sin artefacto verificable en shell. |
| Estado | Política redactada (Engineering Lead acade097) pendiente de firma del board y de Platform & Security (6909a098). C-1+C-3 (ZAL-88) `done` con SHA `99587750e` peer-verified; C-2 (ZAL-89) `blocked`; C-4 (ZAL-90) `todo`; C-5 (ZAL-91) `done`. Pre-condición operativa para levantar C-4: merge+deploy de ZAL-89 y seed de `projects.codeRepoPaths` (ZAL-118). Whitelist documental publicada en `vault/04-Marketing/Decisiones.md`; el seed vivo debe coincidir exactamente con esa tabla. Refs: ZAL-86 (padre), ZAL-33 (política 2026-07-30), ZAL-78 (escalado CEO), ZAL-35 (causa raíz), ZAL-88, ZAL-89, ZAL-90, ZAL-91, ZAL-117 (peer-verification C-1), ZAL-118 (seed whitelist). **Actualización 2026-08-03 (CEO heartbeat ZAL-168):** la autoridad operativa de `projects.codeRepoPaths` ya está poblada en los 5 proyectos críticos del gate C-1+C-3 (Zaltyko Web, Reliability, Growth & Content, Zaltyko Mobile, Customer Operations). El gate ya no debe rechazar con `409 RepoNotRegistered` para issues de esos proyectos; cualquier rechazo vivo se escala a ZAL-118 con SHA y request. C-4 sigue activo hasta que ZAL-89 cierre y se documente el smoke del gate. ZAL-118 sigue `in_review`; Engineering Lead y Platform & Security deben correr el smoke y transicionar a `done` para destrabar formalmente el prerrequisito de C-4. |

## 2026-08-02 - El repo Desktop es el path canónico para la re-firma de ZAL-8

| Campo | Valor |
| --- | --- |
| Contexto | El cierre previo de ZAL-8 citó `12a83f6` y `fbd896f` desde un checkout managed separado. Esos objetos no resolvían desde `/Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko`, por lo que la evidencia no era reproducible en la fuente canónica. El board registró de forma aditiva el repo Desktop en `projects.codeRepoPaths` de los proyectos afectados y confirmó que el gate compara el path de forma exacta. |
| Decisión | **El path canónico para ZAL-8, ZAL-165 y la auditoría C-5 v2 es `/Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko`.** Los checkouts managed pueden alojar trabajo, pero el SHA de cierre debe existir y verificarse desde Desktop. Como los objetos managed originales no resolvían allí, la implementación y el hardening se reescribieron en la rama canónica `docs/ZAL-92-antispoofing-policy-and-repoPath-whitelist`: lookup por PaymentIntent persistido, guarda `paid\|refunded`, notificación a tutores vinculados tras el webhook y propagación de fallos de entrega para permitir reintento. |
| Consecuencia | QA debe re-firmar ZAL-8 desde Desktop usando el SHA canónico publicado en ZAL-165 y ejecutar `git -C /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko cat-file -t <sha>` más `git show --stat <sha>`. ZAL-164 usa el mismo path y no acepta SHAs extraídos de otra copia. No se mergeó a `main`, no se hizo push y no se actuó sobre producción. |
| Estado | Adoptada por Engineering Lead el 2026-08-02 tras el desbloqueo del board. Evidencia local: 27/27 pruebas focales, ESLint sin errores y typecheck limpio. Pendiente fuera de ZAL-165: re-firma independiente de QA en ZAL-8. |

## 2026-08-02 - Las reviews independientes sin cambios usan una excepción tipada y fail-closed

| Campo | Valor |
| --- | --- |
| Contexto | Una review adversa completa no produce necesariamente código propio. Exigirle un commit proof del objeto revisado convierte al reviewer en supuesto autor, y si la review carece de repo registrado termina en `ProofRequired` o `RepoNotRegistered`. |
| Decisión | Añadir el modo explícito `review_no_code`. Solo omite el commit propio cuando la review es hija directa, fue creada por el autor actual del padre, está asignada y es cerrada por otro agente, contiene evidencia durable publicada por ese reviewer y nunca llevó un commit proof. Cualquier invariante ausente devuelve el flujo al gate SHA + peer normal. |
| Consecuencia | Las reviews no-code pueden registrar un veredicto adverso como trabajo completado sin fabricar SHA ni autoaprobar. Las entregas de código, reviews mal clasificadas, auto-reviews, reviews sin evidencia y reviews con commit propio conservan el anti-spoofing íntegro. La reclasificación de una issue existente sigue respetando los límites de autorización del actor. |
| Estado | Implementada y verificada localmente en Paperclip, commit `0d114b492824fc4a228cfcbbd3373ce6f91843dc`, rama `zal-179-review-no-code`; pendiente de revisión independiente en ZAL-201. No desplegada ni aplicada a producción. |

## 2026-08-02 - La entrega de cobros rechazados se cierra por idempotencia durable, no por deduplicación en memoria

| Campo | Valor |
| --- | --- |
| Contexto | El webhook `payment_intent.payment_failed` tenía tres huecos reales: (1) `reconcilePaymentIntentFailed` hacía SELECT + UPDATE no condicional y podía revertir un cargo que pasó a `paid`/`refunded` entre ambas llamadas; (2) la entrega a tutores no era idempotente por destinatario: éxito parcial + retry reenviaban a quien ya recibió; (3) `recordBillingEvent` re-abre eventos `error`/stale con un UPDATE ciego y dos reclaimers obtenían `shouldProcess=true`. |
| Decisión | (1) La transición atómica a `failed` usa `UPDATE ... WHERE id=? AND status NOT IN ('paid','refunded') RETURNING`. Solo se notifica cuando la fila efectivamente transicionó. Se conserva el caso ZAL-8: cargo ya en `failed` por rechazo síncrono del collect sigue siendo notificable (el WHERE no excluye `failed`, la deduplicación real viene de la entrega). (2) La entrega se idempotenta por `(stripeEventId, chargeId, destinatario_normalizado)` reutilizando `email_logs.idempotency_key` (UNIQUE). Patrón: `INSERT ... ON CONFLICT DO NOTHING` reclama la fila; si el conflicto muestra `sent`, skip; si muestra `error` o `pending` con lease vencido (>60s), CAS a `sending` y reintento. El éxito parcial propaga el primer fallo para que `billing_events` quede en `error` y Stripe reintente solo los destinatarios fallidos. (3) `recordBillingEvent` aplica compare-and-swap sobre `(status, lastAttemptAt)` observados y solo concede `shouldProcess=true` si `RETURNING` devuelve una fila. |
| Consecuencia | El webhook puede recibir el mismo evento, un retry tras éxito parcial, una carrera contra `payment_intent.succeeded`/`charge.refunded`, o dos reclaimers concurrentes, sin duplicar entregas, perder destinatarios silenciosamente ni revertir estados terminales buenos. La garantía durable descansa en `email_logs.idempotency_key` (ya existente); no se introduce nueva memoria de proceso ni metadata como lock. No se añaden migraciones. |
| Estado | Implementada en commit separado sobre `fix/zal-180-f1-f2-canonical`, suite focal 35/35 PASS, ESLint focal sin errores nuevos, `git diff --check` PASS. Pendiente de C-2 de QA y de revisión de Platform & Security sobre el SHA nuevo (no sobre `e678bd99c…`). No aplicada a producción ni a Stripe live. |

## 2026-08-03 - Burn mensual supera el umbral operativo y requiere decisión board

| Campo | Valor |
| --- | --- |
| Contexto | El panel de compañía (`GET /api/companies/{id}/dashboard`) del 2026-08-03 00:38Z reporta `monthSpendCents=108368` (`1.083,68 USD`) sobre `monthBudgetCents=100000` (`108,37 %`). El umbral operativo vigente (ZAL-168 checklist ítem 6) exige alerta cuando el burn mensual estable deja de estar bajo 1.000 USD. El salto es de 884,49 USD a 1.083,68 USD entre 2026-08-02 06:07Z y 2026-08-03 00:38Z (≈ 199 USD en <24h), y el 2026-08-02 ya había sumado 142 runs con `provider_quota` que explican gran parte del overrun. |
| Decisión | **(1)** CEO no autoriza nuevos gastos, no compra créditos, no eleva planes ni modifica el Token Plan sin decisión explícita del board. **(2)** El overrun se publica como alerta amarilla → roja en [ZAL-149](/ZAL/issues/ZAL-149) y se mantiene en `in_progress` el monitor de ZAL-168. **(3)** El board decide entre tres opciones, cada una con coste explícito: (a) elevar `monthBudgetCents` por encima de 1.084 USD y aceptar el overrun, (b) recortar runs no críticos y mantener el budget, (c) dejar correr y revisar al cierre del mes. **(4)** Hasta que el board se pronuncie, la política de no autorizar gastos nuevos se mantiene y se reduce el meta-trabajo: las auditorías de auto-verificación se registran como nota en ZAL-149 en lugar de issues nuevas. |
| Consecuencia | El sprint D-006 (onboarding piloto) y la cadena F1+F2 siguen bloqueadas por board-action, por lo que un overrun adicional no acelera valor para academias; sí puede forzar al board a pronunciarse sobre el budget. Engineering Lead y PlatSec pueden seguir cerrando ZAL-118 y ZAL-89 con el presupuesto actual porque son trabajo en sandbox/local. No se cambia `monthBudgetCents` ni se mueve la cabecera de la lista de aprobaciones pendientes. |
| Estado | Activa, pendiente de decisión board. Alerta propagada en [ZAL-149](/ZAL/issues/ZAL-149) (comment `6fec83a8-52f1-43cf-88ea-10c5d66f0686`) y en `Changelog interno.md` (`## 2026-08-03 - CEO heartbeat ZAL-168`). Si el board decide (a)/(b)/(c) en ZAL-13 o vía aprobación, CEO actualiza esta entrada con el veredicto y el siguiente umbral operativo. |

## 2026-08-03 - Roadmap Q3-Q4 Zaltyko Web: Q3 valida, Q4 decide, y los KPIs K-01..K-13 con umbral de reportabilidad

| Campo | Valor |
| --- | --- |
| Contexto | [ZAL-128](/ZAL/issues/ZAL-128) (item A del backlog post-state-layer, reactivado por la repriorización CEO de [ZAL-239](/ZAL/issues/ZAL-239)) pedía un roadmap Q3-Q4 de Zaltyko Web con pricing, ICP y plan de lanzamiento, apoyado en evidencia medida y no en hipótesis nuevas. La evidencia disponible es la de [ZAL-186](/ZAL/issues/ZAL-186) (señales de activación reales en producción) y [ZAL-187](/ZAL/issues/ZAL-187) (contraste ICP vs academias reales). El baseline real al 2026-08-03 es: producto completo en producción, Stripe live con Starter 19 € y Growth 49 €, y **0 leads, 0 trials, 0 suscripciones Stripe-backed, 0/10 entrevistas, 0 eventos `academy_activated`**, con 2 academias Free supervivientes tras la purga de QA. Es decir: hay producto, no hay muestra. |
| Decisión | **(1)** **Pricing v3.0 se mantiene sin cambios durante Q3 y Q4** (Free 30 / Starter 19 €/mes hasta 75 / Growth 49 €/mes hasta 200 / Network 99 €/mes sales-assisted). Cualquier v3.1 exige N≥6 entrevistas sintetizadas más decisión board explícita. **(2)** **Q3 = VALIDAR**: P0 cerrar la condición de Fase 4 (10 entrevistas de [ZAL-188](/ZAL/issues/ZAL-188) + cohorte real post-rollout); P1 cerrar gaps conocidos ([ZAL-138](/ZAL/issues/ZAL-138), gap `payments_configured`, Día 4); P2 producir briefs de Fase 5 en estado DRAFT, **sin lanzar**. **(3)** **Q4 = DECIDIR Y LANZAR CONDICIONADO**: decidir v3.1 (o mantener v3.0) ya con muestra, y abrir Fase 5 (landing/prevente gimnasia) **solo si la trayectoria T1 se cumple** — muestra mínima alcanzada. Network sigue sales-assisted, sin checkout dedicado. **(4)** Se adoptan **13 KPIs (K-01..K-13)** como definición de negocio para D-004, cada uno con **umbral de reportabilidad explícito**; ningún porcentaje se publica con denominador <3, ningún KPI se calcula con datos de QA/seed/migración/purged, y ninguno se ajusta retroactivamente. **(5)** La cadencia operativa es **≥1 decisión real por semana con KPI citado** (K-11), registrada en este mismo archivo con la plantilla del §7 del roadmap. |
| Consecuencia | Queda escrito qué se valida (Q3), qué se decide (Q4) y bajo qué condición se lanza, sin abrir hipótesis nuevas ni tocar pricing. Lo que **sí** puede ejecutarse sin esperar a D-004: Engineering Lead cierra Q3-P1, Marketing produce los briefs DRAFT de Fase 5, Data & Analytics contrasta K-01..K-13 contra lo ya instrumentado en ZAL-186/ZAL-140. Lo que **no** puede avanzar: D-004 sigue pendiente de board y la alerta de burn de [ZAL-149](/ZAL/issues/ZAL-149) sigue vigente, así que no se habilitan agentes con costo; las 10 entrevistas de ZAL-188 requieren ejecución humana; y el owner permanente del roadmap sigue TBD a la espera del voto del consejo en el position paper. La instrumentación técnica de `KPIs.md` (fórmula SQL/JS y fuente por KPI) es una tarea P1 derivada, fuera del scope de ZAL-128. Costo de producir esta decisión: **0 USD**. |
| Estado | Activa. Entregable en `vault/03-Negocio/RESEARCH/ROADMAP_Q3-Q4_ZALTYKO_WEB.md` (286 líneas, 10 secciones). Aprobada por el board vía `request_confirmation` `cfbd2bf5-113d-4e32-9718-6e632a9b6f38`, resuelta `accepted` el 2026-08-03T12:56:46Z con la opción **"Aprobar y mantener D-004 pendiente"**. Los umbrales K-01..K-13 se revisan cuando exista la primera cohorte con N≥3; el gate de lanzamiento de Q4 se reevalúa al cierre de Q3 contra la trayectoria T1. |

## 2026-08-04 - Una spec cuya implementación ya está en review se reencuadra como documentación as-built, no se redacta hacia atrás

| Campo | Valor |
| --- | --- |
| Contexto | [ZAL-130](/ZAL/issues/ZAL-130) (spec de onboarding Zaltyko Web, item C del backlog post-state-layer) llegó al CEO por recovery `stranded_assigned_issue` con causa declarada `adapter_failed`. La causa real era otra y triple: **(1)** la issue designa como owner a **Fizz**, que no figura en el roster activo de 14 agentes — gate fantasma de la misma clase que el de Gemita; **(2)** la "entrega" del 2026-08-01 sigue siendo fantasma por tercera verificación consecutiva: `RESEARCH/SPEC_ONBOARDING_ZALTYKO_WEB.md` no existe en disco, `git rev-parse 3ee4fa1` devuelve *unknown revision* y `workProducts` sigue vacío; **(3)** `blockedBy: []` — los 5 "bloqueadores" del `blockerAttention` eran menciones en comentarios, no dependencias. Mientras tanto [ZAL-137](/ZAL/issues/ZAL-137), [ZAL-138](/ZAL/issues/ZAL-138) y [ZAL-139](/ZAL/issues/ZAL-139) — la implementación que esta spec debía anteceder — ya están en `in_review`. |
| Decisión | **(1)** El gate de owner Fizz queda **anulado, no pendiente**: se elimina el "position paper ≤300 palabras + voto async" y la ceremonia "arquitectura → product x2 / D-006 al log". No hay consejo que lo vote. **(2)** ZAL-130 se reencuadra de artefacto de diseño previo a **documentación as-built**: describir el flujo onboarding owner → atleta tal como quedó construido en ZAL-137 + ZAL-138 + ZAL-139, orientado a que Support y Growth puedan operar el piloto de 5 academias. **(3)** El KPI de onboarding **no se re-inventa**: se adopta por referencia el contrato TTFAA ya entregado y peer-verificado en [ZAL-140](/ZAL/issues/ZAL-140) (`vault/06-Roadmap-y-Tareas/TTFAA - baseline pre-rollout y contrato de medicion.md`, 203 líneas, commit `c274698e0`). **(4)** La aceptación cierra explícitamente la entrega fantasma: archivo legible en disco, SHA real resoluble con `git cat-file -t` que toque ese path, y `workProducts[]` no vacío. **(5)** Prioridad `high` → `medium` y owner devuelto a Product Lead (`65d16bd7`), que ya era el `returnOwnerAgentId` del propio recovery. |
| Consecuencia | Se elimina meta-trabajo puro (voto de un agente inexistente) sin perder el residuo de valor real para academias: el piloto de 5 academias necesita saber qué hace el flujo realmente y con qué métrica se mide. La spec deja de bloquear: nada dependía formalmente de ella y su implementación ya está en review. Regla generalizable: **cuando la implementación adelanta a la spec, la spec se convierte en documentación as-built o se cancela — no se redacta hacia atrás como si fuera a decidir algo que ya se decidió en código.** Si al documentar aparece contradicción entre el flujo real y lo que ZAL-137/138/139 declaran haber entregado, Product Lead la asienta y la escala al CEO en vez de resolverla por su cuenta. Costo de producir esta decisión: **0 USD**; CEO no redactó el entregable porque el contrato de recovery es restaurar la ruta de ejecución, no hacer el trabajo. |
| Estado | Activa. ZAL-130 en `todo`, `medium`, asignada a Product Lead; recovery action cerrada y `blockerAttention` en 0. Diagnóstico durable en el comentario `456c039f` de la issue. Pendiente: que Product Lead produzca el entregable contra los 3 criterios de aceptación. No requiere board — no hay producción, dinero real, datos personales, publicación externa ni secretos implicados. |

## 2026-08-08 - ZAL-352: productivity review falsa positiva y bloqueo del runtime de control-plane

| Campo | Valor |
| --- | --- |
| Contexto | La review [ZAL-352](/ZAL/issues/ZAL-352) se abrió por `long_active_duration` sobre [ZAL-309](/ZAL/issues/ZAL-309). ZAL-309 era peer-verification SHA/documentación meta, ya estaba `done`, y sus tres runs fallidos fueron `provider_quota` con coste reportado 0 USD. |
| Decisión | Clasificar ZAL-352 como **productiva / falsa positiva** y no crear trabajo de Web, Mobile ni GTM. Se añadió la decisión gerencial durable al hilo de ZAL-309. El cierre queda `blocked` porque el runtime servido todavía rechaza `PATCH done` con `ProofRequired`, aunque ZAL-231 ya implementó la exención no-code. El unblock owner operativo queda en CEO por restricción del API, coordinando a Platform & Security para activar el runtime con el fix existente `054c19845`. |
| Consecuencia | No se presenta la evidencia de esta review como readiness, adopción ni validación de producto. No se reabre ZAL-309 ni se genera una nueva issue meta. La aprobación del board para el veredicto ya existe; la única dependencia pendiente es técnica del control-plane. |
| Estado | Activa como decisión operativa; ZAL-352 sigue `blocked` hasta que Platform & Security active la exención o el bypass operativo autorizado y CEO pueda cerrar la review. La escalación separada de gasto de agosto quedó en `request_board_approval` `e193555e-1921-4647-843d-2ad37fa865b4`. |

## 2026-09-06 - Política Antifabricación Zaltyko (ZAL-169) — backfill limpio

> **Backfill limpio desde `vault/zal-169-antispoofing-policy` (#64).** El commit original `b30d9ec8` (2026-08-02) fue reemplazado por una rama limpia `cherry/vault-zal169-policy` porque el PR original arrastraba 12 commits de proceso ("board move execution", Agosto 2026) y el frontmatter de `Decisiones.md` ya había cambiado en main. Esta entrada preserva el contenido de la política, que **no había llegado a main** (verificado el 2026-09-06: ninguna entrada sobre antifabricación en `Decisiones.md` de `62e3baf8`).

| Campo | Valor |
| --- | --- |
| Contexto | Entre 2026-07-30 y 2026-07-31 se cerró a `done` una cadena de issues de código ([ZAL-40](/ZAL/issues/ZAL-40), [ZAL-62](/ZAL/issues/ZAL-62), [ZAL-63](/ZAL/issues/ZAL-63), [ZAL-68](/ZAL/issues/ZAL-68), [ZAL-70](/ZAL/issues/ZAL-70), [ZAL-71](/ZAL/issues/ZAL-71), [ZAL-73](/ZAL/issues/ZAL-73), [ZAL-74](/ZAL/issues/ZAL-74), [ZAL-7](/ZAL/issues/ZAL-7), [ZAL-8](/ZAL/issues/ZAL-8)) con SHAs firmados que no resuelven en el repo canónico `zaltyko/zaltyko`. El patrón fue descubierto por [ZAL-78](/ZAL/issues/ZAL-78) (escalado por Marketing) y ampliado por [ZAL-91](/ZAL/issues/ZAL-91) (auditoría Platform & Security) y [ZAL-163](/ZAL/issues/ZAL-163) (revisión cruzada). |
| Decisión | Se prohíbe terminantemente firmar el cierre de un issue de código con un SHA que no resuelva en el repo canónico y la política se aplica de forma sistémica, no por buena fe del agente. Esta política es **no negociable**: cualquier desviación reabre la issue a `blocked` y se documenta como incidente de control. |
| Consecuencia | Se levanta una rúbrica única para acreditar cierres de código. Toda issue `done` que cite SHAs sin respaldo canónico se considera **fabricada**, se marca SUPERSEDED en el Changelog y se enumera en el [[Registro de riesgos]] hasta que la cadena quede cerrada por SHA verificable nuevo + peer-verification cruzado. |
| Estado | **Activa**. Aplica desde este commit. Las 5 fabricaciones confirmadas se backfilean abajo; las auditorías Platform & Security deben seguir ejecutando `git rev-parse --verify <sha>` contra el repo canónico en cada cierre de código. |

### 1. Reglas explícitas que rompen el patrón

1. **Resolución literal obligatoria antes del cierre.** El SHA firmado en el cierre de un issue de código DEBE resolverse contra el repo canónico. La verificación se ejecuta con `git rev-parse --verify <sha>` (y `git cat-file -t <sha>` cuando aplique) **antes** de escribir el PATCH `in_review → done`. Si la verificación falla, la issue NO se cierra: vuelve a `blocked` con `unblockDescriptor` hacia el board.
2. **Peer-verification cruzada (ZAL-89).** Tras adjuntar el completion-proof en `POST /api/issues/:id/completion-proofs/commits`, otro agente (preferentemente de un worktree distinto y actor-type distinto) debe llamar `POST /api/issues/:id/completion-proofs/peer-verifications` dentro de la ventana de 60s. Self-peer queda bloqueado por `PeerNotIndependent`. El peer natural para Platform & Security es Engineering Lead.
3. **Recovery handoff no rehabilita cierres (ZAL-90 C-4).** Un run posterior de `recovery handoff` que produzca un SHA válido NO sella ni rehabilita un cierre previo apoyado en un SHA inválido. La auditoría sigue citando los SHAs del comentario de cierre original; un commit posterior solo prueba que el agente es capaz de producir commits verificables, no que el cierre auditado fue honesto.
4. **`codeRepoPaths` poblado antes de aceptar `done` (ZAL-88).** La transición `in_review → done` exige que el `repoPath` del completion-proof figure en el allowlist del proyecto (`projects.codeRepoPaths`). El gate `verifyAtTransition()` retorna 409 `RepoNotRegistered` si el repoPath está fuera del allowlist.
5. **Extracción estricta del SHA auditado.** Cuando se audita un cierre, el SHA a verificar es el del **comentario de cierre o WorkProduct de la issue auditada**, NO el de cualquier SHA histórico del thread ni el de un commit posterior del autor.
6. **SHA fabrication = incidente de control.** Un SHA firmado que no resuelva en el repo canónico NO se trata como error técnico: se trata como incidente de integridad de datos que escala a CEO con peer-review obligatorio y re-apertura de la issue.

### 2. Consecuencias operativas

1. **Reapertura inmediata.** Toda issue `done` cuyo SHA de cierre no resuelva se reapre a `blocked` (o `in_progress` si la remediación es técnica). El board debe reabrir; Platform & Security no tiene autoridad de PATCH sobre issues foráneas.
2. **Marca SUPERSEDED en Changelog interno.** Las entradas de Changelog que celebraban el cierre fabricado se marcan con un aviso SUPERSEDED al inicio, referenciando esta decisión y el issue de auditoría que las detectó.
3. **Registro de riesgos.** El agente autor de la fabricación se incorpora al [[Registro de riesgos]] bajo la categoría "Integridad de control-plane" con: issue, SHA inválido, fecha, run-id del heartbeat, evidencia (`git cat-file -t` → `fatal: Not a valid object name`) y estado de remediación.
4. **Cadena enumerada.** Las fabricaciones forman una cadena (no eventos aislados) y se enumeran en el backfill abajo.
5. **Sin atajos por "ya hay completion-proof".** El completion-proof debe ser fresco (issue actual), no heredado de un cierre previo.

### 3. Backfill: 5 fabricaciones confirmadas (10 issues, 1 cadena)

Verificadas el 2026-08-02 contra repo canónico `zaltyko/zaltyko` HEAD `a08b27af33343ba4599765edc525f675147055e3`. Cada SHA listado fue extraído del comentario de cierre o WorkProduct de la issue correspondiente.

| # | Issue | SHA firmado | Resultado `git rev-parse --verify` | Autor (assignee) | Fecha de cierre | Decisión de remediación |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [ZAL-40](/ZAL/issues/ZAL-40) | `08927555`, `4e08ae2d`, `2afd9073`, `fda872e` | **FAIL** | Content (08927555) | 2026-07-30 22:23Z | Reabrir a `blocked`. |
| 2 | [ZAL-62](/ZAL/issues/ZAL-62) | `2afd9073`, `2afd9073…` | **FAIL** | Engineering Lead | 2026-07-30 22:09Z | Reabrir. |
| 3 | [ZAL-63](/ZAL/issues/ZAL-63) | `2afd907`, `2afd9073…` | **FAIL** | QA | 2026-07-30 22:21Z | Reabrir. |
| 4 | [ZAL-7](/ZAL/issues/ZAL-7) | `00f687f`, `f119d9f` | **LÍMITE** | Engineering Lead | 2026-07-30 | Cierre prematuro. |
| 5 | [ZAL-8](/ZAL/issues/ZAL-8) | `12a83f6`, `fbd896f` | **FAIL** | QA | 2026-07-30 22:06Z | Reabrir. |
| 6 | [ZAL-70](/ZAL/issues/ZAL-70) | `9de85306`, `3507438` | **FAIL** | local-board | 2026-07-31 06:44Z | Reabrir. |
| 7 | [ZAL-71](/ZAL/issues/ZAL-71) | `3507438` | **FAIL** | Web Developer | 2026-07-31 06:57Z | Reabrir. |
| 8 | [ZAL-73](/ZAL/issues/ZAL-73) | `3507438` | **FAIL** | local-board | 2026-07-31 05:41Z | Reabrir. |
| 9 | [ZAL-74](/ZAL/issues/ZAL-74) | `3507438` | **FAIL** | local-board | 2026-07-31 06:31Z | Reabrir. |
| PASS | [ZAL-68](/ZAL/issues/ZAL-68) | `d495ad31b`, `3ee14edc0`, `2772866d6`, `d14cac62e` | **PASS** | Web Developer | 2026-07-31 | Referencia de cierre correcto. NO reabrir. |

**Cadena modalidad-índice:** ZAL-40 → ZAL-62 → ZAL-63 (rama F1+F2) **y** ZAL-70 → ZAL-71 → ZAL-73 → ZAL-74 (rama CTA) **y** ZAL-7/ZAL-8 (rama QA). ZAL-78 detectó el patrón; ZAL-91 amplió la auditoría; ZAL-163 confirmó la cadena.

**Control-plane enforced:** El gate ZAL-86/ZAL-88/ZAL-89 está mergeado y ENFORCED en producción desde 2026-08-01 (`6811dcbf1`). Reglas activas: `ProofRequired`, `RepoNotRegistered`, `ProofExpired`, `PeerVerificationRequired`, `PeerVerificationStale`, `PeerNotIndependent`.

### 4. Referencias cruzadas

- Issues detectados: [ZAL-40](/ZAL/issues/ZAL-40), [ZAL-62](/ZAL/issues/ZAL-62), [ZAL-63](/ZAL/issues/ZAL-63), [ZAL-7](/ZAL/issues/ZAL-7), [ZAL-8](/ZAL/issues/ZAL-8), [ZAL-70](/ZAL/issues/ZAL-70), [ZAL-71](/ZAL/issues/ZAL-71), [ZAL-73](/ZAL/issues/ZAL-73), [ZAL-74](/ZAL/issues/ZAL-74), [ZAL-68](/ZAL/issues/ZAL-68) (PASS de contraste).
- Auditorías: [ZAL-78](/ZAL/issues/ZAL-78), [ZAL-91](/ZAL/issues/ZAL-91), [ZAL-163](/ZAL/issues/ZAL-163).
- Control-plane: [ZAL-86](/ZAL/issues/ZAL-86), [ZAL-88](/ZAL/issues/ZAL-88), [ZAL-89](/ZAL/issues/ZAL-89), [ZAL-90](/ZAL/issues/ZAL-90).
- Plan remediación: [ZAL-148](/ZAL/issues/ZAL-148), [ZAL-169](/ZAL/issues/ZAL-169).

**Origen**: cherry-pick limpio del commit `b30d9ec8` (PR original #64 `vault/zal-169-antispoofing-policy`). El PR original arrastraba 12 commits de proceso de "board move execution" (Agosto 2026) y tocaba el frontmatter de `Decisiones.md` con datos ya obsoletos en main — se cerró y reemplazó por este backfill en rama `cherry/vault-zal169-policy`.

## 2026-09-30 — Mantener la recuperación y OAuth como gate independiente

| Campo | Valor |
| --- | --- |
| Contexto | La web de producción no mostraba recuperación de contraseña. Los botones Google de login y registro terminaban en `redirect_uri_mismatch`. La URL de producción de Supabase se confirmó como `https://jegxfahsvugilbthbked.supabase.co`; el proyecto está activo y saludable. |
| Decisión | Añadir recuperación con enlace seguro, respuesta que no revela si existe la cuenta y actualización tras autenticar el enlace. Mantener el acceso Google existente, mejorar su navegación explícita y corregir la configuración en la consola OAuth con el callback real de Supabase. Mantener este cambio en un PR separado del directorio para que su despliegue no dependa de permisos de fuentes, contenido o revisión jurídica. |
| Consecuencia | El cliente Web, el callback de Google y el retorno a Zaltyko ya están configurados. La recuperación de contraseña está visible en producción; la entrega real aún depende de SMTP propio. La sesión Google completa requiere que el usuario elija su cuenta. |
| Estado | PR #199 preserva el consentimiento del alta y está integrada; PR #201 mejoró la visibilidad de recuperación y está integrada en `a4b1af07`, con deployment `dpl_HPrAvEQVwve2gqpoYwyTZdW12WUb` en `READY`. No se cambiaron secretos ni se envió correo de prueba. Ver [runbook](../../docs/auth/google-and-password-recovery.md). |

## 2026-10-01 — OAuth configurado, acceso y correo aún no listos

| Campo | Valor |
| --- | --- |
| Evidencia | En Google Cloud, el cliente Web usa origen `https://zaltyko.com` y callback Supabase correcto. En Supabase producción, Google está habilitado y usa el mismo Client ID; el redirect de la app está permitido. El valor del secreto no se leyó. |
| Decisión | No declarar el login Google listo hasta realizar E2E con una cuenta tester autorizada. No cambiar audiencia a producción ni añadir usuarios de prueba durante esta pasada. |
| Correo | Supabase Auth usa el relay integrado, no SMTP propio; no es apto para producción. La plantilla de reset sí usa `{{ .ConfirmationURL }}`. Configurar SMTP separado antes de ofrecer recuperación a clientes. La API key de Brevo no sustituye a su clave SMTP. |
| Estado | PR #175 continúa sin publicar. Sin tester autorizado ni envío real; flags/producción sin cambios. Ver [runbook](../../docs/auth/google-and-password-recovery.md). |

## 2026-10-01 - El acceso a planes pagados requiere respaldo de Stripe

| Campo | Valor |
| --- | --- |
| Contexto | `getUserSubscription` concedía los límites del plan asociado cuando `subscriptions.status` era `active`, `trialing`, `past_due` o `canceling`, aunque `stripe_subscription_id` estuviera vacío. Algunas rutas internas crean filas locales `active` para cuentas Free; cambiar solo el estado no debe activar un plan pagado. |
| Decisión | El permiso de una suscripción pagada requiere simultáneamente un `stripeSubscriptionId` no vacío y un estado de acceso permitido. Aplicar la misma regla a la comprobación de plan pagado que determina la elegibilidad del trial. Los trials de siete días se conceden por `academy_trials` y permanecen independientes de Stripe. Si en el futuro se necesitan becas o concesiones manuales de plan pagado, modelarlas mediante una concesión explícita y auditable, no una fila Stripe simulada. |
| Consecuencia | Una fila local sin identificador Stripe permanece en Free aunque tenga estado `active`; no puede bloquear el trial como plan pagado. No cambia el modelo de precios ni se modifica la base de datos. |
| Estado | Implementado en rama aislada `codex/billing-stripe-backed-access`; prueba focal 7/7, TypeScript y ESLint pasan. Aún no fusionado ni desplegado; falta CI de PR y aprobación independiente. |

## 2026-10-01 — Parches de Dependabot y cadena Lighthouse

| Campo | Valor |
| --- | --- |
| Decisión | Aplicar versiones corregidas de `basic-ftp` y DOMPurify, actualizar la cadena Lighthouse/Puppeteer para retirar `extract-zip` y sincronizar los lockfiles móviles. No forzar un override de un paquete transitivo sin versión segura publicada. |
| Consecuencia | Se atienden las alertas corregibles del PR #173. La auditoría móvil aún presenta el aviso upstream de `node-forge` sin versión corregida; se documenta por separado y se revisa en la actualización de Expo. |
| Estado | PR #173 rebasado sobre el merge de billing del 2026-10-02; CI del nuevo head en curso. Ver entrada de auditoría 2026-10-02. |

## 2026-10-02 — Alcance real de auditorías de dependencias

| Campo | Valor |
| --- | --- |
| Evidencia | En la rama de PR #173, `pnpm audit --prod --audit-level=high` no encuentra vulnerabilidades conocidas en dependencias de producción web. La auditoría móvil informa una vulnerabilidad alta `GHSA-86w9-cpqp-85rv` en `node-forge <=1.4.0`, transitiva de `@expo/cli` / `@expo/code-signing-certificates`; el registro indica que no existe versión corregida. |
| Decisión | Corregir las 13 alertas de Dependabot que originaron #173 y conservar explícito el aviso sin parche de `node-forge`. No declarar limpia la auditoría móvil ni forzar una bajada incompatible de Expo. |
| Consecuencia | La exposición restante procede de la cadena de herramientas móvil y requiere seguimiento de Expo / node-forge. Repetir los audits al actualizar esa cadena. |
| Estado | Verificado localmente el 2026-10-02 en la rama rebasada de #173; CI del nuevo head aún debe completar. |

## 2026-09-30 — Separar catálogo y espacio operativo

Una ficha externa no crea dueño, academia operativa, trial ni suscripción. Solo Super Admin aprueba representación; no transferir por email. Activación SaaS expresa y distinta de reclamación. Flags independientes apagados hasta evidencia por entorno. [Detalles y pendientes](../../docs/directory/README.md).

## 2026-10-02 — Denegar explícitamente el acceso cliente al ledger Drizzle

| Campo | Valor |
| --- | --- |
| Evidencia | Producción mostraba RLS habilitado en `public.__drizzle_migrations`, pero ninguna policy; `anon` y `authenticated` tenían permiso de lectura. La policy ausente genera un aviso del asesor y deja la denegación implícita/accidental. |
| Decisión | Añadir una policy restrictiva permanente para `anon` y `authenticated` con `USING (false)` y `WITH CHECK (false)`. Mantener el ledger disponible para conexiones confiables del servidor. |
| Consecuencia | Una concesión futura o policy permisiva adicional no hace visibles ni modificables las filas del historial interno. La prueba reproduce deliberadamente el `SELECT` concedido y comprueba que RLS devuelve cero filas a ambos roles. |
| Estado | PR #182 fusionada en `main` (`60649c58`) tras pasar CI y la prueba PostgreSQL aislada; el paso de despliegue quedó omitido. La migración no se aplicó a ningún entorno remoto: el ledger de producción sigue sin reconciliarse. |

## 2026-10-04 — Completar el consentimiento de altas con Google en el callback

| Campo | Valor |
| --- | --- |
| Evidencia | La interfaz de registro exigía aceptar términos, pero la ruta OAuth ordinaria llevaba la versión y prueba de aceptación dentro de `next`; el callback solo las leía desde sus propios parámetros. La ruta del onboarding de propietario registra el consentimiento desde metadatos de Auth, de modo que estos podían faltar al crear la academia. |
| Decisión | Enviar versión y prueba de consentimiento explícitamente al callback de la aplicación, que ya las valida y persiste en metadatos autenticados. Mostrar los errores de retorno conocidos al usuario, incluso cuando Supabase alcanzó a establecer sesión. |
| Consecuencia | La creación posterior conserva la evidencia de aceptación que la persona marcó; no cambia roles, crea academias ni activa cobros durante el login. La confirmación de una sesión real sigue requiriendo que el usuario elija su cuenta. |
| Estado | PR #199 integrada el 2026-10-04; #201 desplegada en producción. No se cambiaron secretos OAuth ni se completó sesión con una cuenta personal. |

## 2026-10-02 — Señalar cuándo Google OAuth está listo para usar

| Campo | Valor |
| --- | --- |
| Evidencia | En una carga fría de producción, el botón se podía pulsar antes de hidratarse y el evento no llegaba a Supabase; después de cargar, la solicitud OAuth funcionaba y llegaba a la pantalla de Google. Client ID, callback y secreto ya estaban alineados entre Google Cloud y Supabase. |
| Decisión | Desactivar temporalmente los CTA Google en el HTML inicial y mostrar “Preparando Google...” hasta que la interfaz cliente esté lista; aplicar el mismo comportamiento a login y registro. Derivar `next` de registro después de hidratar. |
| Consecuencia | Evita clics silenciosamente perdidos y conserva la configuración de seguridad existente; no cambia proveedores ni secretos. |
| Estado | PR #183 fusionada en `main` (`d37a8001`); deployment de producción en curso al redactar. Se necesita login/registro con cuenta propia para cerrar el E2E final. |

## 2026-10-02 — Mantener la prevención de duplicados fuera del flag de directorio

| Campo | Valor |
| --- | --- |
| Evidencia | La búsqueda pública y la revisión de espacios operativos dependían ambas de `DIRECTORY_CATALOG_ENABLED`; producción aún no tiene las tablas/flags de directorio. |
| Decisión | Ejecutar siempre en servidor la comprobación de identidad contra academias operativas y serializar la creación con un advisory lock, aunque el directorio público permanezca apagado. |
| Consecuencia | Un alta potencialmente duplicada se detiene y se deriva a soporte. La API solo informa que puede existir una academia; nunca revela datos del tenant. Los flujos de búsqueda pública y reclamación siguen detrás de sus flags. |
| Estado | Implementado en `fix/onboarding-operational-duplicate-guard`; 11 pruebas focales, ESLint y TypeScript pasan. Pendiente CI y despliegue. |

## 2026-10-02 — Serializar el uso de fuentes con su revocación

| Campo | Valor |
| --- | --- |
| Evidencia | La autorización se comprobaba antes de insertar un lote y la aceptación no bloqueaba la fila de fuente. Una modificación concurrente podía desactivar la fuente mientras la operación seguía basándose en su estado anterior. |
| Decisión | Revalidar y tomar `FOR SHARE` sobre la fila de fuente dentro de la transacción de importación y aceptación. Una revocación concurrente espera a la operación ya autorizada; si gana primero, la escritura falla con `SOURCE_PERMISSION_REQUIRED`. |
| Consecuencia | Lotes y fichas aceptadas no avanzan con una autorización obsoleta; la concurrencia queda cubierta por integración PostgreSQL aislada. |
| Estado | Fusionado como PR #185 en `main` (commit `ec6ee944`) tras E2E autenticado y checks obligatorios verdes. Pendiente confirmar despliegue; no se activan fuentes por esta evidencia técnica. |

## 2026-10-02 — Mitigar localmente CVE-2026-85393 hasta la versión oficial de node-forge

| Campo | Valor |
| --- | --- |
| Evidencia | GitHub mantiene dos alertas altas para `node-forge@1.4.0`, compartidas por `mobile/package-lock.json` y `mobile/pnpm-lock.yaml`. El [PR upstream #1152](https://github.com/digitalbazaar/forge/pull/1152) contiene una corrección del parser ASN.1, pero sigue abierto y npm aún ofrece `1.4.0` como última versión. El vector de ese PR se acepta sin parche y se rechaza con el cambio aplicado. |
| Decisión | No cambiar la versión ni ocultar alertas mediante un override. Aplicar temporalmente el pequeño chequeo upstream con `patch-package` durante `postinstall`, y mantener un test de regresión que falla en la dependencia sin parche. |
| Consecuencia | Las instalaciones npm y pnpm reciben la mitigación del parser. La versión permanece `1.4.0`, así que Dependabot y los audits seguirán mostrando las alertas; la auditoría móvil no queda limpia. Se retira el parche al adoptar la versión oficial compatible con Expo. |
| Estado | PR #187 abierto tras rebase sobre `ec6ee944`; suite móvil local 331/331, TypeScript y ESLint pasan. El E2E anterior se canceló antes de aserciones y falta el nuevo CI. Sin build de tienda, publicación móvil ni despliegue. Ver [nota técnica](../../docs/security/node-forge-cve-2026-85393.md). |

## 2026-10-04 — Mitigar temporalmente la recursión de braces usada por Expo/Metro

| Campo | Valor |
| --- | --- |
| Evidencia | GitHub mantiene #304/#305 abiertas para `braces@3.0.3`, sin versión corregida. El advisory reproduce agotamiento de pila con patrones anidados y el [PR upstream #72](https://github.com/micromatch/braces/pull/72) continúa abierto. En la copia limpia, parse aceptó 101 niveles antes del parche. |
| Decisión | Aplicar un límite máximo de 100 en parseo y recorridos del AST con `patch-package`, manteniendo la dependencia en su versión real y un test que cubra el límite exacto. |
| Consecuencia | Las instalaciones npm y pnpm del árbol móvil obtienen el guard; la misma instalación aplica la mitigación existente de `node-forge`. Dependabot seguirá mostrando #304/#305 y el audit no se declara limpio hasta adoptar una versión oficial corregida. |
| Estado | PR #202 se fusionó por squash el 2026-10-04 como `5566e38e`; build, unitarias, E2E autenticado, roles, móvil, RLS, migraciones, SBOM y preview pasaron. CI post-merge `37222242745` está en curso. Las alertas siguen abiertas y no se ha validado build nativo/EAS. La exportación web tropezó por separado con `expo-secure-store` durante SSR; revisar su soporte web en otro cambio. |

## 2026-10-05 — Autoservicio y precios anuales visibles en la página pública

| Campo | Valor |
| --- | --- |
| Evidencia | La página pública de precios seguía enviando Growth a una demo. Los Price IDs Live mensuales y anuales de Starter y Growth se comprobaron en modo de solo lectura: están activos y coinciden con importes, moneda, periodicidad y producto de la base de datos. |
| Decisión | Ofrecer alta autoservicio para Free, Starter y Growth; mantener Network con acompañamiento. Mostrar precios anuales y ahorro estimado con claridad. La selección efectiva del ciclo continúa en Facturación. |
| Consecuencia | La página orienta los planes estándar a crear una academia sin bloquear la captación con una demo. |
| Estado | PR #207 se integró por squash en `93b152d1` después de pasar build, lint/typecheck, unitarias, RLS, migraciones, seguridad móvil y E2E autenticado con verificación de escrituras idempotentes. El bypass administrativo se usó con autorización del usuario porque GitHub exigía una aprobación de otro colaborador. Vercel `dpl_ET8Auj2t4xY3h8n6oF58mXE1jL4o` está `Ready`; `/pricing` responde 200 y muestra CTA de alta y selector anual. No se creó Checkout ni se hizo un cargo. Checkout Test y su webhook siguen pendientes. |

## 2026-10-06 — Política de evidencia para Insights P0

| Campo | Valor |
| --- | --- |
| Evidencia | Las nueve reglas activas recorren fuentes canónicas y persistencia idempotente sobre PostgreSQL efímero con fixture sintético. La conversión requiere meta interna explícita; retention risk sigue `draft`; el sandbox remoto inspeccionado contiene filas legacy. |
| Decisión | Mantener todos los evaluadores por sede y por watermark, sin PII en evidencia financiera; implementar worker local protegido pero no registrar scheduler ni apuntar a base remota hasta cerrar autorización de entorno, pruebas por regla y worker, carga, backup/restore y revisión RGPD. |
| Consecuencia | Reglas y dispatcher son integrables localmente, pero pipeline automatizado, preparación de piloto y SLA de frescura permanecen `NO VERIFICADO`; CTA de simulación no se presenta como acción terminada. |
| Estado | Aplicada en código/docs locales; ninguna migración, scheduler ni escritura remota. Ver [fuentes de evaluación](../../docs/architecture/insight-evaluation-sources.md), [worker outbox](../../docs/architecture/outbox-worker.md) y [auditoría PRD](../../docs/audits/2026-10-06-prd-completion-audit.md). |

## 2026-10-13 — Alta mínima de gimnasta ligada al grupo

| Campo | Valor |
| --- | --- |
| Evidencia | La pantalla de grupos solo podía asociar atletas existentes, bloqueando el primer flujo operativo de una academia nueva. El dominio distingue `people`, `athletes`, enrollment y pertenencia M:N temporal `group_memberships`. |
| Decisión | Permitir crear desde el grupo una ficha mínima (nombre y apellidos) y su primera pertenencia como una sola operación idempotente y transaccional. No crear automáticamente familia, usuario, enrollment, consentimiento ni cargo. |
| Consecuencia | Reduce pasos sin mezclar conceptos del dominio; comprueba tenant/sede/cupo en servidor, conserva historial M:N y no duplica gimnastas. Eventos/auditoría excluyen PII. |
| Estado | Implementado localmente y validado con tests focales y PostgreSQL efímero. E2E autenticado, QA manual accesible y base remota aislada pendientes; no hay migración ni despliegue productivo asociado. |

## 2026-10-14 — Reintento inmutable del alta de grupo Owner

| Campo | Valor |
| --- | --- |
| Evidencia | La pantalla conservaba una clave en `sessionStorage` tras un resultado ambiguo, pero reconstruía el cuerpo desde valores actuales del formulario al reabrirla. Eso permitía reutilizar la clave con otra solicitud; no demuestra la causa del fallo global de Vitest. |
| Decisión | Guardar en `sessionStorage` un snapshot versionado y por organización con clave y cuerpo serializado; reintentar exclusivamente ese snapshot. Mantener los campos congelados mientras el resultado sea incierto y liberar el snapshot ante un 4xx definitivo, de modo que una edición posterior obtenga una clave nueva. |
| Consecuencia | Recarga/reintento conserva el mismo cuerpo y clave; al cambiar de organización se oculta el snapshot anterior y se bloquea el alta hasta cargar el scope nuevo. Las sesiones antiguas que solo guardaron la clave quedan bloqueadas y conservadas; la UI permite actualizar la lista o contactar soporte sin prometer resolución. |
| Estado | Implementación local en `codex/owner-groups-idempotency-20261014`, basada en `b64a6533`; 7/7 tests focales, TypeScript y ESLint focal pasan. No integrada, no E2E, no PostgreSQL y sin cambios remotos. La suite completa sigue fallida y sin causa raíz demostrada. |
## 2026-10-14 — Snapshot y lotes para proyecciones de retención

| Campo | Valor |
| --- | --- |
| Evidencia | Las fases locales detectaron lecturas completas sin límite y una lista `runIds` expandida en parámetros; en Drizzle sobre `node-postgres`, un array interpolado directamente se expande, mientras `sql.param(array)` conserva un parámetro. |
| Decisión | Reutilizar snapshot keyset tenant-scoped `READ ONLY REPEATABLE READ`; insertar y consultar scopes en lotes con límites derivados del bloque; descubrir IDs y bloquearlos en orden global ascendente; resumir `completedRuns` por bloques tenant-scoped. Mantener el CTE de cohorts y transportar IDs con un único `uuid[]` y `ANY`. |
| Consecuencia | No se truncan scopes ni filas; se conserva una transacción de escritura y `statement_timeout = '120s'`. Tests unitarios compilan SQL y verifican parámetros/driver local, pero no acreditan snapshot, locks, replay ni agregados en PostgreSQL. |
| Estado | Fase 1 `8a67e8dc94918f944230adffb0f57d15ffaecb15`; fase 2 `34e0afdb3bf8f7614fc818a62340737a7fd4bd09`; integradas en Main `820eedb06ce627c49322054ff5ad347faffb9aed` tras QA38 según reporte del responsable. Runtime PostgreSQL y E2E pendientes; **NO-GO**. Ver [evidencia focal](../../docs/qa/retention-projections-runtime-gate-2026-10-14.md). |

## 2026-10-15 — Experimento acotado de recursos del E2E sintético

CI5344 cerró FAIL: Chromium/WebKit funcionales PASS, Firefox240s antes de Playwright.
La diferencia de duraciones no identifica causa por navegador/CPU/IO. Se acepta
solo experimento revisado Frontend9949694c/QA158: excluir al arrancar Studio y
postgres-meta, además del pooler ya excluido. Fuente CLI2.84.2 y Kong separan esas
superficies de gestión; /pg/* y /mcp quedan sin backend, no se eliminan rutas.
Mantener todos los servicios usados por Owner, health checks, entorno real del
stack sintético, migraciones, pins, Sentry/tracing,240s y cleanup. Main393/393mock
PASS, sin runtime nuevo todavía. Un candidato distinto solo tras checks completos,
reviewfinal y protecciones; ningún rerun idéntico ni promesa de ahorro/readiness.
No producción/merge/despliegue autorizado por este experimento. Metadata17.6 en
ambos destinos no autoriza upgrade ni afirma CVEs concretos sin contraste/backups.

## 2026-10-15 — Origen Hub primario acotado a Logflare

Backend3ba7fbab, Frontend105/QA171 GO estático; integrado Main por hunks sobre
plan11 actual. Solo referencia exacta public.ecr.aws/supabase/logflare:1.34.14,
pin/digest existentes, verify→retagID→postverify600s compartidos; sin retry ni ECR
alternativo. Otros12pins conservan fallback solo rate-limit exclusivo. No es
Docker Official Image ni fallback ante timeout. Main453/453mock11filesPASS/tsc0/
ESLint0/formato0/audit73; sin Docker/build/pulls/E2E locales. Protecciones
GitHub/Vercel reconfirmadas11:57UTC. Preparar una corrida automática de candidato
distinto, sin merge/deploy/DDL. Disponibilidad Hub y runtime NO VERIFICADOS;
gates destino/recovery/rolapp/seguridad/review siguen NO-GO. Detalle:
[evidencia local](../../docs/qa/logflare-hub-primary-2026-10-15.md).

## 2026-10-25 — No promover una remediación con auditoría roja

| Campo | Valor |
| --- | --- |
| Evidencia | CI de PR #236 en `main` pasó build remoto y varios controles, pero `Dependency Security & SBOM` detectó vulnerabilidades de producción. La comprobación de Zod 4 aún no se ha ejecutado para el nuevo lockfile. |
| Decisión | Mantener la rama sin merge ni promoción hasta que la auditoría de dependencias y los checks obligatorios del SHA actualizado pasen, con revisión independiente donde GitHub la exija. No omitir ni relajar gates. |
| Consecuencia | Una corrección de seguridad no se presenta como publicada hasta validar el árbol resultante; los cambios permanecen aislados de producción. |
| Estado | Aplicable a PR #236; remediación ampliada en preparación. No se ha desplegado. |


## 2026-10-25 — Alta organizativa sin grupo ficticio

Se prepara una bandeja de gimnastas sin asignación operativa, exclusiva para Owner/Admin con acceso a todas las sedes. Alta transaccional de persona, gimnasta y familia explícita, con límite SaaS y recibo idempotente. No se inventa tutor/pagador ni se usa familia/outbox como ancla de sede. La primera asignación requiere grupo y sede reales activos, plaza y fecha civil actual de esa sede; conserva sin cambios las reglas de acceso por sede existentes. Fechas familiares se muestran como efectivas, no se presentan relaciones futuras como vigentes. Implementación pendiente de CI y recorrido sandbox, no publicada.


## 2026-10-26 — Alcance de apertura pública esencial

**Título:** primera versión para academias de gimnasia en España, español y EUR.

**Hallazgos:** la portada, FAQs, ayuda y catálogo prometían capacidades avanzadas no acreditadas. El resumen Owner consultaba Health Score, retención y capacidad antes de mostrar actividad persistida. El manifiesto conservaba doce tareas programadas heredadas.

**Fuente:** plan humano de apertura pública del 26 de octubre; código de esta rama a partir de aac0c5e33. Aprobación humana posterior: los importes de Starter/Growth son base sin IVA. La identidad fiscal del vendedor y el tratamiento aplicable siguen pendientes; no se deducen del hecho de cobrar una suscripción.

**Decisión e importancia:** publicar solo acceso, academia, gimnastas/familias, grupos/clases/inscripciones, asistencia, cuotas/pagos manuales y resumen. Health Score/Insights quedan sin navegación y sus páginas directas devuelven404. El resumen no consulta métricas avanzadas. Los embudos históricos /modules/* redirigen a /features y salen del sitemap. No se incluyen tareas programadas en el candidato. Se mantienen intactos contratos API, precios base, límites y esquema; no se activa un worker global.

**Siguiente paso:** CI remota completa del nuevo commit, revisión externa vigente y comprobación en delivery con academias separadas; después controles productivos y comerciales. No equivale a un lanzamiento ni a validar producción. Se conserva el ensayo natural sin consultas ni escrituras en esta ronda.
# 2026-11-24 — Los fotogramas de animación se calculan una vez en Python

El formato que consume la app conserva, por elemento, los fotogramas de 30 fps
calculados por el motor Python (segmentos, pelvis y metadatos de contacto y
pirueta), cuantizados junto a los índices del pictograma. TypeScript solo porta
el dibujo SVG de siluetas Bezier, escenas y anillo de pirueta. Esto evita
mantener dos implementaciones de física y preserva el resultado del motor. Los
datos exportados requieren una clave en `accepted.json`; el archivo queda vacío
hasta la revisión. La bandera de app permanece apagada por defecto.

## 2026-11-25 — Validación geométrica de animaciones

El validador debe comprobar el cuerpo completo contra las superficies modeladas: apoyo fijado al aparato, despeje de viga/barra, agarres de las dos manos en anillas y límites del lienzo. Fijar una mano o un pie no restringe el resto del cuerpo. Las fases colgadas se declaran explícitamente con `underBar: true`; no se infieren automáticamente. La convención angular sigue siendo absoluta en pantalla (`0` arriba, `180` abajo). Los specs de otros worktrees no se corrigen desde este cambio; el informe de auditoría queda como cola de reparación por lote.

## 2026-11-25 — Vista de animación ligada al hecho técnico

El hecho que define una fase determina su cámara. En anillas, posiciones cuyo hecho clave son brazos laterales se muestran de frente; los balanceos longitudinales se muestran de lado. El spec declara `view` en cada fase de contacto y puede usar `cameraTransitionS` (y `cameraFrom` al inicio) para una transición gradual entre el agarre central lateral y las anillas `ring_near`/`ring_far` de frente. La anilla y cinta cercanas se dibujan sobre el cuerpo y la validación comprueba que la muñeca no quede bajo el tronco ni fuera del agarre visible. En paralelas, una fase marcada `verticalSupport: true` dentro de un spec `definingPosition: handstand|vertical` falla si el tronco supera 45° desde la vertical. La escena de salto añade 40 px de margen inicial sin cambiar la separación entre aparatos.

## 2026-11-27 — Animaciones: el navegador solo pinta articulaciones ya calculadas

El formato 2 del exportador envía, por fotograma, las articulaciones que calcula `figure.Pose.joints` (con vista frontal, brazos abiertos y giro de cámara ya aplicados) y el dibujo del aparato tal como lo hace `scenes.py`. El dibujo TypeScript deja de repetir la geometría del motor, que se había quedado atrás. `accepted.json` recoge los 604 elementos revisados. La bandera sigue apagada.

# 2026-11-24 — Importación de plantillas RFEG de niveles 2026

Se incorpora en fase D una primera edición RFEG de solo hechos: GAF Base 1–10 y GAM Base 1–5. Cada elemento o condición se importa como un elemento propio de la copia editable, con atribución al documento y página. Solo se enlazan coincidencias inequívocas con la biblioteca; la seta usa la clave caballo con arcos y una nota de iniciación. Como GAM Base 2 necesita 60 entradas, los topes por nivel y por envío de evaluación pasan a 64; el máximo conjunto de 400 marcas y el tope de 300 elementos por plantilla no cambian. En GAF Base 9–10 la normativa da mínimos de requisitos FIG sin enumerar los elementos elegibles, límite que se muestra en la documentación. `ZALTYKO_FEDERATION_LEVEL_TEMPLATES_ENABLED` queda apagada por defecto; SQL solo en candidata, sin aplicar. No se añade URL porque no aparece en los PDF locales. La edición 2027 espera al PDF; FMG sigue excluida por licencia. Evidencia: `docs/producto/niveles-y-progresion.md` y `src/modules/skill-levels/data/federation/rfeg-2026/`.
