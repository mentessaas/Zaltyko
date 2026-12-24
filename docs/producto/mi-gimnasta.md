# Mi gimnasta: her 3D gymnast in her profile

Each girl makes her own 3D gymnast in the family's area, and changes it whenever she wants. Elvis decided on 2026-12-24 that it is kept **in the account of the family**; before that the plan was to keep it only on the phone. The public page with the same creator is [crea-tu-gimnasta.md](crea-tu-gimnasta.md).

- **Status:** off. It needs `ZALTYKO_GYMNAST_AVATAR_ENABLED=true` and `docs/deployment/candidates/20261224120000_athlete_avatars_candidate.sql`, not applied anywhere. Without either, every screen is as before.

## Who sees her and who changes her

| Who | Where | Can |
|---|---|---|
| Her family | At the top of her profile, instead of the leotard | Make, change and remove her at `/familia/gimnastas/[id]/su-gimnasta` |
| Her coach and the direction | In her record | See her, only while a parent wants it |
| Another family, another club | Nowhere | Nothing: the same 404 as for a gymnast who does not exist |

Every adult of the family who may see the gymnast in the portal can change her: there is one for all of them.

## Rules

- **Five codes and nothing else:** hairstyle, hair colour, skin, glasses and bow. No picture and no free text. The body is the same for everybody.
- **The leotard is the one of her group.** It is not stored: if she changes group, it changes.
- **The club does not see her by default.** `shown_to_club_at` keeps since when a parent allows it; taking it back empties it at once.
- She goes with the gymnast, the club and the account that saved her. A family can always remove her, also with the switch off.
- The return of data of a club counts how many there are and never says what they look like.
- What she looks like is never written in a log.

On a profile she greets once and then stands still, so she spends no battery; a tap makes her do an element. While she comes, or if the browser cannot show her, the leotard stays.

## Before turning it on

1. A lawyer confirms the text the parents read, the line in the privacy policy and the skin tone as data of a minor.
2. Elvis authorizes the SQL in staging and then in production, one at a time.
3. Tried with a real family account in staging, on an iPhone and on a cheap Android.

## Not done

- **Boys:** there is no gymnast in a singlet, so groups that wear one are not offered it.
- The app for phones: the server already sends her in `GET /api/v1/app/family` and in the record; the app does not paint her yet.
- Coaches and directors with their own: they need an adult body.
- The diploma, the notices and the widget (steps 2 and 3 of the plan).
