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

A gymnast who already pays and changes class inside the month is another case: with the rule alone she would drop out of that
month's invoice. Asked apart the same day, against "it waits, and the director does it by hand", Elvis answered **«Sale con su
cuota de siempre»**.

## Decision

1. An active enrollment that starts after day 1 does not stop that month's invoice. It has no line, and the quote lists it in
   `countingFromNextMonth` with the day it started and the month it counts from. No other reason of that enrollment stops the
   month either, such as a missing fee: it stops the next one.
2. That month is **not invoiced** for the new class, so the director must see it first: it is on the screen before issuing,
   it is part of the quote hash, and the issuance keeps it in its marker and its audit entry.
3. A family with only new classes gets **no invoice**, with the reason `COUNTING_FROM_NEXT_MONTH`. Never one of zero.
4. The next month must really be a full one for the enrollment, its class and her family. Otherwise the promise would be
   false, and the enrollment stops the invoice as before.
5. **A gymnast who was already paying and changes class is invoiced her usual fee.** One line for the whole month, with the
   plan and the amount of the class she left: never today's price, never the new class's fee, never two lines. The class she
   left is quoted as if she had stayed, so it passes every check of any other class, and its enrollment and price assignment
   back the line. The new class counts from the next month.
   - **Who:** she had a class with a fee and left it, paused it or was moved from it; she has no other class that counts; and that
     site has not invoiced her this month. If she left several, the ones she was in this month or, if none, the last one.
   - **It is one change** when she was never more than 7 days without a class, also across the month edge (left on Friday 30, starts
     on Monday 2): classes are weekly, so she missed none. The 7 days are not Elvis's words. He was asked about changing class,
     not about a long gap, so a longer one waits.
   - **It is her usual fee** when she had it all last month, in that class or in the one before with the same plan and amount. A day
     in the wrong class says nothing about what she pays.
   - **In doubt the family waits as before, with a reason:** a longer gap (`CLASS_CHANGE_AFTER_GAP`), a pause from before the month
     (`CLASS_CHANGE_AFTER_PAUSE`), a fee she hardly had or one from another site (`CLASS_CHANGE_FEE_UNCLEAR`, one reason for both, so
     who manages one site is not told about another), two different fees (`ATHLETE_TARIFF_CONFLICT`), a fee that ends or changes
     inside the month, or anything that would have stopped her usual invoice, such as an archived plan or a class that itself
     closes inside the month.
   - **It is said before issuing:** the quote lists her in `changedClass`, with what she left, when, where she is now and the
     amount. It is part of the hash, the marker and the audit entry, as in decision 2.
   - A place that was only requested or on trial, or a class with no fee, is not paying: she counts as new.
6. As before: pending enrollments, enrollments and classes that end inside the month, more than one family, an inactive
   family and a missing payer. One line per gymnast, no part months, and nothing charged until the director issues.

## Consequences

- With the flag off, quotes, hashes and invoices are the same as before. No SQL.
- A quote without new classes keeps its hash also with the flag on.
- An invoice issued with the flag on can be retried with the same key and the flag off: the list comes from its marker.
- A class that opens inside the month is treated as any new class: the enrollment starts with it.
- The history says what she paid for: the line's covered enrollment is the class she left.
- Who leaves and starts nothing else has no line, as before. Only a new class makes the month hers.
- A new gymnast who changes class in her first weeks waits: she has no usual fee yet.
- If the family's invoice went out between leaving and joining, she is not in it and the month stays closed, as before.
- An academy that wants to charge the first days does it with a manual invoice, as today.
