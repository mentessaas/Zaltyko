/** Display only. Never determines entitlement, expiry or permission to write. */
export function formatSaasAccessDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${new Intl.DateTimeFormat("es-ES", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  }).format(date)} (hora de Madrid)`;
}

/**
 * What the owner reads when a payment is due. The access comes from the
 * server; this only says it in words. Stripe's own list of invoices is hidden,
 * so nobody is sent to look for it.
 */
export function saasPaymentNotice(
  subscription: { status: string; currentPeriodEndsAt: string },
  entitlement: { planCode: string; source: string; effectiveUntil: string | null }
): string | null {
  const paid = entitlement.source === "stripe_subscription" && entitlement.planCode !== "free";
  if (subscription.status === "past_due") {
    if (!paid) {
      return "No hemos podido cobrar el último pago y tu club ha vuelto a Gratis. No se ha borrado nada: cuando se cobre, vuelve a Club.";
    }
    const until = entitlement.effectiveUntil ? shortDate(entitlement.effectiveUntil) : null;
    return `No hemos podido cobrar el último pago. Lo volveremos a intentar y, mientras tanto, tu club sigue en Club${until ? ` hasta el ${until}` : ""}.`;
  }
  if (subscription.status === "unpaid") {
    return "El último pago sigue sin cobrarse. No contrates el plan otra vez: escríbenos a hola@zaltyko.com y lo resolvemos.";
  }
  const renewing = subscription.status === "active" && paid && entitlement.effectiveUntil !== null
    && Date.parse(entitlement.effectiveUntil) > Date.parse(subscription.currentPeriodEndsAt);
  return renewing
    ? "Estamos cobrando la renovación. Puede tardar unas horas y, mientras tanto, tu club sigue en Club."
    : null;
}

function shortDate(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(date);
}

export function resourceCapacityLabel(current: number, limit: number | null, excess: number): string | null {
  if (excess > 0) return `Excedente: ${excess}`;
  if (limit !== null && current === limit) return "Límite alcanzado";
  return null;
}
