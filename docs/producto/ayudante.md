# The included assistant

Phase "IA" of the plan Elvis approved on 23 December 2026, door 1. **On in production since 25 December 2026, only the buttons and the notice**; off in the code by default: it needs `ZALTYKO_ASSISTANT_ENABLED=true`,
`ZALTYKO_NEW_UI_ENABLED=true`, the key of its provider and the candidate
`docs/deployment/candidates/20261224160000_assistant_candidate.sql`. Without all four, `/owner/ayudante` answers 404 and its
routes 503. Decisions: ADR-0035. Risks: `docs/security/ai-assistant-threat-model.md`.

## What it does

1. **Preguntar.** Four questions as buttons: who has not come for two weeks, today's classes, unpaid fees and who asked for a
   trial. She can also type it. A coach only has today's classes; fees are for owner and administration.
2. **Escribir un aviso.** She tells it as it comes, it writes title and text, she corrects and takes it to Avisos.
3. **Ordenar una lista.** For the lists the usual reader cannot manage. It gives a table to take to "Pega tu lista", where the
   usual preview and confirmation wait.
4. **Nota de una gimnasta.** Two words from the hall become a note the coach corrects and saves. It is born "Solo equipo".

**First release: only the buttons and the notice.** Typed questions, lists and notes need `ZALTYKO_ASSISTANT_NAMES_ENABLED=true`,
because they send names of minors and their assessment leaves a high risk. It stays off in production
(`docs/legal/borradores/evaluacion-ayudante-primera-version.md`). A photo of a list needs that flag and
`ZALTYKO_ASSISTANT_PHOTO_ENABLED`.

## Rules

- **The owner turns it on** for the academy, after reading what leaves and who gets it. Owner or administration turn it off.
- **It saves and sends nothing.** Every proposal goes through the screen that already did it.
- **Nothing that is stored leaves**, only what is typed there, without the phones, e-mails, addresses, documents and birth
  dates it recognises. In a notice, the names the club has stored are hidden too. Other names that are typed do leave, except the
  gymnast's in a note.
- **No health.** A notice, a note or a question that speaks of an injury, weight or an illness is refused, and that line of a
  list stays here. It is a filter of words and misses some (`scripts/assistant-eval/health.ts`).
- 200 uses, and 1 $, a month per club. Uses that failed count too. The question buttons use no model and do not count.
- **A notice says it was written with AI**, in its last line. Claude's own text watermark goes in it too.
- What it says can be wrong: the screen says so, points at numbers nobody gave and at lines that gave no gymnast.

## Which model, and why

`scripts/assistant-eval` sends 32 invented cases (12 lists, 7 notices, 7 questions, 6 notes) through the same requests and
checks as the application, and marks each one by what a careful person would write. Measured on 2026-12-24:

| Model | Lists | Notices | Questions | Notes | Perfect cases | 200 uses |
|---|---|---|---|---|---|---|
| Haiku 5.5 (two passes) | 97 % | 96–100 % | 100 % | 96–97 % | 29 and 30 of 32 | 0.04 $ |
| **Sonnet 5.5** (four passes) | 100 % | 100 % | 100 % | 100 % | 32 of 32, four times | 0.45 $ |
| Opus 5.5 (one pass) | 100 % | 100 % | 86 % | 100 % | 31 of 32 | 0.70 $ |

- Haiku wrote «todavía va por detrás de sus compañeras Carla y Julia» in the note of another girl. That is why it is not used.
- Opus failed one question because it added a sentence before the JSON, which structured outputs would prevent.
- **With the real provider** (2026-12-24, Anthropic's API in the United States, structured outputs, one pass): Sonnet 5.5 got
  32 of 32, 0.48 $ per 200 uses and 1.8 seconds per answer. The table above ran with the Claude CLI and a request in words
  for the shape. Repeat it with `bash scripts/assistant-eval/staging-key.sh`. The photo has not been measured.

An early pass found a real error: the day of a WhatsApp message came back as a birth date. Chat stamps are now removed first.

## Where it is

- `src/modules/assistant/domain/`: switch, caps, masks, prompts and checks. Pure.
- `src/modules/assistant/application/`: `tools.ts` (the closed list), `storage.ts` (acceptance, purses, audit), `model.ts`
  (the only one that talks to the provider) and `answers.ts` (the fixed questions).
- `POST /api/v1/owner/assistant/{list,photo,notice,question,progress_note}`, `PUT` and `DELETE /api/v1/owner/assistant`.
- `src/app/owner/ayudante/page.tsx` and `src/components/assistant/`.
- Tests: `tests/assistant-pg.test.ts` (two academies, disposable PostgreSQL) and `tests/assistant-{domain,model,routes}.test.ts`.

## To turn it on, first in staging and with invented data

1. The list "Before turning it on with real clubs" of the threat model. Staging with invented data only needs the key
   (`scripts/assistant-eval/staging-key.sh`). The SQL and the flag are in staging since 2026-12-24 and in production
   since 2026-12-25, each with its own key (`staging-key.sh produccion`).
2. Publish the code with the flag off.
3. Check the hash (`node scripts/candidates/verify-candidate-hashes.mjs`) and apply the candidate.
4. Set the key and the flag, and publish again. To go back, remove the flag: the tables can stay.

It is in the menu, inside Club, and Avisos has a link to it (`src/modules/assistant/application/menu.ts` says for whom).

Not done yet: a button inside "Pega tu lista" and the gymnast's record (`src/components/club/`, busy with another
change) and the phone app. Until the first one, a list and a notice are copied by hand.
