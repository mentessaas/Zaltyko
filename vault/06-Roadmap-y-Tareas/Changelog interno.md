---
status: active
owner: producto
last_reviewed: 2026-11-24
source:
  - ../docs/audits/2026-10-03-launch-and-auth-followup.md
  - ../docs/architecture/zaltyko-domain-model.md
---



## 2026-12-23 — La importación también pone la cuota del grupo (rama `feat/phase1-import-fee`, sin fusionar)

- Con `ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED` (apagado), quien se importa en un grupo con clases recibe la cuota de ese grupo, igual que al apuntarla a mano (ADR-0033). Sin cuota de grupo, o si no cubre alguna clase, se importa sin cuota y la respuesta dice por qué.
- Sin SQL nuevo: usa la columna de `20261223130000_group_monthly_fee_candidate.sql`. Mientras no exista, todo sigue como antes.
- Pendiente: ninguna pantalla enseña todavía la cuota puesta (`fees` en la respuesta), y la vista previa no la anuncia.
