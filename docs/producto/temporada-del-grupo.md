# The season of a group

Elvis asked on 26 December 2026 for the whole season to be carried, not only one class. He tried the first version in staging on
the 27th and turned it down: it has to come from **what the programme of each country and federation asks for**, and it did not look
professional or technical. The same day he saw a new sample made from the official programme and said «sí, sustitúyela». This is it.

There are two kinds of season, by the level that she says:

| Who | What she gets | From |
|---|---|---|
| Little ones and beginners, who do not compete | A year by exercises, in plain words, as in the first version | The library of «Prepárame la clase» (`preparar-la-clase.md`) |
| Women's artistic, Base 1 to 10 | A macrocycle: periods, mesocycles, kinds of week, volume, intensity, doses, controls | The women's artistic technical programme of the RFEG for 2027 |
| Men's artistic, Base 1 to 5 | The same, with six apparatus and no dance | The men's artistic technical programme of the RFEG for 2027 |
| Any level of any country, written by the club | The same, with the elements that she takes from the library | Her own document |
| Rhythmic of Mexico, seven classes and four groups | The same as rhythmic in Spain | The national competitive programme of the FMG, 2025–2028 |
| Rhythmic, six Base categories, alone and in a group | The same, by barre, body, apparatus, what the five do together and the routine | The technical requirements, rules and apparatus of rhythmic of the RFEG for 2027, and the FIG Code for juniors |

On 28 December Elvis asked for the last two, and for the general and the special physical preparation to be looked at again.

It needs `ZALTYKO_GROUP_SEASON_ENABLED=true`, `ZALTYKO_CLASS_BUILDER_ENABLED=true`, `ZALTYKO_NEW_UI_ENABLED=true` and the table of
`docs/deployment/candidates/20261227160000_group_seasons_candidate.sql`, applied only in staging. Without any of the four nothing
of this is seen. **Off in production.** No AI and no cost.

## The macrocycle: what she sees

- **`/owner/attendance/temporada`**, from Club and from the plan of a class. The heading says whether the requirements of the level
  arrive by the main competition; under it, the D score that is being prepared and the hours.
- In the week of another competition, what will not be there yet that day, and what to do about it.
- **Plan gráfico**: a column for each week with its month, period, mesocycle, content, competitions, kind of week, volume in
  elements, intensity and share of physical, technical and artistic work. With the arrows of the keyboard too.
- **The week, by sessions**: warm-up, two or three apparatus with their elements, phase, sets and repetitions, whole and half
  routines, artistic work, strength, and the landings of the day against their limit. On a phone, one day at a time.
- **Physical preparation of the year**: a line for coming back, general, special, competition and rest, with how much of the strength
  is general and how much special, the sets and repetitions of each, and the physical tests of the FIG.
- **What is prepared in that period**, folded: physical, technical, artistic, tactical, psychological, theoretical and prevention.
- **The requirements by apparatus**, as the programme numbers them (R1 to R4), with the number and value in the FIG Code, heights,
  bonuses and penalties. Each element has its mark from 0 to 4 (FIG scale) and its weeks. The mark is what the plan foresees until
  she marks it. Where the programme leaves the element open she picks it from the Code.
- **Controls and competitions**, and where each rule comes from: what a document says and what is only ours.
- **Print or PDF**, in A4 landscape.
- **In the plan of a class**, the session of that day. «Usar la sesión del macrociclo» puts it in the form, part by part; nothing is
  kept until she saves it.

## The competition routines

«Los ejercicios», in the season of every women's group from Base 1 to 10 (`?ver=ejercicios`); men's and rhythmic do not have it yet. Elvis saw a private sample first and said «sí,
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

| Country | Women's artistic | Men's artistic | Rhythmic |
|---|---|---|---|
| Spain | Base 1 to 10, from the RFEG | Base 1 to 5, from the RFEG | Six categories, alone and in a group, from the RFEG |
| Mexico | Levels 1 to 10, FIG and Xcel by name, with our list | Levels 1 to 10 by name, with our list | Seven classes and four groups, from the programme of the FMG; N1 to N4 by name, with our list |
| United States | Levels 1 to 10 and Xcel by name, with our list | Levels 3 to 10 by name, with our list | Levels 3 to 8 and three groups by name, with our list |
| The rest | The classes of the FIG, P1 to HP4, with our list | The same | The same, alone and in a group |

**Why the list is ours.** What the levels of USA Gymnastics ask for (also used by Mexico, Colombia, Canada, Peru, Venezuela, Chile and Costa
Rica) cannot be copied nor summarised without its written permission (ADR-0029). Elvis decided on 29 December 2026 that no permission is asked for, and
that the levels had to come filled in all the same. Names, ages, the score to go up and dates are facts: those are in
`country-levels.ts`, with the page of who publishes them, and `tests/group-season-countries.test.ts` does not let anything else in. Planning a club
in Mexico with the Spanish levels was one of the faults of the first version.

