import Link from "next/link";

import { cn } from "@/lib/utils";
import {
  FIRST_CLUBS_MONTHS,
  FIRST_CLUBS_PATH,
  FIRST_CLUBS_PLACES,
} from "@/modules/saas-billing/domain/first-clubs-offer";

/** Beside the offer the usual note would send her to the thirty days. */
export const saleNoteBeside = (left: number | null, saleNote: string | null) =>
  saleNote && left ? "Contratar Club todavía no está abierto." : saleNote;

/** The offer of the first clubs, with the places that are really left. Nothing once they are gone, or when it cannot be known. */
export function FirstClubsOffer({
  left,
  className,
}: {
  left: number | null;
  className?: string;
}) {
  if (!left) return null;
  return (
    <div className={cn("text-lg leading-snug", className)}>
      <p>
        <b className="font-bold">
          Los {FIRST_CLUBS_PLACES} primeros clubes tienen Club gratis{" "}
          {FIRST_CLUBS_MONTHS} meses.
        </b>{" "}
        {left === 1 ? "Queda 1 plaza." : `Quedan ${left} plazas.`} Sin tarjeta.
      </p>
      <Link
        href={FIRST_CLUBS_PATH}
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
      >
        Cómo se consiguen
      </Link>
    </div>
  );
}
