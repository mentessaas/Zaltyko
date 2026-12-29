# Gymnasts, their record, the general search and the "+"

Second delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Data and roles:
`docs/producto/lecturas-del-panel.md`. Visual rules: `docs/design/club-ui.md`. No SQL.

## The list (`/owner/athletes`)

- Every gymnast the person may see, not only the ones without a group. One box finds her by her name or by an adult of her
  family; one tap filters by group. With more than eight groups the chips become one button that opens the choice. The title
  answers what was asked: "6 gimnastas en Conjunto", "Nadie con «zzz»". The list says "Debe 45 €" only when something of hers
  is past its date. Nothing is said of the rest, because no pending fee is not the same as a paid one.
- "sin clase" marks a gymnast who is in a group and in no class: nobody can take her attendance.
- What is filtered and open lives in the address, so it can be shared and reloaded. On a phone the back button closes the record.
- Coaches have the same screen for their site, without birth dates, families or money. Who works at several sites chooses one.
- `?vista=alta` keeps the previous form, which also creates the family.

## The record

Beside the list on a wide screen, the whole screen on a phone. Fees, family with "Llamar" and "WhatsApp", last eight classes,
days and hours, and levels when they are on. "Cómo va" opens the panel for her level and a note, the same one as after a list
(`hoy-y-pasar-lista.md`).

- What her family owes for somebody else is said apart and by name ("La familia debe 50 € por Sol Molina"): under "Debe" it would
  be charged twice.
- Without a list in 90 days it says so. It does not say she had no classes: perhaps nobody took the list.

- WhatsApp only appears when the phone has its country prefix: guessing one could write to a stranger.
- **"Cambiar o dejar el grupo"** moves her from one group to another of the same site in one step (`GET`/`POST /groups/{id}/moves`): she leaves the
  classes of the old one, joins those of the new one and takes its fee. First it says which lists she leaves and joins and, only to who sees
  money, what she pays now, what she will and from which month, and whether this month's fee goes out as always, is lost or stops; nothing
  changes until "Pasar a…". Without a free place it says where and offers nothing. It
  needs `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`: with it off a group does not carry its classes, and the button does not appear.
- Joining or moving says the fee she gets or that it is missing and, always, if another class of hers has none: that one holds back the invoice of
  the whole family. Only to who sees money.
- "Añadir a otro grupo" joins one more group of a site where she already trains, which is what the server accepts. The first
  group of somebody with none ("Poner en un grupo") is another request, only for the owner or an admin with every site. It says whether she is in its lists: with `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`
  off, joining a group does not enroll in its classes, and the screen says so.

- **Familia** says who pays and adds an adult without leaving the record: name, telephone as it is written and e-mail (`AddAdult.tsx`,
  `POST /api/v1/owner/athletes/{id}/adults`). The first one is who pays. Nothing is sent and no account is created.
- If the club already has somebody with that name and that telephone or e-mail, it asks "¿Es la misma familia?", saying with whom she is and who pays
  (`FAMILY_MATCH`, `sameFamily`); if that person is in several families, it asks with which one. Without her answer nothing is joined: one family shares its fees and what each parent sees, no screen can part it, and
  anybody can write a name in the public form.
- A request for a trial becomes a record with whoever asked for it: name, telephone and e-mail go with the gymnast (`convertTrialRequest`), with the same question.

## The "+" and the search

- "+": name, surname and group. Somebody with the same name, archived ones included, is asked about once before creating another person, with a link to the record that is already there.
  In a club that charges an enrolment, «¿Le cobras la matrícula?» comes after it: `otros-cobros.md`, «When a girl joins».
- Search (`⌘K`, `Ctrl K`): gymnasts, families, groups, classes and invoice numbers, each for who may see it. First the names that begin with
  what was typed; Enter opens the first. An adult with one gymnast leads to her record.

## Still in the previous screens

- Leaving a group without joining another: in Grupos. It does not take her out of its classes.
- Her name, her family and archiving her: linked to Grupos from the record. Grupos cannot open somebody without a group, so the record asks for a
  group first.
- A class or an invoice found by the search opens its general screen, not the class or the invoice.
- Goals and notes about a gymnast: in Grupos.
