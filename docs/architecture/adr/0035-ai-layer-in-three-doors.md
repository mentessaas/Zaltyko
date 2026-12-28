# ADR-0035 — The AI layer: three doors, and what each one may see

- Status: accepted. Door 1 is on in production since 2026-12-25, only the question buttons and the notice
  (`ZALTYKO_ASSISTANT_ENABLED`). Doors 2 and 3 are only designed.
- Date: 2026-12-24.
- Related: ADR-0001 (one organization per academy), ADR-0021 (legacy helpers),
  `docs/security/ai-assistant-threat-model.md` (ids A1 to C9), `docs/producto/ayudante.md`.
- Replaces: the MiniMax routes and library of March 2026 (`src/app/api/ai`, `src/lib/ai`), removed in the same change.

## Context

Elvis asked on 2026-12-23 for AI inside Zaltyko, by API or MCP, where each owner can bring their own and nobody sees another
club's data. The plan he approved has three doors, in order: (1) an included assistant, on Zaltyko's key; (2) a connector for
the person's own Claude; (3) the academy's own API key.

- Users are not technical. The data is mostly about minors. There are no active clubs yet.
- The server connects with a role that skips RLS, so server code is the only boundary between academies.
- The old AI code sent names, ages and assessment notes to another provider, had an address that an environment variable
  could change, and asked nobody. Production has no key for it (variable names checked on 2026-12-24): its chat bubble, still
  mounted on the old `/dashboard`, only answered fixed sentences.

## Decision

### 1. For the three doors

1. **The academy is never said by a model.** It comes with the session (or the connection) and is believed after
   `resolveOwnerScope` finds the person there. No tool has an argument for it, no schema a field, no prompt a mention.
2. **A closed list of tools, each on top of a service that already exists**, with that service's own checks. No SQL from a
   model and no generic "read this table".
3. **The same doors as the screens.** Coaches never see fees: the question is not offered to them, is refused if the model
   answers it, and the service refuses it too. Families have no membership, so they have no access.
4. **It proposes, a person confirms.** No tool sends, charges, saves or deletes. What it proposes is sent or saved with the
   route that already did it, which authorizes again.
5. **The least about minors.** See decision 2.4.
6. **Off until the owner accepts**, with the text on the screen, its date, its provider and whether photos go. Any of them
   changing is another acceptance. The owner, or an administrator with every site, turns it off at once.
7. **Two lines in the audit log per use**, before and after, with the tool, the model, tokens, cost, outcome and the
   provider's request id. Never a text or a name. If the first line cannot be written, nothing is sent.
8. **Caps and stops.** 200 uses and 1 $ per academy and month; a monthly purse for clubs that pay (20 $) and another for those
   that do not (10 $). The most a call can cost is set apart before it, and given back after; ten uses a minute per person. Four stops: the flag, the
   key and its limit at the provider, `suspended_at` for one academy, and the owner's own switch.

### 2. Door 1, the included assistant

1. **The model has no tools, no memory, no database and no network.** One request, one answer with a fixed shape, checked
   again by the server. Whatever it is told to do, all it can return is a text, a list or the name of a question.
2. **Five tools**: `list`, `photo` (own flag), `notice`, `question`, `progress_note`.
3. **`question` never shows the model an answer.** It says which of four fixed questions was asked; the server reads and
   paints. The usual ones are buttons that use no model.
4. **What leaves** is what the person types on that screen, after:
   - phones, e-mails, bank accounts, identity numbers and, in lists and notes, addresses and full dates become marks that the
     server puts back;
   - the club's name and the gymnast's are never sent in a notice or a note;
   - a note or a question that speaks of health, weight or an injury is refused, a notice asks first, and a list loses that
     piece of the line;
   - **nothing that is stored goes with it**: neither objectives nor what others wrote about her. This also closes the door
     to orders hidden in a stored note.
   - Names in a pasted list do go: reading them is the job. The person confirms the legal basis before, not only on saving.
5. **What comes back is not believed.** A gymnast whose name is not in the text is left out. A birth date is kept only on the
   same line as the name, and once. A link, phone, e-mail or account that she did not write stops the draft. Numbers nobody
   gave are pointed out. It is shown as plain text in fields she can edit.
6. **The provider is Anthropic, in the United States.** Elvis chose it on 2026-12-24, shown it against Claude on Amazon Bedrock
   in Stockholm. Anthropic's own API has no European region, so this is an international transfer of data about minors, and it
   is the documented exception that `docs/privacy/regiones-de-datos.md` asks for:
   - every call is pinned to the United States (`inference_geo: "us"`, 10 % dearer): by default it could run in any country;
   - texts are deleted within 30 days, or up to 2 years if its systems flag one as abuse, and are not used for training;
   - for a customer in Spain the contract is with Anthropic Ireland, its commercial terms include the processing agreement,
     and the transfer rests on the EU standard contractual clauses (modules two and three).
   Bedrock stays in the code as the way out if the lawyer or a club says no: one variable, and every owner accepts again. An
   unknown name turns the assistant off.
