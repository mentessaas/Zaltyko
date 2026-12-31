# The club: leotards, team, plan and data

Fifth delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Visual rules: `docs/design/club-ui.md`. No SQL and no new API.
Code: `src/components/club/home/`, `src/modules/owner-dashboard/application/club-home.ts`.

## The screen (`/owner/club`, new)

It gathers what was in Equipo, Ajustes and Plan. Each part only for who may manage it; one that cannot be read is named and the rest is shown.
With the switch off the page answers 404.

- **The leotards**: each group the person manages, and "Nuevo grupo" with its name and only what cannot be guessed (activity and site when there are
  several, places if it has a limit). It warns when two groups would look the same, and does not forbid it.
- **Equipo**: who is in it, what each one does and which groups she trains, by the classes she is named in. Who has not accepted yet, and who is in the
  team without an account.
- **Tu plan** (owner), **Datos del club** (owner with every site) and links to the screens not redrawn yet: sites, logo and more settings, families,
  and downloading the data.

## Choosing a leotard

Needs `mentessaas/Zaltyko#453` and its SQL, applied nowhere yet. Until the columns exist the leotards are shown and cannot be changed.

A group nobody chose for has a proposed leotard, and choosing one can move the proposals of the others. So the first time somebody saves, all the groups
she manages are kept as they look; when a manager of one site saves, the proposals of other sites can still move. The requests are one for each group; if
one fails the groups are read again and saving sends only what is left.

The code of #453 has to be live before its SQL: the picker opens as soon as the columns exist.

## Inviting

The rules are the ones of `invitaciones-equipo.md`. A link is created, no email is sent, and it is shown once, with the email it works for, to copy or to
hand to WhatsApp through the device's own share sheet: it never goes in the address of another site. If the answer with the link is lost, the invitation exists and "Enlace nuevo"
gives another. `?abrir=equipo` arrives with the invitation open: the next step of Hoy uses it. A read-only club can still cancel one. Without team access in the environment this part is only a link to the records.

## Taking somebody's access away

"Quitar acceso" next to each person, and "Devolver acceso" below the team for who no longer has it. Rules, her classes to come and API: `quitar-acceso.md`.

## Not here yet

- Adding or closing a site stays in Ajustes, because it changes what the academy pays.
- Who has no account: added, renamed, taken out and brought back in `/owner/staff` («Quién no tiene cuenta»), which only lists them. Since 2026-12-31 that
  page no longer invites: administration and coordination, who only went there for that, are sent here.
