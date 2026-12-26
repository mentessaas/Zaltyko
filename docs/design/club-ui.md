# Club interface: visual system

The redesign Elvis approved on 2026-12-23. It covers the club panel, setup, families, public site and
mobile app, and stays behind `ZALTYKO_NEW_UI_ENABLED`, on in production since 2026-12-23.

**Which guide applies.** `DESIGN.md` ("Magnesio sobre tapiz") still governs every screen that is live.
This guide governs what is built inside `ClubRoot`. When the switch goes on for good, this file replaces
`DESIGN.md` and the old one is deleted with the old interface.

## The idea: every group is recognised by its leotard

A group has a leotard: a colour and a cut. It is the gymnast's avatar, the class on the timetable, the
group in the fees and the family's screen. After a week nobody reads the name of the group to find it.

- The leotard never travels alone. The name of the group or of the gymnast is always written next to it,
  so colour is never the only signal.
- The club chooses it. For a group without one, `resolveLeotards` proposes a colour and cut combination
  that is free in that academy. Up to eight groups, colour and cut are both different.
- **A proposal is not stable, so store it.** Deleting a group can move the ones that were only proposed.
  Save the leotard when the group is created, and give one to every existing group before switching on.
- Colour is stored in `groups.color` as the base hex. The cut has no column yet.
- Men's groups wear the singlet. That comes from the variant in the group's sport configuration
  (`artistic_male`); `groups.discipline` says `artistica` for women and men alike.

## Rules

1. **One thing to do per screen.** One `go` button. Everything else is `soft` or `ghost`.
2. **The title answers the question.** "Faltan 376 € por cobrar", not "Cobros".
3. **The cloth is the ground, white is for the pieces.** No page is left blank, on the web or in the
   club (Elvis, 24 Dec 2026: the inner pages were "todas blancas, sin alma"). Zaltyko blue is for the
   logo and the main action, `due` (red) for money owed and absences.
   - **Web:** `WebFrame look={…}`. The cloth reaches the footer and what is read lies on a `Sheet` or on
     white tiles. The colour of each page is in `web/looks.ts`. A page with several parts, like the home
     page, puts each in a `Room` with a leotard of its own.
   - **A table on a phone** (`club-table`): a piece per row, with the name of each column beside its value.
     Nothing that matters is left to the side.
   - **Reading:** `max-w-[56ch]` is some 70 characters here. Tables and pictures take the whole sheet.
   - **Club, with data:** the leotards of the groups give the colour.
   - **Club, with nothing yet:** `EmptyStage`, never a grey sentence.
   - **Club, a screen not redrawn yet:** its `PageHeader` takes the cloth of its section by itself.
   - **The door on a phone:** the cloth goes all around the form.
4. **What is over steps back.** A finished class or a saved list uses `worn`.
5. **Never invent a fact.** No history is "Sin listas en los últimos 3 meses" (perhaps nobody took them), never "8 de 8" or "al día". Classes that nobody took the list of are
   "Sin listas todavía".
6. **Sentence case and the words of the gym.** No capitals, no labels above titles, no office words.
7. **Movement answers a tap.** Nothing moves by itself. The base sheet already honours reduced motion.
8. **Thumb first.** Controls are at least 44 px, main ones 48 px. The save bar stays within reach.

## Pieces

`src/components/club/`, shown together at `/dev/club` in local development.

| Piece | Use it for |
|---|---|
| `ClubRoot`, `clubScope` | Turning the look on. Dialogs and menus render outside it: give them `clubScope` |
| `ClubShell`, `ClubNav` | The frame of the club: one menu with five sections. `legacy` for a screen not redrawn yet |
| `ClubIcon` | The icons of the menu. Always with a word next to them |
| `Leotard` | A gymnast (with `name`), a group (without), a missing gymnast (`empty`) |
| `Cloth`, `groupVars` | The group's cut as cloth behind a surface painted `bg-group` |
| `GroupPanel` | The class being worked on |
| `RollCall` | Attendance. Everyone starts in, tap who is missing. It records nothing until save. Notices and the last reasons live in the save bar: above it, a phone hides them |
| `AttendanceDots` | The last classes of one gymnast |
| `ClassBlock` | A class on the day or on the week (`wrap`: the whole name on narrow blocks) |
| `PlanForm`, `PlanParts` | A class by its parts, to write and to read. In a club all of them wear the leotard of the group; in a coach's own space, the one of the apparatus |
| `ClassBuilder` | «Prepárame la clase»: the cloth of the group on top and on each part with an apparatus, as in the plan it ends in |
| `EmptyStage` | A part of the club with nothing in it: cloth, a gymnast and the one thing to do now |
| `PanelCloth` | The colour of the section for the headings of the screens not redrawn yet |
| `Sheet` | The white paper of a web page that lies on the cloth |
| `ClubNotice` | What was just saved, above the menu. It never moves the page |
| `club-edge`, `club-mark` | A surface or a thin mark of a group that must be seen at night too |
| `GroupChip` | Filtering a list by group |
| `Segmented` | A choice between two to four short words |
| `LeotardPicker` | Dressing a group, in Club and in setup |
| `ClubButton` | Everything that is pressed |

Attendance uses the four stored values: `present`, `absent` (Falta), `excused` (Avisó), `late` (Tarde).
A late gymnast is here; an excused one is not.

## Values

`src/lib/club-ui/design.ts` holds colours, cuts and outlines. Tests keep these in step with it:

- `src/components/club/club.css`, which paints them on the web (`bg-club-*`, `text-club-*`, `bg-group`).
- `mobile/lib/club-design.ts`, an exact copy for the app: `npm run sync:club` in `mobile/`. The app is in `docs/producto/app-movil.md`.

White text on every base colour and marked row, ink on every light colour and worn class, and `due` on an
empty place pass WCAG AA in light and dark; the same tests check it with every leotard.

On a group's cloth use `bg-club-paper` and `text-club-paper`, never `bg-white`: the old sheet repaints that
class at night. A test rejects any class it repaints.

Type: Gabarito for titles and names on cloth, Figtree for everything else. Page title 31 px on a phone and
40 px on a desktop, section 24 px, body 16 px, nothing under 14 px.

## Not here yet

- The 3D gymnast who celebrates a saved list. It waits for the 3D viewer in PR 425, to use one engine and
  only the clips Elvis has approved.
- The rest of the screens (phase 3) and native components (phase 4). Done: the menu, Hoy and taking the list
  (`docs/producto/hoy-y-pasar-lista.md`).
