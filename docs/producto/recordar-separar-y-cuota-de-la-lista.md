# Three small things of the first month (2026-12-30)

**Reminding by WhatsApp.** In Cobros, «Recordar» also has the message ready for WhatsApp, beside the e-mail or instead of it when the family has
no e-mail. It says only what is late, or what is owed when nothing is late yet. The director sends it from her own telephone: Zaltyko neither sends it nor
knows if it was sent, and says so. Not for who pays with an automatic charge or may do, nor when two people pay, nor for a telephone without its
country. The telephones are read apart (`payerPhones`), only for who sees money and has every site.

**The column «Cuota» of her list.** A group has no fee before it has a class, and classes come after the list. So what the list says is kept in that device
(`src/lib/club-ui/list-fees.ts`: names of groups and amounts, nobody's data) and proposed in «Cuánto paga cada grupo». With one amount it is already
written in the box; with several they are shown and she chooses. She still sees who it changes for before saving.

**Separating two families joined by mistake.** At the end of «Familia» in the record, for owner or administrator with every site.
- The gymnast gets a family of her own from the day she was in the other, so the month being prepared does not have two families for her.
- The adults who go with her stop being in the other family: the link is closed, not deleted, because old invoices need it. If who paid goes with her,
  the month asks who pays for the others.
- Somebody has to stay with the others. What has been charged stays in the old family, and a month that is already in one of its invoices is not
  offered again in the new one.
- A saved payment method or automatic collection does not follow her: the new family starts by hand.

Code: `src/modules/families/application/family-separation.ts`, `DELETE /api/v1/owner/athletes/{id}/family`. No SQL.
