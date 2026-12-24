# The bell: what an account has to know

Phase 1 of the plan Elvis approved on 24 December 2026. Off: it needs `ZALTYKO_USER_NOTICES_ENABLED=true` and the
candidate `docs/deployment/candidates/20261224120000_user_notices_candidate.sql`. Without both there is no bell,
no request and nothing is written.

## What each person sees

| What happened | Who hears about it | Where it leads |
|---|---|---|
| A class was cancelled or moved | Whoever gives it | Hoy |
| Somebody else gives a class | Who comes in and who goes out | Hoy |
| A family asked for a trial class | Owner, admin and managers of that site | Solicitudes |
| An invitation to the team was accepted | Whoever sent it | Equipo |

- Who did it is not told. Repeating the same change leaves one notice (`dedupe_key`).
- Opening the bell is reading it. What was new stays marked while it is open.
- Notices last 90 days. The old ones of a person go when a new one arrives.
- It is not a chat and it sends no e-mail.

## Rules

- **No text names a gymnast or a family.** The notice says what happened; the screen it leads to checks who may see
  the rest. A name never stays here after somebody loses access or a gymnast is erased.
- **A notice belongs to the account, not to the club.** The ones of a club are shown only while the membership is
  active and the club is in trial or active; `organization_id` may be null for what concerns the person alone.
- **It never fails what it tells about.** `announce` runs after the change is saved, in its own transaction, and
  logs its errors.
- `href` is a path of this site; the table refuses anything else.
- The academy's export counts them and copies none; erasing the account or the academy takes them away.

## Where it is

- `src/modules/user-notices/domain/user-notice.ts`: flag, words and limits.
- `src/modules/user-notices/application/user-notices.ts`: reading, marking and `announce`.
- `src/modules/user-notices/application/club-notices.ts`: the four events. A new one is a function here, called from
  the route that made the change.
- `GET /api/v1/notices` and `POST /api/v1/notices/read`. `src/components/club/ClubBell.tsx` in the header.
- Tests: `tests/club-bell.test.tsx` and `tests/user-notices-pg.test.ts` (disposable PostgreSQL).

## To switch it on, first in staging

1. Publish the code with the flag off.
2. Check the hash (`node scripts/candidates/verify-candidate-hashes.mjs`) and apply the candidate.
3. Set the flag and publish again. To go back, remove the flag: the table can stay.

Not done yet: the bell of the family portal and of the phone app, and telling coaches when the timetable of a whole
class changes.
