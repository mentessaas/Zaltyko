# The camp that is ready

Phase 2 of the plan for clubs to earn more. Behind `ZALTYKO_CAMPS_ENABLED`, off everywhere; it needs the tables of `20261231220000_camps_candidate.sql`, not applied.
Elvis approved the sample on 2026-12-31 (`docs/prototipos/2026-12-31-campus-listo` in the project folder). What a family needs for its tax return waits for the
accountant and is not here. Code: `src/modules/camps/`, `src/components/club/camps/`.

## For the club

Horario → **Campus** (`/owner/campus`), for the owner and the administrators who run every site: it has the money of the club and the contacts of families.

1. She says which sport. Zaltyko shows the week, the hours, the price, the places, the minimum and the plan of each day, and it can be published as it is. What it does
   not know of a country it asks for, and then the form opens.
2. The link of its page, and a message to paste in the group.
3. How it goes: who has a place, who waits, who has not confirmed the email; what stays after what it costs; who has paid.
4. On the day of deciding, «Hoy» says it. She says that it goes ahead, changes something or calls it off, and the families are told. Nothing is decided by itself.

**Everything can be changed**, before and after publishing, and «Volver a lo que propone Zaltyko» goes back. Once published the sport stays. Fewer places than people inside are
refused; more places go to who waits. If the days, the hours, the place or the price change, whoever is in or waits gets an email.

## What is proposed

| | Women's artistic | Men's artistic | Rhythmic |
|---|---|---|---|
| Places | 24: they rotate | 16: fewer of each age, together | 20: one floor |
| Each day | Two apparatus | Two of the six | Ballet, one apparatus and the routine of the week |
| Friday | Circuit, shown to families | Circuit, shown to families | Rehearsal and exhibition |

Spain: Holy Week, from 130 days to 21 days before, with a price in euros. From Monday to Wednesday, with its own plan and a price for three days: Thursday and Friday are
holidays (found on staging on 2027-01-02; in Catalonia and Valencia Thursday is not, and the club can add it). Any other country: the week and the price are asked; Mexico and Chile have their words. Plans, places and what to
bring are ours, **for a coach of each sport to read**.

## For the family

`/campus/<link>`: poster, plan, what to bring and a short form. It holds no place until somebody presses in the email. Full, it is a line: a place that is left goes to the first one,
who hears of it and may give it up. `/campus/plaza/<key>` is its own page. **Nobody pays until it is sure, and nobody pays here**: the club writes down who has paid it.

Allergies are not asked nor written: both pages say to tell the club in person.

## Data

Whoever signs up may not be of the club, so nothing is written in people, families or athletes. What is kept: first name and year of birth, name, email and telephone of who signs
up, and whether she trains there. Who never confirms is taken away after three days, and who leaves is forgotten after seven, or at once with «Borrar sus datos». Thirty days after the camp, or after it is called off, `/api/cron/lead-retention` empties them, with the switch on or off, and takes
their emails out of the log. How many went and who had paid stays, without names.

A camp may be 550 days ahead at most, so that no name is kept for ever. One address gets five emails a day at most to confirm, and the page answers the same always: it does not say
who is in. Until somebody proves that an address is theirs, the email carries nothing that the club writes freely. A cold security review on 2026-12-31 found three serious
things and seven smaller ones, none of them access to another club; all were corrected before the pull request was ready.

## The job

`/api/cron/camps`, every fifteen minutes ([candidate](../deployment/scheduler/candidates/camps.sql)): emails that did not go out. Without it the first try is made all the same.

## What it does not do

- The list of the day in «Hoy»: a camp is not a class of the timetable. «Copiar la lista» gives the names to whoever coaches.
- Make a record of who came from outside, or remind of the payment.
- Charge, make invoices, or write in Cobros.

## Before switching it on

- [x] Elvis's yes for the tables, the job and the switch, in each environment (staging and production, 2027-01-02). The code goes first.
- [ ] A coach of each sport reads what is ours.
- [x] The privacy policy and the data contract say what is kept here and for how long.
