import Link from "next/link";
import { KIT_PATH } from "@/lib/seo/club-kit";
import { LANDINGS, type LandingSlug } from "./landing-copy";

const CALCULATOR = { href: "/recursos/categorias-2027", label: "Calculadora de categorías 2027" };
const TEMPLATES = { href: KIT_PATH, label: "Plantillas gratis" };
const ALL = { href: "/blog", label: "Todas las guías" };

/** The free guides that answer the same search as each landing. The RFEG ones only serve Spain. */
const GUIDES: Record<LandingSlug, readonly { href: string; label: string }[]> = {
  "gimnasia-artistica": [
    { href: "/blog/niveles-base-rfeg-2027-artistica-femenina", label: "Niveles Base 2027, femenina" },
    { href: "/blog/base-rfeg-2027-artistica-masculina", label: "Base 2027, masculina" },
    CALCULATOR,
    ALL,
  ],
  "gimnasia-ritmica": [
    { href: "/blog/categorias-gimnasia-ritmica-2027", label: "Categorías de rítmica 2027" },
    CALCULATOR,
    TEMPLATES,
    ALL,
  ],
  espana: [
    { href: "/blog/calendario-rfeg-2027-licencias-inscripciones", label: "Calendario RFEG 2027" },
    CALCULATOR,
    TEMPLATES,
    ALL,
  ],
  mexico: [TEMPLATES, ALL],
  "pasar-de-excel": [
    { href: "/blog/migrar-excel-software-academia-gimnasia", label: "Cómo limpiar tu Excel antes" },
    TEMPLATES,
    ALL,
  ],
};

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
        <p className="floor-label mt-10 text-ramp-600">Guías y plantillas gratis</p>
        <div className="mt-3 flex flex-wrap gap-x-8">
          {GUIDES[current].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center font-semibold text-mat-night underline underline-offset-4"
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
