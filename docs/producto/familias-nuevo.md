# The family's screens in the redesign

Sixth delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Visual rules: `docs/design/club-ui.md`. No SQL, no new API and no new
permission: who sees what is still decided by `portal-familias.md` and `familias-acceso-y-avisos.md`, in the domain and again inside each query.
Code: `src/components/club/family/`, `src/modules/family-portal/application/family-home.ts`.

## Hoy (`/familia` and `/familia/gimnastas/{id}`)

One screen for each gymnast, with her sisters one tap away. It opens with the answer, on the cloth of her group: "Alma entrena hoy a las 17:00", "Hoy Alma
descansa. Vuelve el viernes a las 17:00". "Today" is the one of the club's calendar.

**It only says what the club has written down.** "Está entrenando" needs her mark on the list; a class that has started without a list is "Es la hora de
clase de Alma", and one that is over, "La clase de Alma ha terminado". With an absence or a notice it says that. "Descansa" is only for a day that is not
one of hers: when she usually trains and the timetable has nothing, it says so.

On a phone, what asks for something (a fee to pay, an unread notice, a new level) goes right after the week; otherwise it goes last.

- **Hoy no va**: one tap to give notice, when it is on (`docs/producto/hoy-no-va.md`).
- **What the club asks**: "Sí" or "No" for each gymnast, on top until it is answered, when it is on (`docs/producto/avisos-con-respuesta.md`).
- **Sus próximos días**: the real classes of the next seven days, so one that moved or was cancelled is seen, and the usual timetable under them.
- **Asistencia**: the last eight and, folded, class by class.
- **Niveles**: what she works on, what she masters and her diplomas. A level is news for two weeks.
- **Cuotas**: only for who pays, the oldest first, with the name of the gymnast when there are several. **Avisos del club**: the last two.

A part that cannot be read is named; it is never shown as if there were none. The gymnast of another family and one that does not exist answer the same 404,
and an account without a family says which email it is in, never whether a family exists.

## Cuotas and Avisos

- **Cuotas** starts with what is left, the oldest first, and folds what is paid. The read keeps 24 per club and never cuts what is still to pay. Euros and pesos are never added. A fee is called by its month.
- **Avisos**: opening them marks them as read, as before. The emails she wants are saved with a button, not on each tap.

## Not redrawn yet

The automatic payment card and the bank's confirmation keep their old look inside Cuotas: they are not open in production. The diploma and the receipt are
documents to print and stay as they are. The public demo still shows the old portal.
