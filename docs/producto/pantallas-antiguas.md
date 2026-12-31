# The old screens that repeated the new ones

Grupos, Inscripciones and Clases left the menu on 2026-12-29 and, since Elvis's yes of 2026-12-31, their addresses lead to Club, Gimnastas and Horario
(`src/lib/club-ui/merged-screens.ts`). Their code stays for the interface of before (`ZALTYKO_NEW_UI_ENABLED` off), which the local E2E walks through.

| What | Where it is now |
|---|---|
| Create a group, its fee, its leotard | Club, «Los maillots del club» |
| Put a gymnast in a group, move her, take her out | her record, «Entrena» |
| Take her out of a group **and its classes** | «Cambiar o dejar el grupo», «A ninguno, solo lo deja» (`/groups/{id}/leave`) |
| She leaves the club, she comes back | her record, at the end (`POST` and `DELETE /athletes/{id}/archive`) |
| Create, change or end a class | Horario |
| She does not come for some weeks, she is back | «No viene unas semanas», «Vuelve a entrenar» ([how](pausa-de-una-gimnasta.md)) |
| One class on its own, with its fee; leaving only one class; starting a place that was only kept | her record, «Entrena» (`SingleClass.tsx`) |
| The fee that one class is missing | Cuotas del mes, when they are prepared |
| Levels of the whole club | Club, «Niveles de tus gimnastas» |

- Leaving a group in the old screen left her in its classes. In the record both go together, and it says first what happens to the fee.
- She comes back with her record and no group: her groups and classes ended the day she left. She counts for the plan again.
- «First group» means that she is in none now, not that she never was: before, who had trained once could not be given one again.
- A manager without every site cannot take her out of the last thing she has in their sites: they would lose sight of her.
