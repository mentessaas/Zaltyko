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
| 6 | A stolen token does great damage | It lasts as long as a session token. It does not work on Zaltyko's own admin, on creating an academy, on buying or changing the plan, on connecting Stripe or on the full academy export: those stay in the browser | yes |
| 7 | The list of excluded routes is avoided by writing the address differently | Only plain addresses count: with `%`, `//` or any unusual character the header is ignored | yes |
| 8 | Old routes outside `/api/v1` start accepting tokens without anyone reviewing them | Only `/api/v1` is covered. `withTenant` and the rest stay as they are | yes |
| 9 | Junk tokens exhaust the login provider | Malformed, too long and expired ones are refused without a network call. Well-formed fakes cost the same as fake cookies do today | yes |
| 10 | The token ends up in logs or in memory | Only the reason is logged. The cache is keyed by a hash of the token | yes |
| 11 | A coach gets more through the app than through the web | Same routes and same `resolveOwnerScope`: identity is the only thing that changes | existing role matrix |

## Switch

`ZALTYKO_BEARER_API_ENABLED`, off by default. Off, the header is ignored exactly as today. Turning it on in each
environment needs Elvis's yes; turning it off closes the door without a new deploy of the app.

## Accepted risks

- Up to 2 seconds of use after signing out.
- Well-formed fake tokens cause one call each to Supabase. Reads have a per-academy limit only after identity is known.
  Same as cookies today.
- The phone keeps the session in its secure storage. Losing an unlocked phone is losing the session until the person
  signs out everywhere. Face ID belongs to phase 4.
