# ADR-0041 — Following an event without going to it

- **Status:** asked for by Elvis on 2026-12-28 («si alguien solo quiere [recibir] información de ese evento o competencia puede pedirla o agregarlo a
  favorito o a su macro ciclo»). Built, off with the events. On in staging since the same day, with its SQL; in production neither.
- **Related:** ADR-0038 (who sees what), ADR-0039 (competitions), `docs/producto/temporada-del-grupo.md` (the macrocycle).

## Context

The link of an event only let a club enter. Whoever opened it to think about it, a coach or a family had nothing to do there, and what the organiser
changed later never reached them. Coaches plan the season backwards from a competition, and wrote its day by hand in the macrocycle.

## Decision

1. **Kept by a person, not by a club.** `club_event_saves` has the account and the event. Anybody with an account may keep one, also a family or a coach
   on her own, up to 60. It is the one table of the events without `organization_id`.
2. **Whoever organises never knows.** Not who, not how many, in no screen, log or count. What changes in an event is always written down, whether or not somebody
   reads it: a line that only appears when somebody follows it would tell. That is why asking opens the WhatsApp, the mail or the telephone
   that it wrote on its poster: the person writes, and Zaltyko passes on no name and keeps no message.
3. **A saved event reads the poster and what has changed since,** never who goes. It stops when the organiser changes or takes away the link, which is how
   she stops whoever should not have it, and when Zaltyko takes away the check. Opening the new link brings it back. The id of an event opens nothing.
   The link and the saves are cut in the same transaction: if one cannot be done, neither is.
4. **The bell** tells whoever follows it, and now also the direction and the office of the clubs that go, that something changed or that it was
   cancelled. Who has no club has no bell: she reads it in «Eventos guardados».
5. **The calendar** is a file made in the browser: two whole days, the event and the last one to enter. It does not follow later changes, as no copy does.
6. **The macrocycle keeps a copy**: name, day and which event it is. Nothing moves in a plan by itself. When the day changes, the page of the event says
   which day the plan has and moves it with one press. Before the main competition it is one more; later than it, she has to say that it is the main one.
   On a day that already has a competition it takes its place, and the button says so. A day or a name written by hand in the season lets go of the event.
   Only for women's artistic, which is the only macrocycle there is, and only competitions and friendlies.
7. It goes away with the account, with the event and thirty days after the event, in the same daily run as the names.

## Left out

Messages inside Zaltyko between clubs, a public list of events, a calendar that follows the changes (it would need an address with a secret), a reminder
before the closing day, and the macrocycle of rhythmic and men's, which does not exist yet.
