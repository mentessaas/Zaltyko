# The door and the super admin in the redesign

Seventh delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Visual rules: `docs/design/club-ui.md`. No SQL and no new API. Nothing
of how it works changes: the same forms, checks, redirects and permissions, inside a new frame.

## The door

`src/components/club/entry/EntryShell.tsx` replaces the frame of signing in, a new account, a forgotten password and every invitation: `AuthPageShell` and
`InvitationPageShell` choose it when the switch is on. The forms are the same components.

The invitations in use, `/staff/accept` and `/familia/aceptar`, also get their own words (`Invitation.tsx`): each moment has its title, from "Club Marea te
invita a su equipo" to "Ya estás en el equipo". What each page does with the secret of the link does not change. "Not found" and "could not be opened" get
the new look too.

The switch is read in the server by the root layout and reaches those two through `NewUiProvider` (`src/lib/club-ui/new-ui.tsx`), because they are drawn in
the browser. A page should still ask `isNewUiEnabled` in the server.

## The super admin

`src/components/club/admin/AdminShell.tsx`, always at night: its screens were written in white on dark. The fifteen entries of the menu are the ones of the
registry, in four groups; one that nobody has placed goes at the end under "Más", so it is never lost.
An entry whose screen is switched off is not shown. Signing out still ends the sessions of every device. The trail of links
above each screen (breadcrumbs) and the link to the old profile are gone: the menu says where she is.

## `club-old`

What is not redrawn yet but lives inside a new frame wears `club-old` (and `club-door` for the forms on white): it takes the type, the colours and the shapes
from `club.css`. It is a loan. A screen that is redrawn stops using it, and the rules go when nobody does.

## Not redrawn

The inside of each super admin screen. The invitations of the previous model (`/invite/*`, `/auth/invite`) were retired on 2026-12-25: all of
their links open one page that says to ask the club for another.
