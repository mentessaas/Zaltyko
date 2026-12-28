---
status: active
owner: producto
last_reviewed: 2026-12-26
source:
  - ../docs/audits/2026-10-03-launch-and-auth-followup.md
  - ../docs/architecture/zaltyko-domain-model.md
---



## 2026-12-28 — Al renovar, el club ya no cae a Gratis

- Al acabar el periodo, Stripe tarda cerca de una hora en cobrar el siguiente (61 minutos en el cobro de pruebas del 14 de diciembre). En ese rato el club pasaba a Gratis y, con más de 30 gimnastas, no podía cambiar nada.
- **Siete días de margen** para la suscripción activa o con un pago pendiente. Quien pidió la baja termina el día que se le dijo, y una suscripción cancelada, pausada o dada por impagada no tiene margen.
- La regla está una sola vez, en `src/modules/saas-billing/domain/renewal-margin.ts`, y la usan el plan del club y el cobro automático de cuotas. Con un pago pendiente, el cobro automático de cuotas sigue parado, como antes.
- «Plan y facturación» dice que se está cobrando la renovación o hasta qué día sigue en Club si el cobro ha fallado. Ya no manda a unas facturas que están ocultas.
- Sin SQL ni interruptores. Los cobros reales siguen cerrados.
