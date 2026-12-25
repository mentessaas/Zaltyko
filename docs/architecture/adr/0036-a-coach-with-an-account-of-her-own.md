# ADR-0036 — A coach with an account of her own

- **Status:** accepted in outline by Elvis on 2026-12-24 (phase 2 of the community plan). SQL, switches and
  legal texts are asked for one by one.
- **Related:** ADR-0029 (element library), ADR-0030 (words of the gym by country), ADR-0035 (AI layer).

## Context

Today a coach only exists inside a club: somebody invites her, she becomes a row of
`zaltyko.organization_members`, and everything she sees hangs from `organization_id`. Phase 2 gives her an
account without a club: the element library, her own class plans, a profile and a curriculum. If a club invites
her later, she enters with the same account.

The old `/onboarding/coach` looks for academies of the retired system (`public.academies`). It is replaced.

## Decision

### 1. The person owns her things, not a club

Two tables in slice A, both in the schema `zaltyko`, both keyed by `auth.users.id` with `on delete cascade`:

- `coach_accounts`: one row per person. Name to show, disciplines (`gaf`, `gam`, `gr`, at least one), country,
  zone (free text, 80 characters), the version of the terms she accepted and when, and `suspended_at`, with which
  Zaltyko stops an account without deleting it. No date of birth, phone, photo, address or document: she only
  declares that she is 18 or older.
- `coach_plans`: her class plans. Title, focus, note, blocks in `jsonb` with the shape of
  `templateBlockSchema` (`src/modules/session-plans/domain/session-plan.ts`), revision, `client_request_id` for
  a retry that does not duplicate. At most 300 plans. Deleting one deletes it: nothing is archived.

Row level security is on and forced, with no grant and no policy for direct clients: the server is the only
reader and writer, as in `user_notices`.

### 2. Who may do what

- The owner of a row is **always the user of the session**. No route takes a user id. A plan of somebody else
  answers 404, the same as one that does not exist.
- A coach account gives **no permission in any club**. No service of a club reads `coach_accounts` to decide.
- Being taken out of a club changes nothing here, and deleting a plan here changes nothing in a club.

### 3. The library without a club

`src/modules/element-library/application/access.ts` gets a second door next to `authorizeLibraryMember`:
library switched on and a row in `coach_accounts` for that user. Reads only: search, card and animation. What
belongs to an academy (its notes, its vocabulary) never comes out of that door; the words of the gym come from
the country of her account. Search, card and animation share one limit per person, 90 a minute and 2,000 a day;
if the counter does not answer, the answer is no.

### 4. No gymnasts

Nothing in this account can point to a gymnast, a family, a group or a class. The plans are free text, so the
form says it where it is written: "No pongas nombres de gimnastas". The help and the terms say it too.

### 5. How she gets in

- `/auth/register?role=coach` keeps the form there is, with the words of a coach and `initial_role = coach`.
- `resolveUserEntry` looks, in this order, for: a club she directs, a club where she coaches, a family portal,
  **her own account**, and only then starts something new. Whoever registered as a coach and has none of them
  goes to `/entrenadora/empezar`. Belonging to a club always wins; her account is one tap away in the menu.
- An existing member of a club may open her own account from the menu. Nobody gets one without asking for it: a
  link never creates it, only the form of `/entrenadora/empezar`.
- The question about her account never throws. If the database cannot tell, everybody enters as before.

### 6. Her plans in a club (slice C)

In the plan of a session, a coach may start from one of her plans. It is a **copy**: the club keeps its copy
and she keeps hers. It is written by the existing service with the permission of today (member of that site).
There is no way back from a club to her account, because the plan of a club may name gymnasts.

As built (2026-12-25): the page of the plan of a class reads her plans with the user of the session and opens the one
she picks as a copy that is not saved yet. Saving it is the ordinary write of a plan, so the server did not change and
nothing in the club says where the plan came from. Her title and her note stay behind: she wrote them for herself. If her
account is off, stopped or does not answer, the plan of the class opens without this choice.

### 7. Profile and curriculum (slice B)

- `coach_profile_entries`: jobs, qualifications, courses and events. Title, place, and a year or a month to begin
  and to end. Each one says whether she wrote it or a club confirmed it. At most 100.
