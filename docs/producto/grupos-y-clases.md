# Groups and classes united

Joining a group also enrolls the gymnast in the group's classes, so she appears in the attendance list
without a second and third step. Decision base: `docs/architecture/adr/0002-inscripcion-y-pertenencia-a-grupos.md`.

## Status

- Flag `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`, off by default and on in production since 2026-12-23. Off: every join works exactly as before and the
  new routes answer 503.
- **No SQL.** `zaltyko.class_template_groups` was part of the canonical installation
  (`docs/deployment/candidates/20261025202902_canonical_domain_installation_candidate.sql`, applied in production on
  2026-10-25), with foreign keys that carry the academy and forced RLS. Until this feature nothing in the app wrote
  to it, only read it.

## Rules

| Case | What happens |
|---|---|
| Active member joins | Membership and enrollments in one transaction |
| One class is full | Nothing is written; the 409 names the class |
| Class starts later | Enrolled from its first day |
| Class ended or not active | Ignored |
| Already enrolled in the class | Left as it is |
| Pending member | Not enrolled; the proposal offers her once she is active |
| Same `Idempotency-Key` again | First result, even if the group has new classes since |
| Academy over its plan limit | Refused, as every other write |

### The fee of the new classes (ADR-0033)

| Case | Fee of her new classes | Answer |
|---|---|---|
| Her active classes at this site have one same fee | The same plan and **her** amount, also if the plan went up or was archived | `source: "hers"` |
| None of her classes has a fee | The group's plan, at today's price | `source: "group"` |
| Her classes have different fees | None | `different_fees` |
| Her fee ends, another is set for later, or a transferred class has a plan without an amount | None | `fee_unclear` |
| Her only fee is in a pending, trial or paused class, or at another site | None | `fee_not_active_here` |
| The group has no fee | None | `group_without_fee` |
| The group's plan is archived, or no longer monthly | None | `group_fee_unavailable` |
| The group's plan does not cover one of its classes | None | `group_fee_incomplete` |

She joins in every case. "None" means the director is asked: until she sets a fee, the family's invoice waits as before. A
class that already had no fee stays without one and still holds back the invoice: `classesWithoutFee` says how many. A fee
that starts later than the class is copied from its own first day.

On the invoice, a class her plan does not list counts as covered when all her classes of that month have the same plan and
amount and the plan covers at least one. One gymnast, one line, one amount.

Linking a class to a group enrolls nobody. For gymnasts who were already in the group, the director reads a proposal
and confirms the pairs she wants. They are enrolled from today, so past attendance lists do not change.

## API

All under `/api/v1/owner/groups/{groupId}`, for owner, admin and manager with access to the group's site. Writes need
the same origin and an `Idempotency-Key`.

| Route | Use |
|---|---|
| `GET /classes?organizationId=` | Active classes of the site, with `linked`, places and timetable |
| `PUT /classes` `{organizationId, classTemplateIds}` | Replaces the group's classes |
| `GET /class-enrollments?organizationId=` | Proposal: who is missing from which class, whether they fit, and `needsFee` |
| `POST /class-enrollments` `{organizationId, enrollments}` | Enrolls the confirmed pairs, all or none, up to 100 |
| `GET /fee?organizationId=` | The group's plan, and whether it can be used today (`ready`, `uncoveredClassTemplateIds`) |
| `PUT /fee` `{organizationId, pricePlanId}` | Chooses the plan, or none with `null`. Owner and administrator only |
| `GET /monthly-fee?organizationId=&amountCents=`, `PUT /monthly-fee` `{organizationId, amountCents}` | The group's fee as an amount, for everybody in it. Owner and administrator only |
| `GET /moves?organizationId=&athleteId=&fromGroupId=`, `POST /moves` `{organizationId, athleteId, fromGroupId}` | Moves her to this group |
| `GET /api/v1/owner/classes/{id}/close?organizationId=&lastDay=`, `POST .../close` `{organizationId, lastDay}` | Closes a class |

`POST /memberships` and `POST /owner/athlete-intake/{athleteId}/assign` keep their contract and, with the flag on, add
`enrollments` and `fee` to the response. The proposal and its confirmation answer `fees`, one per gymnast, so the screen can
show the amount before saving. Importing a list gives the same fee and answers `fees` too (`importacion-excel.md`). A coach
reaches none of these routes.

The group's plan needs a column that is **not applied in production**, only in staging
(`docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql`). Without it `GET /fee` answers
`available: false`, choosing one answers 503 and joining works all the same.

## Three things in one step

What the director could already do by hand in several steps, in one and in one transaction. Request and response types:
`group-monthly-fee.ts` and `group-move.ts` in `src/modules/groups/domain`, `class-closing.ts` in `src/modules/scheduling/domain`.

