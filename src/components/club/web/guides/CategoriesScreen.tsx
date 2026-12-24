import Link from "next/link";

import { CHECKED_ON, DISCIPLINES, SEASON } from "@/lib/rfeg/categories-2027";
import type { BlogSource } from "@/lib/seo/blog";

import { ClubIcon } from "../../ClubIcon";
import { pageLook } from "../looks";
import { Sheet, webWidth } from "../WebFrame";
import { WebHero } from "../WebPieces";
import { ClubCalculator } from "./ClubCalculator";
import { SourcesNote } from "./GuideScreen";
import { DressedTable } from "./GuideText";

const link = "font-semibold text-club-ink underline decoration-2 underline-offset-4 decoration-[var(--group)]";

/** What category she is in: first to play with, then the tables it comes from. */
export function CategoriesScreen({
  sources,
  checkedOn,
  yearsOf,
}: {
  sources: readonly BlogSource[];
  checkedOn: string;
  yearsOf: (category: (typeof DISCIPLINES)[number]["competitions"][number]["categories"][number]) => string;
}) {
  return (
    <>
      <WebHero
        id="categories-title"
        look={pageLook("categories-title")}
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={`¿En qué categoría compite en ${SEASON}?`}
        lede="Cuenta el año de nacimiento, no el día. No guardamos ni enviamos nada de lo que elijas."
        size="guide"
        straight
      />
      <section aria-labelledby="calculator-title" className={`${webWidth} pb-6`}>
        <h2 id="calculator-title" className="sr-only">
          Calculadora
        </h2>
        <ClubCalculator />
      </section>
      <div className={`${webWidth} grid items-start gap-4 pb-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:pb-20`}>
        <Sheet className="p-5 sm:p-8 lg:p-10">
          <section aria-labelledby="tables-title">
            <h2 id="tables-title" className="text-[clamp(26px,3vw,36px)] font-bold">
              Todas las tablas de {SEASON}
            </h2>
            <p className="mt-2 text-lg text-club-soft">Toca una modalidad para ver sus tablas.</p>
            <div className="mt-5 grid gap-2.5">
              {DISCIPLINES.map(({ id, label, competitions }) => (
                <details key={id} className="group rounded-[20px] bg-club-fill px-4 sm:px-5">
                  <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
                    <h3 className="text-xl font-bold">{label}</h3>
                    <ClubIcon name="siguiente" className="transition-transform duration-150 group-open:rotate-180" />
                  </summary>
                  <div className="pb-5">
                    {id === "gaf" ? (
                      <p className="text-club-soft">
                        El programa Base no va por edad. Lo tienes nivel a nivel en{" "}
                        <Link href="/blog/niveles-base-rfeg-2027-artistica-femenina" className={link}>
                          los niveles Base {SEASON}
                        </Link>
                        .
                      </p>
                    ) : null}
                    {competitions.map(({ name, page, categories }) => {
                      const withApparatus = categories.some(({ apparatus }) => apparatus);
                      return (
                        <div key={name} className="mt-6 first:mt-2">
                          <h4 className="text-lg font-bold">{name}</h4>
                          <p className="text-club-soft">
                            {page.includes(" ") ? "Páginas" : "Página"} {page} de la normativa
                          </p>
                          <DressedTable
                            label={`${label}: ${name}`}
                            head={["Categoría", "Nacimiento", ...(withApparatus ? ["Aparato"] : [])]}
                            rows={categories.map((category) => [
                              category.name,
                              yearsOf(category),
                              ...(withApparatus ? [category.apparatus ?? ""] : []),
                            ])}
                          />
                        </div>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>
            <SourcesNote sources={sources} checkedOn={<time dateTime={CHECKED_ON}>{checkedOn}</time>} />
          </section>
        </Sheet>
        <Sheet className="p-5 sm:p-8 lg:sticky lg:top-6">
          <section aria-labelledby="before-title">
            <h2 id="before-title" className="text-[26px] font-bold">
              Antes de inscribir
            </h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-lg leading-snug text-club-soft marker:text-[var(--group)]">
              <li>Además de la edad, hay que cumplir el programa técnico de la categoría.</li>
              <li>
                Estas son las competiciones nacionales de la RFEG. Pregunta a tu federación autonómica por las suyas.
              </li>
              <li>
                Falta el Campeonato de España en Edad Escolar de rítmica, para nacidas y nacidos de 2011 a 2014: se va con
                la selección de tu comunidad.
              </li>
              <li>
                La licencia tiene que estar hecha 15 días antes de la inscripción. Mira las fechas en el{" "}
                <Link href="/blog/calendario-rfeg-2027-licencias-inscripciones" className={link}>
                  calendario {SEASON}
                </Link>
                .
              </li>
            </ul>
          </section>
        </Sheet>
      </div>
    </>
  );
}
