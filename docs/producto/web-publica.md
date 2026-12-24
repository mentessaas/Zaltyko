# The public pages

Everything somebody can reach without signing in, in the redesigned look. Behind `ZALTYKO_NEW_UI_ENABLED` (on in production since 2026-12-23), the same switch as the panel: the
home shows the panel as it is inside, so both change at once. Visual rules: `docs/design/club-ui.md`. Code: `src/components/club/web/`. No SQL.

## How it is made

- **Shared pieces.** `PublicPage.tsx` and `LandingHero.tsx` choose, with the switch, `WebFrame` (menu and footer), `WebHero` (each page wears its own
  leotard, `looks.ts`), `WebFaqList` and `WebClose`. So every page that uses them changes without being touched.
- **What each page adds** keeps its markup and is dressed in `web.css`, under `.club-web`: no capitals, no tape, no huge hours, and the drawn tablets
  become cards. `.web-device*` in `devices.tsx` are only names for that.
- **Pages of their own:** the home (`HomePage.tsx`), product (`FeaturesPage.tsx`), prices (`WebPricing.tsx`) and contact (`ContactScreen.tsx`: the form first).
- Always light, also on a phone set to dark: the leotards are drawn for a white ground.
- The content notice and the trial request of a club use `EntryShell`, the door of the panel.

## The home

A story, then the list to try, dressing a group, the afternoon with its clock, what a family sees, prices and questions.

- **The story** (`story/Story.tsx`, asked for by Elvis on 24 December: "que las pantallas pasen según voy bajando, como si fuera modo historia"). The stage stays
  while the page goes by, and the scroll is the clock: in each scene the gymnast does her element, a piece of the app gets done step by step
  (`ScenePieces.tsx`), and a curtain in the colours of the next group brings the next one. Nothing runs on its own, so there is no stop button. The bar at the
  bottom shows the scenes and goes to any of them.
- **The gymnast** (`story/gymnast.ts`) is the 3D body of the prototype (CC0, 280 KB) with our own motion data (`public/gimnasta/movimientos.json`) and draws only when
  something changes. `three` and the body come after the page has loaded, never with "save data"; the page knows her only through `gymnast-types.ts`. She can
  be turned with the finger or with a button. Until she comes, or if 3D fails, there is a still picture of the same moment (`*-quieta.webp`, 5 to 9 KB).
- **Without movement, without scripts or on a very low screen** the same scenes come one under another, with every piece finished. It is decided in CSS
  (`web.css`, the same question as `PINNED` in `Story.tsx`), so that nothing jumps.
- **For search engines:** the first scene is the only `h1`, the others are `h2`, and all of it is in the page from the server.
- Every message has to be true today and fit in three lines on a phone. There she is as tall as fits over the highest title of the story (`--room`), so she never
  covers a word: short texts and pieces leave her more room.
- One gymnast per colour (`who.ts`), with skins that can be seen on every wall. A clip that begins in the air begins when she lands.
- The menu comes back over the page on the way up (`WebHeader.tsx`).
- **Dressing a group** (`DressGroup.tsx`) is the picker of the app (`LeotardPicker`) with the gymnast wearing the result.
- **The afternoon** (`AfternoonClock.tsx`): the hour goes by with the page until somebody takes the clock.
- **The list** (`TryList.tsx`) works as the one inside: everybody starts in, tap who is missing, save. It saves nothing.
- Every name and amount is invented. No testimonials and no figures of clubs.

## The other pages

- **Artistic, rhythmic, Spain, Mexico and Excel** open with a story of their own (`story/LandingStory.tsx`, pieces in `LandingPieces.tsx`); the piece to try that
  they had is right after, with the long text, and what the story tells is not told again below. **Rhythmic only does the cartwheel**: the salto and the pirouette in the air are not rhythmic.
- **Product, prices, help, questions and the kit** have her beside the title (`story/Performer.tsx`): she begins in the air and lands as the page goes by.
  Product can be tried piece by piece: `TryList`, `TryWeek`, `TryFees`, `TryLevel` and `FamilyPhone`.
- Guides and legal texts stay quiet: only the cloth behind the title drifts.
- A new colour or element needs its still picture: a test looks for every one that the pages name.

## What it may say

- **The price of Club always comes with whether it can be paid for** (`CLUB_SALE_NOTE`, from the commercial profile; it goes away by itself when
  sales open), and Spain says that Canarias, Ceuta and Melilla only have the free plan. A test reads every page that gives the price.
- What is not on yet ("cuando se active") is never in the list of what a plan includes: it goes under "Más adelante".

- The questions come from `essential-public-catalog.ts`; `public-faqs.ts` changes the four answers that explain how something is done. What is visible and
  the structured data come from the same function.
- `src/lib/help/club-articles.ts` has the guides for the new screens at the same addresses. A test checks that every button they name exists.
- "Pegas la lista" and "los grupos y la primera lista" also need `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED` and its tables: **do not switch the look on
  without them**, or these sentences are not true.
