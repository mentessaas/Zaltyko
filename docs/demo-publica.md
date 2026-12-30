# Demo pública (`/demo`)

Recorrido sin registro por una academia de gimnasia **ficticia** («Club Demo Cinta Azul»), con los componentes reales de `/owner` y `/familia`. Origen: análisis de competencia A15 (`documentacion/Zaltyko/auditoria-2026-11-14/brechas-competencia.md`; ScoreGym enseña una demo sin registro).

## Qué se ve

| Paso | Ruta | Componente real |
|---|---|---|
| 1. Resumen | `/demo` | `OwnerEssentialDashboard` |
| 2. Clases | `/demo/clases` | `OwnerClassesManager` |
| 3. Asistencia | `/demo/asistencia` | `OwnerAttendanceManager` |
| 4. Gimnastas | `/demo/gimnastas` | `OwnerAthleteIntakeWorkspace` |
| 5. Cobros (cuotas) | `/demo/cuotas` | `ManualPaymentForm` |
| 6. Portal de familia | `/demo/familia`, `/demo/familia/cuotas`, `/demo/familia/gimnastas/[id]` | `FamilyHomeView`, `FamilyFeesView`, `FamilyAthleteView` |

Las vistas del portal de familia se extrajeron de las páginas de `/familia` (sin cambiar su comportamiento) para compartirlas. Desde el 04-12-2026 la web pública anuncia el portal como parte del plan Club y solo de consulta: la demo lo dice en un aviso.

## Con el rediseño (`ZALTYKO_NEW_UI_ENABLED`)

Mismas rutas, con las pantallas nuevas (`src/components/demo/club/`) y un club de ejemplo propio (`src/modules/demo/demo-club.ts`): una sede, siete grupos y 61 gimnastas.

- **Siempre son las 17:20 de un día con clases** (en fin de semana, el viernes): quien entre a cualquier hora encuentra un grupo entrenando y su lista por pasar.
- **Pasar lista funciona de verdad**, sin salir de la pantalla: `ClubToday` recibe `practice`, que guarda la lista en memoria. Marcar un elemento conseguido también se puede probar (`DEMO_PRACTICE`). Todo lo demás que se intente guardar avisa, como antes.
- Los filtros y lo que está abierto viajan en la dirección (`clubDemoHrefFor`). `/demo/asistencia` lleva a `/demo`: la lista se pasa en Hoy.
- El recorrido son cinco pasos: Hoy, una gimnasta, el horario, los cobros y lo que ve una familia.

Al encender el rediseño se pueden borrar `demo-fixtures.ts` (salvo el calendario y los nombres del club), `demo-steps.ts` y los componentes antiguos de `src/components/demo/`.

## Cómo garantiza que no toca nada

- **Datos**: `src/modules/demo/demo-fixtures.ts`, calculados en memoria a partir de la fecha de hoy (para que «Hoy» siempre tenga sesiones). Apellidos que son palabras de prueba (Ejemplo, Muestra, Prueba…) y no apellidos reales; sin siglas, fotos ni contacto. Las páginas son `force-dynamic` por eso.
- **Red**: `src/modules/demo/demo-guard.ts` sustituye `window.fetch` mientras la demo está montada. Las lecturas de `/api/v1/owner/*` que necesitan los componentes se contestan con datos de ejemplo; cualquier escritura (POST/PUT/PATCH/DELETE, incluidas las acciones de servidor) se rechaza con un `problem+json` «forbidden» que las pantallas tratan como negativa definitiva (no dejan reintentos pendientes); las llamadas a `*.supabase.co` se bloquean. Tampoco se pide ni se precarga el panel real: cualquier GET a `/owner` o `/familia` (navegación o precarga de `next/link`, que traería páginas con datos de la cuenta de quien tenga sesión abierta) se contesta 404 sin red, de modo que ningún enlace de un componente reutilizado llega al panel real aunque esté escrito contra `/owner`. La única petición que sale es el POST de la medición pública (`/api/growth/events`), que pasa sin avisar para que el aviso no genere su propio evento.
- **Formularios**: `DemoSandbox` frena el envío de cualquier formulario y muestra «En la demo no se guarda nada» con CTA a crear cuenta.
- **Enlaces**: los enlaces a `/owner` y `/familia` se reescriben a su equivalente en `/demo` (`demo-routes.ts`); lo que la demo no incluye lleva a `/demo/mas`.
- **Servidor**: ninguna página de la demo importa base de datos, Supabase, sesión ni servicios de aplicación. Lo comprueba `tests/demo-no-database.contract.test.ts`.

