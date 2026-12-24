# Taking somebody's access away, and giving it back

In Club, next to each person of the team: **Quitar acceso**. Until now no screen and no API could do it, so a coach who left could still sign in.
It needs `ZALTYKO_TEAM_ACCESS_ENABLED` and, for the screen, `ZALTYKO_NEW_UI_ENABLED`; both are on in production since before this change. **No SQL.**

## What happens

1. The direction taps "Quitar acceso". Before confirming it reads what changes: in which classes she stops being named, how many days to come that is,
   how many are left with nobody, and how many invitation links she sent stop working.
2. She confirms. The next request that person makes is refused, on the web and on the phone. What she wrote stays, with her name.
3. She appears below the team, as "Ya no puede entrar", with **Devolver acceso**. She comes back with the same account, role and sites.

## Rules

- **It is the state of her membership** (`zaltyko.organization_members.status`): `suspended` is what the club takes away and can give back. `revoked` stays
  for an account that was erased (`docs/privacy/borrado-de-cuentas-y-fichas.md`) and never comes back. Her account, her record and what she did in
  another club, or as the mother of a gymnast, are not touched.
- **Nothing keeps her in.** No session or token carries the membership: every request reads it again. `tests/team-member-access.test.ts` counts the
  reads of that table that do not ask for `active`, each with why it lets nobody in, and fails when somebody adds another.
- **Same rules as inviting**, repeated inside the transaction:

| Who | Whose access |
|---|---|
| Owner with every site | Administration, coordination and coaches |
| Administration with every site | Coordination and coaches |
| Coordination | Coaches whose every site is hers, closed ones included. Anybody else answers 404 |
| Owner or administration of some sites, and coaches | Nobody's |

- **Nobody takes away her own, nor an owner's.** So the club never runs out of owners. A club with two owners that wants to part with one has to ask for it.
- **In a read-only club** it can be taken away, like an invitation can be cancelled. Giving it back adds somebody to the team, so it asks what an
  invitation asks: a club that is not read-only and, in the free plan, a free place. The dialog says so before.
- **An invitation brings nobody back.** Who was in the team and opens a new link is told to ask for her access.
- **The invitation links she sent expire**, and do not work again if she comes back: they show "Su enlace ya no vale", with "Enlace nuevo".

- **Her devices forget the lists of that club** the next time Zaltyko opens there with signal. Until then they can keep the last one, with names, for up
  to 36 hours: a phone or a browser that stays with no signal cannot be told. Rule and her marks still to be sent: `hoy-y-pasar-lista.md`.

## Her classes to come (proposed, for Elvis to confirm)

**She stops being named in them**: as the coach of a class and in every scheduled day to come, also where she stands in for somebody. Classes already
given, and cancelled ones, keep her name.

Why not leave it to the direction: with her name still there the class looks covered, but nobody gets its reminder and neither the week ("Sin nadie") nor
the `session_without_coach` warning says anything. Nobody is chosen in her place: the notice says how many are left with nobody and where to choose.

**Giving the access back does not give her classes back**, because meanwhile somebody else may have them. The dialog says it before.

## API

`/api/v1/owner/staff/members/{memberId}/access`, closed to the phone app. Private, never stored, limited per person and route, and writes only from the same site.

- `GET ?organizationId=`: name, role, state, `version`, `classes`, `sessions`, `uncovered` and `invitations`.
- `DELETE ?organizationId=` takes it away and `POST {organizationId}` gives it back, with `idempotency-key` and `if-match: <version>`. They answer
  `status`, `sessions`, `uncovered` and `replayed`.
- The version changes with her role, sites or state: 409 `VERSION_CONFLICT`. The same key gives the first answer again and does nothing twice.

The audit keeps who did it, to whom, and the classes and days she was taken off, only as identifiers: `team.member_suspend`, `team.member_restore`.

## Where it is

- `src/modules/staff/application/member-access.ts`; who may, `canChangeMemberAccess` in `team-access-contract.ts`.
- `src/modules/coach-assignment/application/coach-assignment/leaving.ts`: her classes to come. It takes its locks in the order of `transactions.ts`.
- `src/components/club/home/MemberAccess.tsx`, opened from `Team.tsx`.
- Tests: `tests/team-member-access-pg.test.ts` (disposable PostgreSQL: two academies, a manager of one site, the phone's token), `tests/team-member-access.test.ts`,
  `tests/team-access-security-contract.test.ts` and `tests/club-home.test.tsx`.

Not done: telling her that her access was taken away, the action in the phone app and in the older `/owner/staff`, and changing somebody's role or sites.