7. **The model is Claude Sonnet 5.5**, effort low. On 32 invented cases: Sonnet 128 of 128 in four passes, Haiku 5.5 59 of 64 in two. Opus 5.5,
   once: 31 of 32, at 1.6 times the cost of Sonnet. Haiku named two other girls in a note about one. A full month (200 uses) costs
   about 0.45 $ per club, plus 10 % for staying in one country. Sonnet 5.6 costs the same and has not been measured. Opus 5.6
   requires that texts are kept 30 days for review.
8. **The photo waits.** It cannot be cleaned on the server: only its metadata can. The browser redraws it, she covers what is
   not a name or a group, and the server takes only a plain JPEG. It has its own flag and needs its own assessment.
9. **Storage**: `zaltyko.assistant_settings` (one row per academy) and `zaltyko_domain_private.assistant_budget` (the purses,
   of no academy). Candidate `docs/deployment/candidates/20261224160000_assistant_candidate.sql`, applied in staging and, since 2026-12-25, in production.

### 3. Door 2, the person's own Claude by MCP (not built)

Opens when door 1 works with real clubs. Fixed now:

1. A new endpoint, not the old `src/app/api/mcp`, which did not check whose academy it was.
2. Signing in with Zaltyko through the OAuth 2.1 server of Supabase Auth. **Its tokens are a whole session**: there are no
   scopes of our own, only a `client_id` claim. Before turning that server on anywhere, every other entry (cookies, `/api`,
   the Data API and Storage) must refuse a token with `client_id`. This is the first piece of work of door 2.
3. One connection is one person and **one** academy, chosen when she consents and keyed by the session of the token.
   Membership, role, sites and acceptance are read on every call, and never above the role she had when she connected.
4. Dynamic registration of clients off: Claude is registered by hand, with its exact return address and PKCE. The audience of
   the token is the address of the connector.
5. Read only, from the same closed list, with its own switch for the owner. **Counts and totals, no names of minors and no
   text written by people**: that Claude is outside our contracts and may also have her e-mail connected.
6. Descriptions of tools are constants of the repository, never built from data.

Point 5 is narrower than "ask about your club from your own Claude" in the approved plan. Elvis decides it before door 2.

### 4. Door 3, the academy's own key (not built)

Opens when door 1 works with real clubs **and** Anthropic has answered whether we may keep a customer's key
(`docs/legal/borradores/pregunta-anthropic-claves-de-cliente.md`, not sent). Fixed now:

1. The key lives in Supabase Vault, one per academy. Two narrow database functions write and use it; nobody else can run
   them. It is never read back: only the last four characters are shown.
2. Only the owner sets it, giving her password again, and every owner is told. Owner or administrator can remove it, and
   removing it deletes it.
3. The address of the provider is fixed. The key never appears in an answer, a log, Sentry or the export.
4. Everything else stays as in door 1: what leaves, who may, the audit log and the checks of what comes back.
5. Built only if clubs ask for it: it means guarding secrets for people who will hardly have an API key.

## Consequences

- With the flag off nothing changes, except that the old chat bubble and its six routes are gone.
- Turning it on for real clubs needs, outside the code: the impact assessment with the transfer to the United States, and
  Anthropic in the legal texts and the list of subprocessors (threat model, B1 to B5).
- What a family asks to erase may still be at Anthropic for up to 30 days. The audit log keeps the request id of each call.
- Today a notice and a list are copied by hand to the screen that sends or saves them, because those screens belong to
  another ongoing change. The button inside them is the next step.
- The masks know shapes, not meanings. A phone written in words, a nickname or an unusual word for an illness can go through,
  and so does the name of a gymnast typed in a notice. The screen says so before the owner accepts.
- If the provider is down, everything still works by hand.
- A use that fails still counts. If the provider answered with an error, it costs nothing; if nobody answered, what it could
  have cost stays charged.

## Alternatives not taken

- **A chat with tools that reads the club.** One request with a fixed shape does the four jobs, cannot be talked into reading
  something else.
- **Sending her objectives and shareable notes as context.** Objectives have no "shareable" mark, and a coach who writes what
  she saw does not need them.
- **Haiku for everything.** Ten times cheaper, but the difference is under half a dollar a month per club, and it named
  other minors.
