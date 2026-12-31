# The rules of each club

Behind `ZALTYKO_CLUB_RULES_ENABLED` (off by default; it needs `ZALTYKO_NEW_UI_ENABLED`). No SQL. Off, everything is as it was.
Code: `src/modules/club-rules/`, `src/components/club/home/RulesForm.tsx`, `PUT /api/v1/owner/club-rules`.

Elvis, 2026-12-31: every country is different, women's artistic, men's artistic and rhythmic are three different things, and whatever Zaltyko
proposes can be changed by the club.

## How it works

Zaltyko proposes and the club changes what it wants, in Club, «Cómo trabaja tu club»: owner, or administrator with every site. Only what is different from
the proposal is kept, so «Volver a lo que propone Zaltyko» is keeping nothing.

| What | Proposed by | What it changes |
|---|---|---|
| The course: when it begins, when it ends, when to ask who goes on | The country, or nobody | The advice of «Tu semana» that depends on the course, and the season of the enrolment |
| The sport of each group | The discipline of the group or its season; «artística» alone is not guessed | Whoever asks for a trial is asked which sport when there is room in several; what to settle before the next course |
| Which advice she wants | All | What is not wanted is not said, in the page nor in the Monday email |

## The course of each country

| Country | Begins | Ends | Ask in (ours) | Read in |
|---|---|---|---|---|
| Spain | September | June | May | As it was |
| Mexico | September (31 August 2026) | July (9 July 2027) | June | [Press, on the SEP calendar](https://www.cronista.com/mexico/actualidad-mx/lo-confirma-el-acuerdo-de-la-sep-el-ciclo-2026-2027-mantiene-185-dias-efectivos-de-lunes-a-viernes-y-concluye-el-9-de-julio-de-2027/) |
| Chile | March (3 March 2027) | December | November | [Press](https://www.calendariochile.com/educacion/calendario-escolar-2027-chile) |
| Argentina | March (most provinces, 1 March 2027) | December, not confirmed for 2027 | November | [Press](https://www.iprofesional.com/actualidad/471649-vuelta-a-clases-2027-las-fechas-de-inicio-que-ya-estan-confirmadas) |

Any other country has none: the club is asked, and the advice that depends on the course is not given until it says it. The enrolment is offered to every
club, so without a course it goes on with the season it always had, from August. Its name can be changed on the screen.

## Where it is kept

One line of `zaltyko.audit_log` for each change (`club_rules.changed`), and the last one counts: who changed what stays written, and no table is needed. A
page that was opened before somebody else's change is refused.

## Not here yet

No coach has read the three sentences of what each sport settles before the next course. Prices, places and activities by sport and country come with their
own phases.
