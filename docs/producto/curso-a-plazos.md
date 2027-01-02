# A group that pays its course in instalments

A group pays by the month, as always, or its whole course in two, three or four instalments. Behind `ZALTYKO_SEASON_FEES_ENABLED`, which needs
`ZALTYKO_EXTRA_CHARGES_ENABLED` and its table. Off by default, and with **no SQL of its own**. The sample of 2026-12-29 came first.
Code: `src/modules/season-fees/`, `src/components/club/fees/{SeasonFeeForm,SeasonRows}.tsx`, `PUT /api/v1/owner/groups/[groupId]/season-fee`,
`POST /api/v1/owner/season-fees`.

## The road

1. **Cobros → «Cuánto paga cada grupo» → «El curso, a plazos».** The whole price, how many instalments, the day of each, what it costs at once and what
   whoever comes in the middle pays. Everything is proposed and everything can be changed. Saving charges nobody.
2. **«Preparar las cuotas de octubre», the button of every month.** The instalment that falls in that month goes with the fees of the others. In the months
   between, that group pays nothing.
3. **«¿Alguna lo paga de una vez?»** Only before her first instalment.
4. The family sees each one by its name when it is prepared: «Curso 2026-27, plazo 1 de 3». Below, in «Los próximos plazos de Alma», the ones to come,
   with their day and price. They are in no total, because nobody owes them yet.

## The rules

- **An instalment is a charge besides the month** (`otros-cobros.md`): it is owed, paid, reminded and taken back like the rest. Its name says the course and
  which one it is, and the index of that table keeps anybody from having it twice.
- **What the group agreed lives in the audit log**, as the rules of the club: the last line counts, and who changed the price is kept.
- **The course is the one of the club** (`readCourse`): September in Spain, March in Chile. With four months left or fewer, it is for the next one.
- **The months of that course have no monthly fee** for who is in the group: `withoutSeasonPayers` leaves the classes of the group out of the quote, the
  one place that both the screen and the issue read. A sister in another group keeps hers.
- **Whole units:** what does not divide goes in the first one (725 in three is 243, 241 and 241).
- **One that nobody prepared is not lost:** it comes out the next month, with a week to pay it.
- **Whoever comes in the middle** pays what is left, by the day she came into the group, or everything if the club says so.
- **Whoever leaves** has nothing else prepared. What is written down already stays, and can be taken back in Cobros.
- **Nothing is taken from the browser:** gymnasts, price and day are worked out again, one at a time for each group.
- Back to the month at any moment: what is written down stays.

- **What is to come is seen only by who pays in that home:** the reading finds out by itself what the account may see, and the query checks it again. An
  instalment that the club did not prepare in time is not «to come»: it is seen as a fee when the club prepares it, with its new day.

## Not here

- Preparing an instalment from the app of the phone. The family sees the ones to come in both (`getFamilyInstalments`).
- Charging the whole course to who leaves: whether a club may do it is a question for its adviser. A deposit, a surcharge. The discount for sisters is in `descuento-hermanas.md`.
- Changing the amount of each instalment one by one. Sisters in the same group go in one invoice; in two groups, in two.
