# A gymnast who does not come for some weeks (2026-12-30)

In her record, «Entrena»: «No viene unas semanas» and, when she is back, «Vuelve a entrenar». For who manages her site; a coach does not see it.

- One step for all her groups and classes at the sites that person manages. She keeps her place, and her fee.
- Before saying yes it says which lists she leaves and what happens to the fee of this month and the next. A fee that is already prepared does not
  change. When she comes back the month is whole: the club has no fees by days.
- What has not started and a class she is only trying cannot be paused: it is named, so that nobody thinks that it is.
- What ended meanwhile does not come back: it leaves her record, and she goes on in the rest.
- Nobody is told. Why she stops is neither asked nor written: it may be her health.
- The days she was away do not ask for her afterwards: not in the list, nor in «lists missing», the calendar, the reminder of the coach or «has stopped
  coming». One place knows it: `src/modules/enrollments/application/not-paused.ts`. Use it in every read of who was expected at a past class.

Code: `src/modules/groups/application/gymnast-pause-service.ts`, `GET`/`POST /api/v1/owner/athletes/{id}/pause`. No SQL.