**The list of each level** (`starts.ts`): ten steps for each sport, one for each point of our scale, all of them different and each one going on from the
one before. They are made with two things of the age group programme of the International Federation (edition 1, 2021), which is free and says of itself that it can be
recommended to every coach and federation: what each class asks for on each apparatus (`fig-classes.ts`, SOURCED, in our words and with its page) and
the order in which things are learnt (its skill acquisition profiles). Which elements exactly, and which class each level is like, is OURS. Whoever writes or
changes a list never looks at a level of USA Gymnastics to do it. Each apparatus shows under its name what the FIG asks for in the class that is nearest, so
that the coach has something official to compare with besides her own rules, and `tests/group-season-fig-classes.test.ts` holds that the list has it.

What a group brings to a point of the scale is what the lists before it have asked for, and nothing else. A few things take more than a season with the
hours that a group like that trains (`SLOW`): the plan says so, there is another one beside them to compete with, and the next year goes on from where they were.
What turns over in the air is learnt on the floor or on the trampoline before it is a dismount; a vault asks for its way in, and a twist for the
straight salto (`stepsBefore` in `library.ts`). These came out of a head coach's eye reading the thirty lists cold on 29 December 2026: three faults of safety and
fourteen of order, each now a rule and a line of `tests/group-season-own.test.ts`. Another reader checked every sentence of `fig-classes.ts`
against the three manuals: nineteen of seventy-one were corrected. **Still open:** no real coach has read them.

**The club makes it its own** (`own.ts`): she takes out what her rules do not ask for and puts in what is missing, from the library. It is done once: the
next group of that level, in the same site, begins with the list that the first one has already changed (`written` in `season-service.ts`, read
from the seasons of the other groups; nothing new is stored). The screen says whose list it is: «de Zaltyko, sin cambiar todavía» or «de vuestro club». It has no page of
competition routines: those are judged by what the RFEG asks for. Everything else is as in the other levels: steps before, weeks, doses, limits.
Under the age at which the FIG recommends competing (7 in women's and rhythmic, 8 in men's), the season says so.

**The rhythmic programme of Mexico** (`programme-mexico.ts`) is the federation's own, not of USA Gymnastics: how many difficulties, up to what value,
risks, apparatus difficulties, exchanges and collaborations of each class and group, and with free hands on their own count. The apparatus are those
of the games of CONADE for 2027 and of the national calls of 2025, and the form says that they change each year.

Another reader checked every number, age, score and date against its document on 29 December 2026: four were wrong and ten were said by no document, and
all of them were corrected or taken out. A head coach's eye read eleven whole plans, and each fault is now a rule and a line of a test: what they
get down with, the leap and the turn, the vault of the competition in its week, an easy week that is easy, a competition just after a holiday, and few
repetitions of what is hard strength.

The apparatus are called as the federation of the country writes them, with the same words as the events between clubs (`appWord` in `words.ts`): in Mexico,
«Viga de equilibrio», «Barras asimétricas», «Caballo con arzones» and «Anillos». The names of the elements are still the ones of Spain.

The holidays that the form proposes are those of each country: in Mexico, the ones of the school calendar of the SEP; in the United States,
Thanksgiving and the winter break.

## The library of elements in the season

- **From the season to the library.** The number of an element in the Code opens its card, with its picture, its description and how it moves.
  «Añadir de la biblioteca», in each apparatus, puts any of the 1,440 elements in the plan, also in the levels of a federation: there it is marked «Tuyo» and
  comes after what the level asks for. «Quitar» takes it out.
- **From the library to the season.** The card of an element, in `/owner/skills/biblioteca`, offers the groups of that sport that prepare a competition; the
  season of the one she chooses opens with the element and one button to put it in.
- `library.ts` gives each element its steps before, its family, how long it takes and whether it lands: from the apparatus, the group and the value,
  OURS. An element that the season already knew is the same one, with its own steps (`knownAs`).

## What is stored

Only her answers, in `zaltyko.group_seasons`: one row for each group, with a revision. The plan is made again from them every time
it is opened, so a better rule reaches every group without a migration. `rules` is the version of the answers, not of the rules.
No gymnast is in it: how many they are, the age of the youngest and what nearly all of them do, never who.

- `controls`: what she marked and the day. It counts from that week on, and the weeks behind do not change.
- `exercises`: in rhythmic, the apparatus of the routines that they prepare, four at most, which are those of the all-around. Always empty in artistic.
- `own` and `asks`: of a level with a list of ours or of the club, its name and point of the scale, and its elements; in the levels of a federation, `asks` is what she adds.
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
- Same access as the plan of a class: the direction, and the coach in her site. A group sees the levels of its sport: rhythmic the
  categories, and artistic women's and men's, because a club does not say which one a group is. A level of another sport is refused.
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

