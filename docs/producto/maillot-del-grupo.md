# The leotard of each group

Each group is recognised by its leotard, a colour and a cut, in the timetable, attendance, fees and the family view
(design approved on 2026-12-23). The director chooses both; two groups may look the same.

- **Status:** on in production since 2026-12-23. Without `docs/deployment/candidates/20261223120000_group_leotard_candidate.sql`
  every group reads as `leotard: {color: null, cut: null}` and choosing one answers 503. No flag: without the columns there is
  nothing to switch off.
- **Values:** `color` is a hex such as `#d11a57`; `cut` is one of `v`, `diag`, `wave`, `sun`, `gems`, `band`, `side`, `half`.
  Null means not chosen. The screen decides what to paint then, and always shows the group's name with it.

| Route | Use |
|---|---|
| `GET /api/v1/owner/groups` | Each group carries its `leotard` |
| `POST /api/v1/owner/groups` | Optional `leotard` |
| `PATCH /api/v1/owner/groups/{groupId}` `{organizationId, leotard}` | Changes it. Owner, admin and manager with access to the site; same origin and `Idempotency-Key` |

`public.groups.color`, of the legacy model, is a different column: the panel neither reads nor writes it.
