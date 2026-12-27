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
