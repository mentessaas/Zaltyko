# ADR-0042 — Open events and the page of a club

- **Status:** asked for by Elvis on 2026-12-31 («los eventos cualquiera los puede crear mientras estén dentro… es decisión de los dueños compartir»). He saw
  a sample of six phases and chose to build the first two, off. SQL and switches are asked for one by one.
- **Changes:** ADR-0038 §1 (only a checked club opens an event; there is no list of events) and ADR-0041 (only the link brings to an event).
- **Not here:** the finder of clubs, sharing lists, messages between clubs and photos (phases 3 to 6). Lists and photos wait for a lawyer.

## Decision

### Events (`ZALTYKO_OPEN_EVENTS_ENABLED`, off)

1. **Any club and any coach with an account opens an event.** A coach only opens courses and shows: they carry no gymnasts. Families do not open any.
2. **The check moves to the moment that matters.** A club that Zaltyko has not checked publishes, passes the link and is followed, but **no other club can
   join it nor send it a name**. Both commands look at the check inside their transaction, as before.
3. **Who organises chooses who sees it:** only with the link (as today, and by default), whoever is inside Zaltyko, or everybody. `inside` is a person with a
   club, with a place in one, or with the account of a coach.
4. **And who may go:** clubs with their gymnasts, and people (coaches, families). A person says her name and that she is of age. The organiser reads those
   names; nobody else does, and nobody reads who keeps an event.
5. **Documents**: PDF and MP3, eight for each event, 5 MB each, in a private bucket. Whoever may read the event downloads them by a link of a minute;
   those marked for whoever goes, only them; in an event with clubs, only the clubs that go, because anybody can say «voy». They are always sent as a download, never opened inside Zaltyko.
6. **How long:** names of people, 30 days, as those of gymnasts. The poster and its documents, 12 months; then the files are deleted and only the club that
   organised reads the poster. What was cancelled, 30 days. The event of a coach is deleted at 12 months.
7. **Zaltyko can take an event away** (`hidden_at`), and it stops at once for everybody but its organiser. A public page asks search engines not to keep it
   until its club is checked or somebody at Zaltyko has looked at the event (`reviewed_at`).

### The page of a club (`ZALTYKO_CLUB_PAGE_ENABLED`, off)

8. `/club/<name>` says the name, city, region, country, what it trains, three lines, web and Instagram. Telephone and email, only if the direction says so.
9. The direction decides **who finds it** (nobody, clubs, everybody) and **who writes to it** (nobody, clubs, everybody). It begins with nobody in both.
   «Nobody finds me» is a page that works with its address and is on no list nor search engine.
10. Whoever writes fills in a form. It goes by email to the direction, with the address of who wrote to answer to. Zaltyko does not keep the message.

## What could go wrong

| Risk | What stops it |
|---|---|
| A false club collects names of girls | It cannot receive any: join and send ask for the check, inside the transaction |
| An event as advertising or a trap | Five alive for who is not checked, `noindex` until looked at, a notice on the page that Zaltyko has not checked the club, `/avisos-de-contenido`, and taking it away |
| Somebody guesses the address of an event | The id opens nothing by itself: every read asks whether this person may, and answers the same when she may not |
| A file with a program inside | Only PDF and MP3 by their first bytes, sent as an attachment from the domain of the storage, never drawn by us |
| Minors signing up by themselves | She says that she is of age; a gymnast only goes through her club. It is her word: there is no proof |
| The form of a club used to send spam | Three an hour for each address and twenty a day for each club; the text goes as text; no links are drawn |
| A club that closes, a person that erases her account | Every row goes with its club or its person; the files, in the daily run |

## Tables

`club_events` gets eight columns and may belong to a person instead of a club. Four new tables: `club_event_people`, `club_event_files`, `club_event_trash`
(paths still to be deleted from the storage) and `club_pages`. The code reads the events with and without the new columns, so it is published before the SQL.
