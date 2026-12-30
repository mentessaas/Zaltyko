/**
 * What her list said that each group pays, until she sets the fee: a group has no fee before its timetable, which comes after the
 * list. Only the names of the groups and amounts, and only in this device; it is a proposal, so losing it loses nothing.
 */
const key = (organizationId: string) => `zaltyko:list-fees:${organizationId}`;
/** By the plain name of the group: every different thing that was written. */
export type ListFees = Readonly<Record<string, readonly string[]>>;

export function readListFees(organizationId: string): ListFees {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key(organizationId)) ?? "{}");
    return saved && typeof saved === "object" && Object.values(saved).every((all) => Array.isArray(all) && all.every((one) => typeof one === "string")) ? (saved as ListFees) : {};
  } catch {
    return {};
  }
}

export function keepListFees(organizationId: string, found: ReadonlyArray<{ group: string; fee?: string }>): void {
  const all: Record<string, string[]> = Object.fromEntries(Object.entries(readListFees(organizationId)).map(([group, fees]) => [group, [...fees]]));
  for (const { group, fee } of found) {
    if (!group || !fee) continue;
    const fees = (all[group] ??= []);
    if (!fees.includes(fee) && fees.length < 20) fees.push(fee);
  }
  try {
    if (Object.keys(all).length) window.localStorage.setItem(key(organizationId), JSON.stringify(all));
  } catch {
    // Without room or permission she writes the fee, as always.
  }
}
