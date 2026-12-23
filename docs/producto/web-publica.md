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

The approved prototype: what it is, a list to try, the afternoon in the colours of each group, the pasted Excel, what comes after the class, prices and
questions. On a phone it is less than half as long as the previous one.

- **The gymnast** does three elements (pirouette, cartwheel and salto), with five gymnasts in the leotards of five groups, as in the prototype: `TURNS` in
  `HomeHero.tsx`. Each is an animated picture (`public/gimnasta/`, about 300 KB) rendered from the prototype's 3D with one camera, so that she keeps her size
  and her floor; it plays once and rests. They come one at a time, after the page has loaded, and never with "less movement" or "save data": then there is
  only the still one (6 KB). A button stops them (WCAG 2.2.2). No 3D code travels.
- **The words change with her** (`SAYS`), four seconds each (chosen by Elvis on 23 December): she finishes and the next one comes. That is why each text has nine words or so. The first is the only `h1`, "El software de tu academia de gimnasia", and it never stops being
  it; while another message is shown, that sentence stays above in small. All of them are in the page from the server, one over the other: nothing moves,
  and search engines and screen readers have every one. The title and the description of the page do not change. Every message has to be true today and
  fit in three lines on a phone.
- On a computer she is as tall as fits beside the words: no part of her, in any moment, may touch them.
- **The list** (`TryList.tsx`) works as the one inside: everybody starts in, tap who is missing, save. It saves nothing.
- Every name and amount is invented. No testimonials and no figures of clubs.

## What it may say

- **The price of Club always comes with whether it can be paid for** (`CLUB_SALE_NOTE`, from the commercial profile; it goes away by itself when
  sales open), and Spain says that Canarias, Ceuta and Melilla only have the free plan. A test reads every page that gives the price.
- What is not on yet ("cuando se active") is never in the list of what a plan includes: it goes under "Más adelante".

- The questions come from `essential-public-catalog.ts`; `public-faqs.ts` changes the four answers that explain how something is done. What is visible and
  the structured data come from the same function.
- `src/lib/help/club-articles.ts` has the guides for the new screens at the same addresses. A test checks that every button they name exists.
- "Pegas la lista" and "los grupos y la primera lista" also need `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED` and its tables: **do not switch the look on
  without them**, or these sentences are not true.
