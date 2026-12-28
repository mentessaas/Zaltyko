# From a new account to the first list

Eighth and last delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Visual rules: `docs/design/club-ui.md`. No SQL and no new API: the preview of the import
only says apart the name, the surname and the relationship of the tutor.
Code: `src/components/club/setup/`, `src/modules/owner-dashboard/application/club-setup.ts`. Page: `/owner/setup`.

## The three steps

1. **Tu club.** A name, what they train and the terms. The country (Spain), the site ("Sede principal"), the time zone and the currency have an answer
   already and are changed only if they are wrong. A club of another country is told what it does not have yet.
2. **Tus gimnastas.** She pastes her list from Excel or WhatsApp. The server reads it, and she corrects it on the rack: tap a gymnast to change her name, her
   group or take her out. What she pastes later joins what she has corrected. Only then the groups are created and the gymnasts are saved, with the same rules, limits and declaration as the import of a
   file (`importacion-excel.md`).
3. **El horario.** The days and the hours of each group. Each one becomes a class with everybody of the group in its list. A group left without days is left
   for later.

A gymnast without a group can be given one there and then; a list needs at least one group, because the timetable is made by groups. What she wrote and
will not be stored (a phone without the name of its owner, a year of birth alone) is listed before saving, and so are the lines left out, with why.

Then "Tu club ya está en Zaltyko", with the first list there will be and the groups that still have no timetable. Fees, families and the team can wait: Hoy offers them later, one at a
time (`hoy-y-pasar-lista.md`).

"Ahora no" goes to Hoy from any step. There is no progress to keep: until somebody has been in a class, Hoy offers the step that is missing, read from
what the club has. Steps 2 and 3 are for the owner or the administration with every site.

Since 2026-12-28 the list comes in as a club has it (`importacion-excel.md`): "Madre/padre", telephones without prefix, and one that is not whole does
not leave the gymnast out. A club that does not fit in its plan is offered the 30 days of Club there, with its list as it was. Columns that are not used
are named.

Whoever is invited to a team or to see her daughter does not get here: from the invitation, opening an account comes back to it, and if the invitation
was lost on the way the first step says which club waits (`WaitingInvitation.tsx`, `staff/application/waiting-invitation.ts`). "No, quiero crear mi club"
goes on as always.

## Never twice

- Creating the club keeps the rules of the older form: an attempt whose answer was lost is kept for that account and tab, and repeated exactly as it was
  sent. Both forms share `use-owner-bootstrap.ts`.
- Two groups are the same when the import says so (accents, capitals and punctuation do not count), and the ones that exist are read right before
  creating the others. A group called "A" is "Grupo A" from the first moment.
- In step 3 a class that was asked for is that one until the server refuses it, and a group left with a class and nobody in its list is finished on the
  next save.
- In steps 2 and 3 each thing is asked once. Trying again after a failure goes on from there, and a lost confirmation of the list is repeated as it was.

## Before switching on

- **Reading pasted text needs `mentessaas/Zaltyko#449`.** Without it step 2 answers "Elige un fichero CSV o Excel". Everything after that already works with
  the import that is live, because the corrected list is sent as a file.
- **The timetable needs `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`** (`grupos-y-clases.md`). Without it the setup ends after step 2.
- Storing the leotards shown in step 2 needs `mentessaas/Zaltyko#453` and its SQL. Without them the groups are created all the same and get a proposed one,
  which may not be the one she saw.

## An account of the version before

Somebody whose account belongs to an academy of the old version is not offered a new club: it would leave that data behind. She
gets an email already written to the support and a way to sign out. The older page, with the switch off, has the same two buttons.

## Not here

- Choosing the leotard of each group: it is in Club. The prototype had it in step 3; it can come back here once #453 is live.
- The fee of each group, the families and the team.
- A gymnast already in the club: her line is left out and said why.
