# AI assistant threat model

2026-12-24. Written with the `threat-modeler` agent before the code, then completed with what was built. Decisions are in
`docs/architecture/adr/0035-ai-layer-in-three-doors.md`. Risk is likelihood/impact (L, M, H); letters are STRIDE.

What it protects, in this order: that nobody reads another academy's data, that what leaves about minors is the least, that
coaches do not see fees and families have no access, and that nothing happens without a person.

**A fully compromised model** can return false or hostile text, misread a list, choose the wrong allowed question or waste the
cost set apart for one call. It cannot read, write or send anything. The danger left is a person who confirms in a hurry.

## What the first review changed in the design

| Before | Now |
|---|---|
| Anthropic's own API, in any country | The review advised Amazon Bedrock in Stockholm, which can keep nothing. **Elvis chose Anthropic on 2026-12-24.** Calls are pinned to the United States, and Bedrock stays as the way out |
| `progress_note` sent objectives and shareable observations | It sends only what the coach types |
| `notice` sent the club's name | A mark, put back by the server |
| `question` always asked the model | Buttons answer without it; the model only reads a typed question |
| One line of audit, at the end | One before the text leaves and one after |
| A cap that parallel calls could jump | The most a call can cost is set apart, with the purse locked, before calling |
| Photo with everything else | Its own flag; not to be turned on with door 1 |

## What the second review found in the code, already corrected

The `security-reviewer` agent read the finished branch on 2026-12-24. Tenant isolation, roles, "it only proposes" and errors
without text held. These did not, and each has a test now:

| Found | Now |
|---|---|
| A pasted text could hang the server for 29 seconds, before acceptance and caps | Every pattern has limits; 12,000 hostile letters are measured |
| «Base 2», and «Abril 12/03/2015» on the next line, became an invented birth date | No pattern crosses a line |
| Usual ways of writing a phone, a date, an address or a passport were not recognised | Wider patterns, one way of writing digits and dashes first, and a screen that does not promise more |
| The name of the club in a notice, and names with hyphens or accents, went out | Hidden however they are typed |
| Health in questions and in the middle of a line | Refused, or taken out |
| A link with an invisible letter, or an unusual ending, passed | Cleaned before looking; any domain counts; compared whole |
| 52 failures of one club emptied the purse of all | 1 $ per academy; an error of the provider costs nothing |
| The question buttons skipped the switch and the record | Same switch, one line each |
| Photos needed no new acceptance; data could hide after the picture | Part of the version; nothing is allowed after its end |

The same agent then checked the corrections and found three gaps in the new filter: links stuck to another sign, surnames in
lower case, and ordinary lists that lost a group or a date. They are corrected too, with their cases in
`tests/assistant-domain.test.ts`; that last correction has not been reviewed by a second pair of eyes.

A browser run found one more: Chrome writes a colour profile in the photo it redraws, and the server refused it.

## Door 1: built and tested

Tests: `pg` is `tests/assistant-pg.test.ts` (disposable PostgreSQL, two academies), `routes`, `model` and `domain` are the
other `tests/assistant-*.test.ts`.

| Id | Threat | Risk | Control | Test |
|---|---|---|---|---|
| A1 (E, I) | Somebody who belongs to two academies sends none, and the first one is chosen for her; or a coach's first site | M/H | The academy and the site are always in the address: `locationId` is an id or the word `todas` | `routes`, `pg` |
| A2 (E) | Role, site or acceptance is lost between the check and the call | M/H | All read again with the rows locked before sending, and again before showing. If something changed, nothing is shown | `pg` |
| A3 (R) | A call that never ends leaves no trace | M/M | First line inside the reservation. No line, no call | `pg` |
| A4 (D) | The limiter lets calls through when Redis is down | M/M | Key per person and academy without `:tenant:`; closed when the counter fails | `routes` |
| A5 (D) | Parallel calls jump the cap; free sign-ups empty the purse of who pays; one club empties everybody's | H/M | Purse locked first and charged for the worst case; a separate purse for clubs that do not pay; 1 $ per academy; no retries; no lock while the model answers | `pg` |
| A15 (D) | A text chosen to hang a pattern | H/H | Limited repetitions, 1,000 letters per line, 12,000 in all | `domain` |
| A6 (I) | The new table escapes export, erasure or access rules | M/M | Classified in `data-rights`; RLS forced, no grants; the purses live in the private schema | `pg`, data-rights suites |
| A7 (I) | Team-only notes reach a family | M/H | Nothing stored is sent. A note is born `team`; showing it to the family is another choice | `pg` |
| A8 (I) | Typed text carries contacts, names or health | H/H | Marks for contacts, identity numbers, dates and addresses; the gymnast's name hidden; health refused in notes, notices and questions, and its line kept out of a list | `domain`, `pg` |
| A9 (I) | Names of minors leave before the legal basis is confirmed | H/M | `list` and `photo` ask for it before the call | `domain` |
| A10 (I) | An error or a log repeats what she wrote | M/H | One place talks to the provider and turns every failure into nothing; SDK logs off; the audit schema only takes codes and numbers | `model`, `routes`, `pg` |
| A11 (T) | A reading swaps birth dates or invents gymnasts | M/H | A name that is not in the text is left out; a date only on the same line as the name, and once; lines that gave nobody are shown | `domain` |
| A12 (T) | A draft brings a link, a phone or characters nobody sees | L/H | Refused if she did not write it; invisible characters removed; plain text in editable fields | `domain` |
| A13 (E) | The model answers with a question that role may not ask | L/H | Compared again with the role's list, and the service checks too | `pg` |
| A14 (T) | Orders hidden in a stored note or in a pasted list | M/H | Stored text never reaches the model. Pasted text is data for a model without tools | `pg` |

