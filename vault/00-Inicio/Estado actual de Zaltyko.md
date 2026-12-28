---
status: historical
owner: producto
last_reviewed: 2026-10-14
source:
  - ../PRODUCT-ANALYSIS.md
  - ../BUSINESS-ANALYSIS.md
  - ../ROADMAP.md
  - ../docs/GO_LIVE_REVIEW_2026-04.md
  - ../AGENTS.md
---

> **Histórico.** Desde diciembre de 2026 manda [[Changelog interno]] para saber qué hay y [[Decisiones]] para saber qué va después (plan del 24-12-2026). Esta nota se conserva como registro; no se usa para precios, funciones ni prioridades.

## Corte de integración MVP — 2026-10-14

La facturación mensual por gimnasta y tarifa está integrada y publicada en
PR #226, SHA `31a0dd02`: familia+sede+mes, pagador/vencimiento explícitos,
cotización de servidor e idempotencia. Emite cargo pendiente manual. La UI
resuelve familia y tarifa; el pago recibido sigue separado. Pasan 23 tests
focales, 12 tests de auth, TypeScript, lint y formato. La build local completó,
pero Chromium no demostró login ni el recorrido completo; DEMO-READY y
PILOT-READY siguen NO.

El cierre Backend+Frontend está integrado localmente en `eac4ab26`: crear
tarifa mensual, validaciones compartidas, errores de catálogo diferenciados,
opciones por sede y replay tras pago con estado real. Pasan 21 tests focales
de integración, TypeScript y ESLint. Responsive real y E2E completo pendientes.
La regla multiclase está consultada: el código suma por inscripción, no una
cuota única por atleta. No validar cuotas reales hasta resolverlo.

CI `38477410346` terminó failure: login efímero falla en tres navegadores;
Owner dashboard 32 PASS y un fallo de navegación WebKit. «Más» móvil pasa.
Preview `31a0dd02` está READY. QA prueba la posible recarga inicial del service
worker; la causalidad aún no se ha demostrado. El PR
#225 sigue `REVIEW_REQUIRED` con @elvisvaldes solicitado. La autorización del
propietario incluye releases progresivos y entornos remotos; cada promoción
requiere evidencia del bloque y respetar los controles reales de GitHub.

Ver [auditoría de integración y ramas](../../auditoria-2026-10-14/mvp-integration-and-branches.md)
y [readiness E2E](../../docs/qa/monthly-billing-e2e-readiness-2026-10-14.md).
Los estados siguientes son cortes históricos anteriores.

## Rebuild SaaS — estado actual 2026-10-13

### Owner MVP — pantallas y asistencia greenfield

Las pantallas Owner greenfield existentes permiten configurar la organización
y sede, crear grupos y fichas mínimas, programar clases recurrentes, registrar
inscripciones pendientes, conciliar pagos manuales recibidos y pasar lista por
sesión con la API Owner greenfield integrada localmente en la rama candidata
`codex/zaltyko-plan-implementation` (HEAD `cd39ab7d`). `/api/attendance` es
legacy y no se debe reutilizar. La UI tiene pruebas focales con mocks; la ruta
y el harness PostgreSQL pasan, pero el E2E autenticado del navegador aún no
está verificado. Además, desde una academia vacía no se puede crear la factura/
cuota que necesita la pantalla de pago manual; DEMO-READY = NO hasta cerrar ese
P0. La rama está publicada en la PR #226, todavía en borrador; no se ha
fusionado ni desplegado a producción. El detalle está en
[`OWNER-MVP-FRONTEND-CONTRACT-GAPS.md`](../../docs/OWNER-MVP-FRONTEND-CONTRACT-GAPS.md).

La prueba focal nueva cubre el reintento idempotente del alta de academia.

El PR #226 sigue abierto y en borrador. El PR #225 está abierto: GitHub confirma
que `@elvisvaldes` ya tiene permiso `write` y está solicitado como revisor;
todavía no consta una review. No integrar ni publicar el hotfix antes de esa
revisión independiente.

El runner greenfield de CI ya aplicó las 16 migraciones permitidas al proyecto
aislado `Zaltyko E2E Sandbox`, sin tocar su modelo público/legacy. La consulta
remota de solo lectura confirmó 16 entradas en el ledger privado, 80 tablas
greenfield, todas con RLS habilitada y forzada. El seed usa una academia y
cuentas sintéticas `.test`; no copia datos personales.

El CI `38434571600` del commit `aade3c9` pasó build, lint/typecheck, unitarias,
RLS, integridad de migraciones, móvil y SBOM. El E2E autenticado falló en los
tres navegadores al no resolver el rol `button` del `<summary>` nativo de «Más»;
el test ya fija el viewport a 375 px, así que no era un fallo de tamaño de
pantalla. El test actualizado busca el disclosure nativo; el nuevo CI todavía
está pendiente. El Preview de `aade3c9` está `READY` y conectado al proyecto
E2E Sandbox; sigue protegido por SSO. No se creó una rama Supabase de pago.

Validación local del ajuste: navegación Owner 4/4, ESLint y Prettier focal PASS.
La suite autenticada no se ejecutó localmente; Playwright enumera 33 casos para
Chromium, Firefox y WebKit. No se han demostrado aún todos los recorridos por
rol/sede ni la revisión manual completa de accesibilidad. No se modificaron
Producción, Stripe Live ni credenciales.

## Inscripciones Owner — corte local 2026-10-13

`/owner/enrollments` y su API permiten consultar, buscar personas ya
vinculadas a la sede y crear una inscripción `pending` que reserva capacidad;
owner puede activar, pausar, cancelar o completar con historial. El formulario
no crea personas/grupos ni inicia cuotas o cobros. La búsqueda se apoya en
`group_memberships` canónica. Un preview visual local usa etiquetas sintéticas
y datos fijos; no consulta ni modifica academias.

Validación del corte: 13/13 tests focales de rutas/UI, TypeScript, ESLint focal
y `git diff --check` PASS; el build local con Next 15.5.27 genera 291 rutas. El
Preview de Vercel del commit `8e9af4ca` está `READY` y se inspeccionó a 1280 px y
375 px con datos sintéticos y controles deshabilitados. La lista aparece antes
de sus métricas; el formulario, cuando se abre, va primero. No hay E2E owner
autenticado, conexión a base verificada ni prueba manual de teclado/VoiceOver.
No hubo migración remota ni cambios en producción o Stripe Live.

