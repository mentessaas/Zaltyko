# Mi gimnasta: her 3D gymnast in her profile

Each girl or boy makes their own 3D gymnast in the family's area, and changes it whenever she wants. Elvis decided on 2026-12-24 that it is kept **in the account of the family**; before that the plan was to keep it only on the phone. The public page with the same creator is [crea-tu-gimnasta.md](crea-tu-gimnasta.md).

- **Status:** off. It needs `ZALTYKO_GYMNAST_AVATAR_ENABLED=true` and `docs/deployment/candidates/20261224150000_athlete_avatars_candidate.sql`, applied only in staging (2026-12-24), where the switch is on too. Without either, every screen is as before.

## Who sees her and who changes her

| Who | Where | Can |
|---|---|---|
| Her family | At the top of her profile, instead of the leotard | Make, change and remove her at `/familia/gimnastas/[id]/su-gimnasta` |
| The coaches and the direction of her site | In her record | See her, only while a parent wants it |
| Another family, another club | Nowhere | Nothing: the same 404 as for a gymnast who does not exist |

Every adult of the family who may see the gymnast in the portal can change her: there is one for all of them.

## Rules

- **Five codes and nothing else:** hairstyle, hair colour, skin, glasses and bow. No picture and no free text. The body is the same for everybody.
- **The leotard is the one of her group.** It is not stored: if she changes group, it changes. In a men's group it is a singlet with shorts, the drawing begins with short hair and no lashes, and the screens say "El gimnasta". Every hairstyle and the bow are offered to everybody.
- **The club does not see her by default.** The table keeps who allowed it and when. The club stops seeing her at once when that is taken back, and also when that person may not see the gymnast any more: archived, out of the family, without access, or with the account erased. Then the other parent can allow it.
- A page left open never decides again what the club sees: it is only sent when somebody changes it.
- **She does not outlive the link that made her.** The daily job of the calendar (`/api/cron/session-horizon`) removes the ones whose saver may not see the gymnast any more. An academy that is only suspended keeps them, out of sight.
- Whoever saved her can always remove her, also without access and with the switch off (`DELETE /api/v1/family/gymnasts/[id]/avatar`). If one parent saves over the other, she goes with the account of the last one.
- To turn it off for good, the table is removed too: with only the switch off, nobody sees them but they are still there.
- The return of data of a club counts how many there are and never says what they look like.
- What she looks like is never written in a log.

On a profile she greets once and then stands still, so she spends no battery; a tap makes her do an element. While she comes, or if the browser cannot show her, the leotard stays.

## Before turning it on

1. A lawyer confirms the text the parents read, the line in the privacy policy and the skin tone as data of a minor; and who may agree, because the portal lets in any adult the club links to the family, not only parents.
2. The code is deployed before the SQL: the return of data of an academy stops at a table it does not know. Then Elvis authorizes the SQL in staging and then in production, one at a time.
3. Tried with a real family account in staging, on an iPhone and on a cheap Android.

## Not done

- The app for phones does not paint her, so `GET /api/v1/app/family` leaves her out: the app keeps on the phone what it is sent.
- Long trousers for the apparatus of men that need them: the singlet always goes with shorts.
- The diploma, the notices and the widget (steps 2 and 3 of the plan).
