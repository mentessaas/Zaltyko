# Tu avatar: whoever coaches or runs a club draws themself

The grown-up sibling of [mi-gimnasta.md](mi-gimnasta.md), asked for by Elvis on 2026-12-25. A coach or a director makes a 3D drawing of themself in a tracksuit, changes it whenever they want and removes it.

- **Status:** off. It needs `ZALTYKO_STAFF_AVATAR_ENABLED=true` and `docs/deployment/candidates/20261225100000_staff_avatars_candidate.sql`. Both are on only in staging (2026-12-25). Without either, every screen is as before.
- **Its own switch:** nobody here is a minor and each one decides for themself, so it does not wait for what the girls' one waits for.

## Where

| Place | What |
|---|---|
| `/tu-avatar` | Make, change and remove it. From the menu of the account, in a club or in the space of a coach |
| `/entrenadora/perfil` | At the top of their profile. It greets once; a tap makes it clap |
| Team list of the Club page | A small face beside each name; initials for who has not made theirs, or the figure of a person if there is no name either. Only who manages the team opens that page |

Families and other clubs do not see it. The app for phones is not sent it.

## Rules

- **Seven codes and nothing else:** hairstyle, hair colour, skin, glasses, face (lashes, plain or beard), and the colour and cut of the tracksuit. No picture and no free text.
- **One body for everybody.** There is no choice of body and no words about it.
- It belongs to the account: one row for each person, with no club in it. It goes with the account, and the return of data of a club does not name it.
- Only who works in an open club, or has a space as a coach, can save one. Whoever saved it can always see it and remove it, also after leaving, and remove it with the switch off (`DELETE /api/v1/staff/avatar`).
- The team list only shows the one of somebody who is in that team today.
- What somebody looks like is never written in a log.

## Pieces

`src/modules/gymnast-avatar/{domain/staff-avatar,application/staff-avatar-service}.ts`, `src/app/api/v1/staff/avatar`, `src/app/tu-avatar`, `MyAvatar.tsx` and `TeamFace.tsx` in `src/components/club/gymnast/`. The body is `public/gimnasta/adulto.bin`, made by `scripts/gymnast-avatar/build-body.ts`. Tests: `tests/staff-avatar-*.test.ts(x)`; the `-pg` one with a disposable database.

## Not checked yet

A real phone and a real screen reader. The line about it in the privacy policy is not written: it goes in before turning it on in production.