## First release (2026-12-25)

Only the buttons and the notice are open. `ZALTYKO_ASSISTANT_NAMES_ENABLED` holds back `list`, `progress_note`, a typed `question`
and, with its own flag, `photo`: the service refuses them, not only the screen. In a notice, the people of that academy become marks:
`zaltyko.people`, who opened it, trial requests and invitations (tests: `domain`, `pg`). What escapes: a name that is not stored, a
nickname, two names typed as one, and a name that is also a word (`EVERYDAY`, `CALENDAR` in `minimise.ts`), in lower case and with
nothing around that makes it a person. The review of `security-reviewer` found lower case surnames, trial requests and the name of
the club going out; corrected, with their cases as tests. The table below still holds for what is off.

## Before turning it on with real clubs

Not code. None of these is done.

| Id | What has to be true | Who |
|---|---|---|
| B1 | Impact assessment (EIPD, draft in `docs/legal/borradores/evaluacion-impacto-ayudante.md`, not validated) that covers the transfer of data about minors to the United States; Anthropic in the privacy policy, the processing contract with each club and `docs/privacy/regiones-de-datos.md`; its commercial terms, which include the processing agreement, accepted with Zaltyko's organization | Elvis and the lawyer |
| B2 | A rehearsed answer to a family that asks for erasure: Anthropic deletes within 30 days, up to 2 years if it flagged a text. The audit log has the request id to ask with | Elvis |
| B3 | What withdrawing means is in the terms: what has left cannot be recalled | Lawyer |
| B4 | The old AI routes answer 404 in production and no environment has their key. On 2026-12-24 production had none | After publishing |
| B5 | One workspace of the Anthropic console per environment, each with its key and its spending limit, only for this; each of the four stops rehearsed once | Elvis |
| B6 | For the photo: its own assessment. Faces, phones and dates can be in it and only a person can cover them | Elvis and the lawyer |

## Doors 2 and 3: what their design must include

| Id | Threat | Risk | Control |
|---|---|---|---|
| C1 (E) | **An OAuth token of Supabase is a whole session**: only a `client_id` claim tells it apart. A "read only, one academy" connector could write in every club she belongs to | H/H | Before turning that server on anywhere, refuse tokens with `client_id` outside the connector: cookies, pages, `/api`, Data API and Storage |
| C2 (I) | Data of minors enters a personal Claude, outside our contracts | H/H | Counts and totals only. A separate switch for the owner |
| C3 (T, I) | A stored note gives orders to a Claude that also has her e-mail | M/H | No text written by people is returned |
| C4 (S) | Anybody registers a client called "Claude" | M/H | Dynamic registration off; exact return address and PKCE |
| C5 (E) | Consenting for one academy moves the connection of another, or an old role survives | M/H | A connection is keyed by session, person, client and academy; everything read on every call |
| C6 (S) | A token for another service is accepted | M/H | Audience, issuer, client and expiry checked; the token is never passed on |
| C7 (T) | Descriptions of tools change or carry text | L/H | Constants of the repository, with a snapshot test |
| C8 (I) | A club's key leaks through an error, a log or the server's role | M/H | Two narrow functions on Vault; closed errors; fixed address; deleted when removed or when the club closes |
| C9 (S, I) | Somebody inside sets their own key and reads the club's texts in their console | L/H | Only the owner, with her password; every owner is told |

## Found while writing the impact assessment, corrected

- A notice was sent with its dates and addresses, while the screen said they were taken out. They are marks now, and the
  server puts them back.
- Health left at the beginning of a line of a list («Lesionada: Ana García»), and in a notice once she ticked a box. The box is
  gone, and a line of a list that speaks of health is not sent at all: she is shown it and puts that gymnast herself.
- **The filter knew too few words.** With 200 invented texts about health, by a writer who did not know it, it let through at
  least 43 of 100 lines whole and 51 of 100 texts. Corrected: 6 and 11. With 200 new ones: 10 and 25. So **about one in eight**
  still leaves, and notes and questions are the weakest. 1 of 400 clean texts was stopped. More words were added afterwards,
  and any part of the body in a list; that has not been measured blind. The texts are now a test against going back.
- A review of the correction (`security-reviewer`) found that two spaces defeated it, that «Av.» was not a street, that a mark
  swallowed the words after an address, that a draft could lose or swap a day in silence, and that girls called Salud or
  Dolores were stopped. All corrected, each with its test. That second correction has not been reviewed again.

## Accepted risks

- Names in a pasted list are sent to the United States, and also a name typed in a notice or a question. They stay there up to
  30 days, or 2 years if flagged.
- The masks know shapes. A phone in words, a nickname or an unusual word for an illness can go through. Health
  written in a way the filter does not know leaves: about one text in eight when measured blind.
- A name of another gymnast that the coach types in a note is sent. The prompt says not to repeat it.
- A call in flight cannot be recalled.
- A stolen session can use the assistant inside its caps.
