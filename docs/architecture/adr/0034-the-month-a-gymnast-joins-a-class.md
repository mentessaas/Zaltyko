# ADR-0034 — The month a gymnast joins a class

- Status: accepted; built behind `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED`, off in every environment.
- Date: 2026-12-23.
- Amends: ADR-0026, decision 2 (which enrollments stop the invoice).
- Related: ADR-0002, ADR-0025, ADR-0033 (which fee she gets).

## Context

ADR-0026 invoices whole months only, and an active enrollment that starts inside the month stopped the invoice of the whole
family. With groups and classes united, joining a group on the 12th would stop that month's invoice, sisters included.

Elvis was shown one package on 2026-12-23 and answered **«Sí, la conserva»**. Its third rule: **the month she joins, the
family gets its usual invoice; the new class counts from the first full month.** His words name the first rule (she keeps
her fee); the third was in the same proposal and he did not object to it.

## Decision

1. An active enrollment that starts after day 1 does not stop that month's invoice. It has no line, and the quote lists it in
   `countingFromNextMonth` with the day it started and the month it counts from. No other reason of that enrollment stops the
   month either, such as a missing fee: it stops the next one.
2. That month is **not invoiced** for the new class, so the director must see it first: it is on the screen before issuing,
   it is part of the quote hash, and the issuance keeps it in its marker and its audit entry.
3. A family with only new classes gets **no invoice**, with the reason `COUNTING_FROM_NEXT_MONTH`. Never one of zero.
4. The next month must really be a full one for the enrollment, its class and her family. Otherwise the promise would be
   false, and the enrollment stops the invoice as before.
5. **A change of class is not a new start.** If she was in a class on day 1 and left it, paused it or was transferred during
   the month, and has no other class to invoice, the new one stops the invoice as before. Without this, a gymnast who has
   trained and paid all year would drop out of that month's invoice with only a line in a list to tell.
6. As before: pending enrollments, enrollments and classes that end inside the month, more than one family, an inactive
   family and a missing payer. One line per gymnast, no part months, and nothing charged until the director issues.

## Consequences

- With the flag off, quotes, hashes and invoices are the same as before. No SQL.
- A quote without new classes keeps its hash also with the flag on.
- An invoice issued with the flag on can be retried with it off: the list comes from its marker.
- A class that opens inside the month is treated as any new class: the enrollment starts with it.
- An academy that wants to charge the first days does it with a manual invoice, as today.
