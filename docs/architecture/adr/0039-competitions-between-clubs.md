# ADR-0039 — What a competition between clubs needs

- **Status:** asked for by Elvis on 2026-12-28 («Investiga cómo es que se suben y se publican las competencias de gimnasia en todos los países y
  aplícalo»). It grows ADR-0038, which left order, scores and rankings out. Off, with the same switch and the same SQL candidate.
- **Related:** ADR-0038 (who sees what), `docs/research/competitions-by-country.md` (what was found, with its sources).

## Context

Everywhere it goes the same way: somebody publishes a call, **clubs** (never families) enter their gymnasts until a day, then there is a draw with
hours, and then results by category. What changes from one country to another is the detail: phases, federation numbers, how many judges, music. There
is no open format to exchange any of it, and official competitions stay in the system of each federation. A friendly or a trophy of a club is run today
with a PDF, an Excel by email and a WhatsApp group.

## Decision

0. **Artistic and rhythmic are not the same, and neither are the countries.** Each event says its discipline (women's artistic, men's artistic, rhythmic, or none
   for a show). From it come the apparatus, in the words of the country of the club that organises; what a team is; how the day runs; and, in Spain, the
   categories of the federation of that season to choose with a press, with their years and what each one does. Only lists that have been read in the rules are
   offered: Mexico has its words and not yet its lists.
   - *Artistic*: each category rotates in as many groups as she says, each from another apparatus. A team is a sum: the best scores of each apparatus, three
     unless she says another number.
   - *Rhythmic*: one at a time, routine by routine. A group is one entry: one number, one score and, if she wants, its own price. A gymnast may go alone and
     in a group, and counts once for the limit of her club.
1. **The call.** The event keeps being one page behind a link. Added: what is scored in each category (its programme, up to eight lines: apparatus or
   routines), whether each club brings a judge, and a list of headings to fill in (rules, awards, music, insurance, photos) for what does not need a
   field. It prints as a sheet.
2. **Judges.** If the event asks for one, each club writes who it brings and her level. The organiser sees which clubs have not said it.
3. **Teams and groups**, as in point 0, by a name that the club writes: «Conjunto A».
4. **Order of passing.** The organiser gives each category a day and an hour and draws it. The draw is by chance (`crypto`), by category, and a group is
   one. She may move somebody and draw again until she publishes it. After that a withdrawal leaves its number empty, and who is accepted later goes last.
5. **Results.** One person types the score of each gymnast in each line of the programme. The total is the sum. Equal totals share the place and the next
   one is skipped (1, 1, 3): the rule is written on the sheet, and it is not called official. A category may give no places: several countries do not
   rank the little ones.
6. **Who sees it.** Nothing of the order or the results is seen by anybody else until the organiser publishes each one. Then **a club reads only its own
   gymnasts**: when they pass, their scores and their place. The names of the others are never sent to it. The organiser has the whole
   list, on paper too, which is what is read out on the day. There is no public page of results: they are names of minors, and the Spanish authority has
   already ruled against publishing them without consent.
7. **How long.** Thirty days after the event the names go away and the scores are deleted.

## Consequence for ADR-0038

A club that goes learns, when the order is published, how many pass in each category where it has somebody («sale en el puesto 3 de 12»). It still never
learns which clubs come nor the name of anybody else.

## Left out

Paying, tablets for judges, panels and averages, calculators of difficulty, music files, finals, live scores, a public calendar and
federation systems. Music comes first if clubs ask for it: rhythmic needs it.
