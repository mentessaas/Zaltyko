# Events between clubs

Elvis approved events on 24 December 2026 as phase 3 of the community plan, and on the 28th he said «sigue con la fase 3, los eventos entre clubs».
This is slice A of [ADR-0038](../architecture/adr/0038-events-between-clubs.md): clubs that already have Zaltyko.

**On in staging since 2026-12-28, off in production**, where the code is published and nobody sees it. It takes `ZALTYKO_CLUB_EVENTS_ENABLED=true` and `ZALTYKO_NEW_UI_ENABLED=true`, plus the SQL of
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
| Anybody with an account who has the link | `/evento#…`, and then «Eventos guardados» in the menu of the account | Keeps it, asks the organiser, takes the days to the calendar, reads what changes |
| Whoever coaches a group with a macrocycle | The same page, and the one of the event of her club | Puts the event in the plan of the group, and moves it when its day changes |
| Coaches and families, of who is entered | Nowhere yet | Slice C |

- **Looking at who arrives works as the roll call**: all of them are in, and she touches the ones that are not. Nobody is told until she saves.
- **The year of birth gives the category.** It is only asked when her year fits in none or in several.
- **What has changed is told** at the top of the page of each club that goes: what it was and what it is now.
- **The price is only written.** It is paid to the club that organises, outside Zaltyko, and there is no commission.
- **The bell tells the clubs that go, and whoever follows it, when something changes or it is cancelled** (ADR-0041). No email: the families are told by
  their club.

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

1. Done on 2026-12-28: the SQL on staging, also the one of who follows an event, and the whole walk there with three invented clubs. The logo of the poster needs its own SQL
   (`20261124120000_organization_logos_candidate.sql`), on staging since the same day: in production both go together.
2. The words about events in the legal texts: published on 2026-12-28, version `v3-2026-12-28` (below). Then 30 days since the clubs that were already there
   are told.
3. The same SQL in production, with `20261228210000_club_event_saves_candidate.sql`, the switch, and at least one checked club. Without that second one the
   events work and nothing can be kept.

## The legal words

Written by an AI on 2026-12-28 and read by no lawyer. They are published before the events are switched on: the data contract promises 30 days' notice of a
change, and whoever opens a club from that day has accepted them. All of them are conditional («si tu club va a un evento de otro»), so they are true with the switch off.

| Where | What it says |
|---|---|
| `/contrato-datos` §13, and one mention in §3 and §11 | What is sent, to whom, who answers for it, what the organiser may not do, when it is erased |
| `/politica-privacidad` §2, §9 and §10 | The same for a family or a coach: who receives what, and whom to ask |
| `/terminos` §9 | The event and its price belong to the club that organises |
| Public questions | One sentence, only with the switch on: nobody is told about something that does not exist |

`tests/events-legal-words.test.ts` ties them to the code: the days, and the facts that an entry carries. A new column there has to be told in the texts.

Publishing them is one step with three parts, with the yes of Elvis:

1. `LEGAL_TEXTS_DATE` is the day they are published.
2. The accepted version in both databases, so that who signs up accepts these words and not the ones before:
   `update zaltyko.owner_signup_consent_policy set policy_version='v3-<day>', rollout_at=now() where singleton;`
3. An email to each club that was already there (one, on 2026-12-28). The mail of the texts of 28 December has not gone out yet: one mail can tell both.

The link and the screen that sends say in which country the organiser is. A club of the European Economic Area that sends names out of it, or to a club whose
country is not known, reads before sending them that it has to look first at whether the law lets it (contract, §13).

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
| Following it, the bell and the macrocycle (ADR-0041) | `src/modules/club-events/application/follow.ts`, `season.ts`, `src/app/evento/guardados/` |
