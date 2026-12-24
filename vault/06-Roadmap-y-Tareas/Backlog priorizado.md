---
status: active
owner: producto
last_reviewed: 2026-11-19
source:
  - ../PRODUCT-ANALYSIS.md
  - ../BUSINESS-ANALYSIS.md
  - ../INCONSISTENCY-AUDIT.md
  - ../docs/migrations-backlog.md
  - ../docs/audits/2026-10-03-launch-and-auth-followup.md
  - ../04-Marketing/Estrategia competitiva gimnasia.md
  - ../04-Marketing/Matriz competitiva gimnasia.md
  - ../04-Marketing/Competidores.md
  - ../docs/marketing/zaltyko-competitors.md
  - ../07-Auditorias-y-Riesgos/Auditoria MVP gimnasia - 2026-06-23.md
  - ../07-Auditorias-y-Riesgos/Registro de riesgos.md (bloqueantes con Elvis)
---

## Competencia — backlog derivado de la investigación del 2026-11-10

- Hecho en local (03-12-2026) · RFEG 2027 GAF Base 1–10 y GAM Base 1–5 con URL oficial y páginas; rama `feat/rfeg-2027`. Pendiente: revisión, PR y decidir el perfil `rfeg-2027` de `catalog.ts`.
- Retirado (03-12-2026) · Fichas RFEG 2026: se borraron sin activarse porque sus datos GAM Base 3–4 no coincidían con el PDF. Antes de promover la candidata o encender la bandera para 2027, siguen pendientes la revisión y autorización de Elvis.

Fuente: `docs/research/competencia/plan-validacion-30-dias.md`. No construir nada solo porque lo tenga un competidor.
- P1 · Activar invitaciones de entrenadoras. Depende del correo transaccional aislado.
- P1 · Entrenadora titular por clase y sustitución por sesión, sobre `session_staff`. Hecho en código (O1, 2026-11-11) tras el candidato `20261111180000_coach_assignment_candidate.sql`, **dormido hasta que Elvis lo autorice**. Pendiente: vincular ficha de equipo y acceso (`staff_profiles.member_id`) al aceptar la invitación (O3); sin ese vínculo nadie es asignable.
- P1 · Importación desde Excel con vista previa y migración asistida.
- P2 · Avisos de choque de entrenadora o pista al guardar horarios. Validar antes con 5 clubes.
- P2 · Aplicar con autorización el candidato de admisiones y cerrar solicitud → inscripción.
- Deuda · `drizzle-kit export` falla por una restricción CHECK duplicada en `zaltyko.family_collection_preferences`.
- Pendiente de autorización · Aplicar `20261110180000_competitive_intelligence_candidate.sql` para usar el panel fuera de local.


## Biblioteca de elementos (ADR-0029), pendientes tras la fase C (2026-11-19)

Producto: `docs/producto/biblioteca-de-elementos.md`. Orden y hashes: `docs/deployment/candidates/README.md`, «Biblioteca de elementos (fase C): orden de aplicación y permisos». Nada aplicado en ningún entorno.
- P1 · Revisión de Elvis de la tanda 1 (GAF salto, grupos 1 a 3, 51 elementos en borrador) con la muestra del 10 %; después, volver a generar la semilla y actualizar su hash.
- P1 · Tanda 2: salto, grupos 4 y 5.
- P1 · Siguientes tandas de GAF: asimétricas, barra y suelo; después, GAM (`fig-mag-2025-2028`).
- Pendiente de autorización · Prueba en staging (buscar, añadir desde la biblioteca, evaluar, ver en el guion, retirar un elemento), con permiso de Elvis para cada candidata, la semilla y la bandera.
- Hecho en local · Fase D RFEG: edición 2027 (GAF Base 1–10, GAM Base 1–5), solo hechos, con página y bandera apagada; 2026 retirada.
- P2 · RFEG 2027 Vía Olímpica (GAF VO1–VO10, GAM Benjamín–Juvenil), solo hechos.
- Deuda · Con la migración de la biblioteca en todos los entornos, quitar el conjunto antiguo de columnas de las detecciones de niveles, guiones y derechos de datos (PR propia).
- Pendiente de autorización · Retirada de las tablas antiguas (`20261119122000_retire_legacy_skill_catalog_candidate.sql`), después de la fase C y primero en staging.
- P1 · Corregir los specs de animación que fallan el nuevo validador geométrico. La auditoría del 25-11 validó 563 archivos del worktree `animaciones`: 266 tienen problemas de superficie de contacto, despeje de viga/barra, colisión con aparato o límites del lienzo. Revisar anillas y barras para marcar `underBar` solo en fases colgadas correctas. No editar las copias de `anim-cx-*` hasta coordinar sus lotes. Evidencia: `scripts/element-library/animation/work/geometry-audit.md`.

## A6 — Niveles y progresión por aparato, pendientes (2026-11-14)

- Aplicar el candidato `20261114121000_skill_levels_candidate.sql` en staging y activar `ZALTYKO_SKILL_LEVELS_ENABLED` (necesita autorización de Elvis); después, producción.
- Marca de la academia en el diploma (logotipo y color por academia) y anulación de un paso de nivel: decisiones abiertas.
- Plantillas basadas en el programa de una federación (RFEG, FMG): exige citar la fuente pública y revisar la licencia. Encauzado por ADR-0029: RFEG de solo hechos en la fase D; FMG bloqueada hasta el abogado o una licencia.
- Aviso a la familia al pasar de nivel (depende de la sesión de avisos).

## P2 #17 — Objetivos y observaciones, pendientes tras la primera parte (2026-11-11)

- Pendiente de autorización · Aplicar `20261111120000_athlete_progress_candidate.sql`; al promoverlo, mover el espejo Drizzle a `src/db/schema/` y superar `validate:rls`.
- P2 · Incluir objetivos y observaciones en la exportación canónica de la academia.
- P2 · Decidir si el portal de familias muestra las observaciones compartibles (hoy `FAMILY_PORTAL_SHOWS_OBSERVATIONS = false`).
- P2 · Segunda parte de P2 #17: planificación sobre sesiones; después, biblioteca GAF/GAM.
- Hecho (2026-11-11) · Frontera ESLint de athlete-progress: módulos internos en `src/modules/athlete-progress/application/athlete-progress/`, registrada en `eslint.internal-boundaries.json` y en `tests/internal-module-boundaries.test.ts`.
- Hecho (2026-11-11) · `tests/zaltyko-sessions-never-deleted.test.ts`: ningún flujo borra `zaltyko.sessions` (Drizzle ni SQL crudo).


## O3 — Invitaciones al equipo, pendientes (2026-11-11)

- Pendiente de autorización · Aplicar `20261105120000_canonical_team_access_candidate.sql` y activar `ZALTYKO_TEAM_ACCESS_ENABLED`.
- P2 · Índice único `staff_profiles(organization_id, member_id)` en una migración propia, tras comprobar que no hay duplicados.
- P2 · Baja de miembros aceptados: hecha en Club (24-12-2026, `docs/producto/quitar-acceso.md`), pendiente de fusionar. Falta cambiar el rol o las sedes de alguien.
- P2 · Envío por correo cuando el correo aislado G4 esté activo (`teamInvitationDelivery()`).

## P0 vigente — apertura esencial España, 2026-10-26

