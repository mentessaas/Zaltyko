# Less for the sisters

A club takes a percentage off the fee of the sisters. Behind `ZALTYKO_SISTER_DISCOUNT_ENABLED`, off by default, and with **no SQL**. The sample of
2026-12-31, approved that day, came first.
Code: `src/modules/sister-discount/`, `src/components/club/fees/SisterDiscount.tsx`, `PUT /api/v1/owner/sister-discount`.

## The road

1. **Cobros → «Cuánto paga cada grupo» → «Poner un descuento».** From the second sister on (the dearest fee whole) or for every one of them, two
   percentages, and whether it goes in the enrolment too. It begins with 10 % and 20 %, and everything can be changed.
2. Before saving, every home is seen with what each one pays now and what she will, and how much the club stops charging. A home with another agreement is
   taken out with one tap.
3. **«Preparar las cuotas de febrero»** has the new prices and says «15,60 € menos por hermanas».
4. The family reads in its fees who pays less and how much.

## The rules

- **Sisters are who has the same home in the club.** Never by their surnames, and in any site. Whoever has two homes is left out, as in the fees of the month.
- **Only who pays in that month counts.** If one leaves or stops, it is counted again; the month in which she leaves is still paid.
- With the same fee, by name: always the same one.
- **What is prepared does not change.** It begins in the first month that is not prepared yet, and the screen says which one (`firstMonth`).
- **One place takes it off,** before anything is added up: `buildMonthlyInvoiceOptions`, which both the screen and the issue read. The total, its hash and
  the written bill are the same price. If the club changes it meanwhile, the old quote is refused.
- **The course in instalments** has it in each instalment and in the whole price at once. To know which fee is the dearest, a course counts as a tenth of it.
- **The enrolment**, only where the club says so. A licence, a competition or a maillot never have it.
- From 0,1 % to 99 %, with one decimal: the ledger does not take a charge of nothing.
- **What the club decided lives in the audit log**, as its rules and its instalments: the last line counts, and who changed it is kept. Two people do not
  change it at once.
- **Only who runs the whole club** sees it and changes it: homes are of every site.

## Not here

- A fixed amount instead of a percentage, large families by law, one enrolment for each home.
- Putting the discount from the app of the phone: the club does it on the web. The family reads it in both, with the same sentence (`discountSaid`).
