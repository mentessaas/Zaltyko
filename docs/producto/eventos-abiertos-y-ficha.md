# Open events and the page of a club

Asked for by Elvis on 2026-12-31 and decided in [ADR-0042](../architecture/adr/0042-open-events-and-the-page-of-a-club.md). **On in staging since 2026-12-31, off in production.**
Two switches that do not need each other: `ZALTYKO_OPEN_EVENTS_ENABLED` (with `ZALTYKO_CLUB_EVENTS_ENABLED`) and `ZALTYKO_CLUB_PAGE_ENABLED`. Each one with
its own SQL (`20261231200000_open_events_candidate.sql`, `20261231210000_club_pages_candidate.sql`) and its own yes.

## Events

| Who | What |
|---|---|
| Any club | Opens an event, says who sees it (only with the link, clubs and coaches of Zaltyko, everybody) and who may go (clubs with their gymnasts, people by themselves) |
| Any coach with an account | Opens a course or a show for people, never a competition nor anything with gymnasts |
| Whoever may see it | Reads it at `/evento/ver/<id>`, keeps it, and goes by herself if she is of age |
| The organiser | Puts up to 8 documents, PDF or MP3 of 5 MB at most, for everybody who sees it or only for who goes: in an event with clubs, the clubs. Never lists with names of gymnasts, which wait for the lawyer |

- **What Zaltyko checks has moved.** Before, an unchecked club opened no event. Now it does, and other clubs cannot enter nor send it a gymnast until
  Zaltyko has checked it. Without the check: five events alive at most, and not on search engines.
- **How long it lasts.** Names of people and of gymnasts, thirty days after. The poster and its documents, twelve months. A cancelled one, thirty days.
- An event that existed stays as it was: only with the link, only clubs.

## The page of a club

`/club/<its name>`, written by the direction in Club → «La ficha del club»: town, some lines, web, Instagram, and telephone and email only if she says so. The
name, the sports and the logo are the ones that the club already has.

- **Who finds it**: nobody (from the start), clubs and coaches of Zaltyko, everybody. On search engines, only with «everybody» and once the club is checked.
- **Who writes to it**: the same three. The message goes by email to the direction, which answers from its own mail; Zaltyko keeps no copy of it. Three an
  hour from one connection and twenty a day to one club.
- Its address does not change when the club changes its name.

## Taking something away

`/super-admin/eventos`: what others can see, first what nobody has looked at. Taking it away hides it at once, with its documents, from everybody but whoever
runs it. Anybody can tell us from the page itself.

## Before switching it on

1. Done on 2026-12-31: the SQL and the switches in staging, and the walk there with invented clubs. No email leaves staging: a real message to a club is still to be tried.
2. The legal texts: people who sign up by themselves, documents, the page of the club and the messages. They are not written yet.
3. The code published **before** the SQL of the events, then the SQL, then the switch, each one with its own yes.