**The preview.** Each has a `GET` that leaves nothing written. It makes the change, asks the application for the invoices of this
month and the next, and undoes it (`monthly-invoice/foresee.ts`), so it cannot say something else than what then happens. For each
gymnast, `invoices` says before and after:

| `state` | Her family's invoice of that month at the site |
|---|---|
| `goes_out` | It can be issued, with her on it for `amountCents` |
| `waits` | It cannot be issued until somebody looks at it, for her or for a sister |
| `not_on_it` | Nothing is charged for her, also when it went out without her |
| `issued` | Already out with her on it, for `amountCents`: nothing changes it |

Ask for it when the director is about to confirm, not on every key: while it tries the change nobody else can write in the academy.

Money is for owner and administrator. A manager can move a gymnast and close a class, and her answers come without `fee`, `feeFrom`,
`currentAmountCents` or `invoices`.

**The fee of a group, by amount.** Owner and administrator. Makes a plan with the group's name over its classes, chooses it for the
group and gives it to who is active in it today:

| She pays | Her fee |
|---|---|
| Nothing | The amount, from day 1 of this month or from her first day in the class, whichever is later |
| The group's fee, and no invoice has gone out with it | It was typed wrong: the new amount takes its place at once, from this month (`corrected`). Months before do not change |
| The group's fee, already invoiced | The new amount from day 1 of the first month not invoiced yet, next month at the earliest, in every class where she has it. If an earlier change starts next month (`alreadySet`), from the month after |
| Another fee | Hers stays (`other_fee`). If it is one clear fee, her classes of this group take it too, as if she joined now (ADR-0033) |
| Whatever, and she is in none of the classes | Nothing changes (`not_in_classes`) |

A paused class with the fee typed wrong is corrected with the others. Once invoiced, who has one of her classes paused keeps hers (`other_fee`).
Who left the group or its classes this month, and would be invoiced with a fee typed wrong, is corrected and listed too.

A group without classes answers 422, `group_without_classes`. The same amount again makes no new plan, unless the group has a class
the plan does not cover: then the new one covers them all, and who paid goes on paying the same. `classesWithoutFee` are her other
classes with no fee, which hold back the invoice. The plan the group had stays active: archiving it stops the invoices of whoever
still has it.

**Move to another group.** She leaves the old group and its classes today and joins the new one, so she takes its fee (ADR-0033) and
this month goes out with her usual one (ADR-0034). If a class or the group is full nobody moves. She stays in a class of the old
group that the new one, or another group of hers, has too. Only who is active and has started moves, between groups of one site
(`not_started`, `different_site`).

**Close a class.** It ends on `lastDay`, its enrollments end that day and its later sessions disappear from the timetable, with the
mark of a change of hour and not as cancelled classes. Who had not started, or had only asked for a place, is cancelled. Groups do
not change, and nobody can join the class any more, not even that day. A gymnast who joins another class within a week goes out this
month with her usual fee (ADR-0034).

Refused with a day to come (`last_day_in_future`), before the class started, if it already ended, or if attendance was taken after
that day (`lists_taken_after`). `listsNotTaken` are the lists of its last week that nobody took: once closed they cannot be.

## Known limits

- **A fee typed wrong and already invoiced.** The right amount counts from the month after, also if that invoice was voided.
- **Groups that share a class.** Who moves between them stays in it with the fee it has, so she keeps the old group's.
- **Closing ahead of time.** Not possible: by hand nobody can be taken out of a class on a day to come either.
- **Waiting list of a closed class.** Its requests stay as they were.
- **Fees.** An enrollment may be left without a price, and monthly invoicing asks every active enrollment of a family for one that
  covers the whole month. So, when a family already pays:
  - its next invoices wait, sisters included, until the new enrollment has a fee (`PRICE_ASSIGNMENT_REQUIRED`);
  - the month she joins goes out as usual, without the new class, which the quote lists as counting from the next month
    (ADR-0034). If she already paid and changed class, it goes out with her usual fee; in doubt it waits and says why;
  - a fee different from the one she has stops it too (`ATHLETE_TARIFF_CONFLICT`): one gymnast pays one plan.

  It is the same as enrolling her by hand, and it never charges a wrong amount. The proposal marks her with `needsFee` only
  when joining would leave her without a fee and somebody in the family already pays.
- **The class her fee belongs to.** If the only class her plan covers ends, the invoice waits (`TARIFF_COVERAGE_INCOMPLETE`)
  until the director gives her another plan.
- **Leaving.** Pausing or ending the membership, or unlinking a class, does not end enrollments. That is still done
  in Enrollments.
- **Other screens that read the link.** Once classes are linked, the calendar shows the group on each session and its
  group filter works; observations, session plans and skill evaluations also list the group's members for that
  session, enrolled or not. That was already their rule.
