# Threat model: session token for the mobile app on `/api/v1`

2026-12-23. Written before the code. Scope: `src/lib/authz/user-resolver.ts`, the one place where every `/api/v1` route
learns who is calling, and `hasSameOrigin`, the check that stops other websites from sending writes.

## What changes

Today the API knows the caller only by the browser's session cookie. The mobile app has no cookies: it holds the same
Supabase session and sends its access token in `Authorization: Bearer`. The change is to accept that header as identity.
Role, academy and site are still decided by each route from the database; the token grants none of them.

**Protected:** data of minors and their families, attendance, fees. **Who might attack:** another website open in a
director's browser, someone with a stolen or old token, a signed-in member trying to reach more than their role allows,
someone sending junk to exhaust the login provider.

## Threats and controls

| # | Threat | Control | Test |
|---|---|---|---|
| 1 | A forged, altered or expired token is accepted | The token is always verified by Supabase (`auth.getUser`), never by reading its content. The user it returns must be the token's own subject | yes |
| 2 | A token works after signing out | Supabase checks that the session still exists. A verified answer is reused for 2 seconds, as with cookies today | cache only |
| 3 | A request mixes a bad token with somebody's cookie, and runs as the cookie's owner | If the header is there, it alone decides. A bad token is 401, never "try the cookie" | yes |
| 4 | Another website skips the same-origin check by adding the header | The check is skipped only when identity comes from the token, which a browser never adds by itself. A request that carries an `Origin` from elsewhere is still refused, and the API sends no CORS headers | yes |
| 5 | A token issued for something else is used here: an OAuth client, an anonymous user, the public or service key | Refused before calling Supabase: the role must be `authenticated`, with a user, no `client_id` and not anonymous | yes |
| 6 | The app opens more than it needs, and a route added later is open without anyone deciding it | The header counts only on a list of routes the app uses: attendance, calendar, gymnasts, groups, levels, reading pending fees and family notices, and the reads under `app/` (below). Invitations, tutor contacts, payments, plan, export, import and erasure are not on it | yes |
| 7 | The list is avoided by writing the address differently | The whole address must match. With `%`, `//` or a trailing slash the header is ignored | yes |
| 8 | Routes outside `/api/v1` start accepting this token without review | They stay as they are: `withTenant` and the rest still ignore the header. `/api/me/*`, `/api/push-tokens` and `/api/mcp` already accepted tokens before, without a flag and without control 5 | yes |
| 9 | Junk tokens exhaust the login provider or the server | Malformed, too long and expired ones are refused without a network call. Each check uses a client with no background timer. Well-formed fakes cost one call each, as fake cookies do today | yes |
| 10 | The token ends up in logs or in memory | Only the reason is logged. The cache is keyed by a hash of the token | yes |
| 11 | A coach gets more through the app than through the web | Same routes and same `resolveOwnerScope`: identity is the only thing that changes | existing role matrix |

## The reads of the app (2026-12-24)

The pages of the web read on the server; the app has no pages, so `/api/v1/app/*` gives it the same: who somebody is
(`session`), the day (`today`), the week (`week`), the club (`club`) and, for a family, its gymnast, its fees and its notices
(`family`, `family/fees`, `family/notices`).

- Only reads. They call the same functions as the pages, with the same scope: the app never sees more than the web.
- The person comes from the session, never from the request. A club where she has no seat answers 404, like one that does not
  exist. `club` asks for a seat of the direction: a coach gets 404.
- No contacts, invitations or data of the academy in `club`: names and roles.
- They also answer to the browser's cookie, as any route of `/api/v1`. That opens nothing: it is what her pages already show.
- The app keeps the last answer of each screen on the phone for a day and a half, for the gyms with no signal, with names of
  minors. It is erased when she signs out, and what is of one club, as soon as the server says that she is not in it (`docs/producto/hoy-y-pasar-lista.md`).
  A phone that stays with no signal cannot be told. The app asks for her face, her finger or the code of the phone after half a minute away.

## Switch

`ZALTYKO_BEARER_API_ENABLED`, off by default. Off, the header is ignored exactly as today. Turning it on in each
environment needs Elvis's yes; turning it off closes the door without a new deploy of the app.

## Accepted risks

- **A stolen token is a stolen session.** The list limits what the app opens, not what a thief can do: the same token
  can be wrapped in a hand-made session cookie and used on every web route its owner can reach. That is already true
  today, with the flag off. Stopping it needs asking for the password again before export, plan, payments and
  invitations, which is separate work.
- Up to 2 seconds of use after signing out.
- Well-formed fake tokens cause one call each to Supabase. Reads have a per-academy limit only after identity is known.
  Same as cookies today.
- The phone keeps the session in its secure storage. Losing an unlocked phone is losing the session until the person
  signs out everywhere. The app locks itself (Face ID, finger or code) after half a minute away, and it can be turned off.

## Review

An independent security review of the code found no way to mix identities, to skip the same-origin check or to dodge the
paths. It found three faults, all corrected here: a timer left behind by every token check, a claim in row 6 that was
not true, and a list of exclusions that forgot the invitations, now turned into a list of what is allowed.
