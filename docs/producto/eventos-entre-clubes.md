# Events between clubs

Elvis approved events on 24 December 2026 as phase 3 of the community plan, and on the 28th he said «sigue con la fase 3, los eventos entre clubs».
This is slice A of [ADR-0038](../architecture/adr/0038-events-between-clubs.md): clubs that already have Zaltyko.

**Off everywhere.** `ZALTYKO_CLUB_EVENTS_ENABLED=true` and `ZALTYKO_NEW_UI_ENABLED=true`, plus the SQL of
`docs/deployment/candidates/20261228180000_club_events_candidate.sql`, which needs `club_checks`. Each one with the yes of Elvis.

## What it does

Today it is a WhatsApp group, an Excel that each club fills in and somebody who joins them by hand. Here the club that organises passes one link, each
club chooses gymnasts from its own list, and the list for the day makes itself.

| Who | Where | What |
|---|---|---|
| Direction and office of the club that organises | Horario → Eventos | Creates it, passes the link, looks at who arrives, prints the list, marks who has paid |
| Whoever has the link | `/evento#…` | Reads the poster: what, when, where, categories, price. Nothing about who goes |
| Direction and office of the club that goes | The link, and then Horario → Eventos | Chooses gymnasts, reads the exact lines that will be sent, sends them, withdraws them |
| Coordination with every site | Horario → Eventos | Reads, and changes nothing |
| Coaches and families | Nowhere yet | Slice C |

- **Looking at who arrives works as the roll call**: all of them are in, and she touches the ones that are not. Nobody is told until she saves.
- **The year of birth gives the category.** It is only asked when her year fits in none or in several.
- **What has changed is told** at the top of the page of each club that goes: what it was and what it is now.
- **The price is only written.** It is paid to the club that organises, outside Zaltyko, and there is no commission.
- **No email or notice is sent in this slice.** Cancelling says so: she tells the clubs herself.

## A competition

Asked for on 2026-12-28 and decided in [ADR-0039](../architecture/adr/0039-competitions-between-clubs.md), after looking at how it is done in some forty countries
([research](../research/competitions-by-country.md)).

- She says if it is women's artistic, men's artistic or rhythmic, and the apparatus, the order, the teams and the prices follow it.
- **In Spain she brings the categories of the federation with a press**, with their years of birth and what each one does. Elsewhere she writes them.
- Each club may have a limit, and may be asked to say who it brings to judge.
- **Orden de paso**: an hour for each category and a draw. Nobody else sees it until she shows it; then each club reads when its own pass.
- **Notas y puestos**: one person types them. Each club reads the scores and the places of its own, never the others. The whole list is for her, on paper.

## What is written of a gymnast

Name, surnames, year of birth, category, team, who coaches, her number and her scores. Never the date of birth, the document, the telephone, health or a photo. Before the first ones
the direction confirms that the families know. Thirty days after the event the names go away and the scores are deleted, with the daily run of `/api/cron/lead-retention`; every
page looks at that date too, so a run that fails shows nothing. More in `docs/architecture/adr/0038-events-between-clubs.md` §3.

## Only a checked club opens an event

A false club with a good name could collect names of minors. Elvis marks each one in `/super-admin/fundadores`, after calling the contact on the public
website of the club or on the list of its federation, never the one given when signing up. If the club changes its name, the link stops until it is
looked at again. Going to an event of another club needs no check: who goes sees nobody.

## Before switching it on

1. Done on 2026-12-28: the SQL on staging, and the whole walk there with three invented clubs. The logo of the poster needs its own SQL
   (`20261124120000_organization_logos_candidate.sql`), on staging since the same day: in production both go together.
2. The paragraph about events in `/contrato-datos`, `/politica-privacidad` and the public questions: today they say that the data of a club are shown to
   nobody else.
3. The same SQL in production, the switch, and at least one checked club.

## The legal words, proposed

Written by an AI on 2026-12-28 and read by no lawyer. They go live with the switch in production, not before, and only with the yes of Elvis: the data contract
changes its version, and an existing club is told 30 days before.

| Where | Today | Proposed |
|---|---|---|
| `/contrato-datos` §11 | «Cada club ve solo lo suyo.» | «Cada club ve solo lo suyo, salvo lo que él mismo manda a un evento de otro club: el nombre, los apellidos, el año de nacimiento, la categoría, el equipo y quién entrena.» |
| `/contrato-datos`, new point | nothing | «Eventos entre clubes. Tu club decide a qué evento va y a quién apunta, y antes de mandar nada ve los datos exactos y quién los recibe. Debe contar con el permiso de las familias. Desde que los recibe, el club que organiza responde de ellos y solo puede usarlos para ese evento. Los demás clubes no los ven. Treinta días después del evento borramos los nombres y las notas.» |
| `/politica-privacidad` §9 | «Cada club ve solo lo suyo…» | The same exception, in one line |
| `/politica-privacidad` §10 | nothing | «Si tu club apunta a tu gimnasta a un evento de otro club, ese club recibe su nombre, sus apellidos, su año de nacimiento, su categoría y quién entrena, y apunta el orden y las notas. Se borra a los 30 días. Pregunta a tu club si no quieres que vaya.» |
| Public questions | «Cada academia ve solo lo suyo.» | «Cada academia ve solo lo suyo. Si va a un evento de otro club, ella elige qué nombres manda y se borran a los 30 días.» |

## Files

| What | Where |
|---|---|
| Rules without a database | `src/modules/club-events/domain/club-event.ts` |
| Draw, rotations, scores and places | `src/modules/club-events/domain/competition.ts` |
| The lists of each federation | `src/modules/club-events/domain/category-presets.ts` |
| The two sides, apart on purpose | `src/modules/club-events/application/organiser.ts`, `joined.ts` |
| What both share: who may, the locks, the poster | `src/modules/club-events/application/shared.ts` |
| Emptying the names | `src/modules/club-events/application/purge.ts` |
| Screens | `src/components/club/events/` |
| Routes | `/api/v1/owner/events…`, `/api/v1/owner/joined-events…`, `/api/public/event-poster` |
| The secret of the link in the browser | `src/lib/auth/event-link-fragment.ts` |
| What each side cannot see | `tests/club-events-pg.test.ts` |
