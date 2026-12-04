import Link from "next/link";
import { LANDINGS, type LandingSlug } from "./landing-copy";

export function LandingLinks({
  current,
}: {
  current: LandingSlug;
}): JSX.Element {
  return (
    <nav
      aria-label="Más páginas para tu club"
      className="border-t border-chalk-line bg-white"
    >
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-10">
        <p className="floor-label text-ramp-600">Para tu club</p>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-4">
          {LANDINGS.filter((landing) => landing.slug !== current).map(
            (landing) => (
              <Link
                key={landing.slug}
                href={landing.path}
                className="inline-flex min-h-11 items-center font-display text-[1.75rem] font-black uppercase leading-none text-mat-night underline decoration-2 underline-offset-[6px] [font-stretch:64%] hover:text-mat"
              >
                {landing.linkLabel}
              </Link>
            )
          )}
        </div>
      </div>
    </nav>
  );
}
