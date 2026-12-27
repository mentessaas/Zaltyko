# The season of a group

Elvis asked on 26 December 2026 for the whole season to be carried, not only one class, and saw a sample page the day after.
This is that sample inside Zaltyko: the year of one group, week by week, made by rules from the library of exercises of
«Prepárame la clase» (`preparar-la-clase.md`). Women's artistic, from five years old to Base 3.

**Off by default and off everywhere.** It needs `ZALTYKO_GROUP_SEASON_ENABLED=true`, `ZALTYKO_CLASS_BUILDER_ENABLED=true`,
`ZALTYKO_NEW_UI_ENABLED=true` and the table of `docs/deployment/candidates/20261227160000_group_seasons_candidate.sql`. That
candidate is **not applied** in any environment. Without any of the four nothing of this is seen. No AI and no cost.

## What she sees

- **`/owner/attendance/temporada`**, from two places: Club, in «Los maillots del club», and the plan of a class. The heading
  answers the question that matters: whether everything can be worked before they compete, and if not, what does not arrive.
- **The form.** Who they are, the days, the minutes, how many, the dates, the days off (the usual ones come written: she looks at
  them in her own calendar) and what they already do. The days, the minutes and the gymnasts come from the timetable of the club.
- **The year**, one bar for each week: how strong it is, what it is for and what day it is today. With the arrows of the keyboard too.
- **What the level asks for**, each thing with its month. «Lo pones tú» is what the level asks for and the library cannot teach
  yet: it has its date, and she writes the exercise.
- **Block by block**, with «Ya sale» and «Todavía no». Each tap deals the rest of the year again and says what is lost. What is
  behind is folded.
- **Each class**, as the builder makes it. Only to look at: it is written in its plan.
- **In the plan of a class** of that group, what the season has for that day. «Prepárame la clase» opens with the level, the
  minutes and what has to come out already chosen, and the routine or her own thing goes in the plan as one more part. She can
  change all of it.

## What is stored

Only her answers (`seasonAnswersSchema`), in `zaltyko.group_seasons`: one row for each group, with a revision. The year is made
again from them every time it is opened, so a better rule reaches every group without a migration. `rules` is the version of the
answers, not of the rules: raise it only if the old ones can no longer be read. No gymnast is in it: how many they are and the age of the youngest, never who.

Changed once the year is going, it starts from the Monday of that week (`since`) with what they had learnt until then: the past is
not dealt again. «Ya sale» keeps the day it was said, for the same reason, and what is behind has nothing to mark.

- Same access as the plan of a class: the direction, and the coach in her site. Only groups with a class of women's artistic.
- `PUT` and `DELETE /api/v1/owner/groups/{groupId}/season`, both with `expectedRevision`: two people at once, the second is told.
- The table has forced RLS and no grants: only the server reads it. It goes in the export of the club and is erased with it.

## The rules

`buildSeason` in `src/modules/group-season/domain/season.ts`.

1. Counted backwards from the day that they compete: learning, joining, whole routines, competing, and then going on.
2. An element is never put before what has to come out first (`before` in the library).
3. At most three new things at once, and one of them upside down. Never something new in a week after a holiday or in the last weeks.
4. Weeks that go up and then an easy one, with two thirds of the minutes. The first one and the ones after a holiday are easy too.
5. What already comes out comes back in turns, so that nothing is forgotten.
6. A class is never given goals that the builder says do not fit well in it. What goes besides them has ten minutes kept, if the
   goals still fit.
7. What does not arrive is said, and it is never pressed in.
8. The little ones go by blocks of about eight weeks, one movement each week, and do not compete.

Which of these a page says and which are only ours is on the screen, in «De dónde sale el reparto». What each Base level asks for is
in `levels.ts`, from the technical programme of the RFEG for 2027.

`tests/group-season.test.ts` counts the year of many groups again from the outside. Three cold readings with the eye of a head
coach, done by Claude and not by a coach, shaped the rules. **Nobody who coaches has reviewed it yet.**

## Not here yet

Routines written element by element, more than two competitions, a season for the whole club, each gymnast on her own, men's
artistic, rhythmic, gymnasts of four, and the levels after Base 3.
