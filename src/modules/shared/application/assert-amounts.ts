import { maxCentsIn } from "@/modules/organizations/domain/currencies";
import { OperationalError } from "@/modules/shared/domain/operational-error";

/** `limit` is the one written for euros. The shape of a request does not know the currency of the club; whoever has read the club does. */
export function assertAmounts(currency: string, limit: number, ...amounts: ReadonlyArray<number | null | undefined>): void {
  if (amounts.some((cents) => (cents ?? 0) > maxCentsIn(currency, limit))) {
    throw new OperationalError("AMOUNT_TOO_HIGH", "Ese precio es demasiado alto. Míralo.", 422);
  }
}
