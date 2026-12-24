import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { GuideTable } from "@/app/(site)/blog/BlogContent";
import { GuideClose, Sources, guideBreadcrumb, longDate } from "@/app/(site)/blog/GuidePieces";
import { PublicPageHeader, PublicPageShell, PublicReadingColumn } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { CategoriesScreen } from "@/components/club/web/guides/CategoriesScreen";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { CHECKED_ON, DISCIPLINES, SEASON, yearsLabel } from "@/lib/rfeg/categories-2027";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { cn } from "@/lib/utils";

import { CategoryCalculator } from "./CategoryCalculator";

const TITLE = `Calculadora de categorías de gimnasia ${SEASON}`;
const DESCRIPTION =
  "Elige el año de nacimiento y mira la categoría RFEG 2027 en artística femenina, masculina y rítmica, con las tablas y su documento oficial.";
const canonical = `${getPublicSiteUrl()}/recursos/categorias-2027`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: canonical,
    siteName: "Zaltyko",
    type: "website",
    images: ["/og-image.png"],
  },
};

/** Both rhythmic sections come from the same document. */
const SOURCES = [...new Map(DISCIPLINES.map(({ source }) => [source.url, source])).values()];
const linkClass = "font-semibold text-mat-night underline underline-offset-4";

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": canonical,
      url: canonical,
      name: TITLE,
      description: DESCRIPTION,
      inLanguage: "es",
      dateModified: CHECKED_ON,
      isPartOf: { "@id": `${getPublicSiteUrl()}/#website` },
      citation: SOURCES.map(({ title, url }) => ({ "@type": "CreativeWork", name: title, url })),
    },
    guideBreadcrumb(TITLE, canonical),
  ],
};

export default function CategoriesPage() {
  if (isNewUiEnabled()) {
    return (
      <PublicPageShell look="categories-title" structuredData={<Schema json={structuredData} />}>
        <CategoriesScreen sources={SOURCES} checkedOn={longDate(CHECKED_ON)} yearsOf={yearsLabel} />
        <GuideClose />
      </PublicPageShell>
    );
  }
  return (
    <PublicPageShell structuredData={<Schema json={structuredData} />}>
      <PublicPageHeader
        titleId="categories-title"
        size="title"
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={`¿En qué categoría compite en ${SEASON}?`}
        lede="Cuenta el año de nacimiento, no el día. No guardamos ni enviamos nada de lo que elijas."
      />
      <PublicReadingColumn>
        <h2 className="sr-only">Calculadora</h2>
        <CategoryCalculator />

        <section aria-labelledby="before-title" className="mt-14 border-t border-chalk-line pt-6 text-lg text-ramp-600">
          <h2 id="before-title" className="font-display text-2xl font-black uppercase leading-tight text-mat-night">
            Antes de inscribir
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-6">
            <li>Además de la edad, hay que cumplir el programa técnico de la categoría.</li>
            <li>Estas son las competiciones nacionales de la RFEG. Pregunta a tu federación autonómica por las suyas.</li>
            <li>
              Falta el Campeonato de España en Edad Escolar de rítmica, para nacidas y nacidos de 2011 a 2014: se va con
              la selección de tu comunidad.
            </li>
            <li>
              La licencia tiene que estar hecha 15 días antes de la inscripción. Mira las fechas en el{" "}
              <Link href="/blog/calendario-rfeg-2027-licencias-inscripciones" className={linkClass}>
                calendario {SEASON}
              </Link>
              .
            </li>
          </ul>
        </section>

        <section aria-labelledby="tables-title" className="mt-14 border-t border-chalk-line pt-6">
          <h2 id="tables-title" className="font-display text-2xl font-black uppercase leading-tight text-mat-night">
            Todas las tablas de {SEASON}
          </h2>
          <p className="mt-3 text-ramp-600">Toca una modalidad para ver sus tablas.</p>
          {DISCIPLINES.map(({ id, label, competitions }, index) => (
            <details key={id} className={cn("group border-b border-chalk-line pb-2", index === 0 && "mt-4 border-t")}>
              <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
                <h3 className="font-display text-xl font-extrabold uppercase leading-tight text-mat-night">{label}</h3>
                <ChevronDown
                  aria-hidden
                  className="h-5 w-5 shrink-0 text-ramp-400 transition-transform duration-150 group-open:rotate-180"
                />
              </summary>
              {id === "gaf" ? (
                <p className="mt-3 text-ramp-600">
                  El programa Base no va por edad. Lo tienes nivel a nivel en{" "}
                  <Link href="/blog/niveles-base-rfeg-2027-artistica-femenina" className={linkClass}>
                    los niveles Base {SEASON}
                  </Link>
                  .
                </p>
              ) : null}
              {competitions.map(({ name, page, categories }) => {
                const withApparatus = categories.some(({ apparatus }) => apparatus);
                return (
                  <div key={name} className="mt-6">
                    <h4 className="text-lg font-bold text-mat-night">{name}</h4>
                    <p className="text-ramp-600">
                      {page.includes(" ") ? "Páginas" : "Página"} {page} de la normativa
                    </p>
                    <GuideTable
                      label={`${label}: ${name}`}
                      head={["Categoría", "Nacimiento", ...(withApparatus ? ["Aparato"] : [])]}
                      rows={categories.map((category) => [
                        category.name,
                        yearsLabel(category),
                        ...(withApparatus ? [category.apparatus ?? ""] : []),
                      ])}
                    />
                  </div>
                );
              })}
            </details>
          ))}
        </section>

        <Sources sources={SOURCES} checkedOn={CHECKED_ON} />
      </PublicReadingColumn>
      <GuideClose />
    </PublicPageShell>
  );
}
