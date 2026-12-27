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
gymnast on her own, routines of composition from Base 9, a season for the whole club, men's artistic, rhythmic and gymnasts of four.
