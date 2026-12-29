# The app for phones

One app for iPhone and Android (`mobile/`, Expo SDK 57), for the direction, coaches and families from the first version. It looks
like the redesigned web on a phone (`docs/design/club-ui.md`) and says the same with the same words.

## Status

- Walked through with the three profiles in the iPhone simulator (iPhone 18 Pro, iOS 27) and in the Android emulator (Pixel 8, Android 16), there
  also the release build (43 MB, opens in under a second).
  **Not in any store and not on a real phone.**
- It needs `ZALTYKO_BEARER_API_ENABLED` on the server. It is off in production: with it off, the app signs in and finds nothing.
- Nothing is sold in it: the plan of the club, creating a club and writing payments down open the web (rules of Apple and Google).

## What each one has

| Direction | Coach | Family |
|---|---|---|
| Hoy, Gimnastas, Horario, Cobros, Club | Hoy, Gimnastas, Horario | Hoy, Cuotas, Avisos |

- `GET /api/v1/app/session` says who somebody is, and the menu comes from there. It only hides: the server decides every read.
- Who works in a club and also has a daughter in one changes from one to the other in her account.
- **Only to look at:** Horario, Cobros, Club and the record of a gymnast. What changes something, apart from the list, is on the web.

## The sample club

«Probar con un club de ejemplo», at the door: the club of the public demo inside the app, for the direction and the family (Tu cuenta changes
from one to the other). With no account and no signal; nothing leaves the phone and nothing is kept. It is also what the reviewers of the stores can use.

- `lib/demo/sample-club.js` is made from `src/modules/demo/app-demo.ts` of the web: `node mobile/tools/sync-demo.mjs`. A test of the web fails when it is out of date.
- It is always twenty past five there (`appNow()`): a screen of the app never asks `new Date()` for the hour.

## Taking the list

The same rules as on the web (`hoy-y-pasar-lista.md`): everybody starts in, tap who is missing, save.

- The whole list is kept on the phone before it is sent (`lib/attendance`). With no signal it says so and leaves by itself: every half
  minute while the app is open, and when it comes back. The marks of another account on the same phone are never sent.
- With no signal the day is the last one that was read, up to a day and a half old (`lib/api/kept.ts`). With little signal it is shown
  after a second or so, and it changes when the answer comes. What waits leaves only with the app open: the words say so.
- **The reminder** ("Avisarme si falta una lista", off until somebody turns it on) is of the phone itself: ten minutes into a class whose
  list nobody took. No server, no push service. It is planned again each time the day is read, so it can be late to know that somebody
  else took the list. From Android 14 on, being on time is one more permission ("Alarmas y recordatorios"): without it Android can
  hold the reminder up to an hour, so the app explains it when somebody turns it on.

## Signing in, the lock and leaving

- The session lives in the Keychain / Keystore. With no signal an old one cannot be renewed: whoever used the phone last still gets in, with
  what the phone keeps, and takes her lists.
- **The lock** (face, finger or the code of the phone, on by default): after half a minute away, also if the app was closed in between. It covers
  every screen, also the account and the list of open apps, and only she can turn it off.
- Signing out, or a session that the server ends, takes away the session, what is kept and the reminders, also with no signal. Only the marks
  still to be sent stay, for seven days, and only that account sends them.
- **When she is no longer in a club**, what the phone keeps of it goes away: its day, its weeks, what was in memory and its reminders. Of her other clubs
  and of her family, nothing. The rule, and what happens to the marks still to be sent, are in `hoy-y-pasar-lista.md`. The app finds out in three ways:
  - Hoy or Horario get a 403 or 404 for that club (`lib/api/kept.ts`).
  - The marks that waited are refused because she is not in it (`lib/attendance/send.ts`).
  - `app/session` no longer names it (`lib/auth/seats.ts`). It is read when the app opens and after any 403 or 404, so the club also leaves the
    screen: she goes to her other club, to her family, or to "Todavía no estás en ningún club".
- What is kept of a gymnast of the family goes away when the server refuses it. If the family loses her and nobody opens her screen, it stays its day
  and a half: `app/session` says the same, no family, when it could not read it.

## The same words

`mobile/tools/sync-club.mjs` copies from the web what says a day, a week, a fee or a family, and the queue of the lists. **Never edit
the copies:** change the web and run `npm run sync:club` in `mobile/`. A test fails when they differ.
`src/app/api/v1/app/mobile-contract.ts` does not compile when the server stops sending something that the app uses.

## Building it

- `npm ci`, `.env` from `.env.example`, `npx expo prebuild -p ios`, `pod install` in `ios/`, and Xcode or `npm run ios`. The native folders are
  not in the repository.
- **iOS 27 closes an app that does not declare scenes.** SDK 57 does it with `enableSceneSupport` of `expo-build-properties` (`app.json`); SDK 58
  does it by itself.
- Dates in `YYYY-MM-DD` are written with `sv-SE`: `en-CA` stopped doing it in newer phones.
- Android: SDK 36, build tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1 and JDK 17. `npx expo prebuild -p android`, `ANDROID_HOME` set, and
  `./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a` in `android/`. With an emulator, `adb reverse` ports 8083, 3206 and the
  one of the sign-in; it is lost when `adb` starts again, and then the app says, rightly, that there is no signal.
- `plugins/hide-in-recents.js`: from Android 13 the list of recent apps has no picture of the app. Screenshots still work.
- Trying it by hand: `adb shell input text` shuffles letters in a password (`qpqp` arrived as `qqpp`) and fires the shortcuts of the
  development menu. Tap the keys of the phone's own keyboard instead.
- `@xmldom/xmldom` has one fixed version for each branch: with 0.9 for all, `expo prebuild` fails.
- Fonts: static files of Gabarito and Figtree (OFL), made from the ones of the web.

## Before the stores

- Elvis: the accounts of Apple and Google (paid), and his yes to each submission.
- `ZALTYKO_BEARER_API_ENABLED` in production, and one walk through with a real club.
- Privacy of minors: the labels of both stores, the privacy page, and erasing the account from the app (today it writes an e-mail to us, and the stores ask for more).
- Links of zaltyko.com do not open the app: they would catch the sign-in ones too. It needs a list of addresses and the files on the web.
- Real push notices for families need a register of phones on the server.
