# «Prepárame la clase»: a class made from the library of exercises

Elvis asked on 26 December 2026 for help to prepare classes, from the most basic to the most professional, with everything
taken from a library so that nothing is made up. This is the first piece: one class, women's artistic, from five years old to
the first competitions. **Off by default and off everywhere**: it needs `ZALTYKO_CLASS_BUILDER_ENABLED=true` and
`ZALTYKO_NEW_UI_ENABLED=true`. No SQL, no AI, no cost, and nothing leaves the browser until the plan is saved.

## What she sees

- **In the plan of a class** (`/owner/attendance/plan`) and **in her own plans** (`/entrenadora/planes`), «Prepárame la clase».
  Only where women's artistic is trained.
- She says who they are and what has to come out today: one thing in a short class, two from 50 minutes, three from 90 (never
  three with the little ones). The minutes and the gymnasts come from the class and can be changed.
- The class is there at once and changes with every tap. Each exercise opens: how it is done, what to watch, the usual fault,
  where her hands go, the material and the page that it comes from. «No, este no» takes it out and something else takes its place.
- «Ponerlo en el plan» writes it in the usual form. Until she saves, nothing is saved, and she can change it like any plan.
- **«Cómo se hace»** is in every part of a saved plan that names an exercise of the library, whoever wrote it. It looks for the
  name in the text (`exercisesIn`): if she rewrites it, the button goes. No link is stored.

## The library

`src/modules/class-builder/domain/exercises.ts`. 50 cards, with the pattern of ADR-0029: the facts come from the cited page and
the words are ours. No sentence and no drawing of a manual. **An exercise without a page has no card.**

- **How many goes** is almost never in a manual: it is a proposal of Zaltyko, and the screen says so. `ours` marks any other
  thing that no page says.
- `hands`: she holds them, until it comes out or always. `near`: nobody is held, but it is not done without her next to it
  (hanging, flying, and upside down in the first two levels). `near` is our own caution, not of the manuals.
- `before`: what has to come out first. A goal takes it for granted, and the screen says which ones.
- Still missing, because no manual was found: the forward roll on beam, the walkover, the handspring vault and joining two
  elements. A coach has to write and sign those. With a page and not written yet: the full turn, the split leap, the jump with
  half a turn, the squat on, the forward roll down from the bar, and the arabesque.
- Nobody who coaches has reviewed the cards yet. Elvis accepted them as a start: «Se pueden mejorar pero avancemos con eso».

## The rules

`buildClass` in `src/modules/class-builder/domain/build-class.ts`. In this order: warm-up; for each goal, the steps before it
that everybody can do at once and then the goal with her while the others go round a circuit; strength in a long class; calm end.

1. **What needs her is only ever with her.** The others never hang, fly or need hands.
2. **No step after the exercise that it leads to**, and never from the warm-up straight to a goal.
3. The step before the goal is remembered with her, at least twice. If there is no time for that, the last goal that she chose
   waits for another day and the class says so. With only one goal left it says «Va muy justa».
4. No more goes than a card says. Shapes and walking on a line may come back, up to twice and four times that.
5. While some load the arms, the others work the legs, and the other way round.
6. Turns of at most 10, 12 or 15 minutes by level (three more if not everything fits), a fifth of each one left to correct and
   change over, groups of up to seven, and nobody waits in a queue for a single bench.
7. With three gymnasts or fewer nobody waits: they rest.
8. What does not fit is not filled: the free minutes are said.
9. A card with a warning is never put by itself.

`tests/class-builder.test.ts` counts more than 3,000 classes again from the outside, without using anything of the builder.
Two cold readings with the eye of a head coach, done by Claude and not by a coach, refused the first classes: most of the rules
above come from there. With more than 12 little ones the screen asks for somebody else in the room.

## Why not the assistant

It was tried first with the model of the assistant and the same cards. It invented nothing, but it put 35 to 39 exercises in two
hours, took minutes and cost money every time. Rules give a better class at once, for nothing, and every class can be checked.
A model may still be useful to understand what somebody writes in their own words, and to talk about a season.

## Not here yet

Men's artistic, rhythmic, gymnasts of four, two coaches in the same class and what each group did last week. The season of the group
is in `temporada-del-grupo.md`: with it, «Prepárame la clase» opens with what is for that day already chosen.
