import Link from "next/link";
import { ClubIcon } from "@/components/club/ClubIcon";
import { Leotard, groupVars } from "@/components/club/Leotard";
import { pageLook, topicLook } from "@/components/club/web/looks";
import { webWidth } from "@/components/club/web/WebFrame";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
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
  if (isNewUiEnabled()) {
    return (
      <nav aria-label="Más páginas para tu club" className={`${webWidth} grid gap-4 pb-10 lg:grid-cols-2 lg:gap-6 lg:pb-14`}>
        {[
          {
            title: "Para tu club",
            links: LANDINGS.filter(({ slug }) => slug !== current).map(({ slug, path, linkLabel }) => ({
              href: path,
              label: linkLabel,
              look: pageLook(slug),
            })),
          },
          {
            title: "Guías y plantillas gratis",
            links: GUIDES[current].map((link) => ({
              ...link,
              look:
                link === TEMPLATES
                  ? pageLook("kit-title")
                  : link === CALCULATOR
                    ? pageLook("categories-title")
                    : link === ALL
                      ? pageLook("blog-title")
                      : topicLook("Normativa 2027"),
            })),
          },
        ].map(({ title, links }) => (
          <div key={title}>
            <h2 className="text-[clamp(26px,3vw,36px)] font-bold">{title}</h2>
            <ul className="mt-3.5 grid gap-2">
              {links.map(({ href, label, look }) => (
                <li key={href} style={groupVars(look)}>
                  <Link
                    href={href}
                    className="flex min-h-[64px] items-center gap-3.5 rounded-[20px] bg-club-fill px-4 py-2.5 text-lg font-bold leading-snug transition-transform duration-100 active:scale-[0.98]"
                  >
                    <Leotard look={look} className="w-8" />
                    <span className="min-w-0 flex-1">{label}</span>
                    <ClubIcon name="siguiente" className="-rotate-90" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    );
  }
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