## SEO

`noindex, follow` en toda la demo y fuera del sitemap. Son pantallas de aplicación con datos ficticios y casi sin texto (contenido fino), repetirían lo que ya explican `/features` y `/pricing` y repartirían la señal entre nueve URL. Lo que sí vale es el enlace desde la home y los precios (`follow`).

## Medición

Tres eventos en `PUBLIC_GROWTH_EVENT_NAMES`, por el canal público que ya usa `/pricing` (`capturePublicGrowthEvent`), sin datos personales:

- `demo_viewed` — entrada; propiedad `origen`: `inicio` | `precios` | `directo`.
- `demo_signup_clicked` — clic al registro; `colocacion` (banner, aviso, final-recorrido, seccion-no-incluida, enlace) y `seccion`.
- `demo_action_blocked` — intento de guardar; `seccion`.

`seccion` es siempre una clave de los pasos (resumen, clases, asistencia, gimnastas, cuotas, familia) u «otra» (`demo-steps.ts`); nunca la ruta tal cual.

**Aviso:** `capturePublicGrowthEvent` está hoy deshabilitado a propósito (no hay receptor con consentimiento verificado), así que los eventos solo registrarán cuando se reabra ese canal, igual que `pricing_viewed`.

## Cómo añadir una pantalla a la demo

1. Datos en `demo-fixtures.ts` (tipados con los tipos reales).
2. Si el componente lee de la API, un `DemoApiResponder` con el mismo formato que valida el componente.
3. Ruta en `demo-routes.ts` y paso en `DemoStepper`.
4. La prueba de contrato recorre `src/app/demo`, `src/components/demo` y `src/modules/demo` sola.

## More than the afternoon (2026-12-29)

With the redesigned screens the demo also has `/demo/semana`, `/demo/temporada`, `/demo/clase`, `/demo/biblioteca` and
`/demo/diploma`, gathered in `/demo/mas` («Todo lo que hace»), which is also where «Club» leads.

- They are the real screens with the real rules (`business-week`, `group-season` and `class-builder` domains); only the club is invented:
  `src/modules/demo/demo-more.ts` and `demo-library.ts`. `demo-elements.json` is a sample of 64 reviewed elements of our own library.
- The season and «Prepárame la clase» say «En pruebas: todavía no está en los clubes», because they are off in production (Elvis,
  2026-12-29: show them with that sign and ask coaches for their opinion).
- The six months of Club are for the first 50 clubs that sign up (Elvis, 2026-12-30: the waiting list closed empty). They are given
  by `src/modules/saas-billing/application/first-clubs.ts`, from the same button as the thirty days: the owner's address has to be
  confirmed, one place for each person, the history of entitlements counts the places, and at the end the club is in Gratis by
  itself. After fifty, everybody is offered the thirty days. The home, `/pricing` and `/apuntate` say the places that are really
  left, and nothing when they cannot be counted. Another case (a club that joined by telephone) is given by hand in `/super-admin/fundadores`.
- `docs/deployment/candidates/20261229150000_club_waitlist_candidate.sql` is the waiting list while the application is paused: **applied in
  production on 2026-12-29** with his yes. Offer: six months of the plan Club for the first 50 clubs that open theirs, without a card.
