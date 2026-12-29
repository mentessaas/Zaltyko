# Closing the club some days

Christmas, a bank holiday or a leak in the gym. Until 2026-12-29 a club cancelled class by class: about twenty classes, five presses each, and
twenty notices for the same family.

- In Horario, «Cerrar unos días». The holidays ahead in the country of the club come ready (`usualHolidays`, the same as in the season).
- Before confirming it says how many classes are cancelled, how many families read it and how many gymnasts have nobody with an account.
- One notice and one mail for each family and site, and one in the bell of each coach. The fees of the month do not change.
- «Volver a abrir» brings back only what those days closed: not what was cancelled before. If some class of those days stays
  cancelled, the notice says so.
- A class that is off for some days is not gone: a new hour, other coaches or the end of the class change it too
  (`src/modules/scheduling/application/days-off-sessions.ts`), so it comes back as it is now.

How: `POST /api/v1/owner/days-off` (`look`, `close`, `reopen`), `src/modules/family-access/application/days-off.ts`. No table of its own: the days are
written in the `cancellation_reason` of each class, so there is no SQL to apply. It is there where families have access (`ZALTYKO_FAMILY_ACCESS_ENABLED`).

Limits, on purpose: up to 60 days ahead, which is what the calendar always has laid out; and a class created afterwards on closed days is not
cancelled (it may be the Christmas camp): closing them again takes it in.
