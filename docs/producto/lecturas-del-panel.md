# Owner reads: gymnasts, record, pending fees and search

Four reads for the redesign, web and mobile. They only read, need no SQL and have no flag. The new Gimnastas screen and
the general search use them (`docs/producto/gimnastas.md`).
Code: `src/modules/owner-directory/`, routes under `/api/v1/owner`.

| Route | Returns | Who |
|---|---|---|
| `GET /athletes` | Gymnasts by the name shown, with their groups, how many attendance lists they are in, their last eight marks, who answers for them and what is overdue, plus the groups for the filter. `q`, `groupId` (an id or `none`), `status=active\|archived`, `page`, `pageSize` (up to 100) | Team |
| `GET /athletes/{id}/record` | Groups, classes, attendance of the last 90 days, family, fees and levels of one gymnast | Team |
| `GET /billing/pending-fees` | What is owed, one entry per family and currency, overdue first, with each charge and the totals. `page`, `pageSize` | Owner, admin |
| `GET /search?q=` | Up to six gymnasts, tutors, groups, classes and invoice numbers, first those that begin with `q`. `athleteId` in a tutor with one gymnast | Team |

All take `organizationId` and an optional `locationId`, and go through `resolveOwnerScope`.

## What each role sees

| | Owner, admin | Manager | Coach |
|---|---|---|---|
| Gymnasts | Whole academy, or their sites | Whole academy, or their sites | Active, with an open group or class at one of their sites |
| Birth date | Yes | Yes | No |
| `adults` (who answers for her) in the list | With every site | With every site | No |
| `overdue` in the list | Yes, of their sites | No | No |
| Family and contacts | With every site | With every site | No |
| Fees, class price, invoices | Yes, of their sites | No | No |

- Without every site, a member works on one site at a time, as in the rest of the panel.
- The list shows who trains at a site now. The record and the search also reach who trained there before (not for a
  coach), showing only what happened at that site.
- A gymnast of another academy or site answers 404, the same as one that does not exist.
- A coach sees every gymnast of the site, not only those of her own classes. It is the rule attendance already uses
  (decision of 2026-11-09), because a substitute must be able to work.

## Details

- Search ignores accents and capitals and needs every word. Tutors are also found by email or by four or more digits of
  the phone.
- Pending means issued invoices with charges due or partly paid, minus what is already allocated: the rule used when
  registering a payment. Different currencies are never added together. A fee waiting for automatic collection is
  listed too; that collection is off in production.
- `classCount: 0` marks a gymnast nobody can take attendance of.
- `recentAttendance` is newest first and empty when nobody has taken her attendance. It is never filled in.
- The list also finds a gymnast by the name of an adult of her family, for members who may see families.
- Each family's fees carry `paidCents` (already paid of what is still open) and `oldestDueAt` (since when).
- Each group carries its `leotard` (`color`, `cut`). Both are `null` until the columns exist and the director chooses.
  `look` is what to paint: the stored one or the proposed one, the same for everybody in the academy.
- `withoutGroup` counts active gymnasts with no open group. It is 0 for who works at one site: she could not open them.
- Each class of the record carries its `schedule`: weekday (1 is Monday) and hours at the site.
- What a member may not see is left out of the answer: a coach's record has no `family` and no `fees`. `levels` is `null`
  while levels are off.
