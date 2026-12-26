# Hoy and taking the list

First screens of the redesign (phase 3): the menu with five sections, Hoy, and taking the list inside it. Visual rules:
`docs/design/club-ui.md`. Decision: every group is recognised by its leotard, approved on 2026-12-23.

## Status

- Behind `ZALTYKO_NEW_UI_ENABLED`, on in production since 2026-12-23. Off: every screen is the one of today. On: all of `/owner` changes at once.
- No SQL and no new route. `/dev/club/hoy` shows the screen with invented data, only in local development.

## The menu

`src/lib/club-ui/sections.ts` decides what is shown from the role the page already checked. It hides, it does not protect:
every page keeps its own guard.

| Section | Gathers | Who |
|---|---|---|
| Hoy | Summary, attendance | Everybody |
| Gimnastas | Gymnasts, groups, enrollments, trial requests (levels, from Groups) | Direction |
| Horario | Week, classes | Direction; a coach only the week |
| Cobros | Payments, invoices of the month | Owner and admin |
| Club | Team, settings, plan | By permission |

The screens that are not redrawn yet hang from the new menu, one tap away inside their section. They work as they did, and
`club-panel` (`club.css`) paints them with the type, the colours and the shapes of the new ones, by day and at night: no
capitals, no thick rules.

## Hoy

- `/owner` for the direction and `/owner/attendance` for coaches paint the same screen. There is no redirect between them, so
  a person with an old academy cannot end up going round in circles.
- It covers every site the person may see. `?sessionId=` opens one class, also of another day; one outside her sites is
  "Esa clase ya no está disponible", the same as one that does not exist.
- A class is called by its group when it has exactly one. Until a club joins its classes to groups, each class has its own leotard.
- **Pendiente** has at most three lines: trial requests, the last missing list, families with a fee past its date. A coach has none.
- **The next step.** A club that already takes its lists is offered one thing it has not set up yet, never a list of them:
  inviting a coach, saying what each group pays (`cobros.md`) and, from the second week, inviting the families. It is read from what the club has (`club-next-step.ts`), only for
  who sets it up (owner or administration with every site). The fees are missing on purpose: they are still set family by
  family, in a screen that is not redrawn. They come here with the fee of each group (`mentessaas/Zaltyko#454`). "Ahora no" is
  kept in the browser and lasts a month, and nothing else is offered in that visit.
- **On the phone.** When there is no next step, `AddToPhone` offers to put Zaltyko on the home screen, with the same rules as
  before (`src/lib/pwa/install-hint.ts`). It is part of the page: it never covers the bar that saves a list.
- Coming back to a phone left open reads the day again, unless there are taps not saved yet.

## Taking the list

Everyone starts in. Tap who is missing, save. Nothing is recorded before saving.

- The whole list goes through the queue that already worked with no signal (`src/lib/offline-attendance/save-list.ts`): a cut in
  the middle loses nothing, and what is waiting leaves by itself.
- **Two people, one list.** "She is here" for a gymnast nobody touched is a default, not something the coach saw. It is dated
  the day before the class (`defaultMarkDate`), and a tapped one when it was tapped. The server keeps the latest, so a mark
  somebody did make always wins over a default, whoever saves first and however old the screen is. When that happens the screen
  says that the list changed. `recorded_at` of a default is therefore not the time of the list: that is in the audit log.
- **Before the class.** Until 15 minutes before it starts nobody can have come, so the screen only notes who gave notice
  ("Guardar avisos") and records nothing about the others. The list is taken when it starts, with those notices already in.
- After saving, the screen leads to the class on the floor, then to a list of today nobody took, then says which one comes next.
- Correcting sends only what changed.
- A mark the server refuses for good is never shown as saved: the screen names the gymnast and keeps what the coach chose.
- The list of another day stays on screen after saving it: its id goes to the address, so the next read brings it again.
- A club over its plan always takes its lists. Everything else waits until it is put right.

## After the list

