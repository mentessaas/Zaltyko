# Who owes, how much and since when

Fourth delivery of the redesign's phase 3, behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23). Visual rules: `docs/design/club-ui.md`. No SQL and no new route.
Code: `src/components/club/fees/`, `src/modules/owner-directory/application/{club-fees,pending-fees}.ts`. Only owner and admin, within their sites.

## The screen (`/owner/payments`)

- The title is the answer: "Faltan 376 € por cobrar". Below, how much of this month's fees is paid.
- Each group with what its gymnasts owe and how many fees of the month are paid. One tap filters. A gymnast in two groups counts in both, so the
  groups do not add up to the total.
- **Deben**: one line per family, what is late first, then the oldest due day, then by surname. **Pagadas**: every fee paid, of this month or prepared ahead, and nothing else owed. A club that starts at the end of a month begins by the next one: then Cobros says so and does not ask for a month nobody pays.
- Two currencies are never added.
- `?vista=detalle` keeps the previous screen: reminder settings, automatic collection and payments by receipt number.

## "Ya ha pagado"

- Comes filled in with what is late. A payment covers the oldest fee first, and the form says which ones before saving.
- The server records one payment for each fee (`POST /billing/manual-payments`), so they are sent one by one with a key each. If one fails, the form
  keeps what is left and "Volver a intentarlo" sends the same requests: nothing is recorded twice. After a lost answer nothing else can be written.
- Each one carries what the person saw owed (`expectedOutstandingCents`). If somebody else recorded a payment meanwhile, it is refused.
- A payment cannot be undone from any screen. That is why nothing says how it was paid until she does, and the button says the amount and how.

- With euros, "Otro" is called "Bizum u otro": the ledger keeps it as `other`. A comma with three figures ("55,555") is refused, not read as thousands.

## "Recordar"

Only when `ZALTYKO_PAYMENT_REMINDERS_ENABLED` is on and the family has something late that can be reminded. It shows the exact email first. Otherwise
the line says why: reminded a few days ago, no email, nobody named as payer.

## What each group pays (`?vista=cuotas`)

`GroupFees.tsx` over `group-fees.ts` (read) and `PUT /groups/{id}/monthly-fee`. It is linked from Cobros, and Hoy offers it as the next step to a club
with classes where nobody has a fee yet. It exists only where a group can have one: `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED` on and the candidate
column `groups.monthly_price_plan_id`. Otherwise there is no link and the address shows Cobros.

- She types an amount, not a price plan. The first button only asks who it changes for; the second one saves that same amount. Changing the
  amount asks again.
- What happens is said by name: who starts to pay and from which month, who goes from one amount to another, who keeps their own fee, who is in no
  class and whose fee is held back by another class without one. A month is the first one that is invoiced whole (ADR-0034), so a first day after the 1st is said as the next month.
- A mistyped amount is put right at once ("Corregida") while no invoice has gone out with it; afterwards the new one counts from the next month.
- "Quien entre ahora no tendrá cuota. Vuelve a guardarla." means that a class was added to the group later, or its plan was archived.
- A group without classes has nothing to charge for: it links to Horario.

## What is not the month

The enrolment, a licence, a competition or a leotard: `otros-cobros.md`. Where it is on, Cobros has a tile for each thing and one for «Cuotas mensuales»;
the address keeps the one chosen (`?cosa=mes`, `?cosa=licence.Licencia 2027`). Each family then says what it owes for: «Cuota de diciembre: 90 €»,
«Matrícula 2026-27: 60 €».

## Not here yet

- Undoing a payment.
- Money returned by the automatic collection still counts as collected, as in the rest of the panel. That collection is off in production.
- A fee being collected automatically cannot be paid here; `?vista=detalle` pays the others.

## Who pays, once

Walked on 2026-12-28 with a club of 34: the list brings one adult with each gymnast, and the month asked for the payer of 31 families one by one, in
the previous screen, writing the adult again. Now `WhoPays.tsx` asks once: "En 31 familias hay un solo adulto apuntado. Si es quien paga, dilo de una
vez para todas", with their names to look at. With two adults she taps who pays; with none it goes to the record of the gymnast, where an adult is added.
`POST /api/v1/owner/families/payers` over `families/application/family-adults.ts`: owner or administrator with every site, up to 500 families, from the
first day of the month that is prepared. It charges nobody, and a family that already has who pays stays as it is.

## The fees of the month, all at once

`/owner/monthly-invoices` (`MonthFees.tsx`, `month.ts`). It replaces a form per family; `?vista=detalle` keeps that form for what still has to be put
right there (two different fees, a cancelled invoice, a change of class).

- **One tap prepares them all.** Everybody is in and she taps who does not pay this month, as in the list. The date starts at the 5th of the month or,
  when it has gone by, a week from today.
- **Nothing new in the server.** The month is read with `getMonthlyInvoiceOptions` and each family goes in its own request to
  `monthly-invoices/issue`, one after another: that is the route that locks, checks the amount against what she saw and refuses a second invoice.
- **The key of each request comes from what it asks** (month, family, payer, date and quote hash), so repeating it after a lost answer, a reload or on
  another device is the same request. Without an answer it waits and tries again for about a minute; then it stops, and tapping again goes on from there.
- **Who waits does not hold back the rest.** `sortMonth` says what each one lacks and where it is put right. With several adults and none marked as the one
  who pays, it asks: it never chooses.
- **Before anything is written:** a due date before today or more than two months away is refused (the server takes any); a month that is over starts
  with nobody chosen, because it may have been collected outside; and who she leaves out stays out when she goes to put something right and comes back
  (`localStorage`, only ids).
- A refusal says the reason of the server. A gymnast at two sites is quoted at each one, as the server does: this screen does not join them.
- Checked with an invented club: 22 families in 5.5 seconds, 22 invoices and the same total in the database.
