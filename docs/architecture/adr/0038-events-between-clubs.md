# ADR-0038 — Events between clubs

- **Status:** accepted in outline by Elvis on 2026-12-24 (phase 3 of the community plan) and asked for on 2026-12-28 («sigue con la fase 3, los
  eventos entre clubs»). SQL, the switch and the legal text are asked for one by one.
- **Related:** ADR-0001 (one organization per academy), ADR-0036 (checked clubs, an account without a club), ADR-0037 (invitations),
  `docs/privacy/cerrar-un-club.md`. Threat model of 2026-12-28 (agent `threat-modeler`, read-only): what it asked for is written here.

## Context

Clubs invite each other to friendlies, shows, camps, courses and competitions of their own. Today it is done with a WhatsApp group, an Excel that every
club fills in and somebody who joins them by hand. The old module (`public.events`, `/events`, `/dashboard/events`) hangs from the retired academies, is
closed and has no data: it is not reopened.

It is the first time that one club sees something of another. Official competitions stay in the system of each federation.

## Decision

### 1. One link for each event, only from a checked club

The organiser creates the event and gets **one link** to paste where the clubs already are, usually their WhatsApp group. There is no list of clubs, no
search and no public page of events: who does not have the link does not know that it exists.

- **Only a club that Zaltyko has checked can open an event**: a row in `zaltyko.club_checks` whose `checked_name` is its name of today. A false club with
  a good name could otherwise collect names of girls from clubs that trust the link. It is looked at again when the poster is read, when a club joins and
  when it sends. If Zaltyko takes the check away, the link dies and the organiser stops seeing names at once. If only its name changed, it keeps what it
  has and receives nothing new. Joining needs no check: who joins sees nobody.
- The link shows what a poster says: kind, title, club that organises, dates, place, categories, price, places in total and closing date. Never who has
  joined, how many, or how many places are left. The title of the page is the same for every event.
- The secret goes after the `#`, so it never reaches a server in an address. The page is `noindex`, `no-store` and `no-referrer`. It is taken out of the
  address before any other script reads it and stays in that tab, so that signing in, reloading and going back find the event again.
- To join, somebody opens it signed in and chooses her club. A club joins once; from then on it enters by its own participation, not by the link.
- The organiser can change the link or leave the event without one. It also stops when the event is cancelled and the day after it. A link that does not
  work answers the same whatever the reason.
- The token is random, of 256 bits. The database keeps it as it is because the organiser has to see it again: with it one reads a poster and may ask to
  join, never a name. The button for WhatsApp hands it to WhatsApp, as pasting the message there would.

### 2. What each one sees, and who may do it

| | The event | Her own entries | Entries of the others | Which clubs come |
|---|---|---|---|---|
| Organiser | all | all | those that wait or are in | all |
| Club that joined | the poster and the changes | hers | **never** | **never** |
| Coaches, families | nothing in this slice | | | |

Everything asks for access to every site of the club and a club that is `trial` or `active`. `manager` only reads. `owner` and `admin` open events, join,
send, decide, withdraw, change the link and download.

There is no function that takes an event and returns entries without saying from which side. A club that joined never learns how many come: sending is
not refused because there are no places left.

### 3. What is written about a gymnast

**Name, surnames, year of birth, category and coach.** Nothing else: not the date of birth, no document, phone, health, photo, level or fee, and there is
no field for notes about a gymnast. The club picks her from its list, the server copies those facts and the coach is chosen from its team, never typed.
The organiser never gets the identifier she has in her club.

- Before the first ones, the direction of her club reads the exact lines that will be sent and to whom, and confirms that it may send them. Who, when,
  the version of that text and the name of the organiser are kept; if that name changes, it is asked again.
- If her file changes in her club, her club sees it and sends the correction with one press, also after closing. If the year of birth changes, an entry
  that was in waits again.
- A refused gymnast, or one that is withdrawn before the closing date, stops being on the list of the organiser. Withdrawn after it, she stays crossed
  out, so that whoever printed the list knows; her club can also press «Borrar su nombre», which empties it.
