# Notices that families answer

Phase 1 of the plan Elvis approved on 24 December 2026. Off: it needs `ZALTYKO_FAMILY_ANSWERS_ENABLED=true`,
`ZALTYKO_FAMILY_ACCESS_ENABLED=true` (already on in production) and the candidate
`docs/deployment/candidates/20261224130000_family_answers_candidate.sql`. Without all three, notices are what they were
(`docs/producto/familias-acceso-y-avisos.md`).

## What happens

1. In Club, "Escribir a las familias" opens `/owner/avisos`: to the whole club, one site, one group or one class. With one
   box ticked, the notice asks for a "Sí" or a "No" for each gymnast, until a last day.
2. The family has it on top of `/familia` until every one of its gymnasts has an answer, and in "Avisos" after that. It
   can change it until the last day.
3. The direction sees how many said yes, how many no and who is missing, by name. "Recordárselo a las que faltan" sends
   the e-mail again to those who can still answer.
4. Whoever has no account in the portal is listed apart: "Sin acceso al portal: díselo tú".

A level passed is told too, with the name of the gymnast only for who may see her. The levels of one day are one notice
("Niveles superados: Base 3 y Base 4") and one e-mail, half an hour after the first: a coach who brings a gymnast up to
date does not send five.

## Rules

- **It is not a chat.** A family cannot write back, and nobody writes to a gymnast.
- **The answer belongs to the gymnast.** Two parents give one, and the last one counts. Who gave it is kept.
- **Only adults who may see her** are asked and may answer; anything else answers 404. The names of the others are never
  shown to a family.
- **At most one reminder a day**, and none in the first 20 hours. It goes to whoever can answer today: not to who turned
  those e-mails off, and also to who accepted the invitation after the notice was sent.
- **Quiet hours**: an e-mail that can wait does not leave between 22:00 and 8:00 of the site. A cancelled class does.
  Before it leaves in the morning it is checked again: if she answered, may no longer see the gymnast, or the question
  has closed, it stays. From 22:00, today is no longer accepted as the last day.
- The last day is read with the calendar of the site that asks, also when the club is in another time zone.
- "Enviado a 12 personas" counts who has an account to read it, not who is on the list.
- A notice to a whole site cannot name anybody: the form says so next to the text.
- Paying is not part of it: "¿viene a la competición?" is a question, the fee of the competition is phase 4.

## Where it is

- `src/modules/family-answers/`: flag, contract, questions, answers and reminders. Sending is still
  `src/modules/family-access/application/family-notices.ts`.
- `POST /api/v1/family/notices/answer`, `POST /api/v1/owner/family-notices/remind`; `POST /api/v1/owner/family-notices`
  takes `target: { kind: "site" }` and `question: { lastDay }`.
- `src/components/club/notices/` (direction) and `src/components/club/family/FamilyQuestion.tsx`.
- The academy's export carries both tables with values; what was said about a gymnast is erased with her.
- Tests: `tests/family-answers-pg.test.ts` (disposable PostgreSQL), `tests/club-notices.test.tsx`,
  `tests/family-screens.test.tsx`.

## To switch it on, first in staging

1. Publish the code with the flag off.
2. Check the hash (`node scripts/candidates/verify-candidate-hashes.mjs`) and apply the candidate.
3. Set the flag and publish again. To go back, remove the flag: the tables can stay.

Not done yet: answering from the phone app, and the public demo.