- **Confirming a job** is only possible in a club of Zaltyko where she is or was a coach. She asks; the server
  takes the club and the dates from `organization_members` and from the audit log (the day she left), not from what
  she writes. It says "en Zaltyko desde", because she may have been there for years before.
- **Only the direction answers** (Elvis, 2026-12-24): somebody with the role `owner`, active in that club, and never
  about herself. Neither the office (`admin`) nor the coordination (`manager`) sees the question. Yes or no, once,
  about the dates that were on the screen; if they changed meanwhile, it is asked again. There is no text from the
  club, so nobody can write something bad about her.
- The question shows the name the club has for her in its team, not the one she gives herself.
- A "no" is only seen by her and never goes to the curriculum. She may ask the same club three times in thirty days;
  the count is in the audit log of the club, so deleting the question does not start it again.
- A confirmation keeps the name of the club, the months and the name the club had for her, also if the club goes away.
  The club cannot take it back; she can delete it at any time. If she was in when it was given, the first time she
  leaves puts the end by itself; coming back later is another job, that nobody has said yes to, and the question about
  it starts the day she came back. Both may be confirmed, each one as its own entry; a time that is over and was
  deleted cannot be asked about once she is back.
- On her curriculum the confirmation has a mark of its own and, when she shows another name, the one the club said.
  Her own texts cannot say "confirmado por".
- **Only a club that Zaltyko has checked** may be asked. `club_checks` has one row per checked club, set by the super
  admin in `/super-admin/fundadores`, with the name that was looked at: a club that changes its name has to be checked again
  before it can answer, and the panel says so. Taking the check away also takes back what that club confirmed.
- **Private by default.** Showing it to clubs or to everybody is a second switch,
  `ZALTYKO_COACH_PROFILE_SHARING_ENABLED`, which waits for the legal text.
- **No files are uploaded.** The certificate about sexual offences is asked for and kept by each club
  (LO 8/2021, art. 57); her profile says so and never says that she has it.
- The curriculum is a page made to be printed or saved as PDF by the browser. No file is kept.

### 8. Switches and order

`ZALTYKO_COACH_ACCOUNT_ENABLED`, off, plus the exact tables, checked as `user_notices` does. Without both: the
routes answer 404, the sign-up shows no coach and everybody enters as today.

| Slice | What | SQL |
|---|---|---|
| A | Sign-up, entry, library, plans, printing | `coach_accounts`, `coach_plans` |
| B | Profile, curriculum, confirmation by a club | `coach_profile_entries`, `club_checks` |
| C | Her plans in the sessions of a club | none |
| D | Rhythmic elements, in batches Elvis reviews | seeds of the catalogue |

## Before switching it on

Threat model of 2026-12-24 (agent `threat-modeler`, read-only). What slice A already includes is above. Still open:

- **An email registered by somebody else.** *Answered by ADR-0037.* Whoever registers with the email of another person keeps his password if
  she opens the confirmation link, and would enter her club if she is invited later. It exists today for every
  sign-up; an open sign-up for coaches makes it likelier. Accepting an invitation with a password account older
  than the invitation has to ask for a new proof. It is a change of its own, before this switch.
- **The terms** speak only of organizations. They need the text about a person's own account (Elvis's lawyer).
- Captcha and limits of the sign-up in Supabase, which is where the form goes.

Slice B has what its threat model asked for: only checked clubs, never one's own job, dates of the club and not of the
person, the word "verified" nowhere, and no trace of an account in a club until she asks. Before **sharing** a profile:
a report button, takedown, `noindex` and an address that can be withdrawn. None of that exists, and neither does the
sharing.

## Consequences

- When she asks a club, it leaves a trace there: the audit log of the club says who asked, what was answered and by
  whom, and it stays when she deletes her space. The bundle of the club counts that log and never names her profile.
- Paper can be edited: the curriculum says who said each thing, and does not claim to be a proof.
- The library of elements stops being only for clients. Its texts are ours and its data files are already in the
  public repository, so the limits per person protect the service, not a secret.
- She can erase her space herself. Her login and her clubs stay.
- A coach account costs almost nothing: text in two tables. It is free, as Elvis decided.
- Deleting the account in the app (phase 0) will delete all of this by cascade, `suspended_at` included: that
  change has to refuse, or remember, an account that Zaltyko stopped.
- Whoever the super admin suspends (`profiles.is_suspended`) cannot use this space either: that mark does not end
  the session, so every call asks for it.
