import Link from "next/link";

import { clubScope } from "@/components/club/ClubRoot";
import { cn } from "@/lib/utils";

/** Always in sight: this is a sample, and where one's own club starts. */
export function ClubDemoBanner() {
  return (
    <div role="region" aria-label="Aviso de demo" className={cn(clubScope, "sticky top-0 z-[60]")}>
      <div className="flex min-h-14 items-center justify-between gap-3 bg-club-ink px-4 py-1.5 text-club-bg [--club-focus:currentColor] lg:px-7">
        <p className="min-w-0 leading-tight">
          <b className="font-semibold">Zaltyko, con un club de ejemplo.</b>{" "}
          <span className="hidden sm:inline">Datos inventados. Toca lo que quieras: no se guarda nada.</span>
        </p>
        <Link
          href="/auth/register?role=owner"
          data-demo-cta="banner"
          className="inline-flex min-h-11 shrink-0 items-center rounded-[14px] bg-club-bg px-4 font-bold text-club-ink"
        >
          Crear mi club gratis
        </Link>
      </div>
    </div>
  );
}