- Aislamiento alojado e09: dos academias independientes, lecturas propias200/ajenas403-404 y mezcla de sedes ajenas403 comprobadas en uso, grupos, clases y opciones de cuotas según matriz. Pendientes escrituras cruzadas, candidatos de inscripción completos y roles restringidos entre sedes de una misma academia. Fuente docs/qa/delivery-academy-isolation-2026-10-26.md.
- Validar por commit el resumen esencial y superficies comerciales reducidas en CI remota y delivery. Sin builds/tests pesados en Mac.
- Cerrar matriz finita de aislamiento, dos sedes, concurrencia, reintentos, ausencia de efectos parciales, Free30/3/10 y navegación375/768/1280.
- Completar configuración productiva y Stripe Live con evidencia nueva, sin asumir que test o una lectura antigua lo acreditan.
- Confirmar titular vendedor/NIF/domicilio, tratamiento fiscal y soporte. Usuario confirma importes base sin IVA; no aportó todavía identidad del vendedor ni confirmación de soporte. No cobrar hasta resolverlo.
- Revisar superficies públicas históricas y módulos fuera de alcance antes de exponer un dominio productivo. El cambio actual retira navegación y embudos /modules/*; no certifica todo el contenido SEO heredado ni todos los handlers legacy.
- Preservar ensayo natural: primer rechazo no equivale a agotamiento terminal. No forzar ni consultar sus recursos desde esta entrega.
- Nuevas migraciones productivas requieren diff y autorización aparte; ninguna incluida en esta entrega.


## P0 — Cerrar el recorrido MVP publicado — 2026-10-14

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

14:47UTC Frontend145 NO-GO para optimizar código/config sin atribución concreta.
Falta diagnóstico por compilador/módulo/tracing; solicitada al humano UNA
corrida adicional, AÚN NO autorizada ni instrumentada. Diseño/revisión privacidad/
volumen/coste antes de ejecutar si aprueba;240s/checks/Sentry/Node22/cleanup
intactos. No reiterar pregunta en heartbeat, push/CI/ediciones no autorizados.


14:37UTC cierre bf0aad14: CI38749323693/gateFAIL, Static/Directory/otroschecksPASS;
Chromium/WebKit build240s antesPlaywright, Firefox1PASS26.9s(total36.2s),
build238910ms. Trescleanup reportados, no inventarioDockerindependiente.
HOST CPUmax100%/MemAvailablemín49.6–51.7% no prueba causa ni consumoNext.
Frontend SOLOcomparaciónestática nuevaevidencia; no fixciego/nuevoCI/push/rerun.
Autorizaciónúnicaconsumida. Seguridad/destino/rolapp/recuperación/review/publicación
NO-GO; no repetirBackups. Fuente ci-bf0aad14-candidate-2026-10-15.md.

14:14UTC vigente: candidato bf0aad14 ya remoto por push normal, sin merge/deploy.
Única corrida adicional autorizada CI38749323693 en progreso de jobs; Static38749323931/
Directory38749323676 pendientes de cierre. Main528mocks13files PASS y privacidad/
wiring sampler revisados QA203; mantener240s/checks/protecciones14:11. Sin nuevo
funcional/cleanup/gate todavía. QA monitoriza exactSHA. Pendientes separados
seguridad residual, esquema/historial/rol app/recuperación, reviewGitHub y release;
no CI por notas ni repetir Backups. Informes inferiores históricos.

Autorización humana posterior: preparar UNA corrida adicional del CI existente
con diagnóstico CPU/memoria saneado y revisado; ya no esperar permiso para ese
paso ni repetir pregunta. Backend implementa local aislado, Frontend/QA revisan;
conservar240s/checks/Sentry/tracing/matriz y protecciones. Pendientes entrega,
tests/Main/review y reconfirmar protecciones antes de push. No merge/deploy ni
datos reales. CI verde, seguridad residual y esquema/recuperación/rol app siguen
gates separados; el objetivo sigue NO-GO hasta evidencia completa.

12:40UTC origenHub11 integrado SOLOLOCAL trasFrontend110/QA184GO;Main509mocks
PASS12files tras3contratosKongactualizados,lintformatoaudit73/tscPASS,Frontend111/
QA186GOvariante. No CI/push automático ni buildresuelto: Frontend109NO-GOajustebuild.
PreservadasregresionesLogflare yhistorial; seguridad/destino/recovery/review siguen.

Decisión pendiente: una corridaCI adicional con métricasCPU/memoria saneadas del
build, matriz240s/checks intactos, sin nuevosjobs/runners/deploy/datos. Metadata
artifacts0dfb soloSBOM; no perfilguardado. No implementar/push sinrespuesta ni
repetir petición en cadaheartbeat. OrigenHub validadoLOCAL no resuelvebuild.

12:20UTC CI0dfb cerradoFAIL: ChromiumPASS; Firefoxprecargaimgproxytimeout;
WebKitbuild240s antesPlaywright/cleanupreportado, gateFAIL. Backend implementación
SOLOLOCAL políticaHubprimaria11 trasGOdiseñoFrontend108/Backend113, pendiente
review; Frontend revisiónreadonly build. Sin nuevoCI/push ni solución build
presumida. Pins13/identidad/600s/240s/checks/protecciones íntegros; NO-GOrelease.

12:16UTC CI0dfbabierto:ChromiumPASS25.3s/cleanupreportado,FirefoxFAILprecargaECR
imgproxytimeoutantesstack,WebKit/gatependientes;otrosjobsejecutadosPASS. No repetir
candidato ni encadenarexcepciones/CIporimagen. Backend/FrontendSOLOdiseñoreadonly
origenHubfijopinsverificados,NOimplementaciónautorizada/hasta cierre-review.
No fallbacktimeout ni plazosrelajados;destino/recovery/rolapp/seguridad/review siguen.

12:00UTC: pushnormalPR2260dfb8762confirmado,draft/blocked; únicoCI38731333899queued,
Static38731333844/Directory38731333850encurso. QAmonitorizasoloSHA, no empujarnotas
duranteCI/duplicarruns ni atribuirPASS210. GitHubdeploymentrecordsSHA0(noinventario
Verceluniversal). Esquema/recovery/rolapp/alertasresiduales/reviewreleasependientes.

11:58UTC: Backend3ba7fbab integradoLOCAL tras Frontend105/QA171GO; Hubprimario
exactdigestSOLOLogflare,verify→retagID→postverify600s/sinretryECR,otros12sin cambios.
Main453mock11filesPASS/tsc0/ESLint0/formato0/audit73; proteccionesreconfirmadas.
Preparar únicoSHA distinto, no repetir210. CI nuevo/destino/recuperación/rolapp/
seguridadresidual/reviewPR/release pendientes; disponibilidadHub NOdemostrada.

Actualización15oct11:34–11:40UTC: CI210cerradoFAIL soloWebKitprecargalogflaretimeout,
Chromium/FirefoxPASScleanup. Plan11localintegrado/Main335mockPASS/tsc0/QA166GO;
no arregla directamente origenfallido. CacheNO-GO porintegridad/tamaño/tiempo/coste
sinprueba. Backend prepara LOCALHubprimario exactdigestSOLOlogflare tras diseño
Frontend103/QA167GO; pendiente difftests/review/Mainchecks/proteccionesantescandidato.
Sin fallbacktimeout/retries/plazosrelajados ni nuevoCI/push. GatesDB/recovery/rolapp/
seguridad/review/publicación siguen independientes; Backupsya solicitados no repetir.

Actualización15oct09:57UTC: CI2b38713511027cerróFAILURE; Chromium/UnitPASS, Firefoxbuild240s/WebKitidentidadkong/SecuritycontratoFAIL. FixSecuritysoloLOCAL57a09b27. Pendiente observabilidadrevisada QAidentidad/Backendmilestonesbuild(noarregloscausalesdemostrados), siguienteSHAúnicotrasrevisión/protecciones, no rerun. Esquema/backup/rolapp/reviewPR siguen pendientes; captaciónlistaesperaseparada no equivale a SaaSpublicable.

09:41UTC: fix de contrato integradoLOCAL(d0c32c99,Backend92GO), audit:envPASS73 y18/18focalesMain, ESLint/Prettier/diffcheckPASS. Pendiente incorporarlo a siguiente candidato tras cierre/revisión de CI actual y protecciones verificadas; no repetir run idéntico ni empujar notas mientras corre.

Actualización15oct09:38UTC: candidato remoto2b581cd9/CI38713511027 abierto. Build/lint/móvil/RLS/migraciones y Static/Directory PASS; Security FAIL por marcador sintético no documentado, confirmado log/reproducción local. Frontend prepara fix mínimo `.env.example` defaultfalse+regresión, sin modificar auditor; no empujar mientras corre matriz. CI completo, seguridad residual, esquema/recuperación y aprobación independiente siguen pendientes. No merge ni deploy.

Actualización15oct09:27UTC sustituye estados CI históricos de este bloque: e7dff88b/38707901100FAILURE, Chromium/WebKitPASS y Firefoxbuild240santesPlaywright. PreparadoLOCAL siguiente candidato rootbraces/worker sintético, revisiones estáticas y89tests focalesPASS; pendiente CI exacto nuevo, no repetirSHAidéntico. Esquema/backuprecuperable/rolapp/reviewGitHub siguenpendientes. Rootbracesyparchesmóvilesmitiganprofundidad/ciclos/ASN.1,no cierranadvisoriesupstream. OtrosjobsNode20EOL sondeudadealineación separada a22; nocambiarproducciónautomáticamente. Evidencia ci-e7dff88b-candidate-2026-10-15.md y dependency-alerts-e7dff88b-2026-10-15.md.

- [ ] Tras implementar el instalador pinneado del CLI, ejecutar el gate en una
  corrida CI autorizada y comprobar el check requerido antes de configurar
  branch protection. El hash del tar oficial y del binario Linux x64 se verificó
  localmente; el instalador se cubre con archives sintéticos, aún sin ejecución
  CI. Evidencia:
  `docs/qa/local-synthetic-ci-gate-2026-10-15.md`.

- [ ] Completar QA de navegadores y revisar el runner local sintético de backup
  y autorizar cualquier escritura remota. Main ya registra tres navegadores
  PASS y dos restores locales PASS; el restore cubre 11 migraciones en
  PostgreSQL 14, no la delta ni PostgreSQL 17. El Sandbox actual tiene las 16
  migraciones compartidas con hashes verificados; consentimiento canónico y
  cobertura mensual siguen pendientes. Existe `pnpm e2e:schema-delta:preflight`
  en modo solo lectura para validar ledger y catálogos; no crea ledger ni aplica
  SQL y los tests no conectan al Sandbox. El runner de escritura continúa
  pendiente de revisión independiente. ADR-0027 ya fija aceptación explícita en Setup
  para identidades previas (también legacy revoked/obsoletas), sin backfill ni
  regrant automático; preservar intacto `public.owner_consent`. Antes de DDL:
  aprobar un runner delta con ledger privado separado, obtener backup lógico
  cifrado con restore verificable (los backups del plan Free no se pueden
  descargar) y validar en PostgreSQL 17. No aplicar nada mientras esos gates
  sigan abiertos. Fuentes:
  `docs/qa/synthetic-restore-runner-2026-10-14.md` y
  `docs/qa/sandbox-schema-preflight-2026-10-14.md`.

- [ ] Alinear la cuota mensual con la regla confirmada por gimnasta y tarifa.
  La base auditada factura por enrollment; el diseño propone cobertura explícita
  de plantillas, una línea por gimnasta y bloqueo ante tarifas incompatibles.
  Revisar la propuesta antes de modificar servicio, contrato o esquema; después
  reconciliar el detalle compartido de ADR-0026. Fuente:
  `docs/qa/monthly-athlete-billing-gap-2026-10-14.md`.

- [ ] Cerrar gate contractual del bootstrap canónico: persistencia server y
  audit atómicos, política vigente, no regrant tras revocación y recuperación
  explícita. Auditoría 105a1de5: metadata no prueba persistencia; recorder solo
  en alta legacy. No confundir con consentimiento browser de analítica.
  Fuente: `docs/qa/owner-bootstrap-consent-gap-2026-10-14.md`.

- Cuota mensual implementada y publicada en #226, SHA 31a0dd02. La decisión de
  importe/periodo ya está aceptada en ADR-0026; el hueco histórico descrito más
  abajo queda sustituido por verificación del flujo real.
- Backend verifica aislamiento de factura por sede y replay después de pago.
- Frontend verifica contexto, navegación móvil y pasos Owner sin expansión.
- QA aísla el fallo de login y completa E2E sintético de #227. CI
  38477410346 está en ejecución; el job local efímero es experimental.
- Release: revisión #225 pendiente; confirmar Preview del SHA y posteriormente
  producción por bloques verificados. Sin declarar preparación por build solo.

## P1 — Reconciliar reglas P0 con varias versiones activas — 2026-10-14

- El evaluador local falla la evaluación completa antes de leer métricas o
  persistir corridas si detecta más de una versión activa para cualquiera de
  las nueve claves implementadas. No selecciona la versión máxima y no emite
  insights parciales.
- Verificar el inventario de reglas en el entorno aislado autorizado y acordar
  explícitamente qué versión debe quedar activa por clave antes de resolver los
  duplicados. No inferir retiro por número de versión ni aplicar cambios
  remotos desde este fix. No confirmado aquí: cuáles filas activas duplicadas
  existen actualmente en cada entorno.
- Fuente: `docs/architecture/insight-evaluation-sources.md` y decisión
  `Fail-closed ante versiones activas ambiguas de Insights P0`.

## P0 — Completar el E2E autenticado de Owner greenfield — 2026-10-13

- Evidencia: CI ya aplicó las 16 migraciones allowlist al esquema `zaltyko` del
  Sandbox E2E. Una lectura posterior confirmó 16 filas en el ledger privado y
  80/80 tablas con RLS habilitada y forzada. El E2E anterior falló porque el
  actor Owner se redirige al workspace nuevo `/owner`, mientras la suite
  heredada esperaba la navegación de `/app`.
- Trabajo local: navegación responsiva compartida para todas las rutas Owner,
  preservación de contexto de academia/sede, skip link enfocable, suite E2E
  greenfield como gate principal y suite `/app` renombrada como legacy opt-in.
- Validación local: test de navegación 4/4, TypeScript y ESLint focal PASS;
  Playwright recoge 33 pruebas configuradas en tres navegadores (solo
  enumeradas, no ejecutadas). La nueva suite autenticada aún debe pasar en CI.
- Siguiente acción: esperar el CI del PR #226 y revisar el E2E Owner, scopes de
  sede/rol, advisor/RLS y deployment Preview. Si aparece drift,
  una fila de ledger desconocida o una tabla sin RLS, detener y revisar. No
  aplicar más migraciones desde este paso; no tocar Producción ni Stripe Live.

## P0 — Emitir cuota para registrar un pago manual — 2026-10-13

- **Hueco confirmado:** `/owner/payments` solo muestra cargos abiertos y la API
  manual requiere un `chargeId`; no hay acción Owner greenfield que cree la
  cuota/factura/cargo en una academia vacía. `issueInvoice()` existe como
  servicio interno, pero no tiene ruta Owner; la inscripción deja
  `pricePlanId: null`.
- No usar `/api/charges`: pertenece al modelo legacy y puede enlazar con la
  automatización de cobro retirada en PR #225.
- **Decisión de producto necesaria antes de implementar:** origen del importe
  y periodo de servicio, pagador familiar y vencimiento. Recomendación: flujo
  manual explícito, sin cobro automático; emitir cuota y después registrar el
  pago recibido contra el cargo. No inventar importes ni crear pagadores con
  datos implícitos.
- **Gate:** no declarar DEMO-READY ni escribir un E2E que prepare cargos fuera
  de la experiencia Owner hasta cerrar este flujo y añadir seed/limpieza
  sintética segura.

## P1 — Pase de lista Owner greenfield — implementación local 2026-10-13

- **Hueco original cerrado localmente:** el servicio `recordAttendance` trabaja
  con sesión e inscripción greenfield y ya existe
  `GET/POST /api/v1/owner/sessions/[sessionId]/attendance`; no requiere
  migración de esquema.
- `/api/attendance` pertenece al modelo legacy (`academyId`/`athleteId`) y no
  debe conectarse a `/owner`.
- **Integración local:** `/owner/attendance` lista sesiones usando la zona
  horaria de su sede y consume GET/POST greenfield con estados
  guardado/vacío/loading/error y reintento idempotente. Tests UI usan mocks
  rotulados del contrato; tests de ruta y harness PostgreSQL pasan. E2E
  autenticado pendiente. Cambios unidos en la rama local candidata
  `codex/zaltyko-plan-implementation` (HEAD `cd39ab7d`), publicada en PR #226
  en borrador; no fusionada ni desplegada a producción.
- Ver [`OWNER-MVP-FRONTEND-CONTRACT-GAPS.md`](../../docs/OWNER-MVP-FRONTEND-CONTRACT-GAPS.md).

## P2 — Aislar el catálogo sintético de los previews compartibles — 2026-10-13

- En el Preview actual aparece la ficha pública `TEST active`; el ID coincide
  con una fila marcada pública en el sandbox E2E y no existe en producción.
- El Preview `READY` del commit `795c7c0e5a861aa0ada709cfcd10348f3491ea19`
  reproduce la ficha. Vercel mostró variables Preview ligadas a otra rama y no
  se descifraron secretos; la conexión efectiva a base de datos sigue sin
  verificar.
- No se cambió la fila: puede formar parte de pruebas operativas aún no
  localizadas. Confirmar qué entorno alimenta cada tipo de Preview y sustituir
  o despublicar la muestra solo después de revisar dependencias E2E.
- Antes de captar o promover un release, el directorio público debe mostrar
  fichas autorizadas/reales o un estado vacío honesto, nunca datos de prueba
  que puedan confundirse con clientes.

## 2026-10-06 — Producto Health Score y Owner Dashboard (corte activo)

- **AC-12 local PASS con alcance limitado:** fixture sintético de 5.000 atletas,
  2 M asistencias y 20 identidades mide cohortes 362,8 ms p95 y consulta
  compuesta 654,3 ms p95 en PostgreSQL 14.20 local. No cubre HTTP/Auth/browser,
  Supabase ni serverless; validar writer lag y plataforma antes de afirmar SLO
  de producción. No aplicar migraciones remotamente. Ver ADR-0017 y el plan
  maestro vigente.

- **Hecho local:** nueve reglas P0 leen fuentes canónicas por sede y alimentan Insights con autorización e idempotencia; PostgreSQL efímero sintético pasa.
- [x] Aislar helpers de autorización greenfield en `zaltyko_domain_private`; el
      harness con namespace legacy sintético conserva grants y función. No se
      aplicó a Supabase remoto.
- **Hecho local, no activado:** endpoint protegido y dispatcher de outbox con lease, backoff, dead-letter, idempotencia; faltan retries inyectados, lag/alertas y scheduler remoto.
- **Hecho local:** score actual/historial y serie de métricas paginada, con scope por organización/sede, explicaciones y dimensiones; sin PII de persona en historial.
- **Hecho local:** API heatmap agrupada por slot con drill-down agregado por clase y filtros sede/programa/grupo.
- **Hecho local con caveat:** cohortes agregadas calculadas desde historial; no publicar tasa cuando una pausa hace depender resultado de gracia aún no decidida.
- **Siguiente P0:** actor de sistema auditado y pipeline invalidación→recompute→score→P0→outcomes; solo después medir SLA ≤15 min. Completar pruebas de activación/resolución por regla, watermark histórico y refunds parciales.
- **Decisión previa a KPI retention:** fecha de alta y días de gracia de pausa; riesgos individuales siguen desactivados hasta EIPD/RGPD y permisos.
- **Siguiente P1:** UI heatmap, cohortes y filtros globales/comparativa; simulador CTA; 5.000 atletas / 2 M asistencias / 20 identidades.
- **No-go piloto:** E2E autenticado y Supabase limpio autorizados, backup/restore ensayado, revisión de privacidad aprobada y métricas de runtime verificadas. No usar el sandbox legacy con siete academias.
- **Corte 2026-10-14:** Chromium completo PASS; Firefox falla con `NS_BINDING_ABORTED`; WebKit compila su stack local sin resultado aún. El esquema de producción no incluye `zaltyko`; el Sandbox carece de cobertura/snapshots mensuales y consentimiento canónico. Restore/RPO/RTO siguen sin probarse. Ver [auditoría de release-gates](../../docs/qa/release-gates-schema-restore-2026-10-14.md). Sin operaciones remotas.
- Fuente de estado: [`plan de implementación`](../../docs/plans/2026-10-06-owner-dashboard-implementation-plan.md), [`auditoría PRD`](../../docs/audits/2026-10-06-prd-completion-audit.md).

## Pendiente operativo (post-commit 352adf89) — Tracking paid acquisition

Acciones para Elvis antes del primer lanzamiento de Google Ads:

1. **Crear cuenta Google Ads** y obtener el ID `AW-XXXXXXXXX`.
2. **Crear conversion labels** en Google Ads (Tools → Conversions):
   - `signup_completed` (primary)
   - `cta_click_register` (micro)
3. **Configurar `NEXT_PUBLIC_GOOGLE_ADS_ID=AW-XXXXXXXXX`** en Vercel
   (Project Settings → Environment Variables → Production).
4. **(Opcional pero recomendado) Offline Conversion Import** para
   `subscription_activated`:
   - Fuente: tabla `growth_events` event_name='subscription_activated'
   - Subir CSV diario desde `growth_events` a Google Ads.
   - O bien, configurar el import automático via API.
5. **Validar tracking E2E** post-deploy: completar signup real con UTMs
   de prueba, confirmar eventos en PostHog + Google Ads Tag Assistant.
6. **Configurar campañas** según audit:
   - Google BRANDED 20€/mes (defender "zaltyko")
   - Google CORE 140€/mes (transaccionales academias)
   - Google COMPETITOR 40€/mes ("kydemy alternativa", etc.)
   - Meta retargeting 50€/mes (test secundario)

Refs: audit completo en `~/briefs/hermes/outputs/zaltyko-paid-audit-2026-09-04/`.
Commit: `352adf89` (rama `fix/zal-686-studentrow-touch-targets`, sin pushear).
Code changes verificados: tsc OK, eslint OK, next build OK.



# Backlog priorizado

## 2026-10-13 — Plan maestro de implementación del SaaS

Usar [`plan maestro`](../../docs/plans/2026-10-13-full-saas-implementation-plan.md)
como secuencia vigente para el rebuild greenfield completo. El modelo deportivo,
el alta simplificada, los servicios locales, el ledger manual y el read model
están implementados en esta rama, pero aún faltan pruebas autenticadas y gates
de entorno. No declarar preparación de captación hasta completar los gates del
plan y verificar el despliegue productivo.

El formulario local de pagos prueba el estado sin cargos, la misma clave/cuerpo
al reintentar un fallo incierto y la entrada decimal con coma española (3/3).
No sustituye E2E autenticado ni prueba contra una base de datos aislada.

### Corte operativo de inscripciones — 2026-10-13

- **Hecho local:** `/owner/enrollments` permite consultar, buscar una persona
  vinculada a la sede, crear inscripción `pending` con plaza reservada y
  activar/pausar/cancelar/completar con control de versión, idempotencia,
  auditoría y outbox. No activa precios o cobros; trials y transferencias quedan
  fuera del formulario.
- **Validación actual:** tests focales 13/13, TypeScript y ESLint focal PASS;
  el Preview `8e9af4ca` está `READY` y la revisión visual sintética pasó a 1280
  y 375 px. La lista precede a los contadores para reducir scroll móvil.
- **Siguiente:** E2E owner/manager autenticado y revisión teclado/lector en un
  proyecto aislado; no aplicar SQL al sandbox legacy ni a producción. Después:
  workflow de transferencia, ciclo de trial/waitlist, horizonte de sesiones,
  staff y asistencia. No afirmar readiness de captación hasta completar los
  gates del plan.
- **UX pendiente:** alta mínima de persona/tutor desde Inscripciones para evitar
  saltar a Grupos cuando no existe ficha; definir primero mínimos de datos,
  privacidad de menores y consentimiento. No reutilizar datos personales de
  fixtures ni inventar texto legal.
- **Seguridad pendiente:** Next 15.5.27 ya está actualizado. `pnpm audit --prod`
  conserva `sprintf-js` moderado; audit completo, `braces@3.0.3` alto en
  desarrollo. Las cuatro alertas altas de `main` son dos advisories repetidos
  en npm/pnpm móvil: `braces` (#304/#305) y `node-forge` (#300/#301). Hay
  mitigaciones locales y regresiones para ambos en `mobile/patches` y
  `mobile/tests` (focales 6/6 por Vitest directo), pero sin versión corregida de
  upstream y con alertas abiertas. El wrapper pnpm intentó instalar y bloqueó un
  script de build no aprobado antes de correrlas; el test directo pasó sin
  cambiar esa política. Revisar además la copia raíz de `braces` y la
  clasificación GitHub runtime de `node-forge` frente a su manifest devDependency
  antes de aceptar el riesgo.

- [x] Cerrar Fase 1 local: migration, RLS/grants, contrato, onboarding y tests.
- [x] Pasar stack canónico y las verificaciones focales locales.
- [ ] Revisar los servicios operativos y E2E autenticado por rol contra Fase 2.
- [x] Crear y consultar inscripciones Owner como pendientes; registrar
      transición explícita con historial, outbox, idempotencia y scope.
- [ ] Completar transferencias de inscripción y el flujo de trials/waitlist en
      sus módulos, sin acoplar matrícula a cobro.
- [x] Implementar localmente el servicio de pertenencia M:N a grupos con cupo
      concurrente, historial efectivo append-only, auditoría, outbox e
      idempotencia; RLS incluye tenant y sede.
- [x] Añadir API y flujo owner/manager para crear grupos, asociar personas
      existentes y pausar/reactivar/finalizar pertenencias. Tests focales
      simulan sesión/scope; el harness PostgreSQL verifica concurrencia,
      idempotencia, historial y aislamiento tenant/sede.
- [x] Alta mínima canónica de persona+atleta+pertenencia M:N desde grupos en
      una operación idempotente, con tests focales y PostgreSQL efímero.
- [ ] Probar grupos en navegador con sesión real owner/manager y realizar QA
      de teclado/lector de pantalla. El E2E remoto sigue bloqueado hasta
      disponer de un entorno aislado aprobado; no usar el sandbox legacy ni
      aplicar SQL remoto.
- [ ] Repetir Vitest completo bajo carga de workers controlada y aclarar los
      timeouts de `tests/api-billing.test.ts` y `tests/api-admin-users.test.ts`,
      además del timeout y desajuste de cuerpo observado en
      `tests/owner-groups-manager.test.tsx`. Una corrida focal 2/2 archivos,
      7/7 tests PASS en 3e225fc no invalida el fallo completo de 500 archivos;
      el origen de la diferencia aún no está demostrado. El arreglo local del
      snapshot de creación tampoco demuestra la causa del fallo global. Ver
      [diagnóstico QA](../../docs/qa/vitest-full-suite-focal-diagnosis-2026-10-14.md).
- [ ] Definir recuperación para sesiones antiguas de creación de grupo que
      solo guardaron la clave de idempotencia y no el cuerpo original. El
      cambio local las bloquea para evitar reenviar una clave con otro cuerpo;
      falta un camino operativo seguro para resolverlas antes de integrar.
- [x] P0 local: writer/reader idempotentes del read model de cohortes; AC-12
      mide 362,8 ms p95 y la vista compuesta 654,3 ms p95. Solo service-layer
      sobre PostgreSQL 14.20 local; plataforma objetivo y coste del writer
      pendientes. No implica despliegue ni preparación de piloto.
- [x] Implementar localmente orden modular por persona/academia, con drag,
      botones alternativos, persistencia, control de versión y reset.
- [ ] Diseñar slots válidos y decidir si conviene añadir/ocultar módulos; la
      versión actual solo reordena cuatro módulos secundarios en una columna,
      sin mover tarjetas interiores ni alterar la prioridad del Score.
- [ ] Probar reordenación en navegador autenticado con teclado/VoiceOver y
      revisar comprensión con propietarios antes de cerrar Fase 6.
- [x] Servicio local idempotente para registrar pagos ya recibidos; ledger,
      outbox y auditoría en transacción, sin iniciar cobros.
- [x] API owner/admin y formulario local para consultar cargos abiertos y
      registrar pagos parciales/totales atómicamente; tests de ruta con auth
      simulada y PostgreSQL efímero.
- [ ] Walkthrough autenticado de `/owner/payments`, prueba real de permisos por
      sede y QA de errores/accesibilidad en móvil y teclado.
- [ ] Antes del upgrade gestionado a PostgreSQL 17.11, ejecutar las consultas
      de detección de `ltree`/`btree_gist` y revisar uso/datos cifrados de
      `pgcrypto` en producción y E2E. No aplicar reindexado ni recifrado sin
      evidencia y ventana aprobada.
- [x] Preferencia familiar manual/automático, entitlement versionado Free/paid
      y snapshot por cargo implementados localmente. Free/trial falla cerrado;
      la preferencia `automatic` no habilita ni inicia cargos.
- [x] Proyección server-only de Stripe Connect separada del Stripe SaaS, con
      cuenta por academia/entorno y FK tenant-aware desde autorización familiar;
      elegibilidad valida entorno, API v2, cargo directo, estado y capacidad.
      Solo esquema/contrato local; disponibilidad de Accounts v2 en la
      plataforma, provisioning, onboarding, webhooks y consentimiento operativo
      siguen pendientes (NO VERIFICADO donde aplica).
- [ ] P0: capturar consentimiento/mandato trazable por pagador, completar
      provisioning/reconciliación Connect y webhook ligado a cuenta,
      implementar worker idempotente con recuperación y
      probarlo en Stripe Test; auditar/cerrar el cron legacy antes de reutilizarlo.
      Automático sigue deshabilitado para todas las cuentas.
- [x] Corregir el texto del portal familiar al guardar tarjeta: no promete cobros
      automáticos ni confunde guardar método con pagar una cuota. No cambia el
      modo de cobro ni sustituye la aprobación del hotfix legacy.
- [ ] Completar QA de roles, privacidad de menores, backup/restore y producción.
- [ ] **Gate E2E remoto:** no aplicar el esquema greenfield al sandbox legacy. Crear
      una rama/proyecto aislado solo después de mostrar el coste y recibir
      confirmación; reconciliar historial nativo y probar migraciones/roles con
      fixtures `.test` sintéticas. La verificación del 2026-10-13 encontró 54
      hashes alineados y 54 pendientes en producción; en E2E, 1 hash discrepante
      y 63 pendientes. No se ejecutó ninguna migración remota.
- [ ] **Gate P0 de publicación:** PR #225 sigue abierto y sin fusionar. La
      solicitud de review a `@elvisvaldes` está activa y su permiso `write` ya
      está concedido; falta su aprobación independiente requerida por la
      protección de `main`. No reducir ni eludir esa regla. El copy de cobro
      automático corregido localmente no equivale a despliegue productivo.
- [x] **Triage #105:** cerrado como supersedido; `main` ya exige respaldo Stripe
      para acceso de pago (`9aa7186a`, PR #178) y el dashboard actual filtra por
      `stripeSubscriptionId`. La rama `cherry/billing-stripe-subscription` se
      conserva; no se fusionó ni eliminó.
- [x] **Triage #113:** cerrado como duplicado de #116, sin eliminar la rama.
      Sus cuatro parches eran idénticos a los de #116; solo se integraron las
      exclusiones `.claude/` y `.paperclip-scratch/` en `.vercelignore`. La
      excepción `scrollable-region-focusable` de su test tiene revisión vencida
      el 2026-09-15 y sigue pendiente de reevaluación en #116.
- [x] **Refs sin PR:** eliminadas del remoto `docs/ZAL-92-antispoofing-policy-and-repoPath-whitelist`
      y `fix/contact-api-uuid-validation` tras verificar que no tenían PR
      histórico, no estaban protegidas y sus commits ya eran ancestros de
      `main` (`ahead_by=0`). Sus commits siguen preservados en el historial.
- [ ] **Seguridad móvil:** mantener las mitigaciones de `braces` y `node-forge`
      y los tests de regresión; actualizar cuando los advisories publiquen una
      versión corregida. GitHub mantiene cuatro alertas altas duplicadas en los
      dos lockfiles del proyecto móvil; confirmar el bundle/runtime y el estado
      del advisory antes de cerrar el riesgo o publicar una versión móvil.

### Seguimiento 2026-10-13 — proyección de cohortes AC-12

- **Implementado local:** el worker escribe una generación transaccional y
  reintentable por metric run y ámbito; el reader usa únicamente la última
  proyección exitosa y devuelve estado explícito si falta una generación.
- **Medición más reciente:** 5.000 atletas, 2 M asistencias, 20 identidades;
  dashboard 293,6 ms p95, capacidad 304,4 ms, cohortes 362,8 ms, filtros 204,7 ms
  y vista compuesta 654,3 ms p95. PostgreSQL 14.20 local;
  no mide HTTP/Auth/browser, Supabase ni runtime serverless.
- **Pendiente:** observar duración/lag del writer, validar aislamiento con E2E
  autenticado y medir en plataforma objetivo antes de habilitarlo para clientes.
- **Seguridad:** proyección agregada sin identificadores personales; RLS
  forzado y grants de servicio existentes en la migración. Sin migración remota.

## Revalidación 2026-10-06 — Reconstrucción Owner Dashboard

La cobertura del PRD está abierta. Consultar
[`2026-10-06-prd-completion-audit.md`](../../docs/audits/2026-10-06-prd-completion-audit.md)
y el plan PR-10…PR-16. No usar como estado vigente los ítems históricos de
ledger/métricas que describen la arquitectura anterior: esos ítems quedaron
implementados localmente en `codex/health-score-v2`.

Prioridad activa: evaluadores de ocho reglas P0; luego worker durable, APIs de
drill-down y filtros, dashboard completo y pruebas aisladas de Supabase/E2E/carga.
La retención individual continúa en draft hasta cerrar revisión de privacidad.

## P0 — Completar proyección de cohortes AC-12 — 2026-10-06

- **Estado:** esquema de generaciones y proyecciones creado localmente, con RLS
  forzado, FKs tenant-aware, sin grants Data API y sin identificadores
  personales. El smoke del esquema pasa en PostgreSQL efímero.
- **Hallazgo:** query operacional actual queda en 6,42 s p95 a escala; no
  cumple el presupuesto de 800 ms. El heatmap queda bajo el límite local.
- **Pendiente:** writer idempotente enlazado a metric run + watermark, cobertura
  de combinaciones org/sede/programa/grupo, endpoint lector de última generación
  completa, estado stale/unavailable y benchmark repetido de 20 usuarios.
- **Límites:** no aplicar la migración a Supabase remoto; no servir cohortes
  desde filas individuales ni volver al scan lento como fallback. AC-12 seguirá
  `NO CUMPLE` hasta pasar 800 ms/2 s a volumen.

> **Estado actualizado 2026-10-13:** writer/reader ya implementados y AC-12
> cumple en el benchmark local indicado arriba. Este bloque conserva el
> hallazgo histórico; el gate de plataforma y operación continúa abierto.

## P0 — Cerrar servicios operativos antes del motor de métricas — 2026-10-06

> Estado histórico supersedido por la reconstrucción en `codex/health-score-v2`;
> ver revalidación 2026-10-06 al comienzo de este backlog.

- **Estado:** cerrado localmente. Enrollment, sesiones y asistencia escriben
  dominio + historial + audit log + outbox en una transacción y resuelven rol y
  sede desde base de datos.
- **Evidencia:** reintentos idempotentes, dos organizaciones, varias sedes,
  última plaza concurrente, transferencia, coach asignado y correcciones
  concurrentes de asistencia en PostgreSQL efímero. PR-03 añade trial,
  follow-up, waitlist, ofertas, familias y pagadores con fixture sintético
  mono/multi-sede y tres journeys completos.
- **Siguiente corte:** PR-04, ledger mínimo. El motor de métricas continúa
  bloqueado hasta contar con hechos financieros reconciliables.

## P0 — Construir ledger mínimo reconciliable — 2026-10-06

> Estado histórico supersedido por PR-04 local; ver revalidación 2026-10-06.

- **Estado:** pendiente. Solo existe el catálogo `price_plans`; no hay invoices,
  cargos, pagos, allocations, intentos, refunds ni webhook inbox canónicos.
- **Gate:** pago parcial, fallo/reintento/refund, tres entregas del mismo evento
  con un solo efecto y reconciliación por moneda.
- **Límite:** adaptador local/sintético; no conectar Stripe Live ni usar claves o
  datos financieros reales sin autorización explícita.

## P0 — Privacidad del riesgo individual de abandono — 2026-10-06

- **Hallazgo:** combinar asistencia, deuda y conducta de atletas que pueden ser
  menores implica perfilado y acceso especialmente sensible.
- **Decisión pendiente antes del piloto:** necesidad/proporcionalidad, EIPD si
  corresponde, visibilidad por rol, retención, explicación, corrección y
  prohibición de decisiones adversas automáticas.
- **Límite:** no incluir PII, deuda familiar ni notas médicas en eventos o
  analytics; el coach no verá deuda.

## P1 — Reconciliar historiales solo si se decide importar legado — 2026-10-06

- El nuevo producto puede arrancar con fixtures y datos sintéticos. No diseñar
  una migración compleja por defecto.
- Si se autoriza importar, exigir fuente→staging→destino idempotente, reporte de
  rechazos, cero huérfanos/cruces y reconciliación financiera. Los ledgers de
  migración productivo/staging existentes siguen siendo un bloqueo para operar
  remotamente, no para validar el nuevo esquema en PostgreSQL local aislado.

## P1 — Hacer fiable el control SBOM de CI — 2026-10-04

- **Hallazgo:** el job “Dependency Security & SBOM” figuraba verde aunque `cyclonedx-npm` fallaba con pnpm 9, `continue-on-error` ocultaba el error y la subida del archivo ausente estaba configurada para ignorarlo. El run `37200407681` confirmó que no se publicó ningún SBOM.
- **Cambio propuesto en PR:** generar inventarios CycloneDX separados para web y móvil con `cdxgen` fijado a `v13.3.0`, verificar el SHA-256 del binario, validar formato/nombre/componentes y exigir que ambos archivos se suban como artefactos. Se elimina el script, la dependencia y sus transitivas del generador anterior; una alerta alta de `http-cache-semantics` procede exclusivamente de ese árbol.
- **Cierre:** CI limpio debe completar el escaneo y mostrar los dos archivos SBOM en artefactos. Después revisar alertas contra inventarios; no declarar remediadas las alertas por el mero hecho de producir un SBOM ni inferir contenido del binario móvil nativo.
- **Estado:** CI Linux pasó el job y publicó ambos SBOM en la rama PR; los archivos descargados contienen 1.361 componentes web y 902 móviles. Falta que termine el resto de checks y que GitHub actualice las alertas en `main` después de integrar; no declarar cerrada una alerta hasta comprobarlo.

## P2 — Filtros geográficos y comprobación manual de accesibilidad — 2026-10-03

- **Filtros del catálogo:** corrección local en `fix/academy-directory-filter-a11y`. Se eliminó el `fetch` con `limit=1000` (la API admite hasta 100), se añadieron nombres accesibles y se limita la lista de ciudades a la región seleccionada. Falta CI, integración, despliegue y comprobar el comportamiento en la versión publicada.
- **Accesibilidad manual pendiente:** completar con VoiceOver la lectura de errores, tablas y modales, y verificar zoom al 200 % en navegador. La comprobación previa se interrumpió cuando macOS quedó bloqueado; no se considera terminada y requiere reanudarla en una sesión desbloqueada. Las pruebas automatizadas no sustituyen esta pasada.

## P1 — Copia externa restaurable antes de migraciones del directorio — 2026-10-02 (foto histórica; ver actualización del 2026-10-05)

- **Estado:** pendiente. El grupo Supabase está en Free y usa sus dos plazas activas para `Zaltyko` y `Zaltyko E2E Sandbox`; `Pawsgrip-Crm` está inactivo. Borrarlo no hace falta para crear/guardar una copia externa. No crear otro proyecto para alojar el backup.
- **Cobertura necesaria:** exportación PostgreSQL con esquema y datos, revisión explícita de roles y esquemas administrados, exportación aparte de objetos de Storage (producción muestra 4 buckets y 1 objeto), cifrado y almacenamiento fuera de Supabase, manifiesto con fecha/hashes y restauración de ensayo aislada. La guía de Supabase confirma que los backups DB no incluyen objetos de Storage.
- **Bloqueos observados:** este checkout no está vinculado a un proyecto y carece de `DATABASE_URL`, contraseña DB y token de Supabase. El `db dump --dry-run` predeterminado emitió `pg_dump --schema-only`; no se obtuvo dump con datos ni backup completo.
- **Siguiente paso técnico:** con conexión autorizada, generar artefactos de DB y Storage, cifrarlos, guardar fuera de Supabase y restaurar en una base local aislada; verificar recuentos y consultas antes de considerar la puerta de migración satisfecha. No usar el sandbox E2E como destino de restauración.
- **Fuentes:** [límite Free](https://supabase.com/docs/guides/platform/billing-on-supabase), [backups Supabase](https://supabase.com/docs/guides/platform/backups), [descarga de objetos Storage](https://supabase.com/docs/guides/storage/management/download-objects).

## P1 — Migraciones de RLS interno e índices pendientes en producción — 2026-10-02 (foto histórica; ver actualización del 2026-10-05)

- **Asesor Supabase productivo, 2026-10-02 18:02 UTC:** RLS sin policies en `__drizzle_migrations`, `lead_interactions` y `zaltyko_schema_migrations`; 60 claves foráneas sin índices. Consulta de catálogo: RLS sí está habilitado; `anon` y `authenticated` aún tienen grant `SELECT` en `__drizzle_migrations` y `lead_interactions`, pero no existen policies y se aplica el default-deny. La migración local agrega revocación explícita de grants y policies restrictivas.
- **Cambio local ya preparado:** `20260929223000_harden_internal_tables_and_fk_indexes.sql` crea los índices enumerados por el Advisor y revoca grants en las tablas internas; `20261002120000_internal_table_explicit_deny_policies.sql` y `20261002131603_drizzle_migrations_explicit_deny_policy.sql` agregan las policies explícitas. No están aplicadas en producción; el historial nativo productivo termina en `20260929130000`.
- **Otros hallazgos:** 58 policies tienen evaluación de funciones auth por fila; 358 hallazgos de policies permisivas solapadas y 2 pares de índices duplicados requieren revisión de semántica. El Advisor marca 214 índices sin uso observado; no eliminarlos sin perfil de carga, pues el contador no demuestra que sean innecesarios. El sandbox presenta 371 hallazgos de policies permisivas, 260 índices sin uso y 60/58 avisos de índices/RLS; no presenta RLS sin policy ni duplicados.
- **Límite de plan:** protección HIBP de contraseñas está desactivada y Supabase la reserva a Pro o superior ([documentación](https://supabase.com/docs/guides/auth/password-security)); no hay ajuste posible mientras la organización siga en Free.
- **Cierre:** reconciliar historiales; validar backup DB + Storage restaurado; aplicar y verificar estas migraciones en entorno aislado; revisar policies solapadas por tabla y comprobar intentos anónimos/autenticados. No ejecutar migraciones remotas mientras falten esas pruebas.
- **Fuentes:** [Advisor RLS](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [Advisor FK](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys), [optimización RLS](https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select).

## Plan competitivo 2026-09-12

El plan de implementación derivado de la investigación competitiva está en `docs/plans/2026-09-12-competitive-implementation-plan.md`. No abre issues automáticamente: primero exige el gate G0 (baseline/E2E/coordinación), después prioriza núcleo operativo, desarrollo, localización e IA en fases. Pricing v3.0, comunicación interna primero, portal familiar limitado y gimnasia-first permanecen sin cambios.

## P1 — Cierre del acceso pagado con respaldo de Stripe — 2026-10-01

- **Código corregido en rama aislada, pendiente de integración:** el acceso a Starter/Growth ya no debe depender solo de una fila local `active`; requiere un `stripe_subscription_id` válido y estado permitido. La verificación del plan pagado para trial usa la misma regla. El trial sin tarjeta sigue determinado por `academy_trials`.
- **Criterio de cierre:** revisión independiente y CI verdes; merge protegido; despliegue y lectura autenticada que confirme un plan pagado Stripe-backed, una cuenta Free y un trial de academia sin regresiones. No hacer cobros reales para esta verificación.
- **Sin cambios de base de datos o producción en esta entrega.** La antigua ruta `src/app/app/admin/dashboard/page.tsx` del PR #105 no existe en `main`; no trasladar su hunk de MRR.

## Revisión técnica de producción — 2026-09-14

- **Resuelto:** los reportes financieros tenían llamadas frontend a tres subrutas inexistentes, por lo que mensual, morosidad y proyecciones podían quedarse vacíos con 404. Se añadieron endpoints reales con handler compartido y scope tenant; smoke sin sesión devuelve 401.
- **Resuelto:** el gráfico de Super Admin mezclaba el concepto de catálogo de planes con el de suscripciones. Ahora el título, la leyenda y el desglose dicen explícitamente “Suscripciones por plan”, y el refresh tiene timeout/fallback al último corte válido.
- **Resuelto:** el hook de billing y el componente legado de checkout apuntaban a endpoints antiguos (`/api/billing/summary`, `/api/billing/invoices`, `/api/checkout`) y omitían el envelope estándar. Ambos consumen ahora las rutas canónicas y exponen errores accesibles.
- **Release vigente:** `dpl_EQcFmwAoNhG4BdgfZVPWJ1gjvYya` está **READY** y aliasado a `zaltyko.com`; `pnpm verify:production` queda en **278 archivos PASS + 1 omitido; 1.775 tests PASS + 2 omitidos; API 322 sin riesgos; build 227/227**.
- **Resuelto:** la promoción de lista de espera llamaba a `/api/class-waiting-list/:entryId/promote`, ruta inexistente. El diálogo ahora usa la ruta canónica `POST /api/class-waiting-list/:entryId`, comprueba el envelope y retira la entrada solo tras una respuesta válida.
- **Resuelto:** las clases podían conservar o mostrar una hora de fin anterior a la de inicio. La API y los formularios bloquean nuevos rangos imposibles, y las superficies existentes muestran `Horario por revisar` sin mutar datos históricos. Incluido en `dpl_8s4gc89T9K8ruvwNFDNduUhzXh8r`.
- **Release vigente:** `dpl_8s4gc89T9K8ruvwNFDNduUhzXh8r` está **READY** y aliasado a `zaltyko.com`; `pnpm verify:production` queda en **274 archivos PASS + 1 omitido; 1.767 tests PASS + 2 omitidos**, con build 227/227.
- **Resuelto:** la página pública de estado confundía autenticación de cron con ejecución operativa. “Automatizaciones” ahora aparece como “Configurado” y explicita el alcance real de la señal; una ejecución de cron sigue marcada como evidencia externa pendiente. Incluido en `dpl_86baKctqXatCJmB99Vy1pWuwbLCM`.
- **Resuelto:** el dashboard Super Admin podía romperse solo en producción porque los agregados SQL recibían `QueryResult` de node-postgres y se trataban como arrays. El helper `normalizeSqlRows` y su contrato focal cubren arrays de mocks, `{ rows }` reales y formas inesperadas; el hotfix se validó primero en `dpl_A3CG5XucmUKcbKH7qnx4KQyroQh4` y queda incluido en el release vigente `dpl_9nK1AqSJogsAQPWUKgH9LLKnPFXg`, verificado con sesión autenticada.
- **Resuelto:** dashboard, usuarios, academias, logs y fichas Super Admin tenían fechas client sin zona explícita, provocando React #418 durante la hidratación según el navegador. Un formatter UTC compartido y contratos de fechas dejan el smoke live sin errores de consola.
- **Resuelto:** la activación inicial tenía demasiadas decisiones visibles y el siguiente paso quedaba demasiado abajo; el owner ahora ve un recorrido corto con configuración avanzada opcional y “Próximo paso” junto a los KPIs.
- **Resuelto:** las filas de academias Super Admin no ofrecían una acción de detalle explícita ni un nombre accesible; cada fila incluye ahora “Ver detalle” y la ayuda inferior explica cuándo usar el panel avanzado.
- **Resuelto:** varias superficies interpretaban el envelope `{ ok, data }` como si fuera el payload directo. Perfil, grupos, métricas, historial, auditoría, notificaciones, inscripciones y clases ahora desempaquetan la respuesta estándar y muestran datos reales sin falsos estados vacíos.
- **Resuelto:** la segunda pasada de clientes cubre también billing, descuentos, campañas, recibos, comunicación, notas de coach, onboarding de roles, guardianes, skills y eventos; las listas, contadores y confirmaciones ya leen de forma explícita el envelope estándar. Incluido en `dpl_9nK1AqSJogsAQPWUKgH9LLKnPFXg` y cubierto por contrato focal.
- **Resuelto:** el header público podía solaparse en tablet por el breakpoint `md`; se ajustó a `lg` y se verificó el menú a 924 × 768.
- **Pendiente P1 de infraestructura:** Vercel aún emite el warning `Ignoring extra certs from ./certs/supabase-root-ca.crt` por `NODE_EXTRA_CA_CERTS` relativo, aunque la base de datos conecta correctamente con el CA explícito del pool. Platform debe resolver la ruta en runtime o retirar la variable solo después de verificar el fallback TLS; no es un incidente funcional actual.
- **Pendiente P0 operativo:** repetir una matriz autenticada completa por rol y dos tenants; el smoke actual cubre Super Admin dashboard/usuarios, pero no sustituye la prueba de aislamiento ni el recorrido owner → academia → primera asistencia.
- **Pendiente P0 externo:** Stripe SCA/3DS, rechazos, reembolsos, reconciliación y entregabilidad Brevo/cron siguen requiriendo proveedores configurados y evidencia controlada.

## Bloqueador actual — 2026-09-04 — ZAL-1091 / ZAL-1081

- El Board rechazó el toggle temporal de `recovery.pause.codeGates=false`; el flag
  permanece en `true` y la disposición de ZAL-1081 no debe reintentarse.
- Owner/action de desbloqueo: Board debe emitir una nueva autorización explícita.
  La transición remota a `blocked` quedó persistida y verificada el 2026-09-04;
  el checkout de la issue fue liberado.

## Bloqueo operativo — 2026-09-05 — ZAL-1239 proveedor quota/failover

- El sandbox local confirma `provider_quota` y reintentos encadenados, pero no
  expone una cadena activa de failover entre proveedores. El cap corporativo se
  conserva en USD 10.000; no se autoriza elevarlo.
- Owner/action de desbloqueo: Board/runtime debe confirmar un proveedor
  secundario ya autorizado o aprobar su contratación y entregar un `secret_ref`
  opaco por canal seguro. Después, Platform & Security y QA deben revisar y
  ejecutar el smoke de failover en sandbox.
- Alerta vigente: escalar si `provider_quota` alcanza o supera 20/día o si la
  utilización mensual alcanza 85%; cualquier lectura local queda clasificada
  como evidencia de sandbox, no como validación de producción.

## Revisión semanal de prioridades — 2026-08-03 (ZAL-239)

**Medición PM 2026-08-03 17:25Z:** 108 issues abiertas, 27 de meta-trabajo (25 %).
Mejor ratio que a las 13:30Z (37 %) pero solo porque el denominador creció, no porque el numerador baje.
La cadena de productivity reviews y peer-verifications se auto-replica: ZAL-252, ZAL-253 y ZAL-254
creadas en los últimos 90 minutos. 21 de 62 blocked mencionan SHA/codeGates/peer-verif/maintainer (34 %).
**Único punto de palanca estructural:** ZAL-231 (PR con SHA `51e740b70` ya commiteado, falta push humano).
**Palanca operativa inmediata:** approval `acd8185b-4a8f-42a9-8ce2-51263ca56cbc` (`request_board_approval`)
pendiente de decisión — flipear `recovery.pause.codeGates` a `false` destrabaría 21 issues de un golpe.

**Medición del reparto de esfuerzo sobre 115 issues abiertas: 60 de meta-trabajo contra 42 de producto (52 % vs 37 %).**
Peor que la medición del board del 2026-08-02. En paralelo: 58 issues bloqueadas, 7 de
14 agentes ociosos y burn en 1.186,71 USD sobre un budget de 1.000 (118,7 %).
De las 58 bloqueadas, ~30 no esperaban a nadie externo: esperaban la mecánica del gate.

Orden de prioridad vigente. El criterio es uno solo: **¿esto le cambia algo a una
academia que usa Zaltyko?** Si la respuesta es no, va después de lo que sí.

1. **Activación** — que una academia que se registra llegue a usar el producto.
   ZAL-138 (magic links primeras atletas, Web Developer), ZAL-137, ZAL-139/141,
   ZAL-140 (baseline TTFAA), ZAL-328 (status semánticas academy churned/fraud_hold,
   P&S — schema + helper + filter done, pendiente peer review del Web Developer),
   ZAL-329/330/331 (child issues derivados de ZAL-328).
2. **Cobros** — que Zaltyko pueda cobrar. Bloqueada entera a la espera de secretos
   de sandbox del board: ZAL-42 → ZAL-2/3/10/13/14/25/27/44.
3. **GTM y evidencia real de mercado** — ZAL-186 (señales de activación reales),
   ZAL-187 (ICP vs academias reales), ZAL-188 (entrevistas), ZAL-128 (roadmap Q3-Q4,
   Product Lead), ZAL-129 (competidores, Marketing).
4. **Instrumentación de tracking** — ZAL-156 a ZAL-160, ZAL-202. El gate de privacidad
   ya está cerrado; lo que queda es ejecución.
5. **Móvil** — ZAL-189/190/212/214. Bloqueada a la espera de la cuenta Expo. Si no
   llega esta semana, se congela para no seguir gastando en una línea que no avanza.
6. **Corrección del gate** — una sola línea: ZAL-215 (`operation_verification`),
   ZAL-224 (`review_no_code`), ZAL-231 (exención de productivity reviews). No se abren
   más issues de auditoría sobre la auditoría.

**Cancelado por decisión de priorización:** la cadena de productivity/watchdog reviews
(ZAL-145, ZAL-146 directas; ZAL-222/223/226/227/228/238 y ZAL-234 delegadas).
Regla vigente: una review que no produce trabajo accionable para producto se cierra,
no se escala.

**Deuda y riesgo nuevos detectados en esta revisión:**

| Riesgo | Detalle | Owner |
|---|---|---|
| El CEO no puede ejecutar priorización | `PATCH`/`POST comments` devuelven 403 sobre issues asignadas a otros agentes. Toda decisión que toca trabajo ajeno cuesta una issue extra de delegación. | Board (escalado 2026-08-03) |
| Entregable verificado que no se puede cerrar | F1+F2 terminado y con QA PASS (SHA `994a8da94`), pero ZAL-70/71 devuelven 409. Sin ruta de override auditada. | Board (escalado 2026-08-03) |
| Burn sobre presupuesto | 118,7 % del budget mensual, con el overrun originado en reintentos y auto-auditoría, no en producto. | Board (escalado 2026-08-03) |
| Capacidad ociosa | 7 de 14 agentes idle mientras 42 issues de producto esperan. Los 4 agentes activos estaban todos en maquinaria del gate. | CEO — corregido parcialmente en esta revisión |

## Cierre integral de objeciones del director — 2026-07-23

La ejecución canónica está en [[../../docs/plans/2026-07-23-objection-closure-matrix]].
Este bloque autoriza rediseñar, simplificar, ampliar o sustituir módulos cuando
sea necesario para mejorar adopción, claridad, accesibilidad, rendimiento,
conversión o eficiencia operativa. No se limita a documentación o auditoría.

Prioridades:

1. Activación y demo core.
2. Onboarding e importación por rol.
3. Confianza: permisos, familias, pagos y exportación.
4. Soporte, métricas y validación comercial.

Cada tarea debe cerrar con comportamiento, copy, pruebas, owner y evidencia; los
claims sin evidencia se mantienen como parciales, acompañados, no prometibles o
bloqueados.

## P0

| Estado | Tarea | Dueño | Criterio de aceptación | Evidencia |
|---|---|---|---|---|
| Bloqueado técnico 2026-10-03 | Completar checkout seguro de la tienda B2B antes de habilitar `ENABLE_B2B_STORE`. | Tech + responsable de pagos | Importes calculados desde productos públicos validados en servidor; un solo modelo de Stripe Connect; URL de retorno de dominio confiable; reserva/liberación de stock idempotente; webhook verificado para pagar/expirar/reconciliar; E2E con Stripe test. | La ruta actual fija `unit_amount: 0`, combina contexto `stripeAccount` con `transfer_data.destination`, confía en `Origin` para los retornos y reduce stock al crear la venta pendiente. No se encontró un consumidor de webhook que marque estas ventas pagadas. La bandera permanece apagada. [[../../docs/audits/2026-10-03-launch-and-auth-followup]] |
| Alerta board 2026-08-03 | Burn mensual supera 1.000 USD y exige decisión sobre `monthBudgetCents` | Board/operador autorizado; CEO no autoriza nuevos gastos | Board decide entre (a) elevar `monthBudgetCents` por encima de 1.084 USD, (b) recortar runs no críticos manteniendo el budget, (c) aceptar overrun y revisar al cierre del mes. El CEO mantiene la política de no comprar créditos, no elevar planes ni modificar el Token Plan hasta que el board se pronuncie en [ZAL-13](/ZAL/issues/ZAL-13) o vía `request_board_approval` | Panel de compañía 2026-08-03 00:38Z: `monthSpendCents=108368` (`1.083,68 USD`) sobre `monthBudgetCents=100000` (`108,37 %`). Salto de 884,49 USD a 1.083,68 USD en <24h por 142 runs con `provider_quota` el 2026-08-02. Alerta propagada en [ZAL-149](/ZAL/issues/ZAL-149) comment `6fec83a8-52f1-43cf-88ea-10c5d66f0686` y en `Decisiones.md` `## 2026-08-03 - Burn mensual supera el umbral operativo y requiere decisión board` |
| Bloqueado externo 2026-08-02 | Crear/vincular el proyecto Expo/EAS de Zaltyko y ejecutar el primer development build en dispositivo físico. | Platform & Security: crear Organization Expo `zaltyko`, custodiar el acceso y facilitar sesión autenticada o `secret_ref`; Mobile: ejecutar `eas init` y build development; QA: dispositivo | `eas init --account zaltyko --non-interactive` escribe `expo.owner` y un `expo.extra.eas.projectId` real; entorno EAS development configurado; APK development instalado y abierto en Android físico; auth Bearer y navegación por rol entregadas a QA. | Board autorizó development el 2026-08-02. `npx eas-cli@21.4.0 whoami` devuelve `Not logged in` (exit 1); no hay sesión ni `secret_ref`. Código local preparado en `mobile/` y guía exacta en `mobile/docs/PRIMER_DEVELOPMENT_BUILD.md`. Preview/production/submit fuera de alcance. |
| Resuelto 2026-07-16 | Cerrar bypass de permisos para membership baseline sin rol personalizado. | Sol | Deny-by-default; owner/coach/parent/athlete/viewer/super_admin probados por método y academia; ninguna ruta sensible depende de navegación. | 506/506 Vitest; suites `authz-*`, tenant resolver y membership cross-academy. AUTH-001/ROLE-001/MT-001 cerrados. |
| Resuelto 2026-07-16 | Cerrar los 32 resource scopes dinámicos marcados por el auditor. | Sol | Cada ruta demuestra tenant, academia, capability y ownership/asignación/participant/self con negativa BOLA; contador manual-review a 0 o excepción documentada. | 292 rutas; `resourceScopeManualReview=0`; 49/49 focalizadas; `docs/audit/API_AUTHORIZATION_MATRIX.md`. |
| Resuelto 2026-07-16 | Reparar e integrar las suites API sensibles excluidas de Vitest. | Sol | Athletes, classes/sessions/attendance, billing y tenancy pasan bajo un harness compatible; ningún test crítico queda skipped/excluded. | 86 archivos y 618/618 tests bajo gate normal y `test:security`; sin exclusiones Vitest. Envelopes, endpoints 410, Stripe, tenancy y TSX actualizados. |
| Pendiente Día 4 | Migrar tokens de invitación a digest irreversible con transición compatible. | Sol | La base solo conserva hash; resolución y aceptación mantienen compatibilidad durante la rotación. | Hoy son UUID criptográficos de un uso y expiran, pero están almacenados en claro. |
| Pendiente Día 4 | Añadir nonce ledger al webhook inbound Mailgun. | Sol | Un `token` firmado solo puede consumirse una vez dentro de la ventana de cinco minutos. | HMAC, timestamp y escape están cubiertos; falta replay persistente dentro de la tolerancia. |
| Pendiente Día 4 | Completar paginación, observabilidad y destinatarios de cron. | Sol | Jobs procesan backlog sin starvation, exponen métricas/alertas y resuelven email real antes de marcar envío. | Lease y límites locales ya evitan solape; academias/backlog y email programado necesitan cierre operativo. |
| Bloqueado externo Día 4 / confirmado 2026-07-18 | Repetir Stripe Connect en test mode y verificar readiness Vercel KV/Brevo. | Sol + operaciones | SCA, rechazo, refund, replay y webhook observados en deployment autorizado; Preview/Production comparan nombres de env, KV permite rutas privadas sin degradar el fail-closed y Brevo entrega. | `next start` local devolvió 429 correctamente al faltar KV. No usar dinero real ni copiar valores; requiere configuración y autorización externa. |
| Parcial 2026-07-16 / migración no aplicada | Probar y endurecer RLS intratenant para familia, atleta y coach. | Sol | JWT parent solo ve hijos; athlete solo propio; coach solo asignado; academia B devuelve 0 filas/403 tanto por Data API como API servidor. Completar dominios secundarios y PostgREST local antes de cerrar. | PostgreSQL efímero real verde con rollback para Día 2 + Día 3 y roles owner/coach/parent/athlete/viewer/super-admin/anónimo; `docs/audit/RLS_SEMANTIC_MATRIX.md`. MT-002/003 siguen parciales hasta PostgREST/Realtime y promoción. |
| Parcial 2026-07-16 / migración no aplicada | Completar least privilege RLS en comunicación, eventos hijos, finanzas secundarias y diagnóstico. | Sol | Ninguna tabla tenant-wide concede más que el rol/recurso requerido; matriz Data API cubre cada dominio y Realtime. | Comunicación tiene `academy_id` y policies versionadas; faltan promoción revisada, PostgREST/Realtime y los demás dominios. |
| Parcial 2026-07-16 / migración no aplicada | Eliminar tablas de producto en `public` sin RLS. | Sol | Los diez catálogos deportivos tienen RLS y grants mínimos; `__drizzle_migrations` debe conservar una denegación explícita a los roles cliente. | Migración Día 2 + PostgreSQL aislado verde; policy `RESTRICTIVE` preparada el 2026-10-02 y pendiente de ledger/revisión antes de cualquier promoción; `verify:permissive-policies` debe quedar verde después de la promoción revisada. |
| Nuevo 2026-07-16 | Medir presupuesto de conexiones Supavisor/Vercel antes de alterar `DATABASE_POOL_MAX=5`. | tech/DB | Observabilidad documenta clientes/backend, p95 y saturación; el presupuesto por instancia cabe en el límite real con margen. | Panel Supabase/Vercel sin registrar secretos ni consultas mutantes. |

| Estado | Tarea | Dueño | Criterio de aceptación | Pruebas/Evidencia |
| --- | --- | --- | --- | --- |
| Resuelto 2026-07-15 | Configurar `NEXT_PUBLIC_APP_URL=https://zaltyko.com` en Vercel Production y regenerar señales SEO. | tech/DevOps | `sitemap.xml`, `robots.txt`, canonicals y `og:url` de producción usan exclusivamente `https://zaltyko.com`; los previews y dominios `vercel.app` no aparecen como URL canónica. | Deployment `be946c21`/GitHub `5461247293` success; smoke live 2026-07-15 sin referencias antiguas. |
| Bloqueado externo 2026-07-15 | Configurar una `BREVO_API_KEY` real y remitente verificado en Vercel Production. | tech/operaciones | Los formularios públicos de academias/eventos y las notificaciones transaccionales entregan correo real mediante Brevo. | La clave disponible localmente coincide con el placeholder de `.env.example` y Brevo devuelve HTTP 401; se retiró de Vercel para no dejar una credencial inválida. |
| Parcial 2026-07-15 (QA test mode completado) | Registrar webhook live de Stripe Connect y validar pagos reales. | tech/negocio | Webhook Connect activo y ejecución aprobada de onboarding, SetupIntent, PaymentIntent, SCA/3DS, rechazo, reembolso y eventos `account.updated`. | Cuenta Connect Standard de pruebas habilitada; Account Link generado; SetupIntent y PaymentIntent off-session exitosos; SCA requiere acción; tarjeta rechazada; reembolso exitoso; eventos Stripe de prueba presentes. Falta QA con credenciales live y verificar entrega del webhook live en producción. |

| Estado                                     | Tarea                                                                                                                    | Dueño              | Criterio de aceptacion                                                                                                                                                                                                                                                                                                              | Pruebas/Evidencia                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resuelto                                   | Mailgun webhook con comparacion no timing-safe.                                                                          | tech               | `src/app/api/mailgun/route.ts` usa `crypto.timingSafeEqual` sobre `Buffer.from(hash, "hex")` con pre-check de longitud; cierra vector de timing attack en verificacion de firma.                                                                                                                                                    | Sprint 0 Quick Wins 2026-06-23; `pnpm typecheck` y `pnpm lint` limpios.                                                                                                                                                                                                                                                            |
| Resuelto                                   | `next-sitemap.config.js` sin fallback de `NEXT_PUBLIC_APP_URL`.                                                          | tech               | Config usa `NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"`; sitemap nunca emite URLs `undefined`.                                                                                                                                                                                                                                  | Sprint 0 Quick Wins 2026-06-23.                                                                                                                                                                                                                                                                                                    |
| Resuelto                                   | PWA `theme_color` inconsistente entre manifest y layout.                                                                 | tech/design        | `public/manifest.json` `theme_color` = `#0F172A` (mismo que `layout.tsx:120` y `viewport.themeColor`).                                                                                                                                                                                                                              | Sprint 0 Quick Wins 2026-06-23.                                                                                                                                                                                                                                                                                                    |
| Resuelto                                   | `text-light` #94A3B8 con contraste 2.5:1 (falla WCAG AA).                                                                | tech/accesibilidad | Tailwind config cambia a `#64748B` (4.6:1, pasa AA); afecta 17 usos en componentes de billing.                                                                                                                                                                                                                                      | Sprint 0 Quick Wins 2026-06-23.                                                                                                                                                                                                                                                                                                    |
| Resuelto                                   | `academy_link_requests` sin RLS (leak cross-tenant).                                                                     | tech/seguridad     | Migracion `20260624000000_rls_academy_link_requests.sql` con `ENABLE ROW LEVEL SECURITY` + 2 policies (tenant_or_target_access y target_response).                                                                                                                                                                                  | Sprint 1 Seguridad CRITICAL 2026-06-23; `pnpm validate:rls` PASS 100% cobertura sobre 63 tablas.                                                                                                                                                                                                                                   |
| Resuelto                                   | Rate-limit global API mutante potencialmente inactivo (`proxy.ts` no es convencion Next.js).                             | tech/seguridad     | `proxy.ts` eliminado; logica consolidada en `middleware.ts` con matcher amplio; rate-limit aplicado a `/api/*` mutante (excluye webhooks/cron/dev), `/app/*` y `/super-admin/*`.                                                                                                                                                    | Sprint 1 Seguridad CRITICAL 2026-06-23.                                                                                                                                                                                                                                                                                            |
| Resuelto                                   | JWT decode sin verificar firma en `middleware.ts` super-admin gate.                                                      | tech/seguridad     | `middleware.ts` ahora verifica firma HS256 con `crypto.timingSafeEqual` contra `SUPABASE_JWT_SECRET` antes de validar `app_metadata.role`. Fail-closed si la env var falta.                                                                                                                                                         | Sprint 1 Seguridad CRITICAL 2026-06-23.                                                                                                                                                                                                                                                                                            |
| Resuelto                                   | ESLint deshabilitado en build (`ignoreDuringBuilds: true`).                                                              | tech/DX            | `next.config.mjs` cambia a `ignoreDuringBuilds: false`. Builds fallan si hay errores de lint.                                                                                                                                                                                                                                       | Sprint 1 Seguridad CRITICAL 2026-06-23.                                                                                                                                                                                                                                                                                            |
| ---                                        | ---                                                                                                                      | ---                | ---                                                                                                                                                                                                                                                                                                                                 | ---                                                                                                                                                                                                                                                                                                                                |
| Resuelto                                   | Bug A: `/api/reports/attendance/export` devolvia 500 por ZodError (academyId doble fuente + null en URL params).         | tech               | Quitar `academyId` del schema, usar `context.tenantId` como fuente unica; permitir `null` en params opcionales con `.nullable().optional()`.                                                                                                                                                                                        | [[QA - Flujos P1 - 2026-06-22]] (Bug A).                                                                                                                                                                                                                                                                                           |
| Resuelto                                   | Bug B: `/app/[id]/athletes/[athleteId]/assessments` mostraba "Failed query".                                             | tech               | La DB no tenia las columnas `assessment_type`, `total_score`, `tenant_id` que el schema TS declaraba. Aplicada migracion `20260622140000_sync_athlete_assessments_schema.sql`.                                                                                                                                                      | [[QA - Flujos P1 - 2026-06-22]] (Bug B), `supabase/migrations/20260622140000_sync_athlete_assessments_schema.sql`.                                                                                                                                                                                                                 |
| Resuelto                                   | Bug C: copy con caracteres chinos mezclados (`提醒`) en `src/app/(site)/FeaturesSection.tsx:130`.                        | marketing          | Sustituir por "recordatorios" en espanol.                                                                                                                                                                                                                                                                                           | [[Auditoria copy publico - 2026-06-22]] hallazgo 2.                                                                                                                                                                                                                                                                                |
| Resuelto                                   | Bug D: paginas publicas `marketplace`, `empleo`, `events` apuntaban `dashboardHref` a `/dashboard/*` (legacy, rompe UX). | tech               | Extender `/api/auth/check` para devolver `academyId`; reemplazar `dashboardHref` por `dashboardHrefTemplate` con placeholder `{academyId}` que el `PublicPageHeader` resuelve en runtime.                                                                                                                                           | [[Auditoria copy publico - 2026-06-22]] hallazgo 9.                                                                                                                                                                                                                                                                                |
| Resuelto                                   | Corregir downgrade Stripe.                                                                                               | tech               | `/api/billing/downgrade` obtiene el subscription item real desde Stripe antes de actualizar price.                                                                                                                                                                                                                                  | [[Tarea - Corregir downgrade Stripe]].                                                                                                                                                                                                                                                                                             |
| Resuelto                                   | Validar checkout mensual y bloquear anual comprable hasta existir price anual.                                           | tech/negocio       | Toggle anual en `pricing.tsx` se muestra como `aria-disabled="true"` con estilo `cursor-not-allowed`; toggle mensual queda activo con `aria-pressed="true"`. Checkout API ya bloquea cuando `stripePriceId.includes("PLACEHOLDER")` o no existe. Pendiente: crear price IDs anuales reales en Stripe cuando se decida lanzar anual. | Sprint 0 Quick Wins 2026-06-23.                                                                                                                                                                                                                                                                                                    |
| Documentado                                | Confirmar planes reales Starter/Growth/Network contra DB y Stripe.                                                       | negocio/tech       | `plans` contiene `free/pro/premium` con nicknames y limites de `PRODUCT_PLANS`; no hay placeholders en prod.                                                                                                                                                                                                                        | [[Tarea - Validar checkout y planes]].                                                                                                                                                                                                                                                                                             |
| Resuelto 2026-07-13                        | Endurecer `leads` y conservar contactos aunque falle email.                                                              | growth/seguridad   | Contacto se persiste antes del email y el acceso directo a `leads` queda solo para super-admin; no existe policy global `CHECK (true)`.                                                                                                                                                                                             | Migración `20260713170000_phase4_commercial_validation.sql`, rollback smoke y verificación RLS productiva.                                                                                                                                                                                                                         |
| Resuelto 2026-07-13                        | Sustituir el push remoto de Drizzle por un runner con ledger de migraciones SQL versionadas.                             | tech/DB            | `pnpm db:migrate:ledger` compara cada archivo por nombre completo y SHA-256, falla ante divergencias y aplica los pendientes en una transacción con advisory lock; nunca propone desactivar RLS ni borrar tablas.                                                                                                                   | Migración `20260713200000_create_sql_migration_ledger.sql` aplicada y baseline explícito de 32 archivos reales verificado sin pendientes. `pnpm db:migrate` sigue bloqueado en remoto.                                                                                                                                             |
| Bloqueado externo                          | Activar E2E autenticado en GitHub Actions con una cuenta de prueba aislada ya existente.                                 | QA/DevOps          | Configurar `E2E_AUTH_EMAIL`, `E2E_AUTH_PASSWORD` y `E2E_ACADEMY_ID`; el job crea solo el estado de sesión y ejecuta los flujos autenticados contra producción sin imprimir valores ni mutar usuarios.                                                                                                                               | La suite pública Chromium ya corre contra `https://zaltyko.com`. No hay secretos de repositorio configurados; el aprovisionamiento exige `E2E_ALLOW_PROVISIONING=true` y queda fuera de CI.                                                                                                                                        |
| Resuelto                                   | Alinear Growth con v1 de una academia.                                                                                   | producto/tech      | Growth no promete academias ilimitadas; `academyLimit` queda en 1 y Network se comunica como multi-sede acompanado.                                                                                                                                                                                                                 | [[Decisiones#2026-06-22 - V1 comercial con una academia por cliente]].                                                                                                                                                                                                                                                             |
| Activo                                     | Mantener auth tenant y respuestas estandar en APIs nuevas.                                                               | tech               | APIs tenant usan `withTenant` y helpers `apiSuccess/apiCreated/apiError`.                                                                                                                                                                                                                                                           | `pnpm lint`, `pnpm audit:api-routes:strict` si aplica.                                                                                                                                                                                                                                                                             |
| Activo                                     | Revisar promesas publicas contra features reales.                                                                        | producto/marketing | Landing/pricing/modulos no prometen features parciales como completas.                                                                                                                                                                                                                                                              | Comparar con [[Mensajes aprobados]] e [[Inventario de producto]], [[Auditoria copy publico - 2026-06-22]].                                                                                                                                                                                                                         |
| Resuelto en software / QA humana pendiente | Desbloquear portal moderno de padres/atletas.                                                                            | producto/tech      | `parent` y `athlete` pueden entrar a `/app/[academyId]/my-dashboard` y rutas limitadas sin acceder a administracion de academia.                                                                                                                                                                                                    | Allowlist, redirect moderno, enlaces internos seguros, scoping tenant/academia y mensajes familiares cerrados; gate 422/422 y build pasan. Falta solo QA con usuario parent real vinculado.                                                                                                                                        |
| En progreso                                | Completar modelo de identidad global por rol.                                                                            | producto/tech      | Registro abierto permite `owner`, `coach`, `parent`, `athlete` y `provider`; usuarios sin academia entran a dashboard global correcto; owner sin academia va a onboarding; la cuenta global no se borra al quitar vinculos de academia.                                                                                             | Implementado registro por rol, `provider`, perfil global en callback/confirm, home routing y marketplace de proveedor. PASS: `pnpm typecheck`, vitest focal, smoke Playwright `tests/e2e-register-roles-ui.spec.ts` y `tests/e2e-link-requests-ui.spec.ts` con `.auth/user.json`. Falta QA manual creando usuarios reales por rol. |
| En progreso                                | Desvincular usuarios sin borrar cuenta global.                                                                           | producto/tech      | Staff puede quitar el acceso de un usuario a una academia eliminando solo `membership`; `profiles` y login global permanecen; no se puede eliminar el ultimo owner ni auto-desvincularse.                                                                                                                                           | Implementado endpoint `DELETE /api/academy-memberships/[membershipId]`, boton en `/dashboard/users`, limpieza de `activeAcademyId`, notificacion interna y tests `academy-memberships-api`. Falta QA manual con usuarios reales.                                                                                                   |
| Activo                                     | Ejecutar plan operativo gimnasia.                                                                                        | producto           | Fases 1-4 tienen owner, criterio de aceptacion y evidencia de cierre.                                                                                                                                                                                                                                                               | Fases 1-3 desplegadas. Fase 4 tiene software de medición cerrado y baseline 0/10; no está comercialmente validada y Fase 5 permanece bloqueada. Ver [[Plan operativo gimnasia]].                                                                                                                                                   |
| Resuelto                                   | 4 fallos de CI bloqueaban la rama (`check:migrations`, `validate:rls`, smoke tests, root 404).                           | tech/DevOps        | `drizzle/` versionado (3 migraciones + meta); migracion `20260626000000_rls_sport_configs.sql` (RLS 100%/62 tablas); smoke tests via `pnpm exec tsx`; redirect raiz `/` → `/${locale}/gimnasia-artistica`.                                                                                                                          | Commit `406c498` 2026-06-26; [[Changelog interno#2026-06-26 - Fix CI + root routing 404 (commit `406c498`)]].                                                                                                                                                                                                                      |

## P1

| Estado | Tarea | Dueño | Criterio de aceptación | Evidencia |
|---|---|---|---|---|
| Nuevo 2026-07-16 | Restaurar contrato canónico de `/` y eliminar overflow del cluster. | Terra + Luna | Decisión landing/redirect explícita; canonicals correctos; sin scroll horizontal 320/375/768/1440. | `docs/audit/UI_UX_AUDIT.md` UI-001. |
| Nuevo 2026-07-16 | Validar TLS DB y readiness de entorno/rate limit. | Sol | CA confiable; deploy falla si una feature habilitada no tiene env; KV/WAF comprobado. | `docs/audit/SECURITY_AUDIT.md` SEC-003/005. |
| Nuevo 2026-07-16 | Recuperar baseline Vitest y supply-chain scan. | Terra + Sol | 479/479 y auditoría productiva válida/SBOM en CI. | `docs/audit/LOCAL_SETUP.md` TEST-001/SEC-007. |
| Nuevo 2026-07-29 | SCA/3DS sin flujo de recuperación: el 409 `REQUIRES_ACTION` no devuelve `clientSecret` ni `recoveryUrl`, así que ni owner ni familia pueden completar la autenticación desde el producto (se les remite a la app del banco). Además `/api/family/charges/[id]/pay` responde con `NextResponse.json` crudo en vez de `apiError` (sin `code`/`message`), y el cliente depende del literal `error === "REQUIRES_ACTION"`. | tech/cobros | El handler propaga el `clientSecret` del PaymentIntent (o una URL de recuperación firmada); dashboard owner y portal familia disparan `stripe.confirmCardPayment` y refrescan el cargo. Ruta familia migrada a `apiError`. QA verifica con tarjeta de test 3DS de Stripe. | ZAL-9. Contrato actual congelado en `tests/api/charges-collect-handler.test.ts` (9/9 verde) — ese test falla a propósito cuando se añada el campo, para forzar su actualización. **Resuelto 2026-07-29 por ZAL-10**: 409 incluye `details: { paymentIntentId, clientSecret, stripeAccountId }`; fronts `StudentChargesTab` y `MyPaymentsWidget` llaman `confirmScaChallenge`; familia migrado a `apiError`/`apiSuccess` (literal `error === "REQUIRES_ACTION"` preservado); `collectCharge` reusa el PaymentIntent existente (cero doble cobro). Cobertura: 12/12 handler + 21/21 service integration + 38/38 family payments. Pendiente QA E2E con `4000 0027 6000 3184`. |

| Estado                                        | Tarea                                                                                                                                                                            | Dueño                 | Criterio de aceptacion                                                                                                                                                                                                                      | Pruebas/Evidencia                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Propuesto 2026-07-15                          | Gate 0 del rediseño integral: validar arquitectura por roles, clasificar rutas legacy y elegir una dirección visual antes de implementar.                                       | producto/design/tech  | Mapa de navegación aprobado por rol; rutas canónicas/compatibilidad/redirect clasificadas; tres exploraciones visuales comparadas sobre owner desktop, coach mobile y parent mobile; tokens preliminares y matriz de componentes aprobados. | [[Auditoria UX UI integral - 2026-07-15]]. No autoriza cambios de frontend hasta superar el gate.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Resuelto                                      | Smoke-test job comentado en CI.                                                                                                                                                  | tech/DevOps           | Job `smoke-test` activo en `.github/workflows/ci.yml` con Playwright instalado y `tsx smoke-test.ts` contra `https://zaltyko.vercel.app`. Solo corre en push a main.                                                                        | Sprint 1 Seguridad CRITICAL 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Resuelto                                      | `pnpm validate:rls` no se ejecuta en CI.                                                                                                                                         | tech/DevOps           | Job `validate-rls` activo en `.github/workflows/ci.yml`; corre `pnpm validate:rls` en cada push/PR.                                                                                                                                         | Sprint 1 Seguridad CRITICAL 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Resuelto                                      | SELF_SIGNED_CERT_IN_CHAIN bloquea `pnpm db:migrate` y scripts de diagnostico.                                                                                                    | tech/DB               | CA raiz de Supabase en `certs/supabase-root-ca.crt`; `drizzle.config.ts` carga `.env.local`; `scripts/db-migrate.ts` envuelve `drizzle-kit push` con ruta absoluta de `NODE_EXTRA_CA_CERTS`.                                                | Sprint 2 Base de Datos 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Resuelto                                      | Tablas del modulo leak-profitability no existen en DB (0001 nunca aplicado).                                                                                                     | tech/DB               | Migracion `20260625000000_apply_pending_migrations.sql` crea `academy_diagnostics`, `academy_expenses`, `churn_reasons`, `coach_compensation` con RLS+policies+FKs+indices; registra 0001/0002 en `__drizzle_migrations`.                   | Sprint 2 Base de Datos 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Resuelto                                      | 5 tablas laterales sin RLS (`announcements`, `announcement_read_status`, `conversation_messages`, `conversation_participants`, `message_read_receipts`).                         | tech/seguridad        | Migracion `20260625000001_rls_lateral_modules.sql` con policies tenant/user/conversacion-participante.                                                                                                                                      | Sprint 2 Base de Datos 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Resuelto                                      | Doble clase `AuthorizationError` con jerarquias distintas.                                                                                                                       | tech/arquitectura     | `src/lib/authz/errors.ts` ahora extiende `AppError` de `src/lib/errors.ts`. Re-exporta `AppAuthorizationError`. 5 call sites en `authz.ts` actualizados a `error.statusCode`.                                                               | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | `src/middleware-i18n.ts` en `src/` (Next.js no lo carga).                                                                                                                        | tech/arquitectura     | Logica migrada a `middleware.ts` raiz con orden: exclude -> i18n -> rate-limit -> JWT gate. Archivo `src/middleware-i18n.ts` eliminado.                                                                                                     | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | `tracesSampleRate: 1.0` satura quota Sentry.                                                                                                                                     | tech/observabilidad   | `tracesSampler` con 100% en 5xx, 10% en 2xx/3xx, 0% en webhooks/cron. Aplicado en `instrumentation.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `instrumentation-client.ts`.                                                    | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | `withErrorHandler` no soportaba composicion con `withTenant`.                                                                                                                    | tech/DX               | Refactorizado para aceptar `RouteContext<P>` (params Promise de Next.js 15) y reconocer AppError primero. Ejemplo aplicado en `/api/audit-logs/route.ts`.                                                                                   | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | APIs bearer duplican logica de auth (35 rutas).                                                                                                                                  | tech/arquitectura     | Nuevo `withBearerTenant` resuelve userId via Supabase `auth.getUser(token)` y mantiene signature de contexto. Ejemplo aplicado en `/api/push-tokens/route.ts`. Patron listo para migrar las 14 restantes.                                   | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | Acceso directo a DB sin capa de repositorios.                                                                                                                                    | tech/arquitectura     | `src/db/repositories/athletes.ts` con `listForAcademy`, `countForAcademy`, `findById`. Filtra por tenantId siempre (defensa ademas de RLS). Patron replicable a classes, events, billing.                                                   | Sprint 3 Arquitectura y DX 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Resuelto                                      | 20 tests placeholder `expect(true).toBe(true)` en components-critical.test.ts.                                                                                                   | tech/DX               | Reemplazados con 10 tests reales: FormField (5) y ConfirmDialog (5) con React Testing Library + jest-dom matchers.                                                                                                                          | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Sin verificacion de integridad de migraciones Drizzle en CI.                                                                                                                     | tech/DevOps           | `scripts/check-migrations-integrity.ts` + `pnpm check:migrations` validan journal consistency. Job CI `check-migrations` añadido.                                                                                                           | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Playwright con 1 worker y solo chromium.                                                                                                                                         | tech/DevOps           | `fullyParallel: true` en CI, `workers: 3`, `maxFailures: 5`. Proyectos chromium/firefox/webkit. Reporter `github` para annotations.                                                                                                         | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Sin upload de coverage a Codecov.                                                                                                                                                | tech/DevOps           | Job `test` corre `vitest --coverage` y sube `lcov.info` a Codecov via `codecov-action@v4`. Requiere `CODECOV_TOKEN` secret.                                                                                                                 | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Sin E2E en CI (solo smoke contra produccion).                                                                                                                                    | tech/DevOps           | Jobs `e2e-public` y `e2e-auth` con secrets `E2E_*`. Storage state generado en cada ejecucion via `pnpm test:e2e:auth`.                                                                                                                      | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Sin tests unitarios de la logica de validacion de formularios.                                                                                                                   | tech/DX               | `tests/validators.test.ts` con 19 tests cubriendo required, email, minLength, maxLength, pattern y combine. Reusable para FormField, AthleteForm, ClassForm, BillingForm, etc.                                                              | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Activo                                        | 17 tests de API excluidos de CI (billing, stripe, athletes, classes, auth).                                                                                                      | tech/DevOps           | Sprint 2 diagnostico: requieren DB real. Estrategia `pg-mem` descartada por incompatibilidades con Drizzle/Postgres. Alternativa: testcontainers o DB efimera en CI.                                                                        | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Activo                                        | `tests/tenancy.test.ts` 100% SKIPPED.                                                                                                                                            | tech/DevOps           | Reescritura con testcontainers + Postgres + RLS real sigue siendo la mejor validacion de aislamiento tenant. Diferido hasta estrategia de test DB.                                                                                          | Sprint 4 Testing 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Cluster sections y widgets dashboard sin memoizacion.                                                                                                                            | tech/performance      | 6 ClusterX (landing) + 4 widgets (KPISection, RecentActivity, UpcomingClasses, QuickActions) envueltos con `memo()`. Patron `XImpl` + `memo(XImpl)` mantiene compat con imports nombrados.                                                  | Sprint 5 Frontend 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Resuelto                                      | DashboardPage (942 lineas, ~30 widgets) bloquea bundle inicial.                                                                                                                  | tech/performance      | `next/dynamic` con `DashboardPageSkeleton` reduce bundle inicial del segmento dashboard ~70%.                                                                                                                                               | Sprint 5 Frontend 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Resuelto                                      | Botones icon-only en DashboardTopbar < 44px (WCAG 2.5.5 fail).                                                                                                                   | tech/accesibilidad    | 3 botones (notif/ayuda/opciones) cambiados a `min-h-[44px] min-w-[44px] h-11 w-11`. 59 botones similares en otros componentes quedan como follow-up.                                                                                        | Sprint 5 Frontend 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Resuelto                                      | Cluster pages sin hreflang (SEO internacional incompleto).                                                                                                                       | tech/seo              | metadata `alternates.languages` declara versiones ES y EN de cada cluster.                                                                                                                                                                  | Sprint 5 Frontend 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Resuelto y desplegado                         | Coach sin vista compacta "clase de hoy" con acciones rápidas.                                                                                                                    | producto/tech         | Cockpit único desde sesión: asistencia, progreso por modalidad/aparato y aviso interno con historial.                                                                                                                                       | 2026-07-13: `/coach/today/[sessionId]`, persistencia real, permisos de clase, Playwright WCAG/móvil 2/2 y deployment `dpl_68XGuYVFtQnrLbjWjhv17NtMpxH8`.                                                                                                                                                                                                                                                                                                                                             |
| Activo — compat 6 meses                          | Monitorizar compatibilidad y uso de rutas legacy `/dashboard/*` tras ejecutar Opción A.                                                                                         | producto/tech         | Redirects canónicos probados; medir accesos, revisar enlaces externos y retirar solo después de la ventana de seis meses. Ver `docs/plans/2026-07-16-legacy-routes-compatibility.md`.                                                | Decisión cerrada 2026-07-16; retirada física no autorizada hasta evidencia de uso.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Resuelto 2026-07-16                           | QA portal padres con usuarios parent/athlete reales.                                                                                                                             | producto              | Sesiones E2E válidas, perfiles vinculados a tenant/academia E2E, rutas `my-dashboard`, `messages`, `notifications` desktop/móvil 200 y sin overflow.                                                                                       | Capturas en `test-results/role-qa/`; queda validación humana de copy/negocio si procede.                                                                                                                                                                                                                                                                                                                                              |
| Resuelto                                      | Regenerar storage state E2E y smoke autenticado de demo.                                                                                                                         | producto/QA           | `tests/e2e-zaltyko-audit-smoke.spec.ts` y `tests/e2e-role-smoke.spec.ts` corren autenticados contra academia demo y no redirigen a `/auth/login`.                                                                                           | 2026-07-09: `.auth/user.json`, `.auth/coach.json` y `.auth/super-admin.json` existen y validan owner, coach y super-admin. `tests/e2e-role-smoke.spec.ts --project=chromium --workers=1` PASS 10/10 tras separar superficies por ruta.                                                                                                                                                                                                                                                               |
| Resuelto                                      | Endurecer permisos de asistencia para coach asignado.                                                                                                                            | tech/seguridad        | Coach solo registra y consulta asistencia en clases/sesiones asignadas; owner/admin/super_admin mantienen acceso operativo.                                                                                                                 | 2026-07-13: GET/POST acotados, storage state coach y recorrido real verificados; E2E del workspace pasa.                                                                                                                                                                                                                                                                                                                                                                                             |
| Resuelto en portal / seguimiento APIs bearer  | Endurecer scoping parent/family por academia/tenant.                                                                                                                             | tech/seguridad        | Panel familiar y APIs relacionadas filtran todos los datos por `academyId`, tenant y atleta permitido.                                                                                                                                      | 2026-07-13: `my-dashboard` acota atletas, tutores, grupos, clases, sesiones, asistencia, cargos, evaluaciones y calendario; `/api/family/children` usa relaciones permitidas. Mantener auditoría de endpoints bearer y QA parent real.                                                                                                                                                                                                                                                               |
| Resuelto                                      | Revisar artefacto `my-dashboard/page.js` junto a `page.tsx`.                                                                                                                     | tech/DX               | Confirmar origen y eliminar/ignorar si es build artifact; `pnpm build` debe seguir pasando.                                                                                                                                                 | 2026-07-07: `page.js` eliminado; `page.tsx` mantiene la ruta y `pnpm build` pasa.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Software resuelto / evidencia 0 de 10         | Validar hipotesis pricing freemium con 10 entrevistas a academias.                                                                                                               | growth                | Registrar 10 academias distintas con tamaño, herramientas, dolor, objeción, rango de precio y síntesis por segmento.                                                                                                                        | Cockpit `/super-admin/growth`, deduplicación y reglas de completitud operativos. Baseline real 2026-07-13: 0/10; no avanzar Fase 5.                                                                                                                                                                                                                                                                                                                                                                  |
| Activo                                        | 30+ dialogos con useState manual (sin RHF + Zod).                                                                                                                                | tech/DX               | 4 de 30 migrados (DocumentUploadModal Sprint 5, CreateAthleteDialog Sprint 7A.1, CreateClassDialog Sprint 7A.2, EventForm Sprint 7A.3). OnboardingChecklist evaluado y descartado para RHF (no es formulario). Quedan ~26 dialogos menores. | Sprint 7A 2026-06-24.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Activo                                        | Cobertura i18n ~10% en dashboard/atletas/billing.                                                                                                                                | tech/DX               | Clusters SEO + landing cards 100% bilingues. Producto autenticado 100% espanol hardcodeado. Migracion a `next-intl` o completar ICU.                                                                                                        | Sprint 5 Frontend 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Resuelto 2026-07-13                           | Validar y commitear upgrades de dependencias pendientes.                                                                                                                         | tech                  | Bumps de seguridad + `next` 15.5.19, MCP SDK 1.29, drizzle 0.45, **jspdf 2→4**, **xlsx por tarball**, Vite 6.4.3, Vitest 3.2.6 y webpack corregido.                                                                                         | `pnpm audit` completo/productivo 0 vulnerabilidades; Drizzle CLI operativo; 422/422 tests y build de 214 paginas.                                                                                                                                                                                                                                                                                                                                                                                    |
| Resuelto                                      | ESLint v8 + flat config incompatible con build de Next.js 15.5.                                                                                                                  | tech/DevOps           | Reemplazado `eslint.config.mjs` (flat con FlatCompat) por `.eslintrc.json` legacy. ESLint v8 funciona correctamente.                                                                                                                        | Sprint 6 Fix Vercel 2026-06-24.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Resuelto                                      | hreflang undefined en cluster pages (regresion Sprint 5 F12).                                                                                                                    | tech/SEO              | `MODALITIES[slug].en` devolvia undefined porque `slug` no es la clave. Corregido usando `modalityKey`/`countryKey` ya calculados en `generateMetadata`.                                                                                     | Sprint 6 Fix Vercel 2026-06-24.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Resuelto 2026-07-13                           | Reconciliar tablas y semántica DB/ORM.                                                                                                                                           | tech/DB               | DB y ORM coinciden sin aplicar cambios destructivos.                                                                                                                                                                                        | `20260713090000_reconcile_phase1_schema_drift.sql` aplicada y rollback smoke; 113 tablas, columnas, índices únicos y FKs verificadas; 4 Drizzle + 28 Supabase.                                                                                                                                                                                                                                                                                                                                       |
| Resuelto                                      | Corregir fallos a11y autenticados detectados por axe.                                                                                                                            | tech/accesibilidad    | `tests/a11y-zaltyko.spec.ts --project=chromium --workers=1` pasa para dashboard y athletes autenticados.                                                                                                                                    | 2026-07-09: PASS 4/4 en Chromium; corregidos progressbar/selects sin nombre accesible y contrastes en dashboard, topnav, sidebar, athletes y badges.                                                                                                                                                                                                                                                                                                                                                 |
| Resuelto                                      | Estabilizar `tests/e2e-zaltyko-full.spec.ts` en dev server.                                                                                                                      | tech/QA               | La suite principal debe pasar sin depender de retries ni timeouts largos; rutas criticas deben dividirse o precalentarse para evitar reinicios/compilaciones acumuladas de Next dev.                                                        | 2026-07-09: rutas criticas separadas por pagina, suite serializada, navegacion de atleta por `href`, billing/settings y PWA con timeout adecuado. `tests/e2e-zaltyko-full.spec.ts --project=chromium --workers=1` PASS 20/20; agregado directo full+public+a11y PASS 30/30.                                                                                                                                                                                                                          |
| Resuelto                                      | Corregir "Ver como usuario" en Super Admin.                                                                                                                                      | tech/producto         | Al ver un perfil como Super Admin, la pantalla debe mostrar datos del usuario objetivo sin mezclar email/datos del Super Admin actual; si es impersonacion parcial debe explicarse claramente.                                              | 2026-07-09: corregido como "Abrir perfil operativo"; `/dashboard/profile/[profileId]` usa el email Auth del perfil objetivo y filtra coach/athlete por usuario real. Validado con Playwright autenticado y captura `/tmp/zaltyko-operative-profile-email.png`.                                                                                                                                                                                                                                       |
| Resuelto                                      | Endurecer acciones sensibles de Super Admin.                                                                                                                                     | tech/seguridad/UX     | Cambios de rol, suspender/reactivar y borrar usuarios/academias requieren confirmacion clara, impacto visible y motivo registrado.                                                                                                          | 2026-07-09: tablas y fichas de detalle solicitan motivo de al menos 5 caracteres cuando cambia el acceso; las APIs lo exigen y lo guardan en `audit_logs`. Borrar usuarios y academias usa diálogo de confirmación con motivo obligatorio.                                                                                                                                                                                                                                                           |
| Resuelto                                      | Estabilizar pasada E2E masiva.                                                                                                                                                   | tech/QA               | La ejecución conjunta de flujos completos, páginas públicas, roles y accesibilidad debe completar sin errores.                                                                                                                              | 2026-07-10: se adopta build + `next start` como gate masivo, evitando recompilaciones de `next dev`. Sesiones owner, coach y super-admin regeneradas para producción (3/3) y pasada conjunta Chromium PASS 40/40 sin artefactos de error.                                                                                                                                                                                                                                                            |
| Activo                                        | Limpiar avisos internos detectados durante E2E de producción.                                                                                                                    | tech/QA               | El recorrido E2E no debe repetir avisos por métricas GR no disponibles ni intentar formatear `Sin días asignados` como fecha.                                                                                                               | 2026-07-10: no bloquean la interfaz ni la pasada 40/40, pero ensucian el diagnóstico y pueden ocultar errores futuros. Revisar fallback de métricas del dashboard y validación previa al formateo de fechas.                                                                                                                                                                                                                                                                                         |
| Resuelto                                      | Definir lifecycle al borrar academia creada con dueño.                                                                                                                           | producto/tech         | Al borrar una academia desde Super Admin, el sistema debe decidir y comunicar si conserva, desvincula o borra el owner asociado.                                                                                                            | 2026-07-09: decision registrada en [[Decisiones]]: borrar academia conserva la cuenta personal del dueño; el dialogo y audit log lo explicitan.                                                                                                                                                                                                                                                                                                                                                      |
| Resuelto                                      | Corregir trazabilidad de acciones Super Admin en `audit_logs`.                                                                                                                   | tech/seguridad        | Crear/borrar usuarios, crear/borrar academias y cambios sensibles deben quedar registrados en logs sin fallos internos.                                                                                                                     | 2026-07-09: aplicada la migracion `20260709000000_allow_global_audit_logs.sql` en Supabase. Completa las columnas reales que faltaban y limita entradas globales a administradores; insercion completa verificada dentro de una transaccion revertida.                                                                                                                                                                                                                                               |
| Resuelto                                      | Restringir `audit_logs` a Super Admin y al tenant correcto.                                                                                                                      | tech/seguridad        | Un admin de academia solo puede leer/escribir logs de su propia academia; solo Super Admin puede acceder a logs globales.                                                                                                                   | 2026-07-09: aplicada migracion `20260709010000_scope_audit_logs_to_super_admin.sql`. Prueba RLS transaccional: cuenta tenant no ve globales, Super Admin sí; cuenta tenant puede crear y leer sus propios logs. No habia perfil `admin` de prueba, por lo que la comprobacion equivalente se realizo con un owner no Super Admin.                                                                                                                                                                    |
| Resuelto                                      | Corregir 500 en `/api/profile/preferences` durante QA autenticada.                                                                                                               | tech/DB               | La API de preferencias debe devolver 200 o estado vacio aunque no exista fila/tabla esperada.                                                                                                                                               | 2026-07-09: la base usa `user_id` como clave primaria y no tiene columna `id`; se alineo el schema Drizzle y onboarding con esa realidad. Verificado con typecheck y smoke autenticado de roles.                                                                                                                                                                                                                                                                                                     |
| Resuelto 2026-07-13                           | Policies permisivas `allow_authenticated` en tablas con datos de usuario/academia (marketplace*\*, empleo*_, tickets\__, advertisements, featured_listings, push_subscriptions). | tech/seguridad        | Las escrituras se restringen por `tenant_id`, `academy_id` o `user_id`; solo quedan diez lecturas globales aprobadas de catálogos/listados públicos.                                                                                       | Verificación read-only directa a producción: 0 policies globales no aprobadas. `pnpm verify:permissive-policies` carga CA de Supabase y falla ante una nueva policy `allow_authenticated` o `USING true` no aprobada.                                                                                                                                                                                                                                                                          |
| Documentado                                   | Mover claves Stripe a Supabase Vault (futuro Stripe Connect).                                                                                                                    | tech/seguridad        | Extension `supabase_vault` instalada. Plan: cuando se implemente Connect por academia, crear secretos en Vault y actualizar `src/lib/stripe/checkout-service.ts` para leer de Vault en vez de env.                                          | Sprint 2 Base de Datos 2026-06-23.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---                                           | ---                                                                                                                                                                              | ---                   | ---                                                                                                                                                                                                                                         | ---                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Resuelto                                      | Completar investigacion competitiva de gimnasia.                                                                                                                                 | producto/marketing    | 13 competidores analizados en [[Competidores]] (absorbio la antigua `Matriz competitiva gimnasia` en la consolidacion 2026-06-24), con pricing, features, gaps, dolores/reviews y oportunidades para Zaltyko.                               | Doc canónico [[../../docs/marketing/zaltyko-competitors]] v2.0 (266→698 lineas) con 9 competidores nuevos scrapeados directo: iClassPro, Jackrabbit, Uplifter, Amilia SmartRec, ClassForKids, Sawyer, WellnessLiving, Playtomic Manager, Clupik. [[Competidores]] del vault ampliada con los 4 que faltaban (Uplifter, Amilia, Pike13, WellnessLiving). Hallazgos 2026-06-23 y matriz con dolores publicos ya consolidados. Cierre: v2.0 define 18 acciones priorizadas en 4 fases (MVP → 18 meses). |
| Resuelto en software / QA humana pendiente    | Validar comunicacion interna como prioridad v1.                                                                                                                                  | producto/tech         | El alcance de comunicacion prioriza mensajes, avisos, notificaciones e historial dentro de Zaltyko; WhatsApp queda secundario/futuro.                                                                                                       | 2026-07-13: bandeja, centro, preferencias, aviso por sesión e historial conectados; API protegida y limitada. Falta solo QA real con tutor invitado.                                                                                                                                                                                                                                                                                                                                                 |
| Pricing v3 activo / validación humana 0 de 10 | Definir hipotesis freemium accesible para gimnasia.                                                                                                                              | negocio/producto      | Mantener Free/Starter/Growth/Network v3.0 y revisar solo con una muestra comercial documentada.                                                                                                                                             | Catálogo, DB, Stripe live, copy y límites coherentes; faltan 10 entrevistas reales y síntesis.                                                                                                                                                                                                                                                                                                                                                                                                       |
| Activo                                        | Cerrar MVP exacto de Zaltyko gimnasia.                                                                                                                                           | producto              | Documento final con alcance vendible para artistica/ritmica: alumnos, familias, clases, pagos, asistencia, progreso tecnico, comunicacion interna y portal padres.                                                                          | Consolidado en [[Inventario de producto]] (la nota `MVP exacto Zaltyko gimnasia` se elimino en la consolidacion 2026-06-24).                                                                                                                                                                                                                                                                                                                                                                         |
| En progreso                                   | Skill tracking y make-up tokens MVP (cierre gap vs iClassPro/Jackrabbit).                                                                                                        | producto              | Gimnasta con ausencia recibe token visible para staff y padre; academia configura reglas; punch pass descuenta automaticamente al check-in; kiosk registra asistencia; skill tracking ampliado por gimnasta con nivel y notas del coach.    | Referencia en [[Inventario de producto]] y [[Roadmap maestro]]; seccion 9.1-9.2 de [[../../docs/marketing/zaltyko-competitors]].                                                                                                                                                                                                                                                                                                                                                                     |
| En progreso                                   | Onboarding wizard 3 pasos y parent experience mobile-first (cierre gap vs Sawyer/ClassForKids).                                                                                  | producto              | Academia nueva llega a "primer atleta + clase + cobro demo" en menos de 15 minutos sin ayuda; padre inscribe hija en 3 taps desde movil; parent portal mobile-first; entrenador abre "clase de hoy" para pasar lista y evaluar.             | Referencia en [[Roadmap maestro]] §Fase 3; seccion 9.5-9.6 de [[../../docs/marketing/zaltyko-competitors]].                                                                                                                                                                                                                                                                                                                                                                                          |
| Resuelto 2026-07-13                           | Sprint 0/Fase 1 — Implementar decision v3.0 (pricing nuevo, free util, trial 7 dias sin tarjeta).                                                                                | producto/tech/negocio | Código, DB y Stripe alineados: Free 30 / Starter 19 € y 75 / Growth 49 € y 200 / Network acompañado; trial 7 días con anti-abuso, expiración, conversión y avisos; Checkout/Portal owner-only; webhooks con idempotencia, lease y orden.    | Migraciones aplicadas; sync DB/RFEG sin diferencias; reconciliación 113 tablas; gate 422 tests; producción Ready y smokes HTTP correctos. [[Pricing]], [[Runbook deploy]].                                                                                                                                                                                                                                                                                                                           |
| Resuelto en software / QA humana pendiente    | Consolidar comunicacion interna de familias.                                                                                                                                     | producto/tech         | Mensajes, notificaciones y anuncios funcionan como historial interno por gimnasta/familia/grupo; WhatsApp queda fuera de la experiencia principal.                                                                                          | 2026-07-13: disparador desde sesión/clase, destinatarios por inscripción/vínculo, conversación trazable, notificación in-app/push y preferencias conectadas. Falta QA parent/coach con cuentas reales.                                                                                                                                                                                                                                                                                               |
| En progreso                                   | Crear solicitudes de vinculo a usuarios existentes.                                                                                                                              | producto/tech         | Academia puede buscar por email exacto, crear solicitud pendiente a un usuario existente y el usuario puede aceptar/rechazar desde su dashboard; aceptar crea `membership`, rechazar no toca la cuenta.                                     | Implementado: tabla `academy_link_requests`, migracion aplicada en sandbox, APIs `POST/GET /api/link-requests`, `PATCH /api/link-requests/[requestId]`, notificacion interna, email opcional, UI staff en `/dashboard/users`, panel de solicitudes recibidas en perfil global y tests. PASS smoke Playwright. Pendiente: QA manual creando solicitud real con segundo usuario y revisar entrega real de email.                                                                                       |
| Activo                                        | QA manual con dos usuarios reales para solicitudes de vinculo.                                                                                                                   | producto/QA           | Owner crea solicitud a email real de parent/coach; el usuario acepta desde su cuenta, se crea `membership`, entra al panel correcto y al desvincular conserva login global.                                                                 | Bloqueado por credenciales/cuentas reales de prueba y acceso a inbox. Preparar una cuenta owner y una cuenta parent/coach; validar tambien rechazo y email opcional.                                                                                                                                                                                                                                                                                                                                 |
| Activo                                        | Revisar copy de desvinculacion en pantallas de atletas/tutores/entrenadores.                                                                                                     | producto/UX           | Donde la accion quite acceso a academia debe decir "desvincular/quitar acceso"; "borrar/eliminar" queda solo para datos operativos que realmente se destruyen.                                                                              | Primer cambio aplicado en gestion global de usuarios. Falta barrido de pantallas especificas de atletas, tutores y entrenadores.                                                                                                                                                                                                                                                                                                                                                                     |
| Resuelto y desplegado                         | Diseñar flujo entrenador "clase de hoy".                                                                                                                                         | producto/tech         | Entrenador puede pasar asistencia, registrar progreso y enviar aviso interno desde una vista compacta.                                                                                                                                      | Auditoría y recorrido real completados; evaluación ligada a sesión/evaluador, fixture eliminada, gate 425/425 y producción `READY`.                                                                                                                                                                                                                                                                                                                                                                  |
| Resuelto                                      | Validar flujo de evaluaciones end-to-end.                                                                                                                                        | producto/tech         | Un usuario puede crear/evaluar/ver historial/progreso/exportar sin salir del tenant.                                                                                                                                                        | PASS Playwright P1 sandbox 5/5, academia `9ec3ea79-73e9-4604-8e4a-ddf1d6469cbb`; [[QA - Go Live SaaS - 2026-06-22]].                                                                                                                                                                                                                                                                                                                                                                                 |
| Resuelto                                      | Consolidar experiencia de comunicacion.                                                                                                                                          | producto/tech         | Mensajes, notificaciones y WhatsApp tienen navegacion clara y estados leidos/historial comprensibles.                                                                                                                                       | PASS Playwright P1 sandbox; WhatsApp queda degradado/oculto por feature flag apagada. [[QA - Go Live SaaS - 2026-06-22]].                                                                                                                                                                                                                                                                                                                                                                            |
| Resuelto                                      | Completar onboarding/trial con aha moments.                                                                                                                                      | producto/growth       | Owner llega a primer atleta, clase y cobro/demo en una sesion.                                                                                                                                                                              | PASS Playwright P1 sandbox: dashboard, atleta, clase y billing base controlado; checkout Growth devuelve 503 si Stripe usa placeholder. [[QA - Go Live SaaS - 2026-06-22]].                                                                                                                                                                                                                                                                                                                          |
| Resuelto                                      | Validar asistencia y reportes dedicados.                                                                                                                                         | producto/tech         | Registro de asistencia alimenta reportes/export sin romper permisos.                                                                                                                                                                        | PASS Playwright P1 sandbox: asistencia registrada, reporte visible y export PDF 200. [[QA - Go Live SaaS - 2026-06-22]].                                                                                                                                                                                                                                                                                                                                                                             |

## P2

| Tarea                                                                                                                | Dueño             | Evidencia                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Profundizar SEO localizado e i18n.                                                                                   | marketing/tech    | [[SEO y geo]].                                                                                                                           |
| Definir add-ons monetizables.                                                                                        | negocio/producto  | [[Modelo de negocio]].                                                                                                                   |
| Crear playbooks de CS por plan.                                                                                      | ventas            | [[Customer success]].                                                                                                                    |
| Marketplace Zaltyko `/descubre` y multi-idioma (English + Portugues Brasil) (Fase 3, inspirado en Playtomic/Clupik). | negocio/marketing | Referencia en [[Inventario de producto]] y [[Roadmap maestro]] §Fase 4; seccion 9.8-9.9 de [[../../docs/marketing/zaltyko-competitors]]. |
| AI churn predictor y recepcionista virtual WhatsApp (Fase 3, inspirado en WellnessLiving/Amilia).                    | producto          | Pendiente plan tecnico; referencia: seccion 9.4 y 9.7 de [[../../docs/marketing/zaltyko-competitors]].                                   |
| Website builder y federation-ready architecture (Fase 3+, inspirado en Uplifter/Amilia).                             | producto/tech     | Pendiente RFC; referencia: seccion 9.3-9.4 de [[../../docs/marketing/zaltyko-competitors]].                                              |
| Modulo de competiciones con acta digital (Fase 3, inspirado en Clupik).                                              | producto          | Pendiente plan tecnico; referencia: seccion 9.9 de [[../../docs/marketing/zaltyko-competitors]].                                         |
| Unificar el codigo de error 401 en la API. `withTenant` (`src/lib/authz.ts`, 3 sitios) y `src/lib/authz/errors.ts` devuelven `UNAUTHENTICATED`; ~50 rutas sin wrapper devuelven `UNAUTHORIZED` para el mismo caso (sin sesion), y `API_ERROR_CODES` en `src/lib/constants.ts` solo declara `UNAUTHORIZED`. Lo semanticamente correcto es `UNAUTHENTICATED`=401 / `UNAUTHORIZED`=403, asi que el fix es migrar las rutas sueltas, no el wrapper. Requiere QA de auth: cambia el contrato de respuesta que consumen web y movil. | tech              | Detectado en ZAL-15 al corregir el drift del test de `collect` 401. Hoy ninguna suite cubre ambos codigos a la vez.                      |

## Auditoria tecnica 2026-06-25/26 — Puntos abiertos

Trabajo de auditoria mergeado a `security/audit-remediation` via **PR #8 (`cf092ef`)**. Detalle por bloque en [[Changelog interno#2026-06-26 - Auditoria tecnica completa de seguridad y calidad (PR #8, commit `cf092ef`)]].

| #    | Estado                                  | Tarea                                                                                           | Bloque          | Criterio de aceptacion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | --------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.2  | Pendiente                               | Encriptar claves Stripe en BD con libsodium (secretbox) + columna `*_encrypted`.                | Critico         | `pnpm db:generate` + `pnpm db:migrate` aplicados; `checkout-service.ts` desencripta solo en servidor al usar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2.2  | Resuelto 2026-07-12                     | Resolver `academyId` contra ownership/membership antes de entregar tenant al handler.           | Alto            | `tenant-resolver.ts` ya no trata `admin` como cross-tenant; `withTenant`/`withBearerTenant` devuelven 403 si se aporta academia sin acceso. 3 tests dedicados.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2.3  | Resuelto 2026-07-12                     | Cross-check `invoice.customer === subscription.stripeCustomerId` del tenant en `billing/sync`.  | Alto            | Sync owner-only lista por customer y vuelve a comprobar cada factura antes del upsert; conflicto actualiza `academyId` y `tenantId` coherentes. El resolver webhook valida `academyId` contra el tenant real en DB.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2.5  | Resuelto 2026-07-13                     | Rate limit por tenant verificado en mutaciones.                                                 | Medio           | `withTenant` y `withBearerTenant` añaden una segunda clave `${pathname}:tenant:${tenantId}:ip:${ip}` solo después de resolver ownership/membership en servidor; el middleware conserva la primera barrera IP. No se acepta tenant desde cliente.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2.6  | Resuelto 2026-07-13                     | Índice `(userId, academyId)` en memberships para queries frecuentes.                            | Medio           | Producción ya tenía `memberships_user_academy_uq` UNIQUE B-tree sobre `(user_id, academy_id)`, utilizable para la consulta objetivo. No se añadió un índice redundante ni una migración innecesaria.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3.1  | En progreso                             | Refactor `DashboardPage.tsx` (983 lineas) en sub-componentes.                                   | Bajo            | 2026-07-07: checklist extraido a `useDashboardChecklist` y secciones visuales a `DashboardSections`; `DashboardPage.tsx` queda en 631 lineas. Pendiente segunda pasada para separar mas coordinacion/datos si se mantiene objetivo estricto <400.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 3.2  | En progreso                             | Refactor `EventForm.tsx`, `AthletesTableView.tsx`, `EditClassDialog.tsx`.                       | Bajo            | 2026-07-07: componentes originales ya divididos. `EventForm.tsx` 227 lineas, `AthletesTableView.tsx` 444, `EditClassDialog.tsx` 426. Queda deuda fina: algunas secciones nuevas superan 400 lineas (`EventFormSections`, `AthletesTableSections`, `EditClassDialogSections`) y se puede hacer segunda pasada si se exige regla estricta por archivo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3.7  | Pendiente                               | Mover `WEEKDAY_OPTIONS`/`LEVEL_OPTIONS`/`RELATIONSHIP_OPTIONS` a `i18n/es.json` y `en.json`.    | Bajo            | Constantes actualmente en `src/types/athlete-edit.ts` y `src/lib/classes/constants.ts`. Consumir via `t('key')` en componentes. **Re-encuadre 2026-07-12**: `LEVEL_OPTIONS`/`CATEGORY_OPTIONS` no es un problema de idioma (i18n), es un catalogo legacy paralelo que compite con el sistema dinamico de `sport-config`. Se resuelve en la Fase 2 de la tarea 3.9, no aqui.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 3.9  | Fase 3 en progreso, bloqueada en Mexico | Nomenclatura federativa por pais/disciplina (RFEG, FMG, etc.) en vez de vocabulario generico.   | Alto (producto) | **Fase 0 cerrada 2026-07-12** con PDFs oficiales RFEG 2026 (GAF, GAM, GR). **Fase 1 completada**: fallback generico explicito. **Persistencia cerrada**: `rfeg-2026-v2` sincronizado en Supabase. **Fase 2 completada 2026-07-13**: 9 directorios de `src/components/` conectados a terminologia dinamica; hook `useSportTerminology` creado; corregida inconsistencia de copy de pricing ("atletas"→"gimnastas"). **Fase 3 iniciada 2026-07-13**: `COUNTRY_NAME_BY_CODE` unificado con `countryRegions.ts` (ya no solo ES/MX/AR); patron repetible documentado en `vault/00-Inicio/Patron para agregar pais federativo nuevo.md`. Investigacion de Mexico como pais siguiente: `fmgimnasia.org` confirmado como sitio real de la FMG, pero su normativa tecnica no es publica (vive detras de un intranet de afiliados) — bloqueado hasta que el usuario aporte documentos o decida otro pais. Deuda conocida sin bloquear: schemas/seeds legacy `templates`, modelado categoria-aparato de GR. |
| 3.8  | Pendiente                               | Accesibilidad: aumentar de 76 a >200 referencias `aria-label`/`aria-hidden`.                    | Bajo            | Auditoria iconica de componentes > 100 lineas; empezar por `DashboardPage`, `EventForm`, `AthletesTableView`, `BillingPanel`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 4.1  | Planificado                             | Migracion para eliminar columna `athletes.groupId` (deprecated, 15+ usos activos).              | Bajo            | Requiere plan tabla por tabla. Marcado como `@deprecated` desde 2026-06-24; columna existe pero con `onDelete: "set null"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4.3  | En progreso                             | Tests edge en webhooks (duplicados, metadata malformada, timeout, race).                        | Bajo            | Fase 1 cubre duplicados/reintentos por lease y eventos fuera de orden en `tests/phase1-production-contracts.test.ts`. Pendiente ampliar prueba de endpoint con metadata malformada, timeout de Stripe y carrera transaccional real.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4.8  | Resuelto 2026-07-13                     | Reconciliar drift de generación Drizzle previo a nuevas migraciones automáticas.                | Alto            | Schema, migración `0003`, snapshot y journal reconciliados con inspección manual; migración productiva aplicada, rollback smoke y `check:migrations` 4+28 en verde.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4.9  | Pendiente                               | Ampliar pruebas de permisos personalizados a rutas y UI con usuarios owner/coach/viewer reales. | Medio           | La matriz crítica API está implementada y tiene contrato unitario; añadir E2E que asigne/retire rol, pruebe herencia y confirme 403/200 por módulo sin ampliar billing de suscripción.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 4.10 | Resuelto 2026-07-13                     | Completar rotación del webhook Stripe productivo.                                               | Medio operativo | Un único endpoint productivo activo con secreto rotado; endpoint anterior retirado y webhook sin firma verificado fail-closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 4.5  | Resuelto 2026-07-13                     | Autenticación de cron con secreto y comparación en tiempo constante.                           | Bajo            | Vercel Cron envía `Authorization: Bearer $CRON_SECRET`; se conserva ese contrato oficial y se compara su hash con `timingSafeEqual`. No se confía en headers de origen o una whitelist IP mutable como identidad adicional.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4.6  | Resuelto 2026-07-13                     | Eliminar warnings de build Sentry y swagger-jsdoc.                                              | Bajo            | Configuración Sentry migrada a `webpack.treeshake.removeDebugLogging`/`webpack.automaticVercelMonitors`; Swagger se carga dinámicamente y sus paquetes quedan externalizados en servidor. `pnpm build` compila 216 rutas sin esos warnings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4.7  | Pendiente                               | Reducir First Load JS del dashboard (621 kB actual).                                            | Medio           | Presupuesto inicial <=350 kB para `/app/[academyId]/dashboard`; medir y dividir widgets/graficas pesadas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

| Estado              | Tarea                                                                                                                        | Criterio de aceptacion                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resuelto 2026-07-13 | Cruzar `Guia entrevistas academias gimnasia` con [[Buyer personas]] y [[Objeciones y respuestas]] para consolidar discovery. | La guía mapea bloques a comprador, usuario/influencia, objeción y campo de evidencia; añade gaps de ROI, intento previo, seguridad, migración y decisor. Elimina umbrales 5/2 sin baseline. Ver [[Guia entrevistas academias gimnasia]]. |

| Pendiente | Definir estrategia de carga local para Vercel Analytics/Speed Insights y eliminar ruido 404 en QA visual. | Los scripts no deben generar errores de consola en una instancia local; configurar mocks o desactivación explícita en modo QA sin ocultar errores de aplicación. |

| Pendiente — revisión 2027-01 | Medir uso de rutas legacy durante seis meses y decidir retirada física. | Mantener redirects y compatibilidad hasta disponer de telemetría; retirar solo si no hay uso relevante y todos los destinos modernos tienen cobertura de permisos/QA. |

| Nuevo 2026-09-04 | ZAL-984 / ZAL-336: la CSP aplicada en desarrollo bloquea la hidratación de Next y, aun aislando CSP, el seam `e2e-mock` no está conectado al cliente/servidor/middleware; el signup no atraviesa Auth local. | Engineering Lead | Ajustar la política de desarrollo o el harness local sin debilitar la CSP productiva, conectar el seam mock solo bajo sus guards y repetir los cuatro escenarios Playwright y los negativos antes de emitir PASS local. |
## Auditoría Día 5 — 2026-07-21

- **Media / Luna:** validar `/` y cluster en 320/375/768/1440 px con regresión de reflow y foco.
- **Media / Luna:** repetir QA visual autenticada por owner, coach, parent, athlete y super-admin; comprobar navegación, 403, estados vacíos/carga/error y targets.
- **Media / Luna:** ejecutar axe/teclado/zoom 400% cuando exista autorización para Playwright y sesiones aisladas; no afirmar WCAG AA antes de ello.
- **Media / Sol:** generar SBOM en CI y bloquear advisories explotables; mantener `pnpm audit` como gate después del override de `protobufjs`.
- **Resuelto 2026-07-21 / Sol:** promover y verificar las migraciones RLS Día 2/3 en Supabase con ledger y rollback revisados. Pendiente: PostgREST/Realtime y least-privilege secundario.
- **Crítica / Sol/Terra:** completar paridad externa Vercel KV/WAF/alertas y Stripe sandbox/rotación/SCA, con evidencia read-only o sandbox. Brevo ya **no** forma parte de este pendiente: entrega verificada el 2026-07-29 (ZAL-11, ver Changelog) con DKIM `brevo1/brevo2._domainkey` publicados, return-path `mail.zaltyko.com` y 3 filas `email_logs.status='sent'` del 2026-07-28.
- **Media / Terra:** publicar registro SPF (`v=spf1 include:spf.brevo.com ~all`) en el ápex de `zaltyko.com`. Hoy el SPF solo existe en el subdominio `mail.zaltyko.com`; el dominio raíz no declara política, así que no hay defensa contra spoofing del `MAIL FROM` en `@zaltyko.com`, y DMARC está en `p=none` (solo monitorización). No bloquea la entrega actual: DKIM alinea y DMARC pasa vía DKIM.
- **Media / Luna:** obtener sesiones aisladas por rol y autorización para axe/Playwright antes de afirmar WCAG AA o cerrar UI-003/A11Y-001.
- **Media / Sol:** configurar bucket Supabase privado, URLs firmadas/proxy autorizado y escaneo antimalware para uploads; validar descarga anónima denegada.
- **Baja / Terra:** archivar o etiquetar documentos históricos que aún describen NextAuth; no reintroducir `NEXTAUTH_*` en nuevos entornos.

## Bloqueos de lanzamiento revisados — 2026-09-30

- **Pendiente externo:** corregir el cliente OAuth de Google con el callback del proyecto Supabase y probar login/registro después del despliegue. Evidencia de producción: `redirect_uri_mismatch` en ambos botones.
- **Pendiente externo:** confirmar la URL de callback en la allowlist de Supabase y verificar SMTP con una cuenta propia; el correo local solo llegó a Mailpit y la allowlist de ese sandbox impidió terminar el callback.
- **Pendiente de acceso al secreto:** ejecutar `pnpm email:verify --para Zaltyko@gmail.com` desde un entorno autorizado con acceso de ejecución a la clave Brevo. Vercel no devuelve su valor descifrado a esta sesión; no volver a copiar claves al chat ni a repositorios.
- **Pendiente de revisión humana:** no hay academias/eventos declarados listos para publicar; validar fuentes, condiciones de reutilización y revisión jurídica antes de activar catálogo/importación.
- **Pendiente de entorno:** ejecutar comprobación real de subida/descarga privada y antimalware con documentos de prueba después de configurar el proveedor y permisos de producción. No se usan documentos de clientes.
- El directorio permanece en PR #174, en borrador y sin despliegue; los flags se mantienen apagados. No se reactivan los pendientes que Elvis dejó aplazados (Stripe Live/Connect/Tax, repetición de VoiceOver ni backup cloud).

## Revalidación de lanzamiento — 2026-10-01

- **Bloqueo de OAuth:** cliente Web y URLs de retorno están correctos en Google Cloud/Supabase, pero la app sigue en Testing con cero testers. Conseguir autorización para un tester propio o completar el proceso de publicación/verificación; después correr login y registro reales. No añadir cuentas ni publicar por inferencia.
- **Bloqueo de correo Auth:** Supabase aún usa el relay integrado (no apto para producción). Configurar SMTP propio con credenciales SMTP, aplicar remitente de dominio verificado y probar recuperación. Brevo API key ≠ SMTP key; no usar una en lugar de la otra. Mantener pendiente hasta guardar credencial segura y demostrar recepción.
- **Estado de Brevo app:** falta `BREVO_REPLY_TO`; la clave probada anteriormente respondió 401. Rotar la clave expuesta, establecer Reply-To y validar con el verificador seguro; no pegar secretos en chat.

## 2026-10-01 — Acceso de suscripción Stripe y E2E

PR #178 requiere que el estado permitido tenga también un `stripe_subscription_id` no vacío antes de conceder acceso pagado; el trial independiente no cambia. Suite, typecheck y build locales pasan. El primer E2E de GitHub se canceló durante la instalación de Chromium/Firefox/WebKit, antes de ejecutar tests. La E2E final cubre los tres motores, así que se conservan y se amplía el límite a 45 minutos. CI actualizado y aprobación independiente pendientes.

## 2026-09-30 — Brevo y dependencias pendientes (snapshot)

- PR #171 se había fusionado; seguía pendiente actualizar moment y sincronizar lockfiles móviles para uuid, decode-uri-component, brace-expansion y js-yaml.
- Las alertas de extract-zip aún no tenían versión corregida publicada. Los pendientes de VoiceOver, Stripe Live/Connect/Tax y backup cloud se conservan según la decisión del usuario.

## Seguimiento Dependabot — estado de PR #173 (2026-10-02)

- Las 13 alertas corregibles de Dependabot están parcheadas en #173. El audit de producción web pasa; en móvil queda `GHSA-86w9-cpqp-85rv` para `node-forge <=1.4.0` bajo Expo CLI, sin versión corregida publicada. Revalidar después de integrar el PR y en cada actualización de Expo.

## Seguimiento de dependencias móviles — 2026-10-02

- **Alta / móvil:** seguir `GHSA-86w9-cpqp-85rv` (`node-forge <=1.4.0`) en la cadena `@expo/cli` / `@expo/code-signing-certificates`. El audit actual indica que no hay versión corregida publicada; repetirlo al actualizar Expo y no declarar limpia la auditoría móvil mientras siga presente.
- **Mitigación temporal en PR #187, integrada:** aplica el chequeo de `DigestAlgorithm` del [PR upstream #1152](https://github.com/digitalbazaar/forge/pull/1152) mediante `patch-package` y añade una regresión. Se fusionó como `536ab0f5` tras 331/331 pruebas móviles y E2E autenticado verde. La versión continúa en 1.4.0, por lo que las alertas #300/#301 siguen abiertas hasta que exista versión upstream corregida. No se hizo build nativo ni publicación móvil.

## Revisión de alertas altas Dependabot — 2026-10-03

- **Estado observado en GitHub:** siguen abiertas cinco alertas altas: `node-forge` (#300/#301), `braces` (#304/#305) y `http-cache-semantics` (#307). En las cinco, la API de Dependabot informa que no hay primera versión corregida publicada (`first_patched_version = null`). Se mantiene la mitigación de `node-forge`; no se inventan overrides para los otros paquetes.
- **PR #177 integrada:** el gate ahora omite el E2E autenticado solo para PRs cuyo autor es Dependabot y mantiene el fallo cerrado en `main` y PRs humanas sin credenciales de staging. CI general pasó; el E2E autenticado de esas actualizaciones queda omitido, no ejecutado.
- **Dependencias sin vulnerabilidad parcheada:** revisar individualmente las PR abiertas de dependencias y fusionar solo cambios con alcance y checks compatibles. Cambios mayores del SDK de Brevo, Next/ESLint, Lucide y Vercel Speed Insights siguen requiriendo revisión funcional.

## Seguimiento CI Dependabot — 2026-10-03

- **Resuelto:** PR #177 quedó fusionada por squash en `24a63c85`; los checks obligatorios pasaron. Se usó el bypass administrativo con autorización explícita del usuario porque GitHub exigía revisión y no hay otro colaborador disponible; no hubo aprobación independiente. El gate distingue el autor Dependabot del actor que reejecuta el workflow; `main` y PRs humanas internas sin secretos siguen fallando cerrado.
- **Seguimiento:** las PRs Dependabot #138–#147 siguen abiertas; #139/#141/#143/#144/#147 se actualizaron contra `main` y su nueva CI está en curso. Las PRs de cambios mayores no se fusionan sin revisar impacto y pruebas. El E2E autenticado omitido en PRs del bot no cuenta como ejecutado.

## Revalidación de acceso y onboarding — 2026-10-04

- **OAuth — configuración y código listos; sesión real pendiente:** el cliente Web y los callbacks están alineados; PR #199 integró la preservación del consentimiento al volver de Google. Producción llega al selector oficial de Google, pero no se completó sesión porque debe elegir su cuenta el usuario. No se rotó el secreto ni se aceptaron términos en su nombre.
- **Recuperación de contraseña — visible en producción:** PR #201 quedó integrada en `a4b1af07`; Vercel `dpl_HPrAvEQVwve2gqpoYwyTZdW12WUb` está `READY` con `zaltyko.com`. `/auth/login` muestra la acción de ancho completo y `/auth/forgot-password` responde 200. Sigue pendiente validar entrega real y restablecimiento cuando SMTP propio esté configurado.
- **Búsqueda antes de crear academia:** PR #198 está integrada en `main`. Con catálogo externo apagado, el onboarding solo busca perfiles públicos de espacios que ya usan Zaltyko, ofrece pedir invitación y exige búsqueda revisada antes de continuar; la API sigue bloqueando duplicados. La reclamación de una ficha externa aún no está disponible en producción: depende del backup/restauración, conciliación de migraciones, tablas del directorio y activación gradual de flags.
- **VoiceOver:** se activó durante la sesión y el árbol accesible expuso el aviso de error y enlace de recuperación. No se pudo verificar la salida hablada; terminar lectura de errores, tablas y modales, además de zoom al 200 %, antes de cerrar el pendiente manual.

## Seguimiento del enlace de recuperación de contraseña — 2026-10-02

- PR #186 mejora la visibilidad del enlace y su foco en móvil. La rama local está rebasada sobre `536ab0f5`; TypeScript, ESLint y diff-check pasan. El head remoto actual aún es antiguo y su E2E se canceló antes de aserciones; falta actualizarlo y ejecutar CI completo. No está desplegado.

**Actualización 2026-10-04:** el ajuste visual final se integró en PR #201 y se verificó en el deployment productivo `dpl_HPrAvEQVwve2gqpoYwyTZdW12WUb`; solo falta validar la entrega de correo cuando SMTP esté configurado.

## Seguimiento CI Dependabot — 2026-10-01

- **Alta / Sol:** validar y fusionar el gate CI de Dependabot en `fix/ci-dependabot-e2e-readiness`. El gate identifica al autor del PR (`github.event.pull_request.user.login`) para no bloquear cuando un mantenedor reejecuta un PR del bot; las pruebas locales pasan y CI de la nueva revisión sigue pendiente. Requiere CI verde y aprobación independiente; después reejecutar checks de los PR de seguridad afectados. El E2E autenticado omitido no cuenta como ejecutado.

## Seguimiento de ledger interno RLS — 2026-10-02

- **Pendiente de promoción:** aplicar `20261002131603_drizzle_migrations_explicit_deny_policy.sql` solo después de reconciliar los historiales nativo y de aplicación de producción y repetir backup/restauración. No ejecutar el runner sobre producción mientras existan las 39 migraciones sin conciliar.
- **Evidencia local:** fixture con fila real y `SELECT` concedido a `anon`/`authenticated`; policy restrictiva devuelve cero filas a ambos. `scripts/directory/test-local.sh` y `pnpm validate:rls` pasan.

## Revalidación de producción — 2026-10-03

- **Suscripción anual — verificado en DB, Checkout pendiente:** producción ya tiene precios anuales y referencias para Starter/Growth. El historial nativo registra `add_annual_plan_prices` como `20260929100621`; el archivo local usa `20260929120000`, y el ledger de aplicación termina en `20260913100000`. No ejecutar de nuevo la migración anual hasta reconciliar ambos historiales y verificar el SQL registrado. La conexión de Stripe requiere reautenticación para confirmar objetos Price y Checkout.
- **Directorio — no desplegado:** cero tablas `directory_*` en producción y 11 en la sandbox E2E. Producción no tiene ramas de staging. Mantener catálogo, reclamaciones e importación desactivados hasta conciliar migraciones y completar la restauración/verificación que exige el runbook.
- **RLS interno:** Supabase Advisor confirma tres tablas internas con RLS activo y sin policies; también informa protección de contraseñas filtradas deshabilitada. La ausencia de policy niega por defecto acceso sujeto a RLS. La migración explícita ya existe en el repositorio; aplicar solo tras conciliar historiales y cumplir el runbook, no con un SQL aislado.
- **Google OAuth:** el cliente Web, origen y callback ya estaban alineados; no duplicar ni rotar credenciales. La audiencia External / Testing y cero testers se observaron el 2026-10-02. La autorización recibida cubrió configurar el cliente web, pero éste ya existe; la prueba pública requiere que la cuenta pueda usar la app y completar un login/registro autorizado.
- **Supabase Free:** producción y sandbox son los dos proyectos activos; `Pawsgrip-Crm` está inactivo. El backup cloud continúa aplazado; borrar el inactivo no libera un cupo de proyecto activo.

## Revalidación de lanzamiento — 2026-10-02 (foto histórica; ver actualización del 2026-10-05)

- **Resuelto parcialmente — Google OAuth:** PR #179 y PR #183 están integradas y producción ya inicia el flujo hasta la pantalla oficial de Google con el cliente web correcto y sin `invalid_client`. La ruta de callback está permitida. La prueba anónima confirma el enlace y formulario de recuperación; iniciar sesión con cuenta propia y completar un alta siguen pendientes. El alta con Google exige aceptar los términos; no se hizo esa aceptación en nombre del usuario.
- **PR #182 — resuelto en código:** policy restrictiva de denegación para el ledger Drizzle fusionada en `main` (`60649c58`) tras CI completo. El flujo de despliegue asociado a ese commit se omitió y no se aplicó la migración remota; sigue bloqueada por la conciliación de los historiales y la prueba de restauración.
- **Resuelto parcialmente — duplicados en onboarding:** PR #184 está integrada y desplegada. El alta comprueba dentro de una transacción serializada si ya existe un espacio operativo con identidad compatible, incluso con el directorio apagado; la respuesta no revela datos privados. El buscador previo a crear el espacio está implementado, pero en producción no aparece porque faltan las tablas y los flags del directorio.
- **Recuperación de contraseña — PR #186 integrada:** el enlace y `/auth/forgot-password` responden correctamente; PR #186 se fusionó el 2026-10-03 como `7946391d` tras pasar build, lint/typecheck, unitarias, RLS y E2E autenticado contra sandbox. La validación visual del estilo en producción queda pendiente del deployment de ese commit. Brevo sigue sin SMTP verificado ni envío real; DMARC aún requiere `rua=mailto:rua@dmarc.brevo.com`, conservando `p=none`.
- **P2 en curso — recuperar contraseña más fácil de localizar:** en producción el enlace existe, pero su posición junto a la etiqueta no fue suficientemente clara para el usuario. El cambio local lo convierte en una acción de ancho completo bajo el campo; pendiente CI y despliegue para confirmar el resultado.
- **Evitar academias duplicadas en el alta — integrado en PR #198:** el onboarding busca perfiles públicos antes de crear el espacio, deja continuar tras confirmar que ninguno corresponde y ofrece pedir invitación si ya existe un espacio operativo. La API vuelve a comprobar duplicados. No reclama una ficha externa ni concede acceso privado; esa parte sigue detrás de los flags y la migración del directorio.
- **Pendiente — directorio productivo:** PR #174 está integrada y PR #180 fue fusionada y desplegada. PR #181 también está fusionada y desplegada (`0a2795b7`; Vercel `dpl_AfmGpqartJojpgEJMn6xLFEhqMLj` READY), con filtros de región y ciudad en el onboarding. La búsqueda/reclamación no está activa porque producción sigue sin tablas `directory_*` ni variables `DIRECTORY_*`. Antes de activarla hacen falta backup y restauración probados, conciliación del ledger, fichas/fuentes revisadas, revisión legal y E2E autenticado posterior.
- **Bloqueo P0 de migraciones productivas:** la consulta de solo lectura confirma `zaltyko_schema_migrations` con 54 filas hasta `20260913100000` y 48 registros nativos hasta `20260929130000`; el checkout actual contiene 94 archivos SQL (`pnpm check:migrations` pasa). El delta de 40 requiere comparación por nombre/hash y clasificación; no es una lista segura para aplicar. `harden_rls_search_paths` figura sin archivo local y `add_annual_plan_prices` usa otra versión en el historial nativo. No ejecutar lotes hasta conciliar ambos historiales y probar backup/restauración.
- **Riesgo del E2E Sandbox:** el proyecto tiene 69 migraciones nativas hasta `internal_table_explicit_deny_policies` y las tablas `directory_*` ya existen con RLS. Su ledger aplicacional sigue en 45 filas hasta `20260805150000`. No repetir ni ejecutar el runner aplicacional hasta reconciliar ambos historiales. Producción sigue sin tablas `directory_*`.
- **PR #185 — integrado:** la validación y revocación de permisos de fuente se serializan dentro de la transacción; integración PostgreSQL 67/67, unitarias 24/24, typecheck, ESLint, `check:migrations` y E2E autenticado pasaron. Se fusionó por squash en `main` como `ec6ee944`; Vercel quedó `Ready`. La autorización externa de cada fuente sigue sin acreditarse.
- **PR #180:** endurecimiento explícito de RLS fusionado tras pasar los checks obligatorios; Vercel produjo un deployment `Ready`. La migración de políticas no se aplicó a producción por el bloqueo de ledger anterior.

## P1 — Minimizar datos personales en errores de producción — 2026-10-03

- **Hallazgo verificado:** errores de consultas fallidas podían incluir la consulta y sus parámetros en los registros. Los registros observados contenían datos personales; los valores no se copian a documentación ni analítica.
- **Cambio:** PR #191 centraliza la redacción de SQL/parámetros y correos antes de consola y Sentry. La prueba local cubre ambas salidas.
- **Criterio de cierre:** tras completar el deployment del merge, validar con un error sintético que ni Vercel ni Sentry reciben parámetros. Revisar por separado retención/purga de eventos históricos.
- **Estado:** PR #191 fusionada en `main` (`87e61747`); Vercel `dpl_3rKPPxqTbXHCjSNDmHejXm2JwPmS` está `READY` en `zaltyko.com`. Login, registro y recuperación responden 200; no se borró historial. La prueba sintética posterior de Vercel/Sentry y revisión de retención siguen pendientes.
- **Superficie revisada:** `console.error` suelto en el producto se redujo a errores de logger centralizado; quedan avisos de error boundary que registran solo el digest y la advertencia de esquema de entorno limitado a desarrollo.

## Revisión de fuentes del directorio — 2026-10-02

- **Código local endurecido:** activar una fuente ahora requiere condiciones HTTPS, referencia verificable de permiso escrito y confirmación de Super Admin auditada; importación, extracción programada y aceptación de filas requieren que la confirmación aún corresponda a la ficha de fuente. Pruebas locales: 24/24 unitarias, TypeScript, ESLint focal, compilación e integración PostgreSQL 63/63 con restauración.
- **Sigue bloqueado fuera del código:** no se ha demostrado permiso de reutilización para RFEG, FDPG o CBG ni se ha completado revisión jurídica. Producción permanece sin tablas del directorio ni flags activados. No activar importaciones hasta autorización, conciliación de historiales y backup/restauración verificados.

## Mitigaciones temporales de Dependabot — 2026-10-04

- GitHub muestra cuatro alertas altas abiertas sin `first_patched_version`: `braces` #304/#305 y `node-forge` #300/#301. Los parches locales mitigan ambos casos en la cadena de herramientas móvil, pero no cierran las alertas.
- PR #202 se integró como `5566e38e` tras pasar build, unitarias, E2E autenticado, roles, móvil, RLS, migraciones, SBOM y preview. Las alertas siguen abiertas hasta publicar y adoptar versiones oficiales.

## Estado productivo — 2026-10-05

- **Onboarding:** PR #209 integrada en `main` (`2a94cdd3`). Vercel `dpl_3QhpLzZoFisQNwucEQNpYF3y3QNK` está `READY` y aliasado a `zaltyko.com`. Con el catálogo apagado, el buscador consulta directamente los perfiles operativos; el servidor conserva la comprobación final contra duplicados.
- **Backup y restauración:** la copia privada cifrada de PostgreSQL y Storage del 2026-10-04 está fuera de Supabase. El manifiesto existente registra una restauración desechable con coincidencia de 159 tablas. No se repitió la restauración en esta pasada. La clave de recuperación permanece en el llavero del Mac; todavía no se ha verificado su recuperación desde otro dispositivo.
- **Base de datos productiva:** se aplicaron las migraciones nativas `20261005003207` (`harden_internal_tables_and_fk_indexes`), `20261005003208` (`internal_table_explicit_deny_policies`), `20261005003210` (`drizzle_migrations_explicit_deny_policy`), `20261005003633` (`public_directory_20260930`) y `20261005003634` (`directory_explicit_deny_policies_20261002`).
- **Resultado de Supabase Advisor:** las 60 claves foráneas reportadas ya tienen índice; desapareció el aviso de RLS habilitado sin policy en las tres tablas internas. Queda un aviso de protección HIBP no disponible en Free. Persisten 58 evaluaciones RLS por fila, 358 solapamientos de policies, 291 índices sin uso observado y 2 duplicados; no se borraron índices ni se reescribieron policies por conteo solamente.
- **Directorio:** producción ya contiene las 11 tablas con RLS, las diez tablas de flujo privado deniegan acceso a `anon` y `authenticated`, y la tabla de entradas solo permite leer fichas publicadas, no fusionadas y sin vínculo operativo. El bucket `directory-evidence` es privado, con límite de 5 MB y tipos PDF/JPEG/PNG. Hay **0 fichas**. `/api/directory/catalog` sigue devolviendo `503 DISABLED`; no se insertaron datos ni se activaron fuentes o comunicaciones.
- **Límite de migraciones:** Supabase registró las nuevas operaciones en el historial nativo con versiones de ejecución del 2026-10-05; el ledger de aplicación `zaltyko_schema_migrations` continúa en 54 filas hasta `20260913100000`. El repositorio conserva historiales divergentes. No ejecutar `supabase db push` ni `pnpm db:migrate:ledger --apply` hasta cotejar nombre, hash y efectos de las migraciones pendientes con ambos ledgers.
- **Siguiente trabajo útil:** revisar las fuentes y sus condiciones de reutilización, conseguir autorización escrita antes de importar, cargar un primer lote revisado sin publicar automáticamente y ejecutar E2E autenticado del flujo completo en producción solo después de una aprobación de lanzamiento específica.
- **Revisión de fuentes 2026-10-05:** el aviso legal de RFEG no autoriza distribución a terceros; FDPG publica el calendario pero no se encontró licencia de republicación en la página consultada; el portal CBG reserva derechos y su “Termos CBG” no es una licencia general de calendario. Se prepararon solicitudes copiables en `auditoria-2026-10-05/source-reuse-authorization-update.md`; no se enviaron.
- **Acceso de Super Admin al directorio:** `DIRECTORY_ADMIN_ENABLED=true` quedó configurado solo para Production en Vercel. Se hará efectivo al próximo despliegue; `/api/directory/catalog`, reclamaciones, importaciones y comunicaciones siguen desactivados. La verificación autenticada del panel queda pendiente de ese despliegue.
- **Google OAuth — comprobación sin cuenta, 2026-10-05:** login de producción habilita el botón al hidratar y llega a la pantalla oficial de Google con el cliente web/callback correctos; no se cambió ni rotó el secreto. Registro mantiene Google deshabilitado hasta la aceptación expresa de términos. Falta probar retorno y sesión con una cuenta Google de prueba autorizada; no crear otra cuenta usando la identidad personal del usuario.
- **Correo — estado revalidado 2026-10-05:** SMTP personalizado de Supabase está activo contra Brevo; el historial de Brevo registra pruebas entregadas y abiertas (03–04/10), por lo que la validación del proveedor queda cerrada. La solicitud de recuperación de hoy devolvió respuesta genérica HTTP 200, pero no produjo un evento nuevo en Brevo; el envío de recuperación a una cuenta existente sigue pendiente de comprobarse. No se cambió ningún secreto ni contraseña.
- Pendiente: revisar cada publicación upstream y validar build nativo/EAS. La exportación web local encontró un error separado de `expo-secure-store` durante SSR; investigar su soporte web aparte.

## P2 — Flaky Firefox al abrir la búsqueda global — 2026-10-04

En el E2E autenticado post-merge `37220089122`, la command palette falló una vez en Firefox mientras el navegador aún procesaba la navegación; pasó en el reintento y WebKit pasó. PR #203 añade una espera explícita a la hidratación de la navegación de academia antes de pulsar «Buscar». Pendiente el CI autenticado de esta corrección; no se declara cerrado hasta que complete.


## Revalidación focal — 2026-10-05

Esta sección actualiza las fotografías anteriores del mismo día.

- **Resuelto en producción:** acceso del panel de Directorio y catálogo público están activos. El catálogo muestra cinco espacios operativos ya existentes y cero eventos externos. La búsqueda del dueño está visible en el alta; su servidor mantiene la comprobación anti-duplicado. Reclamaciones, importadores y comunicaciones promocionales siguen apagados porque faltan prueba autenticada del flujo completo y permisos de reutilización de fuentes.
- **Recuperación:** el enlace de contraseña se ve en /auth/login y /auth/forgot-password responde 200. La entrega a una cuenta existente sigue sin prueba; no enviar a direcciones ajenas.
- **Google:** la configuración web inicia hasta Google y usa el callback esperado. Falta que una persona complete el acceso con una cuenta de prueba; el consentimiento de registro no se acepta en su nombre.
- **Stripe Test:** CI de PR #212 completó Checkout Starter anual, factura pagada con método tokenizado de prueba, webhook de suscripción activa, conversión del trial e idempotencia en el sandbox aislado. La limpieza restauró los datos sintéticos. No se usó Stripe Live ni se modificó producción. Los endpoints externos siguen apuntando al receptor de staging; la prueba del handler de la app envió un evento Test firmado directamente a la app aislada.
- **Migraciones:** ledger productivo 54 aplicacional/53 nativo; staging 45/70. Mantener bloqueados db push, reparación y escritura del runner hasta reconciliar historial y objetos.
- **Dependabot:** cuatro alertas altas siguen abiertas para dos advisories móviles sin parche oficial; no hay PRs Dependabot abiertas. Mantener los patches y repetir tests al publicarse versión compatible.
- **Fuentes y cobertura:** no completar el catálogo con datos inventados ni importar calendarios o redes sociales sin licencia/permisos documentados. Persisten cero fichas externas y cero eventos en producción.


## Confirmación CI y cuentas sintéticas — 2026-10-05

- CI de main, ejecución 37251614461 sobre 12814441, terminó SUCCESS en los 12 jobs: lint/typecheck, seguridad/SBOM, móvil, RLS, unitarias, build, readiness de credenciales E2E, integridad de migraciones, E2E autenticado, Lighthouse, smoke y E2E público.
- Staging contiene siete cuentas sintéticas con login habilitado: un admin, un atleta, un coach, dos owners, un parent y un super_admin. Solo se consultó el conteo por rol; no se leyeron correos ni credenciales.
- La CI verde confirma el recorrido anual con owner sintético en staging, incluido el pago de prueba. No reemplaza la autenticación final de Google, que necesita que la persona elija su cuenta y complete el consentimiento.

## Fuentes oficiales del directorio — permiso pendiente — 2026-10-05

- RFEG: su aviso legal actual no muestra una licencia de reutilización. Un aviso del portal de licencias limita la reproducción a uso privado no profesional y requiere permiso escrito para distribución/comunicación pública y enlaces; su alcance sobre el calendario del sitio principal debe confirmarse por escrito.
- FDPG y CBG: publican calendarios oficiales, pero las páginas revisadas no otorgan licencia para extracción o republicación; FDPG muestra “todos los derechos reservados” y CBG también.
- No activar scraping, adaptadores ni publicación de estos datos hasta recibir autorización que defina campos, atribución, frecuencia, archivo histórico y tratamiento separado de imágenes/logos. Se preparó una solicitud bilingüe, sin enviarla.
- Acción viable mientras llega respuesta: aceptar propuestas directas de organizadores y usar fuentes con licencia explícita; evitar datos de gimnastas, resultados, fotos y logos.
- Evidencia: [`fuentes-directorio-permisos.md`](../../../../Zaltyko/auditoria-2026-10-05/fuentes-directorio-permisos.md).

### Hallazgo adicional del ledger — 2026-10-05

Producción: 54 filas del ledger aplicacional, todos los checksums coinciden con el checkout. Staging: 45 filas, 44 coinciden; `20260805120000_academies_status_semantics.sql` difiere y su hash no aparece en las seis revisiones Git locales disponibles. Los historiales nativos (53 producción, 70 staging) son registros independientes y no se comparan por conteo. No editar ledgers ni ejecutar reparación/migraciones hasta recuperar esa procedencia y contrastar el esquema. Detalle: [`migration-ledger-reconciliation.md`](../../../../Zaltyko/auditoria-2026-10-05/migration-ledger-reconciliation.md).

La comparación estructural de columnas/restricciones/índices/trigger da paridad actual. Se corrigió una clasificación de producción tras verificar el registro de trial activo no caducado: `status` pasó de `active` a `trial`. La verificación posterior encontró cero casos incoherentes con el mismo criterio. No se tocaron pagos ni suscripciones. Esto no resuelve el hash histórico de staging.

## P1 — Verificar Checkout anual de Stripe Test desde la app — 2026-10-05

- Se añadió un E2E autenticado dedicado a Chromium y aislado del resto de navegadores. Selecciona Starter anual desde Facturación, comprueba la sesión y el Price con la API de Stripe Test, y expira la sesión sin completar pago.
- El paso solo se activa en el job autenticado sobre el sandbox Supabase, con claves `sk_test_`/`pk_test_`; el guard de Playwright bloquea producción. No usa Stripe Live.
- Verificación local: TypeScript, ESLint, Prettier, colección Playwright y contratos anuales (6/6) pasan. No se creó Checkout localmente.
- El primer run de PR #211 alcanzó Stripe Test y creó sesiones, pero Playwright perdió el cuerpo al salir el navegador hacia Checkout. La prueba ahora captura la respuesta dentro de una ruta de red y expira sesiones anteriores abiertas del mismo owner sintético.
- El segundo run `37259234974` pasó el E2E de Checkout: sesión de suscripción Starter anual, metadata y Price correctos, `livemode=false`, y sesión expirada sin pago. También terminó verde la suite autenticada multibrowser, el test de escritura/idempotencia y todos los checks obligatorios del PR. El PR sigue abierto y aún no está desplegado.
- **En validación — PR #211:** la spec también envía un evento `customer.subscription.created` firmado al webhook de la app, comprueba la suscripción anual `incomplete`, el contexto de academia, el estado del evento y la idempotencia; restaura y limpia los datos de staging/Test. Contratos locales 7/7, TypeScript, ESLint y `git diff --check` pasan. Falta CI del nuevo commit; Playwright local se abstuvo de ejecutar porque falta declarar el proyecto sandbox en el guard. El PR sigue abierto, sin fusionar ni desplegar.

## P1 — Aprobar destino seguro para backup del E2E Sandbox — 2026-10-14

- El proyecto `aeeootdmuiqkfeernskw` figura en plan Free y no está verificado como exclusivamente sintético. Los conteos previos de `public` no prueban procedencia; no se leyeron filas ni Auth.
- Antes de exportar, el responsable de datos debe clasificar/proteger el posible PII y aprobar alcance; Seguridad/Operaciones debe designar un runner remoto y destino cifrado con región, acceso, retención, borrado y custodia de claves definidos. No usar el portátil.
- Evaluar dump lógico selectivo por CLI excluyendo Auth, Storage y esquemas/tablas innecesarios. Un dump schema-only o de `zaltyko` sin filas no restablece estado operativo; datos greenfield también requieren clasificación y cierre de dependencias/fixtures. Restauración gestionada Supabase requiere plan pagado y copia Auth.
- No exportar, pagar, crear recursos ni correr restore remoto hasta resolver los gates. Restore sintético local PostgreSQL 17 PASS en Main no prueba el backup/restore remoto. Evidencia: [`sandbox-backup-restore-viability-2026-10-14.md`](../../docs/qa/sandbox-backup-restore-viability-2026-10-14.md).

## P1 — Eliminar topes silenciosos en la cotización mensual — 2026-10-14

- `buildMonthlyInvoiceOptions()` en `monthly-invoice-service.ts` conserva topes fijos sin detectar excedentes: 100 tarifas, 1.000 inscripciones, 2.000 membresías/asignaciones, 4.000 coberturas y 1.000 pagadores/facturas existentes.
- En sedes que superen esos conteos, la vista previa puede omitir datos de facturación; en especial, una factura previa omitida podría permitir una emisión duplicada.
- Resolver en un parche separado con paginación keyset completa o centinela que bloquee toda la cotización al detectar exceso. No aceptar totales ni emitir parcialmente.

# P1 — Cerrar verificación runtime de proyecciones de retención — 2026-10-14

- Fases 1/2 están integradas en Main `820eedb06ce627c49322054ff5ad347faffb9aed`, pero solo hay unit tests con mocks y compilación Drizzle/param de `pg`; no se probó PostgreSQL ni E2E. El SQL compilado y `prepareValue` no demuestran que el aislamiento, locks, replay y agregados funcionen en una transacción real.
- Antes de cambiar el gate: PostgreSQL sintético local con activación/desactivación concurrente entre páginas, dos workers compitiendo por scopes y replay idempotente; verificar locks ascendentes, rollback y sumas completas sin alterar el CTE. Después completar E2E autenticado apropiado.
- **NO-GO** hasta cerrar evidencia runtime. Sin remoto/Sandbox para esta validación.
- Evidencia y comandos focales ya reportados: [`retention-projections-runtime-gate-2026-10-14.md`](../../docs/qa/retention-projections-runtime-gate-2026-10-14.md).

## P0 — Desbloquear CI sintético y cerrar gates de publicación — 2026-10-15

10:48UTC: candidato5344e9d5/CI38719360128FAIL, Chromium31.6s/WebKit32.3sPASS+cleanup
reportadorunner, Firefoxbuild240santesPlaywright/cleanup; gate116378981309FAIL.
Security/SBOM/Unit/Build/restoejecutadosPASS. Preparar experimento acotado de
excluir únicamenteStudio/meta si fuenteCLI2.84.2 y revisión respaldan independencia,
sin tocar auth/db/REST/storage/Kong/env/checks/240s/cleanup. No causalidadprobada,
no nuevoCI hastaentregafinal/review/protecciones. SuplementoSQLversion/extensiones
solo catálogo pendiente de revisión; no upgrade ni mantenimiento automático.

Integración local posterior: fallback por13digests, status entero positivo, identidad linuxamd64/config/RepoDigests antesydespuésretag,600s compartidos; Frontend75GO+QA119sinbloqueantes, Main80/80mockPASS. Pendiente único CI nuevo tras comprobar protecciones. Diagnóstico tracingNOresuelve causa240s; no repetir pruebas locales completas ya cerradas. Fuente digest-fallback-prepared-2026-10-15.md.

Actualización vigente de6c3a64: CI38703429157FAIL por rate-limitChromium/WebKit, build240sFirefox y3unitarios. Fixunitario localc8f9c621 revisado; diagnósticobuild localc60a28b1 integrado31/31PASS, sincausaresuelta niotraCI. QA prepara fallback PORdigestlinuxamd64idéntico, sin pullsruntime todavíaycuotaHub no garantizada. No repetir corridaidéntica/ampliartimeouts.

Catálogo remoto autorizadoMain15oct: prod no tiene namespaceszaltyko/domain_private; Sandbox faltan5tablasnuevas y2columnasmensuales; ambos no tienenbtree_gist. Debe cerrar esquema+recuperación antes deDDL/activación. No tocar filas ni inferir datos sintéticos. Datosactuales en remote-schema-catalog-2026-10-15.json; no esreadiness. Los puntos inferiores de5001651c sonhistóricos, no prohibiciónvigente de consultar metadata.

- Candidato `5001651c`, PR #226 sin merge: run `38698304250` falla en descarga de distintas imágenes, antes del E2E funcional. Build, unitarios y demás checks ejecutados pasan; jobs Sandbox SKIPPED. Diagnosticar con errores acotados/saneados, sin cambiar imágenes ni relajar pruebas, plazos o aislamiento.
- QA prepara parche local de diagnóstico; Frontend revisa corrección mínima de shell-quote móvil y aplicación efectiva de parches braces/node-forge. No asumir que seguridad/SBOM web verifica dependencias móviles.
- Previews y workflow Deploy desactivados; gate sintético requerido en main. No merge/despliegue ni acceso a datos Sandbox/producción autorizado. Mantener pendientes revisión independiente, compatibilidad/recuperación del destino y autorización de publicación.
- Fuente vigente: [`release-gates-summary-2026-10-15.md`](../../docs/qa/release-gates-summary-2026-10-15.md). Prioridad comercial: recibir usuarios esta semana; no prometer fecha hasta cerrar los gates.

- Actualización: diagnóstico CI endurecido a etiquetas fijas sin stderr arbitrario, revisión QA103 GO y 13/13 pruebas PASS; shell-quote móvil1.11.0 de Frontend bb8b94ba integrado selectivamente con evidencia local 337/337. Pendientes nueva CI y alcance de 23 avisos high npm móvil (no asumir que son 23 vulnerabilidades distintas). Producción public139/RLS139 sin tablas zaltyko; Sandbox public138/RLS138 y zaltyko80/RLS80, solo metadatos, sin prueba de políticas/procedencia. Usuario permite intervenir si necesario; por ahora sin DDL/datos/despliegues. Preparar compatibilidad y recuperación antes de aplicar.

## P0 — PR #234: hacer cumplir solo lectura Free antes de publicar

- Actualización de integración: resueltos localmente los 13 conflictos con #236, preservando guards, versiones más recientes del MVP y bloqueo de red estricto. Eliminada la copia transitiva Zod 3; nueva regresión para hooks y grafo bloqueado. Procedencia acreditada: `f626351` → `d5b8d961` y 1.939 blobs `src/` idénticos en la importación `f0bc9383`. Pendientes CI remota y revisión del nuevo candidato; los resultados del padre no lo validan. Fuente: `docs/qa/mvp-integration-provenance-2026-10-25.md`.

- Candidato exacto: `1637221798bee56b8aee9db176a277429103db40` en PR #234, base real `f84fd6dc316e41aa7b6a599e67dc8cf2ea0dd74c`. El plan nombró `f626351`, que no es ancestro del HEAD; resolver esta procedencia antes de promoción y no reescribir historial a ciegas.
- CI remota del SHA actual `40193392534`: tipos, unitarios, build, móviles, Chromium/Firefox/WebKit, SBOM, integridad Drizzle, RLS y gate Owner sintético **PASS**. `40193392526` gates operativos PASS; `40193392553` validación estática SQL PASS. Replay PostgreSQL vacío `40190197121` pasó para `234599c9`; no hay cambios SQL desde ese SHA.
- E2E autenticado, smoke, Lighthouse y público quedaron **SKIPPED**. El candidato no está comprobado contra sesiones QA reales. No usar la CI sintética como sustituto del sandbox.
- PR #234 sigue OPEN, `REVIEW_REQUIRED` y `BLOCKED`; no desplegar ni promover. En la matriz documentada, validación autenticada/capacidad Free, ciclo SaaS en esta versión y publicación siguen pendientes.
- Integración pendiente con PR #236 de dependencias, también `REVIEW_REQUIRED`: 94 rutas compartidas con #234, incluidos los cuatro manifiestos/lockfiles de pnpm. Las ramas pasan CI por separado, pero sus versiones de Sentry difieren (`10.76.2` frente a `10.75.2`); una combinación necesita reconciliación y CI nueva antes de fusionar.
- La política acordada conserva datos y deja a la academia excedida en solo lectura hasta archivar excedente o contratar plan suficiente; archivo y upgrade siguen como salidas. Probar sus límites y reversión en el sandbox antes de promoción, sin tocar las cuatro academias protegidas ni alterar el ensayo de caducidad/impago.

## P0 — Cerrar advisories de dependencias web antes de integrar PR #236 — 2026-10-25

- CI `40173405349` sobre el primer SHA de PR #236 informó 14 rutas vulnerables de producción, incluidas advisories críticas de Next.js y DOMPurify y una alta de `body-parser`/Zod. El parche de `follow-redirects` no elimina esos hallazgos.
- En curso: actualizar solo a versiones parcheadas y revisar la transición mayor de Zod 3 a 4.
- Criterio de cierre: auditoría/SBOM sin advisories aplicables, checks remotos obligatorios verdes para el SHA actual y revisión de compatibilidad; no merge ni despliegue antes.
- Sin cambios en datos, proveedores, sandbox o producción durante esta remediación.
- Actualización 2026-10-25: run `40174265519` para SHA `492ad418ecd8262fc2c470e9f21af64cd5e01918` pasó seguridad/SBOM, RLS, integridad de migraciones, móvil y GitGuardian; fallaron lint/tipos, build y 80 tests por cambios de Zod 4. El parche local adapta records, issues, variables requeridas y conserva UUID-like mediante `z.guid()` (678 usos) con regresión; falta enviar este candidato y obtener CI verde. No hubo build/test local, merge ni deployment.
- Seguimiento `40175242597` (`72c0588bb11ad6096e13f2b1b149c0708d7debad`): lint, build, unitarias y gates de seguridad/database pasan. Chromium, Firefox y WebKit fallaron solo el conteo del guard de red: detectaron peticiones bloqueadas al origen exacto de Sentry CDN, ninguna continuó a la red. Parche local reconoce ese origen como telemetría esperada, mantiene los abortos y prueba script y envelope. `git diff --check` pasa; no se hicieron pruebas/builds locales. Enviar una sola nueva revisión remota cuando el diff y el registro estén verificados.
- Seguimiento `40176727314` (`42007c840929ed3b1b961d667c9c28934d645bc4`): Chromium y Firefox pasan con el ajuste de clasificación, junto con build, unitarias, lint y controles de seguridad/database. WebKit llegó al límite interno de 240 s al preparar su E2E; generó las páginas, pero no acabó optimización/trazas. Aumentar solo su límite de build en Actions a 360 s conforme al límite remoto previamente autorizado; conservar 240 s fuera de GitHub Actions. Pendiente CI remota; sin builds/tests locales, merge ni deployment.
- Seguimiento `40178355617` (`230f8171b025dcb1958c27aa70d72f32fb758b5a`): falló una aserción estática que aún exigía el timeout antiguo; el parche actualiza ese contrato. WebKit con el nuevo límite y build/unitarias todavía pendientes al corte. No lanzar otra corrida hasta que cierre esta CI; no se ejecutó nada localmente.


## 2026-10-25 — Huecos demostrados antes de cerrar el MVP

- **P1 aislamiento de ficha por sede propia:** parche preparado y regresión
  PostgreSQL integrada; pendiente de CI remota del nuevo commit. La sede de un
  hermano no puede autorizar la lectura de la ficha objetivo.
- **Alta familia/gimnasta antes del grupo:** los contratos actuales exigen un
  ancla previa y forman un ciclo. Implementar bandeja organizativa persistente
  solo Owner/Admin de todas las sedes y primera asignación explícita a grupo real.
  No grupos ocultos, anclas derivadas de familia/auditoría ni relajación de rutas
  limitadas por sede. Contador SaaS incluye pendientes; resumen de entrenamiento
  por sede no debe contarlos como participantes. No requiere migración según
  revisión estática del esquema, pero sigue pendiente de implementación completa
  y comprobación autenticada.
- **Fechas de regularización histórica:** el archivo ordinario nuevo conserva
  `ends_on` pasado y evita rangos invertidos. Revisar el mismo patrón en el servicio
  de regularización existente sin cambiar el ensayo ni reescribir su historial.
- **Publicación:** base SQL reconstruida en CI no demuestra esquema productivo.
  Catálogo test no acredita Live; ver auditoría externa production-release-base-readonly.


## 2026-10-25 — Guard de contacto en waitlist canónica (antes de exponerla)

Auditoría estática: `assertGuardianCanContactAthlete` en waitlist-service valida vínculo familiar sin comprobar starts_on efectivo, actividad de familia/tutor ni ancla operativa en sede destino. No se localizó caller de joinWaitlist en rutas de app: explotación pública NO VERIFICADA; no se afirma envío de correo. Antes de conectar esa lista, pasar locationId al guard y exigir relación vigente por fecha civil de sede, familia/tutor activos y vínculo operativo exacto, con positivos y rechazos nativosPG/snapshots sin parciales. No se amplía la lista de espera dentro de esta entrega del MVP.


## 2026-10-26 — Cierre fiscal del vendedor antes de Live

Elvis Valdes Inerarte prevé alta como autónomo en España, aún pendiente. Completar NIF/domicilio/alta efectiva y confirmar territorio/tratamiento fiscal; comprobar recepción/respuesta de hola@zaltyko.com, cerrar términos/privacidad/encargo e implementar impuesto e importe final de Checkout antes de abrir. El perfil comercial bloquea Live en servidor y acciones, conserva test/Portal/eventos firmados. No marcar verificaciones solo por rellenar datos. Guía docs/deployment/spain-seller-activation-2026-10-26.md. CI remota del cambio pendiente; sin despliegue productivo.


## 2026-10-26 — Gates alojados restantes sobre candidato definitivo

- Completar segundo registro QA de entregas con contraseña/consentimiento humanos y confirmar correo; no reutilizar usuarios ni academias del ensayo. Mantener pendientes matriz alojada dos academias/dos sedes, denegaciones y recuperación sobre candidato definitivo.
- Completar aceptación visual375/768/1280: geometría correcta no sustituye revisión visual cuando la captura tiene escala distinta.
- Defecto menor reproducido: enlace residual del directorio retirado en registro con flagfalse; guard y regresiones preparados, pendientes CI/revisión/publicación.
- Mantener cierre fiscal/Live y primera academia externa como gates independientes; los rechazos Free sin parciales de e09 no equivalen a producción.
