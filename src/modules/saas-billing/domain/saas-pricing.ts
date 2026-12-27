/** Base amounts in cents; Stripe applies the existing exclusive Spanish VAT rate. */
export const SAAS_PLAN_PRICE_EUR_CENTS = {
  club: { month: 2397, year: 23967 },
  /** Fixed Stripe discount before VAT; rounds to a 4.10 EUR gross discount. */
  founderMonthlyDiscount: 339,
} as const;

/**
 * What Stripe charges for each extra site, before VAT. 16.53 would be the nearest to 20 EUR, but VAT is rounded on the
 * whole payment and a club with two sites paid 49.01 for an announced 49: a cent below, never above.
 */
export const SAAS_LOCATION_PRICE_EUR_CENTS = {
  month: 1652,
  year: 16529,
} as const;

/** What the public site announces for each extra site, VAT included. */
export const SAAS_LOCATION_ANNOUNCED_EUR_CENTS = { month: 2000, year: 20000 } as const;
