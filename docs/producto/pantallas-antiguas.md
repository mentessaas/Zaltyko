# The old screens that repeated the new ones

Since 2026-12-29 Grupos, Inscripciones and Clases are not in the menu. They still open from Club, at the end, for what is only there.

| What | Where it is now |
|---|---|
| Create a group, its fee, its leotard | Club, «Los maillots del club» |
| Put a gymnast in a group, move her, take her out | her record, «Entrena» |
| Take her out of a group **and its classes** | «Cambiar o dejar el grupo», «A ninguno, solo lo deja» (`/groups/{id}/leave`) |
| She leaves the club, she comes back | her record, at the end (`POST` and `DELETE /athletes/{id}/archive`) |
| Create, change or end a class | Horario |
| She does not come for some weeks, she is back | «No viene unas semanas», «Vuelve a entrenar» ([how](pausa-de-una-gimnasta.md)) |
| One enrollment by hand, the fee of one class | still in the old ones, from Club |

- Leaving a group in the old screen left her in its classes. In the record both go together, and it says first what happens to the fee.
- She comes back with her record and no group: her groups and classes ended the day she left. She counts for the plan again.
- «First group» means that she is in none now, not that she never was: before, who had trained once could not be given one again.
- A manager without every site cannot take her out of the last thing she has in their sites: they would lose sight of her.
