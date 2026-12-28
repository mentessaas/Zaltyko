# The season of a group

Elvis asked on 26 December 2026 for the whole season to be carried, not only one class. He tried the first version in staging on
the 27th and turned it down: it has to come from **what the programme of each country and federation asks for**, and it did not look
professional or technical. The same day he saw a new sample made from the official programme and said «sí, sustitúyela». This is it.

There are two kinds of season, by the level that she says:

| Who | What she gets | From |
|---|---|---|
| Little ones and beginners, who do not compete | A year by exercises, in plain words, as in the first version | The library of «Prepárame la clase» (`preparar-la-clase.md`) |
| Base 1 to 10 | A macrocycle: periods, mesocycles, kinds of week, volume, intensity, doses, controls | The women's artistic technical programme of the RFEG for 2027 |

It needs `ZALTYKO_GROUP_SEASON_ENABLED=true`, `ZALTYKO_CLASS_BUILDER_ENABLED=true`, `ZALTYKO_NEW_UI_ENABLED=true` and the table of
`docs/deployment/candidates/20261227160000_group_seasons_candidate.sql`, applied only in staging. Without any of the four nothing
of this is seen. **Off in production.** No AI and no cost.

## The macrocycle: what she sees

- **`/owner/attendance/temporada`**, from Club and from the plan of a class. The heading says whether the requirements of the level
  arrive by the main competition; under it, the D score that is being prepared and the hours.
- **Plan gráfico**: a column for each week with its month, period, mesocycle, content, competitions, kind of week, volume in
  elements, intensity and share of physical, technical and artistic work. With the arrows of the keyboard too.
- **The week, by sessions**: warm-up, two or three apparatus with their elements, phase, sets and repetitions, whole and half
  routines, artistic work, strength, and the landings of the day against their limit. On a phone, one day at a time.
- **The requirements by apparatus**, as the programme numbers them (R1 to R4), with the number and value in the FIG Code, heights,
  bonuses and penalties. Each element has its mark from 0 to 4 (FIG scale) and its weeks. The mark is what the plan foresees until
  she marks it. Where the programme leaves the element open she picks it from the Code.
- **Controls and competitions**, and where each rule comes from: what a document says and what is only ours.
- **Print or PDF**, in A4 landscape.
- **In the plan of a class**, the session of that day. «Usar la sesión del macrociclo» puts it in the form, part by part; nothing is
  kept until she saves it.

## The competition routines

«Los ejercicios», in the season of every group from Base 1 to 10 (`?ver=ejercicios`). Elvis saw a private sample first and said «sí,
llévalos» on 27 December. One page for each apparatus, with its D and the sum of the four:

- **Drawn as it is done**: passes on beam, both bars, lines on the floor. **Judged at once**: each requirement with the lines that
  meet it, the eight that count, connections, bonuses, and what is taken from the final score.
- **Base 6 to 10, free**: she picks each element from the Code, its order and what goes without a stop. It starts from a proposal
  made with what the season prepares. «Qué sube la nota» gives up to four changes of one step, each one tried with a tap and undone
  with another. For each line, what is lost if it does not come out.
- **Base 1 to 5, given by the programme**: she says the order where it is free, and what the page leaves open.
- **«Con lo que domina»**: the version for this week, from the marks. What she nearly does is tried or gives its place to an easier
  one. **What flies, turns over or goes through a handstand on bars is never something to try: it stays out until she does it alone.**
- **One mark for each element**, shared with the season. **The vault** of Base 6 to 10 is the one that the season trains; the next one
  offered always keeps the same entry.
- Each apparatus prints on its own, on one sheet in most cases.

Where the programme does not say something, the page says how it is counted here, as a question for her federation.

Code: `src/modules/group-season/domain/routines/` (`elements.ts` and `rules.ts`, what the documents say; `score.ts`, the judge;
`follow.ts`, what cannot follow what; `ideas.ts` and `today.ts`, what is proposed) and `src/components/club/season/routines/`. Sources:
the same programme, the FIG Code 2025–2028 and its help desk. `tests/group-season-routines.test.ts` judges routines by hand and tries
every change that the page can propose. **No coach and no judge has reviewed it yet.**

## Countries

Only Spain has its programme loaded. In the other countries the form says why, and offers no Base level: planning a club in Mexico
with the Spanish levels was one of the faults of the first version. What is of USA Gymnastics (Mexico, United States, Colombia,
Canada, Peru, Venezuela, Chile, Costa Rica) cannot be copied nor summarised without written permission (ADR-0029). The next step
there is that the club writes the requirements of its level once.

