# Zaltyko on the phone

One app for iPhone and Android, with Expo SDK 57 and Expo Router. What it does and why: [`docs/producto/app-movil.md`](../docs/producto/app-movil.md).

## Running it

```bash
cd mobile
npm ci                          # npm here (package-lock.json); CI uses pnpm-lock.yaml: keep both up to date
cp .env.example .env            # the server and the sign-in it talks to
npx expo prebuild -p ios        # makes ios/ (not in the repository); -p android for the other
(cd ios && pod install)
npm run ios                     # or open ios/Zaltyko.xcworkspace with Xcode
npm run android                 # with an emulator open or a phone connected
npm start                       # the development server
```

The server needs `ZALTYKO_BEARER_API_ENABLED=true`.

## Checking it

```bash
npm run typecheck
npm run lint
npm test
npx expo-doctor                 # one known complaint: the two lock files
```

## Where things are

```
app/                 the screens: (club), (familia), entrar, cuenta, sin-club
components/club/     the pieces: leotards, cloth, buttons, the rack, the menu
components/auth/     the lock (face, finger or code)
lib/api/             talking to the server, and what is kept for when there is no signal
lib/attendance/      the lists and their queue
lib/auth/            who is in, and the session (Keychain / Keystore)
lib/club/            the words of the web: copies, see tools/sync-club.mjs
lib/reminders.ts     "you have not taken the list", said by the phone itself
plugins/             what Expo does not know how to set in the native projects
```

Everything is asked to `/api/v1` with the session of who is in. No server secrets here: `EXPO_PUBLIC_*` travels inside the app.
Do not run `build:prod`, `submit:*` or `update:publish` without Elvis's yes.
