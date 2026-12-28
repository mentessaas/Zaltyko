# ADR-0040 — The logo and the facts of a club, and the photo of a person

- **Status:** proposed on 2026-12-28. Elvis asked: «También deberíamos permitir que los clubes y personas suba sus fotos o logos y toda su información
  investiga». Nothing of this is built, except the logo of the club, which has been in the code since November and is **not available in production**: its SQL
  is not applied there, neither the column `organizations.logo_path` nor the private bucket `organization-logos`.
- **Related:** ADR-0036 (profile of a coach), `docs/producto/tu-avatar.md` and `mi-gimnasta.md` (the drawings that stand for a photo today), ADR-0038.

## What was found

Public documents only. The logo and the name are in every platform; the cover, the address and a contact, in those with a public page; description, colours,
networks and photos, in about half. None shows a tax number or a federation number in public.

| Platform | Logo | Cover / background | Gallery | Description | Disciplines / level | Address | Hours | Contact / web | Social | Colours | Public page | Tax id | Federation no. | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| iClassPro | Y | Y (portal images) | | | | | | | | Y | portal | | | S |
| Jackrabbit | Y | | | | | | | | | | portal/registration | | | C |
| Spond (Discover / website) | Y | Y | | Y | Y | Y | | Y | | | Y | | | C/S |
| TeamSnap | Y (paid) | Y (site) | Y (albums) | | | | | | | Y | Y | | | S, logo C |
| Clupik | Y (2 logos) | Y | | | | | | | | Y | Y | | | S |
| Playoff | Y (member card) | | | | | | | | | | | | | S |
| Sporttia | | | | | Y (sports, courts) | Y | Y | | | | Y | | | S |
| SportEasy | Y | Y | | | Y (gender, age, level) | stadiums | | Y | | Y | | | | C |
| Heja | team picture (unconfirmed) | | Y (private) | | | | | | | | no | | | S |
| Uplifter (club listing) | Y | Y | | | | Y | season dates | Y | Y | button colour | Y | | | S |
| Gymdesk (website) | Y | Y | Y | Y (content) | schedule | Y | class times | contact form | Y | | Y | | | C |
| Golfmanager (comparison) | Y | Y | | | | | | | | | Y | Y (CIF) | | S |
| Google Business Profile (directory) | Y | Y | Y | Y | category | Y | Y | Y | Y | | Y | | | S |
| British Gymnastics "Find a club" (directory) | | | | | | | | Y | | | Y | | | S |
| ClassDojo (school, avatars only) | | | | | | | | | | | | | | S |

`Y` was found; empty means that it was not found, not that it is missing. `C` was read in the page, `S` only in the summary of a search.

**Photos of children.** In Spain consent is of the gymnast from 14 and of whoever has the parental authority before; one box for each purpose, none ticked
beforehand, and saying no changes nothing. The authority fined a rhythmic gymnastics club 4,000 € because its form made image rights compulsory and
explained little (<https://www.aepd.es/documento/ps-00468-2021.pdf>). In Mexico the law of 2025 says nothing special of minors: express consent of the
parents under 18 is the prudent reading. Its guide is for schools; none for clubs was found. No lawyer has read this.

## Proposal

| Step | What | Who sees it | Needs |
|---|---|---|---|
| 1 | **The logo**, uploaded from Club with a preview, on the poster of its events, the portal of families, diplomas and invitations | Whoever sees those pages | The SQL of November, in staging and production |
| 2 | **The facts of the club**: discipline, description of three lines, address and hours of each site, telephone, email, web and Instagram. They fill in the contact of an event by themselves | Families of the club, and whoever has the link of an event | One table, one SQL |
| 3 | **The photo of an adult**: direction, coach, family. Optional and only theirs; without it, the drawing or the initials as today | The people of their club. A coach may show hers to other clubs in her profile, with another switch | A private bucket, one table, the paragraph in the privacy policy |
| 4 | **The photo of a gymnast** | Her coaches, the direction and her own family, never other families nor other clubs | A decision of Elvis, the text of consent read by a lawyer, and step 3 working |

For step 4 the recommendation is to wait: the drawn gymnast already does what a photo does in the lists, without data of anybody. If it is done, the family
uploads it, not the club; it is off in each club until the direction turns it on; and it goes when the consent is taken back or the gymnast leaves.

## Rules for every image

JPG, PNG or WebP, 5 MB. No SVG: it can carry programs. It is made smaller and written again in the browser, which also takes out where it was taken; the
server checks what it is by its first bytes and keeps it in a private bucket with links of minutes. A logo is never cut, and lies on a light piece also at
night. It goes when the club closes. The club says that the logo is its own, and `/avisos-de-contenido` is where anybody can complain.

## Left out

Public pages with children, albums and video, documents, recognising faces, comments.
