# Tu avatar: whoever coaches or runs a club draws themself

The grown-up sibling of [mi-gimnasta.md](mi-gimnasta.md), asked for by Elvis on 2026-12-25. A coach or a director makes a 3D drawing of themself in a tracksuit, changes it whenever they want and removes it.

- **Status:** off. It needs `ZALTYKO_STAFF_AVATAR_ENABLED=true` and `docs/deployment/candidates/20261225100000_staff_avatars_candidate.sql`. Both are on only in staging (2026-12-25). Without either, every screen is as before.
- **Its own switch:** each one decides for themself, so it does not wait for what the girls' one waits for. Nobody here is a child, but an assistant coach may be 16: in Spain she can consent herself from 14.

## Where

| Place | What |
|---|---|
| `/tu-avatar` | Make, change and remove it. From the menu of the account, in a club or in the space of a coach |
| `/entrenadora/perfil` | At the top of their profile. It greets once; a tap makes it clap |
| Team list of the Club page | A small face beside each name; initials for who has not made theirs, or the figure of a person if there is no name either. Only who manages the team opens that page |

Families and other clubs do not see it. The app for phones is not sent it.

## Rules

- **A woman or a man, chosen first** (asked for by Elvis on 2026-12-25: with one body for everybody it looked like a woman). Each one has its body and begins with a hairstyle and a face that go with it; every option is open to both, and changing keeps what was chosen.
- **Eight codes and nothing else:** woman or man, hairstyle, hair colour, skin, glasses, face (lashes, plain or beard), and the colour and cut of the tracksuit. No picture and no free text.
- **One body for every woman and one for every man.** There is no other choice of body and no words about it.
- It belongs to the account: one row for each person, with no club in it. It goes with the account, and the return of data of a club does not name it.
- Only who works in an open club, or has a space as a coach, can save one. Whoever saved it can always see it and remove it, also after leaving, and remove it with the switch off (`DELETE /api/v1/staff/avatar`).
- The team list only shows the one of somebody who is in that team today.
- What somebody looks like is never written in a log.

## In the privacy policy

Section 2, "Avatar opcional": what is kept, who sees it, that it is voluntary and how it is removed. It has to be live before the switch is turned on in production. A test compares it with the columns of the table: a new one needs its word there. Written by an AI; no lawyer has reviewed it.

## Pieces

`src/modules/gymnast-avatar/{domain/staff-avatar,application/staff-avatar-service}.ts`, `src/app/api/v1/staff/avatar`, `src/app/tu-avatar`, `MyAvatar.tsx` and `TeamFace.tsx` in `src/components/club/gymnast/`. The bodies are `public/gimnasta/adulto.bin`, the woman, and `hombre.bin`, made by `scripts/gymnast-avatar/build-body.ts`. Tests: `tests/staff-avatar-*.test.ts(x)`; the `-pg` one with a disposable database.

## Not checked yet

A real phone and a real screen reader.