## What is stored

Only her answers, in `zaltyko.group_seasons`: one row for each group, with a revision. The plan is made again from them every time
it is opened, so a better rule reaches every group without a migration. `rules` is the version of the answers, not of the rules.
No gymnast is in it: how many they are, the age of the youngest and what nearly all of them do, never who.

- `controls`: what she marked and the day. It counts from that week on, and the weeks behind do not change.
- `past`: when the data change with the season going, what was different until that Monday. The weeks behind are drawn with the
  data there was then, holidays included, and the plan goes on from what they did by then. `buildMacroSeason` joins them. Only moving
  the day the season starts makes it all again, and the form says so. What they were
  learning that week goes on in the new plan; it does not wait for its turn again.
- `routines`: what she changed of the routines, as text of codes (`1.201 2.101+2.202`), and only for the level they are in now. The rest is
  proposed again each time. No new table, no SQL and no switch of their own: they are part of the season. A version of Zaltyko
  from before this one does not know the field: going back to it, a season with routines of hers would have to be prepared again.
- `event` in a competition, and `mainEvent` for the main one: which event between clubs it is (ADR-0041), so that its page can say that the day has moved. The
  plan keeps its own copy of the name and the day, and nothing changes it by itself. As with `routines`, a version from before does not know them.
- They always fit in the 16,000 bytes of the table. After months of marking everything, the two oldest controls become one.
- Same access as the plan of a class: the direction, and the coach in her site. Only groups with a class of women's artistic.
- `PUT` and `DELETE /api/v1/owner/groups/{groupId}/season`, both with `expectedRevision`: two people at once, the second is told.
- The table has forced RLS and no grants: only the server reads it. It goes in the export of the club and is erased with it.

## The rules of the macrocycle

`src/modules/group-season/domain/macro/`: `programme.ts` (what is asked for, as facts and in our words), `macro.ts` (the year),
`micro.ts` (the week), `answers.ts` (what is kept). In each comment SOURCED is a document that was opened and OURS a proposal.

1. Counted backwards from the main competition. Before every other one the load goes down and there are whole routines, and the
   last class a week before is a rehearsal: four apparatus, with somebody who scores.
2. No element is started before its steps have a 3 out of 4, and only in an ordinary week: not in a hard or an easy one, nor just
   back from a holiday, nor once there are whole routines. At most two that turn over in the same week.
3. What the level asks for goes first on its apparatus; then a dismount that is missing, a bonus and the next level, and only if they
   can be there in time.
4. In the week of a competition, only what was in the rehearsal, vault included, and never a vault that she has not marked. The last
   class before it is an hour, the four apparatus once.
5. After ten days without class, the first two classes on each apparatus have no saltos, no whole routines and nothing new that
   lands. In the first two weeks of the season, neither.
6. A limit of landings for each day (four for each year of age, less in easy weeks and coming back) and for each week (a third more
   than the hardest of the three before). A new element that lands, never two days in a row.
7. Nothing that lands goes in a routine without having been drilled in the seven days before.
8. The help, the high beam and the landing on the floor are never decided by the calendar. What the plan takes for learnt and she has
   not marked goes only in the routine of who has it, and the new vault does not take the place of the one before until she marks it.
9. What does not arrive is said, with what is lost.

`tests/group-season-macro.test.ts` counts hundreds of plans again from the outside, and checks the programme against the template of
the club and the elements against the library. Six cold readings with the eye of a head coach and of a judge, done by Claude and
not by a coach, shaped the rules: each finding is a rule and a line of that test. **Nobody who coaches has reviewed it yet:** how long each element takes, the doses, the limit of
landings and the order of the elements are ours.

## The rules of who does not compete

`buildSeason` in `src/modules/group-season/domain/season.ts`: steps before each element (`before` in the library), at most three new
things at once and one of them upside down, weeks that go up and then an easy one, nothing new after a holiday, what comes out comes
back in turns, and the little ones by blocks of about eight weeks. `tests/group-season.test.ts` counts it from the outside.

## Not here yet

Vía Olímpica 1 to 10 (pages 17 to 26 of the same document), the requirements written by the club for the other countries, each
gymnast on her own (also her routine), music and choreography, a season for the whole club, men's artistic, rhythmic and gymnasts of four.
