/**
 * Stripe closes the renewal invoice about an hour after the paid period ends,
 * and tries a refused card again for some days. Without a margin the club fell
 * to Gratis in between, every month, and one with more than 30 gymnasts could
 * not change anything.
 */
export const SAAS_RENEWAL_MARGIN_DAYS = 7;

const RENEWING_STATUSES: ReadonlySet<string> = new Set(["active", "past_due"]);

/**
 * Until when a paid subscription gives access. Only one that is going to renew
 * gets the margin: whoever cancelled leaves on the day they were told, and an
 * unknown cancellation state counts as cancelled.
 */
export function subscriptionAccessEndsAt(
  paidUntil: Date,
  subscription: {
    providerStatus: string | null;
    cancelAtPeriodEnd: boolean | null | undefined;
  }
): Date {
  const renews =
    subscription.cancelAtPeriodEnd === false &&
    RENEWING_STATUSES.has(subscription.providerStatus ?? "");
  return renews
    ? new Date(paidUntil.getTime() + SAAS_RENEWAL_MARGIN_DAYS * 24 * 60 * 60 * 1000)
    : paidUntil;
}