- **Thirty days after the last day** the name, surnames, year, coach and the link to her file are emptied; what is left is how many came from each club and
  in which category. A cancelled event hides them at once. Every read also looks at that date, so a run that fails shows nothing. The copies of the
  database last thirty days more. It runs inside the daily `/api/cron/lead-retention`.

### 4. Entries

- A club sends entries until the end of the closing day, in the time zone of the organiser. The organiser accepts or refuses them, one by one or all the
  ones it is looking at: it sends which ones and in which state it saw them, so one that arrived later is not accepted unread.
- Accepting more than the places of the event or of the category is refused. Withdrawing frees a place. Places cannot go below those that are in.
- The organiser can take a club out, which erases its entries. It may also enter its own gymnasts, by the same way as the others.
- At most 100 clubs in an event and 200 entries of one club, counted inside the transaction.
- The list can be printed, and downloaded by `owner` or `admin`: ten an hour, a file name that says nothing, and a line in the audit log with who, when
  and how many **before** there is a file. The screen says that it has data of minors and has to be deleted afterwards.

### 5. The event

Open, closed or cancelled. What clubs have already read (name, dates, hour, place, price, closing date) changes with a line in a log that every club that
joined can see: what it was and what it is now. The log never says a club, a person or who joined. The last day is at most eighteen months away when it is
created, and moving it never goes past eighteen months from that day: families are told that the names go away. A club only reads the changes since it
joined, because an older one would tell that somebody was there. The dates of an event that is over do not change.

The price is only written. Nobody pays through Zaltyko in this phase and there is no commission; the organiser marks which club has paid.

### 6. Tables

All in the schema `zaltyko`, row level security on and forced, no grant for direct clients:

| Table | `organization_id` is |
|---|---|
| `club_events`, `club_event_categories`, `club_event_changes` | the club that organises |
| `club_event_clubs`, `club_event_entries` | the club that joined |

No other column names a club. Closing a club deletes by `organization_id` in every table with a key to `organizations`: with this, the club that closes
takes its events or its entries, and the other side goes by `event_id`. An entry has composite keys to its participation, its category and her file, all of
them `cascade`, so erasing a gymnast erases her entries.

`audit_log` cannot be edited, so it never holds the name of a gymnast: it says how many, to which organiser and who sent them.

### 7. Order of the locks

Each command locks its own club, then the event, then the entries, and never the other club. The state, the closing time and the places are read after
the lock.

### 8. Slices

| Slice | What | SQL |
|---|---|---|
| A | Create, link, join with a club of Zaltyko, entries from its list, accept, withdraw, final list, log of changes | the five tables |
| B | Clubs without Zaltyko: they sign in with their email and write their gymnasts by hand | participation without a club |
| C | The bell for every change, and the families and coaches of who is entered | kinds of notices |
| D | Courses: a coach signs up by herself and her attendance goes to her profile | sign-ups of coaches |

`ZALTYKO_CLUB_EVENTS_ENABLED`, off, plus the exact tables, plus `club_checks`. Without all of them the routes answer 404 and the timetable shows nothing.
Events live inside Horario; the menu does not grow.

## Before switching it on

- **SQL:** the two candidates of the coach (`20261224170000`, `20261224200000`), which bring `club_checks`, with their switch off; then the one of events.
- **Which clubs are checked.** Elvis marks them in the super admin. Suggested: call the contact on the public website of the club or on the list of its
  federation, never the one given when signing up.
- **The legal texts** say that Zaltyko shows the data of a club to nobody else (`/contrato-datos`, `/politica-privacidad`, the questions). They need the
  paragraph about events: the club decides to send the entry, and the organiser answers for what it receives.

## Left out

Scores, rotations, draws, rankings, licences, chat, comments, files, a public list of events and paying. Telling the organiser that a name it had already
downloaded was erased waits for slice C.
