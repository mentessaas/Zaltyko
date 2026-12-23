# The week: classes, creating one and changing it

Third delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (off). Visual rules: `docs/design/club-ui.md`. No SQL.
Code: `src/components/club/schedule/`, `src/modules/scheduling/application/{club-week,class-slot-service}.ts`.

## The screen (`/owner/calendar`)

- Monday to Friday by hours and the weekend below; on a phone, one day at a time. Each class wears its group's leotard.
- Each block says its hour and who gives it; "Sin nadie" when nobody is named, and the site while all of them are together.
- What is over steps back. A class that is over with gymnasts and without marks says "Lista sin pasar".
- A coach sees only the classes she gives, as in the previous calendar. The direction sees its sites, all together or one.
- `?vista=month` (or `day`, `week`) keeps the previous calendar, with the month and its filters.

## Creating a class

Group, days, hour, who gives it and places. The class takes the name and the activity of the group.

1. `POST /classes` with `groupId` creates the class already joined to its group, in one transaction. It needs
   `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`; without it the button does not appear and Clases still creates classes.
2. Its coaches.
3. Who is in it: the checkbox is the confirmation `docs/producto/grupos-y-clases.md` asks for. Gymnasts who need a fee for it are counted.

If 2 or 3 fails the class exists, the form says so and "Terminar" goes on from there.

## Changing it

- **Every week** (`PUT /classes/{id}/slot`, new): another day or hour, or taking a day away, from now on. Classes already given keep their hour and
  their list; one changed by hand is left alone; nobody is enrolled or unenrolled and no fee changes. Families are not told, and the screen says so.
  Each class moves inside its own week with whoever was marked as not coming. If its new hour has already passed this week, that one stays as it was
  and the message says which day. It is offered only from a class at its weekly hours.
- **Only one day** (`/sessions/{id}/change`, existing): needs `ZALTYKO_FAMILY_ACCESS_ENABLED`, because the families are told.
- The start carries the end with it: moving a class does not change its length.
- Who gives it, for one day or always (every day of the class, and the form says so), through the routes of `entrenadoras-por-clase.md`. If she is in two classes at once it is saved and the notice says which.

## Closing a class for good

"Cerrar la clase para siempre", inside "Todos los lunes" (`GET`/`POST /classes/{id}/close`, `CloseClass.tsx`). It needs
`ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED` and, as every change, a club that is not read-only. It cannot be undone, so before the red button it says,
in this order: whose fee of that month is not prepared yet and would be lost, or would wait because it does not include her other classes, with the
way to prepare it first (that is the blue button); the lists nobody took and could not be taken later; how many gymnasts leave it and who is left with
no class, and so with no fee from the next month; and the classes that disappear. A manager reads who loses the fee, but is sent to whoever
prepares them: that screen is for the owner and administrators.

- The last day is today or a past one. Another day is another question to the server, and its refusals are shown as they come.
- Families are not told, and the screen says so.

## Not here yet

- The room of a class, and telling the families of a weekly change.
