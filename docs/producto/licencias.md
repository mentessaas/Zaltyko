# The register of federation licences

Who needs a licence this year, what is in the way of asking for it, which ones can be asked for now and how much goes to the federation. Behind
`ZALTYKO_LICENCES_ENABLED`, `ZALTYKO_EXTRA_CHARGES_ENABLED` and `ZALTYKO_NEW_UI_ENABLED`, and only where the table of the candidate
`20261229100000_federation_licences_candidate.sql` exists (staging and production since 2026-12-29). Off by default. Elvis approved the sample on 2026-12-28.
Code: `src/modules/licences/`, `src/components/club/licences/`, `/owner/licencias`, `POST`, `PATCH` and `DELETE /api/v1/owner/licences`, `POST /api/v1/owner/licences/tell`.

## How a licence works

The club asks for it on the website of its federation, never the family, and nothing here talks to that website. All of them end on 31 December. For a gymnast
they ask for a photograph, an identity document in force and that her family accepts an e-mail of the federation; for a coach, also the certificate of sexual
offences of the year. The one of the club and of its coach go first. Without it nobody is entered in an official competition. Sources:
`~/cerebro/04-Research/zaltyko/2026-12-28-matriculas-licencias-y-otros-cobros.md`.

## The road

1. **Gimnastas → Licencias.** In December it says how many end on the 31st; the first time, it asks who needs one.
2. **Prepare the year** (`?preparar=1`). It begins with whoever had one the year before, with her kind and the last prices. By group, or one by one. The names
   of the kinds are those of the federation and the club writes them; no price is ever ours. Zero is a price too: some clubs pay for it.
3. **The list:** «Faltan», «Pedidas», «La tienen», and above one thing to do now: ask for those that are ready, tell the families with something missing, or
   say that they have arrived.
4. **One licence:** what is missing, what her family owes, the next step, and the way back when it was a mistake.

## The rules

- **No paper ever comes in.** They are identity documents and photographs of minors: here is only whether one is missing.
- **Ready** is paid and with nothing missing. The club can mark another one as asked for all the same: some pay it in advance.
- **What the family owes is «Cobrar otra cosa»:** a charge of kind `licence`, found by the gymnast and the year in its name («Licencia 2027», «Federativa 2027
  escuela»; of a season such as «2026/27», its second year) or, in a name without a year, by when it was written down (from November to October). Whoever was already charged there is not charged again, and
  last year's never passes for this one's. What counts is what was written down in Cobros, not what the register said it would be.
- **Each one has its own invoice**, also between sisters. One that was charged with her sister's in Cobros cannot be taken back alone, and it is said.
- **Who has nobody who pays, or two homes at once,** has her licence written down all the same, and it says so.
- **Each family is told only of its own gymnasts**, in the portal, once a day at most, by the same notices as always. Whoever does not come into the portal is
  left for the club, with the message ready for WhatsApp. The text is written by the server.
- **Not needed after all:** only before it is asked for. What was owed goes with it while nobody has paid any of it; what is paid stays in Cobros.
- **A year that is over** is there to look at: nothing in it can be changed.
- **Only owner and administrator with every site:** a federation looks at the whole club, and families are shared by every site.
- The log says how many and which number, never a name, a kind or a telephone (ADR-0006).

## Not here yet

The number of the licence; competitions with their date, to say who goes without one; a second licence of the same gymnast; judges; and how it should appear on
a receipt when the club only passes the money on, which is a question for each club's adviser.
