# What a club charges besides the month

«Cobrar otra cosa»: the enrolment, the federation licence, a competition, a leotard or whatever the club names. Behind
`ZALTYKO_EXTRA_CHARGES_ENABLED` and `ZALTYKO_NEW_UI_ENABLED`, and only where the table of the candidate
`20261228180000_extra_charges_candidate.sql` exists. Off by default; on in staging and in production since 2026-12-28. Elvis approved the sample that day.
Code: `src/modules/extra-charges/`, `src/components/club/fees/{ExtraCharge,ExtraThings,JoinedWithout}.tsx`, `src/components/club/gymnasts/JoinEnrolment.tsx`,
`POST` and `DELETE /api/v1/owner/extra-charges`, `GET` and `POST /api/v1/owner/extra-charges/joining`.

## The road

1. **Cobros → «Cobrar otra cosa»** (`/owner/payments?vista=cobrar`). It is the main button, except while the month is still to be prepared.
2. **What it is** (`&que=enrolment|licence|competition|kit|other`). One question and nothing else.
3. **How much, to whom and until when.** One form. A name is proposed («Matrícula 2026-27», «Licencia 2027») and only asked for when there is none to
   propose. The enrolment begins with every group; the rest with none, because only some of them pay it.
4. **«34 matrículas preparadas».** Nobody has been charged: it writes down what each family owes, and each family sees it on her phone by its name.

Then Cobros shows each thing apart, with what is missing, how many families have paid and, for a licence, what goes to the federation. One tap filters
the list, and «Ya ha pagado» there pays only that.

## When a girl joins

«Añadir gimnasta» asks for a name and a group, as always. With her record already made, a club that charges an enrolment is asked one thing: «¿Le cobras la
matrícula?», with the last price, who pays and the day (fifteen from today). Elvis approved the sample on 2026-12-28. It hangs from the same switch and table.

- **Asked only where it makes sense:** the club has charged an enrolment before, she does not have the one of this season, and whoever adds her sees the
  money. Who has only some sites is asked only when who pays is already written, because families are shared by every site. Without an answer from the
  server in five seconds nothing is asked: she is in all the same.
- **Which one:** the enrolment first charged since June of the season that runs, with the name the club gave it; otherwise the name we propose. The price is
  the highest of the last hour in which it was charged: what whoever was new paid.
  Another one of the same season counts too: a club may have one for the school and one for who competes. «Cobrar otra cosa» begins with that same name.
- **Her own adults first:** a list brings them without saying who pays. Then one of them is chosen, and nobody else is looked for.
- **Sisters:** whoever pays for girls with her same two surnames is offered, never chosen, because two families cannot be separated from a screen. One
  surname alone says nothing. A name typed by hand that is already in the club is asked about, whatever the telephone.
- **All or nothing:** who pays and what she owes are written in one transaction, with one key. Without an answer the form is locked and the same is sent.
- **Paid on the spot:** the same ways as in Cobros and the same payment, for the whole amount.
- **«Ahora no» is not lost:** Cobros says «Han entrado sin matrícula» for a month. Only who came in after the enrolment was first charged: whoever was left
  out on purpose is not said again.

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

- A whole season in instalments is `curso-a-plazos.md`. Who has a licence this year is `licencias.md`.
- The question about the enrolment for girls who come from a list, from the public form or back from the archive: the first two are in «Han entrado sin
  matrícula», the third goes through «Cobrar otra cosa».
- How a licence should appear on a receipt when the club only passes the money on: that is a question for each club's adviser, and nothing is said about it
  on the screen.
