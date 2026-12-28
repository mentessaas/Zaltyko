# Your week

Elvis asked on 26 December 2026 for help to make the club grow in marketing, sales, service and administration. He saw a private
sample on the 28th with the four areas, their figures and their sources at once, and said «no sé si no se van a abrumar con tanta
información». The second one opens with **one single thing to do**, and to that he said «sí, llévala». This is it.

**On in production since 2026-12-28**, off by default. `ZALTYKO_BUSINESS_WEEK_ENABLED=true` and `ZALTYKO_NEW_UI_ENABLED=true`. No SQL, no AI and no cost.

## What she sees

- **`/owner/semana`**, «Tu semana», inside Hoy. Only the owner and the administrators with every site: it talks of money and of families.
- One thing: what to do, why, to whom and the message written. One button takes her from family to family and ends in «Hecho».
- Then «¿Tienes otros 8 minutos?». She goes on or says «Por hoy vale». **Three things a week at most**, and never two of the same area.
- «Esta semana no» puts it off until Monday. «Deshacer lo último» undoes either of them.
- Closed until she opens them: how to do it and why, how the club is, and what can wait.
- **The email of the Monday** (`uso-habitual.md`) becomes that one thing with a button, for whoever has this page. It says no name: gymnasts
  are children, and an email goes through more hands than a page. With nothing to do, nothing is sent.

## What it can say

| Area | Advice | When |
|---|---|---|
| Sales | Answer whoever asked for a trial | It is new, with a place in a group of her age if there is one |
| | Call whoever has not decided | Answered 5 to 30 days ago and still open |
| Marketing | Turn on the link to ask for a trial | It is off |
| | Publish the groups with room | September |
| | An open class | Three weeks a year, in a group with three places or more |
| Service | Call whoever has stopped coming | Three classes in a row that take a week or more; in September, two |
| | Look at a group that is emptying | Three or more in two months, and almost one of each five |
| | Ask after a month | 24 to 37 days since she came |
| | Talk to those who start secondary school | May |
| Administration | Ask for the fees that are late | A week after their date |
| | Complete the lists | Any of the last seven days |
| | Ask who goes on next year | The second week of May |

Rules that hold in all of them (`tests/business-week.test.ts` tries them on a whole course of four invented clubs):

- **One message for each family and week.** Whoever has stopped coming gets a call and not the reminder of a fee. Brothers and sisters are one.
- **In Service gymnasts are counted, never money.**
- A place is offered once. Nobody new is sent to a group that is emptying if there is another, nor ever to one that competes.
- Nobody writes the ages of a group: they are those of who is in it. If they are not known, the message asks instead of promising.
- The holidays are not absences: three classes with a list are needed, over a week or more, and there must be class in the next seven days.
- **The telephone is always of the person whose name is next to it:** who pays, for a fee; nobody, for a gymnast of age. Whoever only came to try a class has
  not joined and has not left, and whoever has her place kept is not missing.
- What fits in a class that two groups share is not what fits in each: without a number of its own, a group offers no place.
- Nobody knows whether a gymnast is a girl or a boy, and no text takes it for granted.
- What is only ours is said to be ours. The order (`ODDS`) is ours too, and it is not a measure of anything.

## Where it comes from

`src/modules/business-week/`: `application/read-facts.ts` reads the club, with the same rules as the screens of fees, lists and requests;
`domain/advice.ts` decides, `domain/week.ts` chooses three, `domain/view.ts` is what leaves the server: the advice, and nothing of who is
not in it. The screen is `src/components/club/week/`.

**What she marks is a line of the audit log** (`business_week.marked`, `business_week.undone`): who said that what was done, and when. It
needs no table, and takes no more than 60 in a day. What is done rests for some time (`RESTS`); what is put off, until Monday.

A group competes if its season says so (`temporada-del-grupo.md`) or, without one, if its name does.

Outside facts were read in their source on 27 December 2026, and again by a second reader: 2 of 18 were wrong and 11 said more than the source.
Do the same before adding one.

## What is not here

- **The waiting list.** No screen of Zaltyko reads it yet: offering a place to who waits, and opening another group, come with it.
- **The groups of September by age**, who can go up to compete and the licences: they need the ages of each group written by the club.
- **Why somebody leaves and how they heard of the club.** Nobody asks yet, and why a child leaves can be about her health.
- **Nobody who runs a club has judged it yet.**