The saved list asks "¿Algo que apuntar?". One tap on a gymnast opens `ProgressDialog`: her level, element by element, and a note
for the team. The same dialog opens from her record, in Gimnastas. There are no new routes: levels, level passes and notes go
through the ones that existed, with their permissions.

- An element is saved with the tap, one after another in the order they were made. If the server refuses it, it goes back. The
  dialog does not close over taps without an answer.
- Taking back an element returns it to what it was ("En ello", or nothing). One she had from another day asks first: its date is
  what the family sees.
- "Ya puede pasar de nivel" appears when all that counts for the level is there, and asks once: the family sees it.
- A note not saved is never lost by closing: it asks. It is always for the team; the families' screens do not show notes.
- Each part is shown only where its tables and switch are on. Not before the class, and not in a club over its plan.

The plan of the class and marking a whole group at once are still in the previous screens, linked under the class.

## With no signal

`/pasar-lista-sin-conexion` paints this same screen (`OfflineClub`) over the list the phone kept. The service worker opens it
from Hoy (`/owner`, `/owner/attendance`) and from the start of the installed app (`/auth/redirect`), only on phones that have
taken a list before; a family sees the general page for no signal. It carries nobody's data and all it needs comes in the page.
The kept list has the name, the leotard and the hours of each class (`club` in the snapshot), only with the redesign on.

## When she is no longer in the club

A device keeps the last lists, with names of gymnasts, for up to 36 hours. When the server says that somebody is not of that club any more, the
device forgets them. The same rule on the web and in the app (`app-movil.md`):

| The server answers | Lists of that club on that device |
|---|---|
| 403 or 404 to the lists of a club, or 403 `forbidden` when sending its marks | Gone at once. Only hers and only of that club |
| No signal, 5xx, 429, 401, or a 403 or 404 without the `type` of Zaltyko's problems | Nothing changes |
| 404 when sending marks: one class or one gymnast is no longer there | Nothing changes: it says nothing about the club |

- **On the web nobody else would ask**: the pages of a club do not open for who is not in it. So any page, on load, when somebody comes back to
  it (once a minute at most) and when the signal does, asks once for each list kept there (`checkKeptLists`, from `OfflineAttendanceBoot`). It only asks:
  it does not renew the list nor its 36 hours. The public demo answers with the same words as the server and is not believed (`isDemoAnswering`).
- A coach who loses her last site gets the same: nothing of that club is hers to see. She keeps a list again the next time she opens Hoy with one.

**Her marks still to be sent** (kept three days at most: decided by Elvis, 2026-12-25). The server no longer takes them, whenever they were made: the hour of a mark comes
from the device, so it proves nothing. They have no names, only identifiers. The first no refuses all the ones of that club, without asking for each
one and without trying again, and they are deleted in three days at most, like any refused mark. If her access is given back before that,
the class shows them as not saved and "Guardar lista" ("Guardar avisos" before the class) sends them: deleting them at once would lose a real list when an access is taken away by mistake. Meanwhile the club sees that list as missing in Hoy. The ones of her other clubs leave as usual.

**What it does not reach.** A device with no signal, or where nobody opens Zaltyko, is not told anything. With no signal the kept list can still be
opened until its 36 hours are over; after that it is not shown, and it is deleted the next time Zaltyko opens there.

## The help

"Ayuda" in the account menu, with short answers for the direction, a coach or a family (`help/answers.ts`), how to put Zaltyko
on the home screen, and the email of the support. A test checks that every button it names exists on the screens.

## Before switching it on

- In development, screens that travel apart (`*Lazy.tsx`, `next/dynamic`) warn that the ids of the leotards differ between the server and the browser.
  Each drawing keeps its own pair, so nothing is seen, and it goes away when those files are removed with the switch.

- Move to a new home: the notice for clubs outside Spain and Mexico, the product tips and the charts.
- Search and the "+" button come with the gymnast list, where a result has a record to open.
- A real director or coach has to take a list with it. Elvis chooses who.
