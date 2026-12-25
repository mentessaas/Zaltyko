# Crea tu gimnasta

A public page (`/crea-tu-gimnasta`) where a girl makes her own 3D gymnast and shares a picture of her. First step of "Mi gimnasta", approved on 2026-12-24. Since 2026-12-25 it also makes boys, in a singlet and shorts, and coaches, with a grown-up body and a tracksuit. Behind `ZALTYKO_NEW_UI_ENABLED`, as the rest of the redesigned pages.

## Rules

- **Nothing about her leaves the phone.** The choices live in `localStorage` (`zaltyko:mi-gimnasta`) and "Borrarla" removes them. The picture is drawn in the browser and carries no name. The body of a coach is another file, asked for without cookies when a coach is chosen: a request log can tell that somebody drew a woman or a man, and nothing else. There is no gallery.
- **First, who it is:** a girl in a leotard, a boy in a singlet and shorts, or a woman or a man in a tracksuit who trains them. Every hairstyle goes with all of them.
- **One body for every gymnast,** soft and childlike, one for every woman who trains them and one for every man. There is no choice of body and no words about it. Skin tones are numbered, never named after a people.
- **Everything is free and open from the start.** Nothing is unlocked, bought, counted or compared, and she is never sad.
- Sharing is somebody's tap, with the picture in sight. Under 14, with their parents: the page says so.

## What is counted

`POST /api/public/gimnasta` takes one of three words (`empezada`, `terminada`, `guardada`) and adds one to the total of that day in Redis, for 400 days. No cookies, no identifiers. The IP is only used by the rate limiter, as in every public form. The totals of the last 30 days are in `/super-admin/uso`.

They are told once each time the page is opened, so a girl who comes back counts again. Remembering her would mean keeping something on the phone only to count. The limit is 90 an hour for each address, for a whole group on the wifi of their club: somebody could inflate the totals, so read them as a hint and not as an audience figure.

The error log (Sentry) does not learn it either: the browser SDK could send the label of the slowest button pressed, such as a skin tone. That timing is off, and `beforeSendSpan` in `src/lib/monitoring/sentry-privacy.ts` empties any loose span.

**Gate for the next step** (the family's screen): of 100 started, 50 finished and 15 saved or shared.

## Pieces

| Where | What |
|---|---|
| `src/lib/gymnast-avatar/look.ts` | What can be chosen, only ids. Reads what was kept and drops what it does not know |
| `src/lib/gymnast-avatar/{head,hair,gymnast}.ts` | Her face and glasses, twelve hairstyles, the scene, the poses and the still pictures. three.js, loaded only on this page |
| `src/lib/gymnast-avatar/card.ts` | The picture to share, 1080 x 1350 |
| `src/lib/gymnast-avatar/clothes.ts` | What is worn, painted on the body: the eight cuts of the club, the shorts and the tracksuit |
| `public/gimnasta/{cuerpo,adulto,hombre}.bin` | The three bodies and their skeleton, made by `scripts/gymnast-avatar/build-body.ts`. Run it again after changing the script |
| `src/components/club/gymnast/` | `MakeGymnast` is this page. `useGymnast`, `GymnastStage`, `LookOptions` and `ShareCard` are shared with the profile of each girl ([mi-gimnasta.md](mi-gimnasta.md)) and with the one of whoever trains them ([tu-avatar.md](tu-avatar.md)) |

The movements are the ones of the home (`public/gimnasta/movimientos.json`). With less movement asked for, she stands still and only moves when an element is pressed. Without WebGL the page says so.

## Without a mouse or a finger

She can be turned, stopped and seen from near with buttons, and an element keeps the focus while she does it. On a phone she stays on top while the choices scroll, and makes room for the menu of the site when it comes back.

## Not checked yet

A real phone with little memory, Safari, a real screen reader and the share sheet of a phone. On a Mac with the processor slowed down six times she keeps 60 frames a second.
