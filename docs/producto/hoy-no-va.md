# "Hoy no va": the family gives notice

Phase 1 of the plan Elvis approved on 24 December 2026. **On in staging and production since that day.** It needs
`ZALTYKO_FAMILY_ABSENCE_ENABLED=true` and `ZALTYKO_FAMILY_ACCESS_ENABLED=true`. **No SQL.** To switch it off, remove the
first one and publish again.

## What happens

1. In `/familia`, under the name of the gymnast, one button: **Hoy no va** (or "Mañana no va", "El viernes no va"). Under
   it, "Avisar de otro día" with every class of the next two weeks.
2. Whoever gives that class finds her on the list as «Avisó», without doing anything. With the bell on
   (`docs/producto/campana.md`) she also has one notice per class that says how many are not coming.
3. "Al final sí va" takes it back.

## Rules

- **It is the mark a coach already writes**, `excused`, on the same row of `attendance_records`. `recorded_by_member_id`
  is empty: that is what says it was the family.
- **What a family says is not a list taken**, unless everybody gave notice and nobody is left to mark. The reminder of a
  missing list, what the direction has pending, the week, closing a class, the rates and the figures of use all ask
  `src/modules/attendance/application/list-taken.ts`. A new read that asks "was the list taken?" has to ask it too.
- **The coach's mark wins.** Once somebody of the club marked her, the family can no longer change it from here.
- **Until the class starts.** From its first minute it is the coach's list: marks are compared by the time of the tap, and
  a late notice would win over a "she is here". A list taken a little early is not touched either.
- It takes the lock of the organization first, like saving a list and cancelling a class, so they never block each other.
- **No reason is asked**: it would almost always be about her health.
- Not for a cancelled class. Another family's gymnast, a tutor who may not see her and a class that is
  not hers answer the same 404.
- Both changes are kept in the audit log, as `attendance.family_told` and `attendance.family_withdrew`.

## Where it is

- `src/modules/attendance/application/family-absence.ts`, `POST /api/v1/family/absences`.
- `src/components/club/family/FamilyAbsence.tsx`; what can be told, in `absenceDays` (`words.ts`).
- Tests: `tests/family-screens.test.tsx` and `tests/family-absence-pg.test.ts` (disposable PostgreSQL).

Not done yet: the button in the phone app and in the public demo.
