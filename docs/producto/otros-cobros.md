# What a club charges besides the month

«Cobrar otra cosa»: the enrolment, the federation licence, a competition, a leotard or whatever the club names. Behind
`ZALTYKO_EXTRA_CHARGES_ENABLED` and `ZALTYKO_NEW_UI_ENABLED`, and only where the table of the candidate
`20261228180000_extra_charges_candidate.sql` exists. Off by default; on in staging and in production since 2026-12-28. Elvis approved the sample that day.
Code: `src/modules/extra-charges/`, `src/components/club/fees/{ExtraCharge,ExtraThings}.tsx`, `POST` and `DELETE /api/v1/owner/extra-charges`.

## The road

1. **Cobros → «Cobrar otra cosa»** (`/owner/payments?vista=cobrar`). It is the main button, except while the month is still to be prepared.
2. **What it is** (`&que=enrolment|licence|competition|kit|other`). One question and nothing else.
3. **How much, to whom and until when.** One form. A name is proposed («Matrícula 2026-27», «Licencia 2027») and only asked for when there is none to
   propose. The enrolment begins with every group; the rest with none, because only some of them pay it.
4. **«34 matrículas preparadas».** Nobody has been charged: it writes down what each family owes, and each family sees it on her phone by its name.

Then Cobros shows each thing apart, with what is missing, how many families have paid and, for a licence, what goes to the federation. One tap filters
the list, and «Ya ha pagado» there pays only that.

## The rules

- **No price is ours.** Every club has its own and every federation changes its own each year. The last price of the enrolment and the licence is
  proposed as such: «Lo de la última vez».
- **Never the same thing twice.** The same name of the same kind, in capitals or with other spaces, is the same thing: whoever has it is left out, and it
  is said. A unique index keeps it even with two people at the same time.
- **Who was already here can pay less** (enrolment): whoever was in a group or a class before 1 August of the season that runs.
- **The price the server charges is the one she saw.** It works the total out again and refuses another one (409).
- **Who has nobody down as who pays is left out**, by name, with the way to say it (`WhoPays`).
- **In two homes at once, nobody is chosen for them:** she is left out and it is said, as with the fee of the month.
- **Only the sites on the screen.** Whoever looks at one site charges and takes back only there; the sites come from her scope, never from the browser.
- **Sisters go in one invoice**, one for each site. Big clubs go in parts of 60 gymnasts, never splitting a family. Without an answer the form is locked
  and the same request is sent again, with the same key; it says how many are already written and they are not repeated.
- **Always by hand.** Automatic collection is only for the month.
- **A mistake can be taken back** («Me he equivocado con…»): what nobody has paid any of is voided and can be prepared again. An invoice with something
  paid stays whole, with its sisters.

## Where it is kept

Each one is an ordinary invoice of the ledger with `line_type = 'extra_charge'`, so owing, paying, reminding and exporting work as with the rest.
`zaltyko.extra_charges` says what each line is and whose. Its lines never count as a fee of the month: neither in Cobros («De las cuotas de
diciembre…»), nor in the charts, nor in «Tu semana», which names them instead. The name the club gives and the people never go to the audit log nor to
the events (ADR-0006).

## Not here yet

- The enrolment by itself when a girl joins; a register of licences with their number and expiry; a whole season in instalments.
- How a licence should appear on a receipt when the club only passes the money on: that is a question for each club's adviser, and nothing is said about it
  on the screen.
