# Groups and classes united

Joining a group also enrolls the gymnast in the group's classes, so she appears in the attendance list
without a second and third step. Decision base: `docs/architecture/adr/0002-inscripcion-y-pertenencia-a-grupos.md`.

## Status

- Flag `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`, off by default. Off: every join works exactly as before and the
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

`POST /memberships` and `POST /owner/athlete-intake/{athleteId}/assign` keep their contract and, with the flag on, add
`enrollments` and `fee` to the response. The proposal and its confirmation answer `fees`, one per gymnast, so the screen can
show the amount before saving. Importing a list gives the same fee and answers `fees` too (`importacion-excel.md`). A coach
reaches none of these routes.

The group's plan needs a column that is **not applied anywhere**
(`docs/deployment/candidates/20261223130000_group_monthly_fee_candidate.sql`). Until then `GET /fee` answers
`available: false`, choosing one answers 503 and joining works without it.

## Known limits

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
