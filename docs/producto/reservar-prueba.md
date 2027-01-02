# The place that fills itself

A family books a trial with the link of the club, without anybody of the club answering; when a group is full it waits in a line, and a place that is left goes to
the next one. Sample approved by Elvis on 2026-12-31 («Constrúyela»). Behind `ZALTYKO_TRIAL_BOOKING_ENABLED`, off by default; it needs
`ZALTYKO_CLUB_RULES_ENABLED` ([reglas-del-club.md](reglas-del-club.md)), its table and its job. Off, the link opens the form of always.

Code: `src/modules/trial-booking/`, `src/modules/club-rules/domain/trials.ts`, `src/components/club/trial/`, `src/components/club/home/TrialRulesForm.tsx`.

## The family

1. In `/solicitar-prueba/[token]` it says the sport, the year of birth and whether they have done gymnastics. A club with one sport does not ask which.
2. It sees the next three classes of each group that suits, with places. Full: the line. Nothing suits, or they have competed: the club writes to them.
3. It gets an email and presses «Confirmar». **Until then it holds nothing:** anybody can type any address, and a robot with invented ones would fill the classes of a club.
   The key of the booking goes only in that email. If the day has gone meanwhile, it chooses another one or enters the line.
4. `/prueba/[key]` is its booking: what to bring, another day, leaving, or answering when there is a place. Opening it changes nothing; only pressing does.

Whoever tries a class is not a gymnast of the club: nothing is written in its records until the club makes one.

## The three sports

| | Women's artistic | Men's artistic | Rhythmic |
|---|---|---|---|
| Asked | Never, a little, has competed | The same | Whether they have competed |
| Whoever has competed | Talks first: their level | Talks first: level and age | Talks first: alone or in a set |
| At once, proposed | 2 | 2 | 1 |

A group that competes, by its season or its name, is closed until the club opens it. A group that only says «artística» is not offered until the club says which. It says it in the same window, «Las clases de prueba», and «Solicitudes» does not promise that families book alone until some group can be booked.
**Ours, and no coach of each sport has read them:** these numbers, what to bring and the reasons to talk first.

## What the club decides

In Club, «Las clases de prueba»: which groups, ages, how many at once, what to bring in each sport, the price (paid there), 24, 48 or 72 hours for a place that is
offered, whether it wants to say yes to each one, and the reminder. Only what is different from the proposal is kept. The ages come from who trains there, with three
or more; the club can write its own.

## The places

`capacity - who trains there - places offered or accepted - who waits`. Somebody who arrives now does not go before the line. A yes keeps the place 30 days or until
the record is in the group. If the club closes a group, its line stays and nobody is told of a place. Whoever does not answer in time can go back to the end.

## Emails

To whoever booked, one for each thing: confirm, the club says yes (when it wants to decide), a place, the day before (from nine, not to whoever booked in the last 20 hours), class
cancelled, discarded. Changing the day sends none. The first one goes to an address that nobody has proved, so nothing typed in the page goes in them, but for a first name made only of letters. What does not go out is tried again in the next rounds, six times in a row and then once a day, for two days.
A class that is moved to another hour is right in the page and in the reminder, and gets no message of its own.

## The job

`/api/cron/trial-bookings`, every fifteen minutes ([candidate](../deployment/scheduler/candidates/trial-bookings.sql)). Without it, a place that somebody leaves still passes on at
once, but nothing expires, nobody is reminded and nothing is tried again.

## Before switching it on

- [x] Elvis's yes for the table, the job and the switch, in production (on since 2027-01-02).
- [ ] A coach of each sport reads what is ours.
- [x] The privacy policy says what is kept here: the sport, whether they have done gymnastics, and the emails of a booking.
- [ ] Requests are kept until the club erases them. A line that nobody looks at can grow old: decide after how many months.
- [x] (done in the account on 2026-12-31) Brevo adds an open pixel and its own links to every email of Zaltyko. The code asks that nobody is followed by name (`contactPixelTrackingConsent: false`), but Brevo only heeds it
      with the per-contact pixel tracking consent on in the account. Elvis turns it on, and the privacy policy says what is left: anonymous counts.
- [x] (read in the Caddyfile: it does replace it) There is no captcha. The limits: ten an hour by network address, three by email, thirty by link, three open by email in a club, and nothing is held without a mailbox that answers. Check that the
      proxy replaces `x-forwarded-for`: the limit by network address depends on it.

A cold security review on 2026-12-31 found nine things; all were corrected before the pull request. A booking whose email has not been confirmed in a day shows up in «Tu semana», so that
somebody writes to the family.