Seguridad de dependencias: Next está en 15.5.27. `pnpm audit --prod` conserva un
moderado en `sprintf-js` vía Swagger UI; la auditoría completa mantiene un alto
en `braces@3.0.3` en desarrollo y moderados transitivos. Las cuatro alertas altas
de `main` son dos advisories repetidos en los lockfiles móvil npm/pnpm:
`braces` (#304/#305) y `node-forge` (#300/#301); no hay versión upstream
corregida. Hay parches locales y pruebas de regresión móviles para ambos; las
regresiones focales pasan 6/6 con Vitest directo. El wrapper pnpm se bloqueó
antes de testear al intentar reinstalar dependencias y rechazar un script
ignorado de `unrs-resolver`; no se aprobó ningún script. Las alertas permanecen
abiertas. La copia raíz de `braces` no usa esa mitigación. GitHub clasifica
`node-forge` como runtime pese a su declaración como devDependency y uso local
encontrado solo en prueba; revisar discrepancia. Gate completo pendiente.
Ver [ADR-0025](../../docs/architecture/adr/0025-inscripcion-owner-pendiente-y-cobros-separados.md)
y [plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md).

## Corte de implementación greenfield — 2026-10-13

La rama local `codex/zaltyko-plan-implementation` ya contiene el modelo
deportivo versionado, alta de academia simplificada, pagos manuales idempotentes,
preferencia familiar manual/automático con entitlement Free/paid, proyección de
cohortes y orden modular del Owner Dashboard. El modo efectivo de cobro sigue
siendo manual: elegir «automático» no inicia cargos. Falta mandato/consentimiento
operativo, provisioning comercial/webhook verificado, worker de cobro seguro y
Stripe Test end-to-end para la arquitectura nueva. Free y trial no pueden usar
automático.

Revalidación local del corte 2026-10-13: suite completa **453 archivos PASS, 1
omitido; 2.343 tests PASS, 3 omitidos**; `pnpm typecheck`, `pnpm lint` e
integridad de migraciones (**7 Drizzle + 109 Supabase**) PASS. El Preview de
Vercel del HEAD `9582ede3` está `READY`; no es producción. Los runners de pagos,
cohortes y layout usan PostgreSQL efímero y datos sintéticos; los tests HTTP de
los endpoints nuevos usan autorización simulada. AC-12 pasa en PostgreSQL
14.20 local: cohortes 362,8 ms p95 y vista compuesta 654,3 ms p95; no mide HTTP,
Auth, navegador ni infraestructura remota.

La revisión independiente del hotfix P0 #225 sigue pendiente aunque
`@elvisvaldes` ya tiene permiso `write` y solicitud de review activa. El cierre
del cron legacy no está integrado ni desplegado; la ruta de cobro seguro sigue
bloqueada hasta aprobarse el hotfix y completar sus gates.

No equivale a E2E autenticado completo, QA humana de accesibilidad, prueba de
restore, medición en plataforma objetivo ni preparación para captar clientes.
Las migraciones greenfield se aplicaron únicamente al Sandbox E2E desde CI; no
se modificó producción. Ver el
[plan maestro](../../docs/plans/2026-10-13-full-saas-implementation-plan.md),
el [backlog](../06-Roadmap-y-Tareas/Backlog priorizado.md) y la auditoría de
[ramas y releases](../../auditoria-2026-10-13/branch-and-release-check.md).

### Alta mínima canónica desde grupos — 2026-10-13

El formulario de grupos permite crear una ficha mínima de gimnasta y añadirla
al grupo en un único envío. La transacción crea persona, atleta, pertenencia
M:N e historial; comprueba organización, rol, sede y cupo; admite reintento
idempotente y no deja ficha huérfana si la plaza no está disponible. Solo pide
nombre y apellidos: no crea familia, cuenta, matrícula, consentimiento ni pago.
Outbox y auditoría no incluyen nombres ni otros datos personales.

Tests focales de ruta/UI (12/12), harness PostgreSQL efímero, TypeScript,
ESLint focal y Prettier en TS/TSX PASS. Los gates auth/RLS/migraciones también
PASS. `pnpm build` completa y genera 289 rutas, pero Next advierte que faltan
variables runtime Stripe/Supabase; no verifica conectividad ni runtime. Quedan
revisión final del diff, E2E con sesión real, QA manual de teclado/lector y
conexión Preview a una base aislada. No se aplicó SQL remoto ni se modificó
producción; el despliegue productivo sigue en `main`. El Preview del commit
`9d6cbcf2` está `READY` y el check Vercel pasa:
https://zaltyko-luqqt6hkx-mentessaas-projects.vercel.app. Está protegido por
SSO; no se verificó con sesión Owner ni contra su base de datos.

### Alta de owner: instrucciones más breves — 2026-10-13

El registro owner explica que primero se crea la cuenta personal y luego se
configura la academia. La búsqueda opcional aparece como comprobación previa a
abrir un espacio nuevo; el texto conserva el límite de perfiles públicos y la
invitación necesaria si la ficha no aparece. La rama de reclamaciones sigue
indicando que requiere revisión y no concede acceso privado. Tests focales
17/17, TypeScript y ESLint pasan. No cambió el alta, el consentimiento ni la
base de datos. En `45d28de7aef64d9f1a362a406ac9d4f0f7a8fa48` se añadió el
landmark `<main>` al shell común de autenticación. Vercel Preview está `READY`:
https://zaltyko-orspo1ez1-mentessaas-projects.vercel.app. DOM confirmado con un
`main` que contiene el formulario; visualmente no altera el diseño. La prueba
focal es 1/1; producción no cambia.

El Preview muestra la academia sintética `TEST active`. La consulta read-only
encuentra ese ID en el sandbox E2E y no en producción; la conexión exacta de la
base de datos del Preview queda **NO VERIFICADA**. La consulta de metadatos de
Vercel halló variables Preview limitadas a otra rama; no se descifraron valores.
No se modificó ningún registro ni se creó cuenta. Ver `OWNER-REGISTRATION-UX.md`.

### Corrección de aislamiento SQL — 2026-10-13

Producción y E2E ya contienen helpers legacy en `zaltyko_private`, con acceso
de esquema para `anon`, `authenticated` y `service_role`. Las migraciones nuevas
usan ahora `zaltyko_domain_private`; un test de PostgreSQL efímero conserva el
helper, sus grants y el comentario legacy, mientras niega `anon` en el esquema
nuevo. La cadena canónica de 14 migraciones, RLS (79/79) y el control de
integridad (7+108) pasan localmente. No se aplicó SQL remoto. Ver ADR-0021.

La lectura de plataforma confirma Supabase PostgreSQL 17.6 en ambos proyectos.
`pgcrypto` está instalado; falta revisar los datos/columnas heredados antes del
upgrade 17.11 anunciado por Supabase. No se han reindexado tablas ni recifrado
datos.

## Revalidación focal — 2026-10-05 (histórica; supersedida)

Producción sirve el deployment READY dpl_EtTisvbmfBSiUyuiWsyvZMXG85nD, commit 12814441. El acceso canónico y el alias /login muestran “¿Olvidaste tu contraseña?” y /auth/forgot-password responde 200. Google inicia el flujo con el cliente Web de Zaltyko y vuelve al callback de Supabase esperado; no se completó la sesión porque no se eligió una cuenta. El registro de dueño mantiene Google desactivado hasta aceptar los términos.

El registro de dueño explica que la cuenta personal se crea primero y que después se busca la academia. En producción el catálogo devuelve cinco fichas operativas y ningún evento; no hay fichas externas independientes. El buscador y el control de duplicados tienen cobertura focal (tests de onboarding y auth: 29/29), pero las reclamaciones siguen apagadas y no se probó una aprobación autenticada en producción.

Stripe Test tiene dos destinos activos hacia Edge Functions de Supabase staging; el antiguo destino Connect que apuntaba a producción está desactivado. Un evento customer.created y un account.updated de una cuenta E2E sintética llegaron a staging con livemode=false y firma válida. Estos receptores solo validan y registran eventos; no prueban el procesamiento de facturas/suscripciones de la aplicación.

Los cuatro precios Test de Starter/Growth coinciden con los planes de staging (19/190 y 49/490 EUR por mes/año). El contrato anual pasa 4/4 pruebas. No se creó una sesión de Checkout ni se completó un flujo autenticado.

Los historiales de migración siguen divergentes: producción tiene 54 registros aplicacionales frente a 53 nativos; staging, 45 frente a 70. No ejecutar reparaciones ni migraciones hasta conciliarlos. GitHub mantiene cuatro alertas altas abiertas para dos advisories móviles sin versión upstream corregida; los parches y pruebas permanecen en el repositorio.

Pendiente real: completar el callback con una cuenta Google de prueba autorizada; probar la recuperación de contraseña con una cuenta existente; confirmar entrega y procesamiento del webhook de suscripción tras el Checkout Test anual (el E2E y los checks obligatorios pasaron en PR #211; el cambio de CI sigue sin fusionar y la sesión de staging se expiró sin pago); habilitar reclamaciones solo tras validar solicitud/aprobación/edición con roles aislados; obtener derechos escritos de reutilización antes de publicar fichas externas.
## Revalidación focal — 2026-10-02

Esta pasada cubrió Google OAuth, recuperación de contraseña, onboarding de propietarios, autorización del directorio, copias y estado de migraciones; no es una auditoría GO integral del producto. Google ya usa el cliente web correcto y llega a la pantalla de Google; falta el E2E con una cuenta del usuario. El formulario de recuperación está visible, pero SMTP no está listo: Brevo valida 6/7 registros DNS y DMARC requiere añadir el destino de informes; todavía no hay clave SMTP ni prueba de entrega. La búsqueda de academia existe en el onboarding, pero producción no tiene las tablas del directorio y el buscador permanece apagado. Los historiales de producción y sandbox no están conciliados; no se aplicaron migraciones ni se cambiaron flags. La organización Free tiene dos proyectos activos y uno inactivo; no hace falta borrar el inactivo para una copia externa. Aún no hay un respaldo completo: el SQL por defecto probado era solo esquema y el Storage productivo registra un objeto que debe exportarse aparte. Los asesores actuales marcan tres tablas internas sin policies (con default-deny por RLS), 60 FKs sin índice y otras advertencias que no deben corregirse globalmente sin revisión. PR #185 sigue abierta y necesita una aprobación independiente; además, la rama local incorpora una corrección de concurrencia aún no subida. Evidencia y pendientes detallados: [[Backlog priorizado]] y [[Changelog interno]].

> **Último release verificado — 15/09/2026:** `dpl_4TPg61AGHERGjK8yx5U8ijF6f7ho` está en **READY** y aliasado a `zaltyko.com`. El shell de Super Admin ya no recorta la navegación en tablet: a 805 px muestra un drawer accesible con Inicio, Usuarios, Academias, Academias Públicas, Cobros, Soporte, Configuración y Logs; en escritorio el sidebar conserva el acceso completo. La sesión autenticada se verificó sin errores ni warnings de consola. TypeScript, ESLint, contratos focales (8/8) y `git diff --check` pasan; el gate integral inmediatamente anterior a este ajuste CSS-only permanece en **305 archivos; 1.857 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; 57 variables; build 230/230**. Sigue NO VERIFICADO: E2E por rol con cuentas nuevas, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 15/09/2026:** `dpl_8ec1mNSdWrkXxWWrPZnd2vev19Ke` está en **READY** y aliasado a `zaltyko.com`. La home tiene una propuesta y CTA más claras en el primer viewport; el alta de gimnastas presenta primero el contacto familiar obligatorio y deja la configuración opcional en un disclosure; el modal conserva scroll interno y footer estable. Super Admin distingue revenue SaaS de cobros internos y muestra la serie mensual real o un estado vacío honesto. Assets CSS/chunks 200 y las tres superficies se verificaron visualmente sin errores ni warnings de consola. Gate completo: **305 archivos PASS + 1 omitido; 1.857 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; 57 variables; dependencias/migraciones, TypeScript y ESLint PASS; build 230/230**. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol con cuentas nuevas, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 23:38 CEST / 21:38Z:** `dpl_BKHq1pZYnwwEb9X9YA6Vpn9gGgfT` está en `READY` y aliasado a `zaltyko.com`. `/signup`, `/registro` y `/register` preservan `?role=` y llevan al registro canónico; el alta por rol continúa a coach/padre/atleta o marketplace en lugar del wizard de owner. El alta de gimnastas muestra el contacto familiar obligatorio y revela el error cuando falta. Los avisos de facturación Stripe respetan preferencias por propietario y Dependabot quedó configurado semanalmente. Verificado en live: aliases 307 correctos, rutas públicas y health 200 (DB/cronAuth `ok`), sitemap con 81 URLs incluyendo `/modules/*`, build 230/230 y UI autenticada de alta sin errores ni avisos de consola. Gate completo final: **304 archivos; 1.855 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; 57 variables; dependencias/migraciones, TypeScript y ESLint PASS; build 230/230; `git diff --check` limpio**. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E de cuentas nuevas por rol, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 22:56 CEST / 20:56Z:** `dpl_9ac5cuVSqnYdKj6j4ECmLE188m3T` está en `READY` y aliasado a `zaltyko.com`. El panel de Preferencias normaliza aliases legacy al contrato canónico y el componente avanzado antiguo queda como wrapper compatible; la política única de entrega sigue aplicándose a email e in-app. Build prebuilt, `/api/health` 200 con DB/cronAuth `ok`, alias confirmado por Vercel y sesión autenticada confirma todos los switches de in-app/email/recordatorios sin errores ni avisos de consola. TypeScript, ESLint, tests focalizados y `git diff --check` pasan; el gate completo pasa **301 archivos; 1.845 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; build 227/227**. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 21:31 CEST / 19:31Z:** `dpl_DdajaQmWP41gv95HqEBDLGc4Dm88` está en `READY` y es el deployment vigente de `zaltyko.com`. El breadcrumb es contextual: Super Admin vuelve a su dashboard y una academia vuelve a su dashboard de academia; Soporte y rutas frecuentes están en español. Gate completo: **299 archivos; 1.841 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227; git diff --check**. Smoke live: rutas públicas y Super Admin 200, health DB/cronAuth `ok`, CSS 200 y logs recientes sin errores. Sesión autenticada confirma navegación, Soporte, filtro `Abierto`, inicio contextual y cero errores/avisos de consola. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol real, activación anónima completa, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 21:14 CEST / 19:14Z:** `dpl_EeqjDUwVx2qxD5s3aHeVkLwcYZxW` está en `READY` y es el deployment vigente de `zaltyko.com`. Soporte Super Admin usa el esquema actual, cuenta respuestas y aplica filtros reales; el breadcrumb muestra “Soporte” y las rutas frecuentes ya no caen a copy inglés. Gate completo: **299 archivos; 1.841 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227; git diff --check**. Smoke live: rutas públicas y Super Admin 200, health DB/cronAuth `ok`, CSS 200 y logs recientes sin errores. Sesión autenticada confirma Soporte, filtro `Abierto`, navegación global y cero errores/avisos de consola. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol real, activación anónima completa, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 20:51 CEST / 18:51Z:** `dpl_F1xYvvwTv3VhJsfQVdtpPGJLwxwD` está en `READY` y es el deployment vigente de `zaltyko.com`. Header global, sidebar y menú móvil de Super Admin consumen un único registro y muestran Inicio, Usuarios, Academias, Academias Públicas, Cobros, Soporte, Configuración y Logs de forma consistente. La sesión autenticada confirma Cobros globales, catálogo/estados reales y cero errores/avisos de consola. Gate completo: **299 archivos; 1.841 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227; git diff --check**. Health DB/cronAuth `ok`; CSS 200 y logs recientes sin errores. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol real, activación anónima completa, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 20:30 CEST / 18:30Z:** `dpl_CHim4CGhT1JQEm4a4rqs3xRsaA1V` está en `READY` y es el deployment vigente de `zaltyko.com`. El corte elimina residuos de copy/terminología y convierte las superficies Super Admin de Cobros y Configuración en vistas operativas de solo lectura: métricas globales, planes/estados, catálogo y flags efectivos. La navegación incluye Cobros, Soporte y Configuración. Gate: **299 archivos; 1.841 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227**. Smoke público y de rutas Super Admin 200; sesión autenticada visual confirma **Cobros globales**, **Configuración global** y la navegación nueva sin errores/avisos de consola; `/api/health` confirma base de datos y cronAuth `ok`; logs recientes sin errores. No se hicieron migraciones ni cambios de datos reales. Sigue NO VERIFICADO: E2E por rol real, activación anónima completa, WCAG manual, Stripe Live/webhooks/settlement, entregabilidad, privacidad de menores, pagos locales y cohortes reales.

> **Último release verificado — 14/09/2026 17:59 CEST / 15:59Z:** `dpl_AqBgShnfewwg6NsmsBUVZXkhKdgn` está en `READY` y es el deployment vigente de `zaltyko.com`. Sidebar y dashboard de Club Ursel comparten la suscripción efectiva y muestran **Starter · En período de prueba · 1/75 gimnastas · 3/20 entrenamientos**. El perfil usa el `academyLimit` real para su capacidad y muestra el rol `Super administrador` en vez de una etiqueta fija de propietario; los estados de suscripción están traducidos. Las modalidades aún no disponibles tienen una CTA honesta de contacto/priorización. Gate: **299 archivos; 1.839 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; los tres CSS públicos responden 200 y logs recientes sin errores. No se hicieron migraciones ni acciones destructivas. Sigue NO VERIFICADO: E2E por rol real, activación anónima completa, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Último release verificado — 14/09/2026 17:04 CEST / 15:04Z:** `dpl_3guRBDN7oGia7ZJZFa5egrt7YsjL` está en `READY` y es el deployment vigente de `zaltyko.com`. La tarjeta de Stripe Connect traduce todos los estados de onboarding y los recibos desconocidos ya no filtran valores técnicos. Smoke live final: Super Admin muestra **Activo**; Club Ursel Billing carga **Starter · En período de prueba**, límites **75/20** y planes **Free/Starter/Growth**. Gate completo: **298 archivos; 1.836 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; logs recientes sin errores. No se hicieron migraciones ni acciones destructivas. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Último release verificado — 14/09/2026 16:50 CEST / 14:50Z:** `dpl_uYBcqjagmiJWSgdzcEs3VZSzJ9xZ` está en `READY` y es el deployment vigente de `zaltyko.com`. El resolver público de estados de suscripción se comparte ahora entre Super Admin, Billing Summary, Billing Panel, detalles de academia/usuario y dashboard; no se filtran valores Stripe/DB ni estados desconocidos sin traducir. Smoke live: Super Admin muestra **Activo**; Club Ursel muestra **Starter · En período de prueba · 1/75 gimnastas · 3/20 entrenamientos**; Billing muestra **Free, Starter y Growth**. Gate completo: **298 archivos; 1.836 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; logs recientes sin errores. No se hicieron migraciones ni acciones destructivas. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Último release verificado — 14/09/2026 16:36 CEST / 14:36Z:** `dpl_7D1RYLTEjaQ2yZcy3txXBqS1UUsj` está en `READY` y es el deployment vigente de `zaltyko.com`. Se centralizaron las etiquetas públicas de estados de suscripción: Super Admin y el resumen de plan ya no muestran `Active` ni otros valores Stripe/DB sin traducir; Club Ursel conserva **Starter · En período de prueba · 1/75 gimnastas · 3/20 entrenamientos**. Gate completo: **298 archivos; 1.836 tests PASS + 2 omitidos; 324 APIs sin riesgos; RLS 71/71; TypeScript/ESLint; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; logs recientes sin errores. No se eliminaron cuentas ni datos; los 23 dueños sin academia siguen visibles como indicador de activación. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Último release verificado — 14/09/2026 13:50 CEST / 11:50Z:** `dpl_2DRyunzveXFstazhehCG8TPK42zu` está en `READY` y es el deployment vigente de `zaltyko.com`. La atención del dashboard ya identifica importaciones CSV reales con estado, filas afectadas y CTA al lote; evaluaciones, historiales y formularios respetan la fecha de calendario de la academia y todos los tipos canónicos tienen etiquetas/colores consistentes. Se eliminó una consulta de evaluaciones que se descartaba, el historial incorpora “Fecha Fin” y su endpoint normaliza filtros opcionales ausentes para evitar un 500 de Zod al abrirlo sin filtros. Gate completo: **291 archivos; 1.818 tests PASS + 2 omitidos; API sin riesgos; RLS 71/71; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; smoke autenticado de Club Ursel en pestaña limpia de escritorio confirma dashboard, evaluaciones e historial sin errores ni warnings de consola. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.
> **Último release verificado — 14/09/2026 14:09 CEST / 12:09Z:** `dpl_3d6G71H9fGLvgDxPaTAMu7dYa1KZ` está en `READY` y es el deployment vigente de `zaltyko.com`. El panel Super Admin ahora muestra la última academia desde `academies.created_at` y el último usuario desde `profiles.created_at`; ya no presenta la fecha de una entidad como si fuera la otra. Gate completo: **292 archivos; 1.820 tests PASS + 2 omitidos; API sin riesgos; RLS 71/71; build 227/227**. `/api/health` responde 200 con base de datos y cronAuth `ok`; smoke autenticado de Super Admin muestra “Última academia” y “Último usuario” correctamente, sin errores ni warnings de consola. Sigue NO VERIFICADO: E2E por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Release anterior verificado — 14/09/2026 13:50 CEST / 11:50Z:** `dpl_2DRyunzveXFstazhehCG8TPK42zu` está en `READY` y corresponde al corte de importaciones CSV, evaluaciones, fechas internacionales y endurecimiento del historial descrito en la reconciliación siguiente.

> **Último release verificado — 14/09/2026 05:32 CEST / 03:32Z:** `dpl_EXU97UU7mEHxfMmSBt8c4Zwp3djt` está en `READY` y es el deployment vigente de `zaltyko.com`. Se corrigió la ruta de sesiones recurrentes: ya no pasa callbacks de servidor a un Client Component y la pantalla muestra la configuración automática y el botón “Generar sesiones manualmente”. El dashboard separa sesiones reales de entrenamientos base recurrentes, calcula la semana con la zona IANA de la academia y las CTAs guiadas son contextuales. `pnpm verify:production`, `vercel build --prod --yes` (227/227), TypeScript, ESLint focal y `git diff --check` pasan; contratos focales de semántica, CTAs y frontera server/client 12/12. Smoke live: rutas públicas 200, dashboard sin sesión 307 y atención protegida 401. Dashboard, clases, grupos y sesiones recurrentes autenticados se verificaron en pestañas limpias sin errores ni warnings de consola. Sigue NO VERIFICADO: E2E móvil/por rol real, WCAG manual, Stripe Live completo, entregabilidad, privacidad de menores, métodos de pago locales y cohortes reales.

> **Último release verificado — 14/09/2026 04:37 CEST / 02:37Z:** `dpl_DCRJCVuNzKzTEC9YPiqHaNF3Vt1q` está en `READY` y es el deployment vigente de `zaltyko.com`. La fecha y hora de sesiones se resuelven en la zona IANA de la academia también en servidor; las zonas inválidas hacen fallback seguro al país. El dashboard del dueño ofrece “Abrir planificación” cuando no hay clases hoy. Gate de producción verde; suites focales **18/18**; build 227/227. Smoke live: rutas públicas 200, entrada protegida sin sesión 307 y atención protegida 401; Club Ursel autenticado sin errores ni warnings de consola.

> **Último release verificado — 14/09/2026 03:15Z:** `dpl_8mt2jtxtiQZwPqZXJCr5UwDo9ieH` está en `READY` y es el deployment vigente de `zaltyko.com`. El dashboard operativo mantiene la resolución de zona horaria y fecha de calendario internacional, y sus estados de datos ahora se presentan en lenguaje de producto: el usuario no ve SQL ni nombres internos de tablas. Gate: **282 archivos PASS + 1 omitido; 1.791 tests PASS + 2 omitidos; 324 APIs (215 mutantes) sin riesgos; RLS 71/71; build 227/227**. Smoke live: `/api/health`, `/status`, `/`, `/pricing` y la entrada de dashboard 200; atención protegida 401 sin sesión.

> **Último release verificado — 14/09/2026 03:00Z:** `dpl_BYhdNbXQbV1RWRTNAh7MVVwLPh5k` está en `READY` y es el deployment vigente de `zaltyko.com`. El dashboard operativo respeta `academies.timezone` y consulta `class_sessions.session_date` como fecha de calendario exacta, evitando desplazamientos UTC en clases y pendientes de asistencia. Gate: **281 archivos PASS + 1 omitido; 1.790 tests PASS + 2 omitidos; 324 APIs (215 mutantes) sin riesgos; RLS 71/71; build 227/227**. Smoke live: rutas públicas 200, dashboard sin sesión 307, atención protegida 401.

# Estado actual de Zaltyko

## Corte de implementación greenfield — 2026-10-13

En la rama local `codex/zaltyko-plan-implementation` se implementó y probó el
modelo versionado de especialidades/actividades complementarias, el alta simple
de academia, la proyección de cohortes conectada al motor de invalidaciones y
el orden modular persistente por usuario/academia (drag, botones alternativos y
reset, con prioridades/score anclados).
El benchmark sintético local (PostgreSQL 14.20; 5.000 atletas, 2 M asistencias,
20 identidades) pasa AC-12: cohortes 362,8 ms p95; vista compuesta 654,3 ms p95.
Es una medida de capa de servicio, no de HTTP, Auth, navegador ni infraestructura
remota. Falta revisar los recorridos autenticados por rol, observar SLA del
writer, validar la ejecución en plataforma, cerrar cobros seguros y probar el
reordenador con VoiceOver y propietarios. No es una declaración de lanzamiento.

Verificación de release solo lectura, revalidada el 2026-10-13 05:31 UTC: aliases
`zaltyko.com` y `www.zaltyko.com` siguen en `dpl_8fcdzLweJt7vDRBxNeR9Tu6kfzgv`,
deployment **READY** de `main` (`aac78521`). El PR #224 sigue abierto. El hotfix
P0 #225 está abierto y no fusionado; su preview `dpl_AFpK2LvPdQEeRfqmAzag1kXhVeTY`
está **READY** y los checks obligatorios consultados están verdes (E2E público,
Lighthouse y smoke se omiten por configuración). La mitigación todavía no está
en producción, por lo que sigue vigente el riesgo del cron legacy. Los
historiales remotos de migraciones continúan divergentes. No se fusionó PR,
desplegó, cambió alias ni aplicó migraciones. Ver
[`auditoría de ramas y releases`](../../auditoria-2026-10-13/branch-and-release-check.md).
Los valores de release son una observación puntual; comprobarlos de nuevo antes
de actuar.

> **Release productivo vigente — 14/09/2026 22:27 CEST:** `dpl_4iJiwrMNCZAq1ThGLvNtwsUQJfR7` está en `READY` y aliasado a `zaltyko.com`. La pantalla de Preferencias ahora gobierna los envíos reales: email e in-app aplican switches por tipo, recordatorios por ventana y canales legacy; el cron no cuenta como entregado lo que el destinatario desactivó y el recordatorio manual de pago comunica el estado real. Gate: **301 archivos (1 omitido), 1.845 tests PASS (2 omitidos), 324 APIs sin riesgos, RLS 71/71, build 227/227**. Smoke público y `/api/health` 200 con DB/cronAuth `ok`; preferencias autenticadas visualizadas sin errores/avisos de consola. No hubo migraciones ni cambios de datos reales. Siguen `NO VERIFICADO` la entregabilidad externa, contactos legacy sin perfil, E2E por rol real, WCAG manual, privacidad de menores, Stripe Live/webhooks, pagos locales y cohortes de activación.

> **Release productivo vigente — 14/09/2026 19:21 CEST:** `dpl_9EivbG82fq1zhFxR4cqTB8VKWuk9` está en `READY` y aliasado a `zaltyko.com`. Se cerró la última capa de consistencia semántica: artículos/pronombres de entrenamientos y staff, además del fallback de presets compuestos, quedan gramaticales y neutrales. Gate: **299 archivos (1 omitido), 1.841 tests PASS (2 omitidos), 324 APIs sin riesgos, RLS 71/71, build 227/227**. Smoke live: rutas públicas, CSS y `/api/health` 200; DB/cronAuth operativos; logs recientes sin errores; Club Ursel autenticado confirma los textos corregidos. No hubo migraciones ni cambios de datos reales. Stripe Live/webhooks, entregabilidad externa, E2E por rol real, WCAG manual, privacidad/retención de menores, pagos locales y cohortes de activación siguen `NO VERIFICADO`.

> **Release productivo vigente — 14/09/2026 18:50 CEST:** `dpl_Bn3zvQ9xRZFZL1vLkMhyCzBFSHEW` está en `READY` y aliasado a `zaltyko.com`. La pasada de calidad cerró la coherencia de lenguaje operativo en grupos, entrenamientos, staff, reportes y superficies relacionadas, con pluralización compuesta/inclusiva y estados neutrales. Gate: **299 archivos (1 omitido), 1.840 tests PASS (2 omitidos), 324 APIs sin riesgos, RLS 71/71, build 227/227**. Smoke live: `/api/health` 200 (DB y cronAuth), CSS 200, logs recientes sin errores; Club Ursel autenticado confirma los copies corregidos en grupos, entrenamientos y staff. No hubo migraciones ni cambios de datos reales. Stripe Live/webhooks, entregabilidad externa, E2E por rol real, WCAG manual, privacidad/retención de menores, pagos locales y cohortes de activación siguen `NO VERIFICADO`.

> **Corrección de fuente — 14/09/2026 05:32 CEST:** el deployment vigente es `dpl_EXU97UU7mEHxfMmSBt8c4Zwp3djt` y el gate focal actual es 12/12; los bloques históricos de abajo conservan los conteos de sus propios releases y no deben usarse como estado live.

> **Hito histórico — 14/09/2026:** `dpl_H7m5gTf9ahxeRYSwdALDrtnDQRMD` fue un release anterior. Se conserva para trazabilidad; el deployment vigente está indicado en la nota superior.

> **Optimización de experiencia — 14/09/2026:** el dashboard de academia baja de 614 kB a **407 kB First Load JS** con sparklines, widgets secundarios, rutas puras de onboarding y realtime diferido. Las CTAs de clases de hoy llevan directamente a pasar lista, las futuras conservan “Ver clase” y las que aún no tienen sesiones muestran “Configurar sesiones”. En atletas, las acciones masivas ahora archivan atómicamente conservando historial y exportan solo la selección. La build mantiene 227/227 páginas y el smoke autenticado de Club Ursel confirma dashboard y atletas sin errores de consola.

> **Fuente de verdad vigente — 14/09/2026:** el árbol local final pasa `pnpm verify:production` con **281 archivos de test PASS + 1 omitido; 1.788 tests PASS + 2 omitidos**, auditoría estricta de **324 APIs (215 mutantes, 0 riesgos)**, `pnpm gate:all`, TypeScript, ESLint, `git diff --check` y build de producción con **227 páginas generadas**. La suite del release gate se ejecuta con un worker único para evitar carreras entre mocks y datos compartidos. RLS está cubierta 71/71 y el contrato semántico PostgreSQL aislado pasa con 0 tablas sin RLS y 0 políticas globales no aprobadas. Esta es la cifra vigente; las reconciliaciones anteriores son hitos históricos. Se corrigió el copy de portal familiar, el importador CSV ahora tiene lotes trazables con rollback protegido, la auditoría visual corrigió tokens Tailwind inválidos que dejaban una sección sin fondo y tabs sin contraste, el H1 animado conserva un texto accesible para lectores de pantalla y la tabla comparativa anuncia Sí/No a tecnología asistiva. El onboarding del owner ahora muestra “Paso 1 de 5” y una barra de avance del 20%, evitando confundir la creación de la cuenta con la academia ya configurada; el selector de rol móvil usa dos columnas y tarjetas de altura mínima para acercar campos y CTA al primer viewport. Las pantallas de clases, grupos, atletas, evaluaciones, historial, calendario, asistencia, entrenadores y soporte ahora preservan configuración real, filtran archivados y evitan mezclar tenants; los contadores de clases deduplican atletas. Las acciones masivas de atletas ahora archivan de forma atómica, conservan historial, exportan solo la selección y ya no muestran acciones sin implementación; si hay una carrera durante el update, la transacción revierte el lote completo. El filtro Archivado lista registros reales, evita enlaces rotos y ofrece Restaurar con una operación tenant-scoped, capability de actualización, transacción y auditoría. El selector Vista Kanban renderiza una vista real por estado con selección y acciones contextuales. Las pantallas de perfil, grupos, métricas, historial, auditoría, notificaciones, inscripciones y clases desempaquetan la respuesta estándar `{ ok, data }`, por lo que los datos de academia, historiales y contadores no se quedan silenciosamente vacíos. La segunda pasada también cubre billing, descuentos, campañas, recibos, mensajería, notas de coach, onboarding de roles, guardianes, skills, eventos e inscripciones, y alinea el gestor legado de matrículas con la API canónica y el scope de academia. Las altas y ediciones de clases rechazan rangos horarios imposibles; las fichas y tarjetas históricas muestran “Horario por revisar” cuando ya existe un registro contradictorio. Las tarjetas del dashboard de clases de hoy llevan directamente a la hoja de asistencia y las clases futuras mantienen una acción de programación explícita; las clases sin sesiones muestran “Configurar sesiones”. Los reportes financieros ahora tienen endpoints reales separados para resumen, mensual, morosidad y proyecciones, todos con wrapper tenant; el dashboard Super Admin distingue catálogo de planes de suscripciones por plan y tiene timeout/fallback de refresh para conservar el último corte válido. El hook de billing y el componente legado de checkout también consumen ya las rutas canónicas y el envelope `{ ok, data }`, eliminando referencias a endpoints inexistentes. La lista de espera ahora promociona mediante la ruta canónica `/api/class-waiting-list/:entryId`, protegida por tenant, y ya no depende de un sufijo inexistente `/promote`. La migración `20260913100000_athlete_import_batches.sql` se aplicó de forma aislada al entorno configurado y se verificó la tabla, columna y policy. A11y reproducible contra el servidor correcto pasa 6/6 en Chromium. El smoke local de `/`, `/features`, `/pricing`, `/api/health` y `/status` responde 200. El smoke externo confirma el deployment Vercel `dpl_H7m5gTf9ahxeRYSwdALDrtnDQRMD` en `READY`, aliasado a `zaltyko.com`; `/api/health`, `/status`, `/` y `/pricing` responden 200, el dashboard sin sesión redirige 307 y las rutas financieras, lista de espera, archivado masivo y restauración sin sesión responden 401. Un smoke autenticado en pestaña limpia confirmó dashboard, atletas y Kanban con la acción visible “Configurar sesiones” y sin errores de consola. El release mantiene navegación tablet, onboarding visible reducido, siguiente acción priorizada junto a KPIs, detalle accesible de academia, disponibilidad honesta de idiomas, un estado público que distingue automatizaciones configuradas de ejecuciones verificadas y pulsos que no quedan en carga infinita aunque un endpoint se degrade. El resumen ejecutivo ya queda añadido como comentario en Paperclip en `ZAL-1279`.

> **Release productivo vigente — 13/09/2026:** `dpl_9nK1AqSJogsAQPWUKgH9LLKnPFXg` está en `READY` y aliasado a `zaltyko.com`. El corte incluye header responsive sin solapamiento en tablet, onboarding inicial reducido con configuración avanzada separada, “Próximo paso” junto a los KPIs, enlaces accesibles a detalle de academia en Super Admin, preferencias que no presentan traducciones no disponibles como activas y consumo consistente de envelopes `{ ok, data }` en superficies operativas, incluyendo billing, comunicación, eventos, guardianes y onboarding de roles. El gestor legado de matrículas se alineó con la API canónica de clases. Smoke HTTP público y smoke autenticado se revalidaron sin errores de consola; no se ejecutaron mutaciones sobre datos reales.

> **Hardening de IA 2026-09-12:** las predicciones y análisis de asistencia consultan datos server-side con scope de tenant/academia y assignment del coach; el progreso, morosidad y recordatorios validan UUIDs, registros fuente y límites de proveedor, y no envían nombres de menores a la IA. El contrato focal pasa 4/4; no se añadió migración. Pendiente: validar comportamiento con usuarios/roles reales y proveedores configurados.

> La entrada siguiente conserva el estado del corte anterior; la fuente vigente y sus cifras actualizadas están en el bloque superior y en la reconciliación posterior.
> Las reconciliaciones que siguen conservan sus conteos y deployments históricos; para el estado actual prevalece el bloque “Fuente de verdad vigente” de arriba.
> **Revisión de producto 2026-09-13:** se corrigieron tres envelopes dobles que podían dejar analítica y reportes sin datos en cliente; analítica, popularidad y exportaciones excluyen registros eliminados o relaciones de otro tenant. Las alertas ya distinguen fallo de consulta de ausencia de riesgo y ofrecen reintento en el widget. `/blog` pasó de placeholder a hub de recursos reales enlazado a Ayuda. Los overrides de dependencias quedaron consolidados en la fuente efectiva del pnpm fijado (`nanoid` `^3.3.18`, `sharp` `^0.35.4`) y la auditoría de producción no reporta vulnerabilidades conocidas. El detalle público de empleo solo expone ofertas activas; creación/edición valida rangos salariales, URL externa y payload allow-listed, y el formulario guía al login cuando falta sesión. La bolsa de empleo apila filtros y resultados en móvil, usa enums reales y formatea monedas; el selector nativo compartido ya no mezcla `selected` con un `<select>` controlado. Las animaciones conservan el movimiento sin bajar temporalmente la opacidad del contenido, por lo que el contraste automatizado no depende del instante de captura. `/status` dejó de prometer Auth y Pagos como operativos sin una señal real y ahora muestra API, base de datos y automatizaciones comprobables. La CTA de Starter dejó de llamarse “Solicitar demo” cuando llevaba al registro autoservicio y ahora explica crear la cuenta y configurar la academia antes de activar la prueba. El claim de owner solo ofrece academias activas o en trial no suspendidas y evita reutilizar membresías de otro tenant. Las CTAs de home, módulos y features mantienen esa distinción entre cuenta y academia; el pricing solo muestra facturación mensual sin permanencia y la FAQ ya no promete importar familias. Las FAQs y el Schema de la home ya comparten el precio base de Network (desde 99€/mes) y el matiz de propuesta final según sedes y necesidades. El changelog público dejó de ser un placeholder y lista mejoras entregadas. La primera corrida de esa tanda fue 255/256; después de cerrar rollback CSV, accesibilidad móvil, lenguaje de features, comparación de planes sin límites ficticios y determinismo del gate, el estado de ese corte quedó en **266/267 archivos de test (1 omitido) y 1.742/1.744 tests (2 omitidos)**, con `pnpm gate:all`, build de 227 páginas e invariantes de producción en verde. El deploy posterior fue rechazado por la cuota gratuita de Vercel (>100 diarios); la inspección visual local de dashboard/atletas/empleo/changelog no sustituye WCAG manual ni valida publicación remota.

> **Actualización de verificación posterior — 13/09/2026:** tras el cierre de copy, rollback CSV, tokens visuales, pantallas de plan, accesibilidad del H1 animado, semántica de la tabla comparativa, comparación de planes sin límites ficticios, progreso honesto del onboarding y compactación móvil del selector de rol, el gate final queda en **268 archivos PASS + 1 omitido; 1.749 tests PASS + 2 omitidos; build 227/227**. Las suites de contratos focales relevantes se revalidaron sin fallos. La prueba a11y reproducible contra `BASE_URL=http://127.0.0.1:3210` pasa 6/6 en Chromium; la ejecución multibrowser paralela queda descartada como evidencia por pérdida del puerto 3000 y artefactos de Playwright. El smoke externo posterior confirma `dpl_CZUbAtNJM8kezt6PxQXGDRyBhjgH` en `READY` y aliasado a `zaltyko.com`; health 200, importación sin sesión 401, pricing 200 con CTA nueva y registro público con separación cuenta → academia. Un smoke autenticado en pestaña limpia confirmó dashboard y usuarios Super Admin renderizados sin error de consola ni React #418 tras normalizar `QueryResult.rows` de node-postgres y fijar el formato de fechas en UTC. El deploy ya no está bloqueado por cuota. El resumen ejecutivo quedó publicado en Paperclip como comentario de `ZAL-1279` para el CEO.

> **Reconciliación 2026-07-22:** consulta [[Estado de reconciliacion 2026-07-22]]. El monitor productivo `/api/health` responde 200, `protobufjs` está en 7.6.5 y el release continúa NO-GO por entrega Stripe firmada, antimalware, PostgREST/Realtime y revisión manual WCAG. El árbol local contiene cambios paralelos sin commit.

> **Reconciliación 2026-09-12:** la release candidate acumulada pasa `pnpm verify:production` (221 archivos, 1.526 tests, build 228/228) y está desplegada en Vercel `READY` con `/api/health` 200. El hardening público más reciente cubre responsive móvil, filtros múltiples y visibilidad segura de marketplace/eventos, además de moneda y teléfonos internacionales. Esto no cierra el release humano: E2E autenticado por rol, WCAG manual/zoom/teclado y estrategia de métodos de pago locales siguen `NO VERIFICADO`; no hubo migración remota nueva y el árbol local sigue sin commit.
> **Reconciliación posterior 2026-09-12:** el hardening de entregabilidad añade autorización por sesión/membresía al welcome email, ledger compartido con `tenantId`/`academyId` y deduplicación para los envíos transaccionales, además de bloqueo de notificaciones a academias suspendidas/inactivas. El marketplace recibió el acabado de catálogo sin imagen y precio cero/negociable, y ahora sus filtros móviles se agrupan en un disclosure accesible sin perder selección múltiple. El registro de dueños explicita que la cuenta personal y la academia son pasos distintos y el OAuth de Google conserva el rol seleccionado. Se cerraron nombres accesibles en filtros de clases/evaluaciones y se estabilizó el helper de foco ante HMR. La revisión posterior corrigió el vínculo familiar legado por email, fijó tenant/academia en progreso, historial, evaluaciones y panel de coach, y ocultó el KPI de borradores cuando la fuente de estados no existe. La auditoría pública añadió un disclosure móvil accesible, conteo de resultados y estado vacío recuperable para marketplace; además corrigió la serialización de categorías/tipos repetidos (`URLSearchParams.append`) y restringió el fallback demo a catálogo local sin filtros. El dashboard ahora comparte una sola carga de tendencias entre KPIs y pulso operativo, unifica el resumen de clases/grupos con el envelope estándar y elimina el fetch duplicado de acciones rápidas; los estados de error ofrecen reintento. El gate acumulado más reciente queda en verde: 226 archivos de test (1 omitido), 1.541 tests (2 omitidos), API 311 sin riesgos, RLS 70/70, 57 variables, dependencias limpias, 7 Drizzle + 66 Supabase migraciones, `gate:all`, TypeScript/ESLint y `git diff --check` limpios, build 228/228. El smoke externo actual de `zaltyko.com` devuelve 200 en `/api/health`, `/`, `/events` y `/marketplace`, con base de datos y `cronAuth` en `ok`. La publicación de este último patch queda pendiente porque Vercel agotó la cuota diaria gratuita; el alias productivo sigue en el despliegue anterior `READY`. La verificación local de `next start` sin KV devuelve 429 por el fail-closed esperado: KV debe estar configurado para un smoke de producción local. E2E de roles no provisionados, WCAG manual, pagos locales y optimización de bundles continúan `NO VERIFICADO`.

> **Reconciliación final del árbol local 2026-09-12:** se cerró el lote de aislamiento por academia en operaciones y billing: grupos, atletas, tutores, coaches, clases, evaluaciones, historial, eventos, cobros, gastos, compensaciones, notificaciones y quick actions validan capacidad sobre la academia solicitada, mantienen `tenantId` + `academyId` y excluyen registros eliminados/inactivos. También se añadió deduplicación breve de `getUser()` por cookie para evitar ráfagas de autenticación idénticas en el dashboard. Los contratos actualizados dejan la suite en **231 archivos PASS + 1 omitido; 1.565 tests PASS + 2 omitidos**; `pnpm verify:production` queda finalmente en verde con `pnpm gate:all`, TypeScript, ESLint con `--quiet`, `git diff --check` y build 228/228 páginas. La primera pasada de esta tanda encontró mocks obsoletos y un worker de prerender transitorio; ambos quedaron corregidos y revalidados. El smoke público local terminó **6/6** y el dashboard autenticado recuperó **8/8** checks tras un retry en 320 px; la deduplicación reduce el origen de ese `over_request_rate_limit`, aunque la matriz muy repetitiva sigue requiriendo observar límites de Supabase. La release candidata todavía no se puede declarar desplegada: no hubo migraciones remotas ni cambios en producción, Vercel mantiene la cuota diaria gratuita agotada y Paperclip no fue actualizado desde este entorno. Los warnings no bloqueantes de mocks anidados, algunos `any`/hooks y la optimización de bundles (dashboard 614 kB, grupos 460 kB, atletas 484 kB, clases 412 kB), además de E2E de roles reales, QA manual WCAG y pagos locales por país, permanecen como deuda o `NO VERIFICADO`.

> **Reconciliación de producto 2026-09-12:** la importación CSV requiere previsualización y confirmación del mismo archivo (hash SHA-256), detecta posibles duplicados, respeta los límites de registros activos del plan y escribe cada atleta con sus vínculos en una transacción. Los reportes validan periodos y usan `POST` para enviar email; el baseline de coach no expone informes ejecutivos. En el sitio público se retiraron claims no verificados (contabilidad integrada, fraccionamiento de pagos, día fijo de cargo, importación de familias, viajes/alojamiento y checklist de equipamiento). La demo enlaza a una demo guiada y los testimonios ficticios se sustituyeron por capacidades verificables. El reintento de WhatsApp valida pertenencia de historial a tenant/academia antes de enviar. El rollback por lote se cerró el 13/09/2026; E2E autenticado por rol, WCAG manual, pagos locales y publicación del árbol actual siguen `NO VERIFICADO`.

## Lectura rápida

Zaltyko está en **hardening avanzado como producto real**, con Fases 1, 2 y 3 desplegadas y la plataforma de medición de Fase 4 publicada técnicamente en producción. El 2026-07-13 quedó publicado el trial Starter real de 7 días, permisos personalizados operativos, checkout/portal owner-only y procesamiento Stripe idempotente y ordenado. También se desplegaron el portal familiar limitado, la comunicación interna contextual y el cockpit de `clase de hoy`. Fase 4 añade captura first-party del funnel, persistencia de leads y un cockpit Super Admin para registrar evidencia comercial; la validación humana sigue honestamente en **0/10 entrevistas**. La cobertura RLS es 100% sobre 65 tablas tenant-scoped y el cierre técnico incorpora un ledger SQL con hash/lock/transacción, límite de mutaciones tras verificar tenant y E2E de producción sin aprovisionar usuarios implícitamente.

- Fase 3 fue integrada en `main` mediante PR #27 y conserva explícitamente `bd2bb95a`, el trabajo paralelo de nomenclatura federativa. Fase 4 se integró mediante PR #28 en `b97d7a81`, sin revertir ese bloque.
- Supabase usa PostgreSQL 17.6. El catálogo `rfeg-2026-v2` quedó sincronizado el 2026-07-12 mediante un comando acotado e idempotente; un segundo dry-run confirmó cero diferencias. No se ejecutó el seed global ni una migración de schema.
- Las migraciones de Fases 1-4 están aplicadas y verificadas. `20260713170000_phase4_commercial_validation.sql` crea `growth_events` y `commercial_interviews`, endurece las policies de `leads` y no introduce borrados. El cierre detectó y reconcilió de forma no destructiva el constraint histórico `coaches_slug_unique` mediante `20260713173000_reconcile_coaches_slug_unique.sql`; 3/3 filas tenían slug nulo y no existían duplicados. La tabla aditiva `zaltyko_schema_migrations` registra ahora el hash SHA-256 de los SQL reales y `pnpm db:migrate:ledger` verificó cero pendientes. El inventario del corte 2026-09-13 es 7 migraciones Drizzle + 67 Supabase, con RLS 71/71 en las tablas auditadas.
- Fase 1 pasó el gate completo y fue desplegada a producción. El endpoint Stripe activo fue rotado a una única versión; pricing responde 200, trial/cron sin auth 401 y webhook sin firma 400 con `SIGNATURE_VERIFICATION_FAILED`.
- Fase 2 fue desplegada desde `47228ee5` en `dpl_AYKBXmfi88CK2MeqWvZMqKjo3Bee` (`READY`, alias `zaltyko.com`). Smokes: pricing 200, panel privado 307, APIs privadas 401 y webhook sin firma 400. `pnpm audit` completo y productivo: 0 vulnerabilidades. La sesión parent real sigue siendo validación humana, no deuda de implementación.
- Fase 3 fue desplegada desde el árbol integrado `0a023880` en `dpl_68XGuYVFtQnrLbjWjhv17NtMpxH8` (`READY`, alias `zaltyko.com`). El recorrido real de coach guardó 5 asistencias, una evaluación ligada a sesión/evaluador y un aviso interno; después se eliminaron y verificaron a cero todas las fixtures. Playwright autenticado pasa 2/2, incluido WCAG 2.2 AA y móvil a 375 px sin overflow.
- Baseline comercial de Fase 4: 2 academias, 0 leads, 0 eventos de growth, 0 trials, 0 suscripciones respaldadas por un `stripe_subscription_id` y 0/10 entrevistas. No se fabricaron fixtures comerciales. Stripe live sí está verificado: Starter 19 EUR/mes y Growth 49 EUR/mes activos; Network continúa sales-assisted.
- Despliegue de Fase 4: `dpl_BU9hYAp6KjwSxVkjREL85X5n2ZPJ` está `READY` desde `main` (`b97d7a81`) en `https://zaltyko.com` y `https://www.zaltyko.com`. Smoke externo read-only: `/`, `/pricing` y `/contact?type=network` responden 200; `/super-admin/growth` responde 307 a `/auth/login`. El alias interno de Vercel conserva SSO, sin afectar al dominio público.
- Cierre técnico posterior: PR #31 (`108698c1`) añadió runner de migraciones SQL con baseline verificado de 32 archivos, rate-limit de mutaciones basado en tenant validado y CI/E2E seguro; PR #32 (`3f9d1a2b`) corrigió `.vercelignore` para que `/api/docs` llegue al artefacto de Vercel. El workflow manual alternativo de GitHub solo corre cuando existen `VERCEL_TOKEN`, `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID`; el deploy operativo sigue siendo la integración Git de Vercel.
- Historial de ejecución: [[Changelog interno]] y [[Decisiones#2026-06-24 - Resumen de sprints 0-7 + auditoria + CI fix]].

## Lo que tenemos

| Área               | Estado                       | Nota                                                                                                                                                         |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Multi-tenant auth  | Activo                       | `withTenant` es obligatorio en APIs.                                                                                                                         |
| Atletas            | Avanzado                     | Perfiles, tutores, historial, import/export y vistas principales.                                                                                            |
| Clases y grupos    | Avanzado                     | Calendario, sesiones, grupos, asistencia y capacidad.                                                                                                        |
| Billing            | Avanzado / RC Fase 1         | Trial 7 días sin tarjeta, Checkout/Portal owner-only, cargos, descuentos, becas, recibos, webhooks idempotentes y reportes parciales.                        |
| Eventos            | Avanzado                     | CRUD, inscripciones, waitlist, archivos y páginas públicas.                                                                                                  |
| Evaluaciones       | Avanzado / Fase 3 desplegada | Evaluaciones, historial y progreso; el registro rápido queda vinculado a sesión, modalidad, aparato y evaluador autenticado.                                 |
| Asistencia         | Avanzado / Fase 3 desplegada | Página dedicada, API, reportes y pase de lista operativo desde la clase con scope de coach verificado.                                                       |
| Comunicación       | Avanzado / Fase 2 desplegada | Mensajes internos, notificaciones, preferencias y aviso contextual por sesión; WhatsApp oculto como canal secundario.                                        |
| IA                 | Parcial                      | Endpoints e ideas de widgets; falta integración de valor visible.                                                                                            |
| SEO/geografía      | Parcial                      | Clusters y rutas avanzadas; faltan traducciones/contenido completo.                                                                                          |
| Marketplace/empleo | Parcial/avanzado             | Rutas públicas y APIs existen; revisar consistencia comercial.                                                                                               |
| Growth comercial   | RC Fase 4 / evidencia activa | Funnel first-party, leads persistentes y entrevistas estructuradas operativos; baseline real 0/10, sin objetivos de conversión hasta acumular denominadores. |

## Lo que ya está cerrado (no reabrir sin motivo)

- Monetización/checkout: downgrade Stripe corregido, toggle anual bloqueado hasta price real, planes alineados a v1 (1 academia).
- Seguridad: RLS habilitada en todas las tablas tenant (90 en prod), JWT firma HS256, rate-limit consolidado, secretos Stripe no expuestos, idempotency keys y mensajes de error genericos. **Matiz clave (auditado 2026-07-03):** la conexion de la app es rol `postgres` con `BYPASSRLS`, asi que la RLS es **defensa en profundidad para acceso directo del cliente Supabase**, NO red de seguridad server-side. El aislamiento en 272 rutas API depende de wrappers/guards. El inventario estricto 2026-07-12 clasifica las 272 rutas y deja 0 mutaciones con auth desconocida; `admin` global ya no puede resolver tenants sin ownership/membership.
- Flujos core (evaluaciones, asistencia, reportes, comunicación, billing) validados en QA P1 sandbox 5/5.
- Puerta de release verde (corte 2026-09-13): `pnpm verify:production` pasa 319 APIs sin riesgos, RLS 71/71, 7 migraciones Drizzle + 67 Supabase, lint, typecheck, 268 archivos/1.749 pruebas y build de 227 páginas. A11y Chromium reproducible pasa 6/6; la revisión manual de WCAG, teclado/lector de pantalla y la cobertura E2E con roles reales siguen pendientes. El deployment productivo `dpl_CZUbAtNJM8kezt6PxQXGDRyBhjgH` está en READY y aliasado a `zaltyko.com`; el dashboard y la tabla de usuarios Super Admin fueron verificados en una pestaña autenticada limpia sin errores de hidratación.
- **Escalada de permisos cross-tenant cerrada 2026-07-03** (`permissions-service.ts`): ver [[Registro de riesgos]] y [[Changelog interno#2026-07-07 - Sesion super-admin CRUD + fixes de settings/env (5 PRs mergeados a main)]]. No revertir sin re-auditar.
- **Datos de test purgados de producción 2026-07-07**: solo quedan las 2 cuentas reales y la academia real. No hay huérfanos.
- **CRUD completo de super-admin 2026-07-07**: crear academia+dueño, crear/eliminar usuarios, editar todos los campos de academia (nombre/tipo/país/región/ciudad/plan/suspensión), todo desde `/super-admin`.
- **Bugs de guardado cerrados 2026-07-07**: `PATCH /api/academies/[id]/settings` (400 por `null` no aceptado en Zod), refresh de detalle de academia mostrando "Sin nombre/Sin plan" tras guardar (respuesta `{data}` sin desempaquetar), warning falso de env corriendo en el navegador.

## Bloqueadores reales / lo que sigue

Pendientes vigentes a 2026-06-26 (orden sugerido en [[Roadmap maestro#Proximos pasos sugeridos (continuidad para agentes)]]):

1. **Decisión humana — legacy `/dashboard/*`** (Elvis). Opción A recomendada y analizada; bloquea Sprint 7D. Ver [[Decisiones]].
2. ~~**Tablas TS faltantes en DB**~~ **RESUELTO**. La DB coincide con el ORM, incluido `push_tokens`; la verificación del 2026-07-13 confirma 113 tablas y ausencia de columnas, índices únicos o FKs semánticas pendientes. Nota: RLS es defensa en profundidad porque la conexión de la app es rol `postgres` con `BYPASSRLS`.
3. ~~**Policies permisivas** `allow_authenticated` en marketplace/empleo/tickets/anuncios/push~~ **RESUELTO**. Lote 1 (`20260625000002`) cubrió marketplace/empleo/tickets/anuncios/push. Lote 2 (`20260703000000`, aplicado a prod 2026-07-03) cerró las 5 tablas restantes con escritura permisiva (descuentos + templates globales) y habilitó RLS en `conversations`. Verificado read-only: 0 policies de escritura `allow_authenticated`. Script reutilizable: `scripts/verify-permissive-policies.ts`.
4. **Deuda de auditoria**: Connect por academia y cifrado/vault de sus claves cuando exista esa funcionalidad (hoy no hay claves almacenadas), edge cases de webhooks, rendimiento del dashboard, i18n y a11y. Los items 2.2/2.3/2.5/2.6 y los warnings Sentry/Swagger están cerrados.
5. ~~**Upgrades de dependencias sin commitear**~~ **RESUELTO**. Dependencias y overrides están commiteados, auditados con 0 vulnerabilidades y revalidados por el gate integrado.
6. **Validaciones humanas**: Fase 4 permanece abierta en 0/10 entrevistas reales de pricing freemium. También sigue pendiente QA del portal padres/atletas + solicitudes de vínculo con usuarios reales. El código y los contratos automatizados ya están cerrados; no iniciar Fase 5 hasta completar y sintetizar la muestra comercial.

## Prioridades actuales

1. P0: cerrar decisión legacy `/dashboard/*`. Migraciones y reconciliación DB/ORM están completadas.
2. P0: mantener el ledger de migraciones y no reintroducir `drizzle-kit push` remoto; completar solo deuda de seguridad con alcance real (Connect/vault cuando se diseñe y edge cases de webhooks).
3. P1: QA con usuarios reales (portal padres, solicitudes de vínculo) y 10 entrevistas de pricing.
4. P1: medir Fase 4 comercial y preparar Fase 5 solo con evidencia de validación.
5. P2: completar i18n del producto autenticado, refactors de componentes grandes y a11y.

## Dónde mirar

- Producto: [[Inventario de producto]]
- Tecnología: [[Arquitectura]]
- Negocio: [[Modelo de negocio]] y [[Pricing]]
- Marketing: [[Mensajes aprobados]]
- Roadmap: [[Roadmap maestro]] y [[Backlog priorizado]]
- Riesgos: [[Registro de riesgos]]

> **Reconciliación de alertas y métricas financieras del dashboard 2026-09-12:** se eliminó la llamada duplicada de capacidad entre alertas y próximas clases, se añadieron permisos por capacidad (`classes:read`/`billing:read`), validación de parámetros y filtros de registros eliminados/tenant. Asistencia y capacidad ahora usan consultas agrupadas/lotes acotados y el copy de cupo distingue “casi lleno” de “lleno”. Las tarjetas de ingresos y retención dejaron de mostrar series ficticias: consumen APIs reales, expresan carga/error/vacío y el detalle financiero carga bajo demanda. El gate posterior queda en **236 archivos PASS + 1 omitido; 1.575 tests PASS + 2 omitidos**, con build 228/228 y API/RLS/env/migraciones verdes. El smoke Playwright público termina **6/6**; el dashboard baja marginalmente a 613 kB y la optimización profunda queda como P1. Sigue pendiente publicar el patch por la cuota de Vercel; no se presenta como cambio live.

> **Reconciliación final de comunicaciones y reporting 2026-09-12:** los recordatorios de clase ahora incluyen grupo principal, class_groups y matrículas extra, filtran tenant/academia, atletas activos y `notifyEmail`, y resuelven contactos en bloque. El endpoint manual requiere `communications:send` y valida entradas con 400. Se añadieron exports PDF/Excel y envío por email para clases, entrenadores, bajas y progreso; progreso ya soporta Excel. El cálculo de clases incorpora class_groups y el cron de pagos/cancelaciones evita registros eliminados y cuenta entregas reales. La verificación local queda en **318 rutas API sin riesgos, RLS 70/70, 238 archivos de test PASS + 1 omitido, 1.579 tests PASS + 2 omitidos y build 228/228**. El smoke público continúa 6/6 y el estado live no cambia: Vercel agotó la cuota diaria, no hubo deploy/migración remota y Paperclip no fue actualizado.

> **Reconciliación de importación segura 2026-09-12:** la carga CSV de gimnastas ya no escribe con un solo clic. La UI exige preview + confirmación y el servidor verifica un hash SHA-256 del mismo archivo; se muestran errores por fila y posibles duplicados nombre+fecha sin fusionar automáticamente. Esto reduce el riesgo operativo de duplicar o contaminar la academia al migrar desde Excel. Evidencia focal 2/2, TypeScript y ESLint PASS; falta validar el recorrido con una academia real y una importación controlada.

> **Reconciliación de límites de rol en reportes 2026-09-12:** los reportes ejecutivos y financieros dejan de formar parte del baseline de coach. La navegación y el workspace muestran reportes solo a super-admin, owner y admin; el layout devuelve un estado de acceso explícito para un coach que llegue por URL directa. Así se evita que una cuenta operativa vea ingresos, bajas o métricas agregadas de toda la academia por accidente. Los roles personalizados pueden conservar acceso solo si un administrador lo concede de forma explícita; el contrato de API continúa exigiendo la capability correspondiente.

## Revisión de fuentes del directorio — 2026-10-05

La consulta documental de RFEG, FDPG y CBG no encontró una licencia clara para extracción y republicación de sus calendarios. En RFEG, un aviso del portal de licencias limita el uso y pide permiso escrito, pero falta confirmar si aplica al calendario del sitio principal. Se prepararon solicitudes de autorización en español y portugués; no se enviaron. Hasta recibir respuesta, usar propuestas directas de organizadores o fuentes con licencia explícita y no publicar datos de atletas, imágenes ni resultados. Informe: `auditoria-2026-10-05/fuentes-directorio-permisos.md` en el workspace de investigación.

## Corrección de clasificación de trial — 2026-10-05

Se encontró una academia con `is_trial_active=true`, `is_suspended=false`, estado `active` y un registro de trial `active` no caducado. Se actualizó solo `academies.status` a `trial`; el trigger existente actualizó `status_updated_at`. La comprobación posterior devuelve cero casos con esa incoherencia y un trial vigente clasificado como `trial`. No se tocaron pagos ni suscripciones. El hash histórico de una migración de staging sigue pendiente y no se editó.
