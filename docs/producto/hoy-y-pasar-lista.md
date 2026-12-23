# Hoy and taking the list

First screens of the redesign (phase 3): the menu with five sections, Hoy, and taking the list inside it. Visual rules:
`docs/design/club-ui.md`. Decision: every group is recognised by its leotard, approved on 2026-12-23.

## Status

- Behind `ZALTYKO_NEW_UI_ENABLED`, off. Off: every screen is the one of today. On: all of `/owner` changes at once.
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

The screens that are not redrawn yet keep their look and hang from the new menu, one tap away inside their section.

## Hoy

- `/owner` for the direction and `/owner/attendance` for coaches paint the same screen. There is no redirect between them, so
  a person with an old academy cannot end up going round in circles.
- It covers every site the person may see. `?sessionId=` opens one class, also of another day; one outside her sites is
  "Esa clase ya no está disponible", the same as one that does not exist.
- A class is called by its group when it has exactly one. Until a club joins its classes to groups, each class has its own leotard.
- **Pendiente** has at most three lines: trial requests, the last missing list, families with a fee past its date. A coach has none.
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
- With the plan in read-only, the list can be read and not changed.

Notes, levels, session plan and who coaches are still in the previous screen: `?vista=detalle`, linked under the class, with
"Volver a Hoy". It does not repeat the day.

## Before switching it on

- Move to a new home: the first-steps checklist, the notice for clubs outside Spain and Mexico, the product tips and the charts.
- The page for no signal (`/pasar-lista-sin-conexion`) keeps the old look, and `public/sw.js` only opens it from
  `/owner/attendance`, not from `/owner`.
- The invitation to add Zaltyko to the home screen is hidden with the redesign: it would cover the save bar.
- Search and the "+" button come with the gymnast list, where a result has a record to open.
- `/demo` still shows the current panel.
- A real director or coach has to take a list with it. Elvis chooses who.