## Men's artistic

`programme-men.ts`, `code-elements-men.json`. Five levels, four sections of one point on each apparatus, one vault, and the bonuses.

- With six apparatus, two or three each day, and never two alike (falling, holding, hanging) on the same day when it can be helped.
- The levels go up by ladders, all OURS: tuck, pike and layout before the vault of the level; the round-off before the handspring; a
  quarter turn onto high mats before the Tsukahara; the salto on the trampoline before getting down with it from a bar or from the rings;
  the double into the pit before the double; the half twist before the whole one.
- **The first level has no salto dismount in the plan**, although the programme gives a bonus for it: that day is for the coach to say.
- A bonus is started only if it can be there with everything that goes before it. The longest run of circles has the short ones inside.
- What turns over twice counts two landings, and is done six times a day at most.

## Rhythmic

`programme-rhythmic.ts`, `micro-rhythmic.ts`, `code-elements-rhythmic.json`.

- SOURCED, Laffranchi (2005) and Monteiro (2000): the barre opens the class; the routine is made first, then come its parts, its halves
  and the whole one; a whole one with too many mistakes does not count, five and then three.
- The elements of the apparatus are «Base». «DA» is only what the Code calls an apparatus difficulty (page 56): one element with two
  criteria, or a catch from a high throw with another element and one criterion. A group has none of its own.
- Whole routines go up: one of each in the first week, two in the second, and then a hard day and an easy one. After a holiday, parts,
  then halves, then whole ones.
- In a group, the exchanges begin in pairs and are there before the first whole routine; together at least twenty minutes of a class of
  two hours. The reserves learn two places.
- Who competes with free hands handles rope and ball every day, and nobody judges it.
- One group has one season at a time: alone until April and in a group until November are two, one after the other.

**The leaps of a day** (since 29 December 2026) have the budget that landings have in artistic: four for each year of the youngest, fewer in an easy week and
after a holiday. What is drilled counts to both sides, and so do the routines, their parts and the diagonals; ankle hops do not. Over it, what they already do gives
way first, then the leap is marked without height, and there is no bounding in the physical part. Before this, a class of eight-year-olds came to 84. OURS: no
document gives a safe number; the only count found is of artistic gymnasts of about 16, 105 in a class on average ([Zhou and Yang, 2025](https://doi.org/10.3389/fphys.2025.1645514)).

## The physical preparation

`physical.ts` and `guide.ts`. In every class: three exercises of prevention in the warm-up, strength and flexibility after it.

- **General**, the whole body; **special**, what the elements of those weeks ask for, each with its reason. SOURCED: half and half out of
  season, 70 % special once it begins and 80 % when they compete (Tilley), and more general the less they have been training (Russian
  standard for artistic, order 1136 of 2025). OURS: how the two are put together.
- SOURCED: sets, repetitions and rest of the NSCA (2009) for who starts, for who has some years and for who trains a lot. In rhythmic
  nobody goes past the second. OURS: which line is theirs.
- SOURCED: the exercises change with each mesocycle; an easy week has the same ones with a set less; in the week of a competition, two
  short sessions at most (Gymnastics BC, 2020). OURS: none in the three days before, and that class is shorter and says so.
- Arms, legs and trunk in every class of strength, and the back not every day. At eight nobody does what hangs or holds the whole body
  more than six or eight times, and with help.
- SOURCED: stretching after the class, three times thirty seconds (Donti, 2021); before what jumps, moving (Di Cagno, 2010).
- The day of the tests they take the place of the strength.

`tests/group-season-men.test.ts`, `-rhythmic`, `-physical` and `-sports-ui` hold all this. Two cold readings with the eye of a head coach
of each sport, done by Claude and not by a coach. What was read is in the notes of the research, with its pages. **Nobody who coaches
men's or rhythmic has reviewed it yet.**

## The rules of who does not compete

`buildSeason` in `src/modules/group-season/domain/season.ts`: steps before each element (`before` in the library), at most three new
things at once and one of them upside down, weeks that go up and then an easy one, nothing new after a holiday, what comes out comes
back in turns, and the little ones by blocks of about eight weeks. `tests/group-season.test.ts` counts it from the outside.

## Not here yet

Vía Olímpica 1 to 10 (pages 17 to 26 of the same document), the programmes of other countries that do publish their own, each
gymnast on her own (also her routine), music and choreography, a season for the whole club and gymnasts of four. Of men's: Vía Olímpica and
the routines. Of rhythmic: Absoluto and 1ª categoría, the routines, two seasons at once for the same group, and beginners.
