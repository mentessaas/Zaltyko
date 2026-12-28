# ADR-0033 — The fee of a gymnast who joins a group

- Status: accepted; built behind `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`, on in production since 2026-12-23.
- Date: 2026-12-23.
- Amends: ADR-0026, decision 1 (which classes one fee covers).
- Related: ADR-0002, ADR-0025, ADR-0034 (the month she joins).

## Context

Joining a group enrolls the gymnast in the group's classes (`docs/producto/grupos-y-clases.md`). ADR-0026 asks every
active enrollment of a family for a plan that covers its class all month. So a gymnast who already pays and joins a second
group stopped the invoice of her whole family, sisters included.

Elvis was shown one package, against "the dearer fee" and "both fees", and answered **«Sí, la conserva»** (2026-12-23):

1. She already pays: she keeps her fee, even in two groups.
2. She pays nothing yet: she gets the fee of the group she joins.
3. The month she joins, the family gets its usual invoice (ADR-0034).

Copying her plan was not enough. The plan of group A does not cover the classes of group B, so the invoice would still stop
with `TARIFF_COVERAGE_INCOMPLETE`. And a normal assignment takes the plan's price of today: after a rise, her two classes
would carry different amounts and stop it with `ATHLETE_TARIFF_CONFLICT`.

## Decision

1. **Whose fee.** In the join transaction, through every way of joining:
   - her active classes at the site have one same plan, amount and currency: each new class gets that plan **and her own
     amount**, copied from what she pays;
   - no open class of hers has a fee, at any site: each new class gets the group's plan at today's price;
   - anything else is a doubt: no fee is given, she joins anyway, and the answer says why. A fee she has is never replaced.
     A fee at another site and one in a paused class share a reason, so who manages one site is not told about another.
2. **What the invoice accepts.** When every class she takes the whole month has the same plan, amount and currency, and the
   plan really covers at least one of them that month, the others count as covered. No coverage rows are written: that would
   change the plan for everyone.
3. **The group's plan** is one nullable column, `zaltyko.groups.monthly_price_plan_id`, that points to a plan of the same
   academy. It holds no amount: prices live only in `price_plans`. The plan must be active, monthly and cover the group's
   active classes when it is chosen, and it is checked again at each join. Only owner and administrator choose it.
4. **What does not change** from ADR-0026: one line per gymnast, amounts are never added up, no part months, one plan per
   gymnast and site, and nothing is charged until the director issues the invoice.

Added the same day. Asked whether a group's fee typed wrong can be corrected while no invoice has gone out with it, Elvis answered
**«Ok lo que recomiendas»**, which was yes:

- Typing another amount for the group replaces the fee of who has it and was never invoiced with it, from this month on or from the
  day it was going to start. Months before keep what they had.
- The same for who left the group or its classes this month and would be invoiced with it.
- Once an invoice of hers has used it, voided or not, the new amount counts from the month after the last one invoiced.
- It cannot be told a mistake from a rise. So a rise made before this month's invoice goes out counts this month.

## Consequences

- With the flag off, quotes, hashes and invoices are the same as before. No SQL is needed for decisions 1 and 2.
- An invoice issued with the flag on can be retried with the same key and the flag off: the retry reads the stored lines.
- The rule also reaches classes given by hand: with one same fee, a class the plan does not list no longer stops the invoice.
- If the only class her plan covers ends, nothing is covered and the invoice waits for the director. It is a real question:
  she left the group her fee belongs to.
- The order matters when she changes groups. Leave A and then join B: she has no fee and takes B's. Join B and then leave A:
  she keeps A's, and the invoice waits as above. Elvis was asked about being in two groups, not about this.
- The confirmation of the proposal gives the fee of that moment. If the group's plan changed after the director saw it, the
  answer carries the new one.
- Archiving a plan still stops the invoices of everyone who has it, as before. She keeps the plan in her new classes, so
  joining does not add a second reason. No screen archives or reprices plans today.
- Importing a list enrolls in bulk by its own path, with the same rule: who is imported pays nothing yet, so she takes her
  group's plan. The rows are the ones joining by hand leaves (compared in `tests/group-fee-pg.test.ts`).
