# Closing a club and erasing its data

What the terms (section 7) and the data contract (section 9) promise, and how it is done.
Erasing the account of one person is another thing: `borrado-de-cuentas-y-fichas.md`.

## What happens

1. **Day 0.** An owner opens «Plan y facturación», presses «Cerrar el club» and writes its name.
   Every active owner gets a mail, and whoever runs Zaltyko too. If the club pays, the renewal is
   stopped first; if Stripe does not answer, nothing is closed. A mail that does not go out is
   tried again every day.
2. **30 days.** The club can go on using it, download its data, and any owner can press
   «No cerrar el club». Three days before the end the owners are reminded.
3. **From day 30.** The daily run (`/api/cron/usage-at-risk`, 07:00 UTC) erases the club in one
   transaction, which is also where it is decided whether it took it back. Then it ends every
   contract and open checkout of its customer in Stripe, removes its files, erases the accounts
   that were good for nothing else, and only when nothing is left tells the owners.

The contract allows 30 more days for step 3, so a failure has time. What is half done is tried
again every day, and whoever runs Zaltyko gets a mail that says what is missing.

## What is erased and what is not

| What | |
|---|---|
| Every row that hangs from the club, also its audit log | Erased |
| Files kept under its id, in any bucket | Erased |
| The log of mails sent to its people | Erased, except to who is still in another club, and except that somebody asked for no more news |
| Accounts of the team, the families and the owner | Erased, unless they have another club, a coach space, an entry of the directory or a role in Zaltyko |
| A line about the club in the profile of a coach | Stays, without the link: it is hers |
| Events of Stripe | Erased: one that is over refuses to forget its club |
| Customer and invoices in Stripe and FacturaDirecta | Stay: the law asks for them |
| Name of the club, dates and what was contracted, without people | Stay five years in `zaltyko_domain_private.organization_closures` |
| Backups | Disappear in 30 days |

## When it stops

- **The club charged its families through Stripe, Zaltyko signed decisions about its charges, or a
  refund to the club is not finished.** Nothing is erased and the alert asks for a person.
- **No owner has known for three days.** Nothing is erased until then. If only one of them could
  not be told, the club is erased in time and Zaltyko is asked to reach that person.
- **Any other error.** The transaction is undone as a whole. A new table with a key to the club is
  erased without touching the code; one that mentions a club without a key stops the erasure and
  is named in the error (`organization_erasure_incomplete`).

## A club that asks by mail

Ask it to do it in «Plan y facturación». When nobody can sign in, check who is asking and add the
row by hand, with the name of the club and `requested_at = now()`,
`erase_on = now() + interval '30 days'`. The database refuses less than 30 days.

## After restoring a backup

A backup brings back the clubs erased since it was made, and forgets their closure. Before opening
the service again, look at the mails «…, borrado» of those days and add the row of each club with
its old dates: the next round erases it.
