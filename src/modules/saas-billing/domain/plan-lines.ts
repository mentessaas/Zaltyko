/**
 * What a club pays Zaltyko for: one plan and, when it has more sites than the
 * one included, one more line with how many extra. A checkout, a subscription
 * and an invoice carry the same lines.
 */
type Line = Record<string, unknown>;
type LocationPrices = Readonly<Record<"month" | "year", string>> | undefined;

function idOf(value: unknown): string | null {
  const id = typeof value === "object" && value !== null ? (value as { id?: unknown }).id : value;
  return typeof id === "string" && id ? id : null;
}

/** Price id of a line, as Stripe gives it before and after `pricing.price_details`. */
export function linePriceId(line: Line): string | null {
  const pricing = line.pricing as { price_details?: { price?: unknown } } | null | undefined;
  return idOf(line.price) ?? idOf(pricing?.price_details?.price);
}

/** The lines that are not extra sites. An invoice may bring several of those: each change adds its prorations. */
export function withoutLocationLines(lines: readonly Line[], locationPrices: LocationPrices): Line[] {
  const extra = new Set(Object.values(locationPrices ?? {}));
  return lines.filter((line) => !extra.has(linePriceId(line) ?? ""));
}

/** The plan's line and how many extra sites, or null when there is anything else. */
export function planAndLocations(
  lines: unknown,
  locationPrices: LocationPrices
): { plan: Line; extraLocations: number } | null {
  if (!Array.isArray(lines) || !lines.every((line): line is Line => typeof line === "object" && line !== null)) return null;
  const plans = withoutLocationLines(lines, locationPrices);
  const sites = lines.filter((line) => !plans.includes(line));
  if (plans.length !== 1 || plans[0].quantity !== 1 || sites.length > 1) return null;
  if (sites.length === 0) return { plan: plans[0], extraLocations: 0 };
  const extraLocations = sites[0].quantity;
  return typeof extraLocations === "number" && Number.isSafeInteger(extraLocations) && extraLocations > 0
    ? { plan: plans[0], extraLocations }
    : null;
}

/**
 * Whether the contract ends with the period already paid. Stripe says it in two ways: the old flag, and, since its
 * flexible billing, a date to end on, which is the one its own page writes when a club cancels there.
 */
export function endsWithThePeriod(subscription: object): boolean {
  const { cancel_at_period_end, cancel_at, current_period_end, items } = subscription as Line;
  if (cancel_at_period_end === true) return true;
  const lines = (items as { data?: unknown } | null | undefined)?.data;
  const ends = [current_period_end, ...(Array.isArray(lines) ? lines.map((line: Line | null) => line?.current_period_end) : [])]
    .filter((end): end is number => typeof end === "number");
  return typeof cancel_at === "number" && ends.length > 0 && cancel_at <= Math.max(...ends);
}
