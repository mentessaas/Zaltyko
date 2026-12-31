---
name: Zaltyko
description: Every group is recognised by its leotard. Flat colour, cloth as the ground, white pieces, Gabarito and Figtree.
colors:
  ink: "#161a3a"
  soft: "#5a5f80"
  paper: "#ffffff"
  fill: "#f1f1f7"
  line: "#e2e2ed"
  go: "#2340d9"
  due: "#b3260f"
  frambuesa: "#d11a57"
  frambuesa-light: "#ffb8d0"
  esmeralda: "#08754a"
  esmeralda-light: "#b8f36b"
  cielo: "#0868b8"
  cielo-light: "#bfe6ff"
  mandarina: "#c94600"
  mandarina-light: "#ffd08a"
  turquesa: "#007b88"
  turquesa-light: "#8df0df"
  granate: "#8c1a3c"
  granate-light: "#ff9d86"
  violeta: "#6a3bd6"
  violeta-light: "#ffd23f"
  noche: "#26305e"
  noche-light: "#ff7a59"
typography:
  title:
    fontFamily: "Gabarito, Trebuchet MS, system-ui"
    fontWeight: 700
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Figtree, Segoe UI, system-ui"
    fontSize: "1rem"
    lineHeight: 1.5
rounded:
  control: "14px"
  piece: "18px"
  sheet: "26px"
---

# Zaltyko: the visual system

**This is the brand, for everything: the website, the club, families, coaches, the super admin, the mobile
app, emails, images and private pages shown to Elvis.** He approved it on 2026-12-23 and it is live since
that day. The one before it («Magnesio sobre tapiz»: blue mat, Archivo in condensed capitals, white tape,
chalk) and the violet one before that are retired: `docs/design/magnesio-retirado.md` only explains the old
classes that are left. Do not copy the look of a neighbouring screen without checking it here first.

## Before you show a screen

- [ ] Its ground is a cloth, or a group's leotard is on it. **No page is white from top to bottom.**
- [ ] Gabarito for titles, Figtree for the rest. No capitals, no Archivo, no `font-display`.
- [ ] Pieces of `src/components/club/`, colours `club-*` and `group`. Never `mat-*`, `chalk-*`, `signal-*`, `ochre-*`.
- [ ] A window, a menu or a notice wears it too: they are drawn outside the page.
- [ ] Looked at on a phone (360 px), next to the home page, and with an empty club.

`tests/brand-ratchet.test.ts` fails when a file that did not use the old look starts to.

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
   - **In the app:** `Stage` heads a screen without a group, `Doorway` is the yellow wall of the ones before a club, and
     the first screen of the phone and the lock are that same yellow.
   - **Pages written by hand** (`middleware.ts`, `public/offline.html`) and the icons follow this too: a test holds them.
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
| `ClubRoot`, `clubScope` | Turning the look on. What renders outside it needs it again: `ui/dialog` takes it from `PortalLook` by itself; anything else, give it `clubScope` |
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
| `SeasonYear`, `SeasonBlocks` | The year of a group that does not compete: one bar for each week on its cloth, and what is worked in each stretch. What is behind steps back |
| `MacroChart`, `MacroWeek`, `MacroProgramme` | The macrocycle of a group that competes: the plan of the year, each week by sessions and what its programme asks for. Technical words, because whoever reads it has the title. Its four tones come from the leotard, with `club-scale` |
| `RoutineScreen`, `RoutineDrawing` | The competition routines of a group: tabs with the D of each apparatus on the cloth, and the routine drawn as it is done. The four tones say what each line is: acrobatic, dance or turn (a ring), always with its number |
| `BusinessWeek` | «Tu semana»: one thing to do on the cloth of its group, with one button. Whatever is not that is closed. Count the words in sight on a phone before showing a screen like this: some 100 |
| `EventCloth`, `Piece`, `EventHead`, `NextEvent` | An event between clubs: the leotard of its kind to the end of the page, each part on a white piece, and the next one with a gymnast on the list |
| `EmptyStage` | A part of the club with nothing in it: cloth, a gymnast and the one thing to do now |
| `StageHeader` | The heading of a screen that has no group to take its colour from (Ayudante, Avisos) |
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

## Not redrawn yet

They work and wear the type, the colours and the shapes through `club-old`, but they are still forms: Equipo, Ajustes,
Plan y facturación, Inscripciones, Solicitudes, Grupos, Clases, Importar, Niveles, the library and the whole super
admin. `tests/fixtures/old-brand-files.json` lists their files. Redraw one when you have to touch it for real.
