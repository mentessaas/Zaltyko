# Taking back a payment written by mistake

Until 2026-12-29 a payment written by hand could not be corrected. Now, in Cobros, «Ver pagos» lists what a family has paid and somebody wrote down,
and «Me he equivocado» takes one back: what it paid is owed again, in every figure.

- `GET` and `DELETE /api/v1/owner/billing/written-payments`, `src/modules/billing/application/written-payments.ts`. Owner and admin, within their sites.
- The payment stays as `failed` without what it paid, and the audit (`payment.manual_undone`) keeps the amount, the way, the day, the fees and who did it.
  There is no SQL to apply.
- Only what was written by hand. What was charged by card or bank moved money: giving it back is a refund.
- To correct an amount, take it back and write it again. The family gets no notice of either.
- With automatic payments on, a fee that is owed again can be charged by itself. They are off today; look at it before turning them on.
