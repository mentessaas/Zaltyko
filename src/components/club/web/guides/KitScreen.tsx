import Link from "next/link";
import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { KIT_FILES, KIT_PATH } from "@/lib/seo/club-kit";
import type { BlogSlug } from "@/lib/seo/blog-slugs";

import { Cloth, groupVars } from "../../Leotard";
import { pageLook, webLook } from "../looks";
import { Sheet, webWidth } from "../WebFrame";
import { WebHero } from "../WebPieces";
import { GuideArt } from "./GuideArt";

/** Each template is a group of its own: it is found again by its colour. */
const LOOKS: LeotardLook[] = [
  webLook("esmeralda", "diag"),
  webLook("frambuesa", "v"),
  webLook("turquesa", "wave"),
  webLook("violeta", "sun"),
  webLook("cielo", "band"),
  webLook("granate", "gems"),
];

/** The free templates: seen before they are downloaded, without a form. */
export function KitScreen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <WebHero
        id="kit-title"
        look={pageLook("kit-title")}
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={title}
        lede="Sin registrarte. Los nombres de los ejemplos son inventados: pon los tuyos."
        size="guide"
      />
      <section aria-labelledby="kit-files" className={`${webWidth} pb-6`}>
        <h2 id="kit-files" className="sr-only">
          Las plantillas
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {KIT_FILES.map(({ file, label, format, about, guide }, index) => {
            const look = LOOKS[index % LOOKS.length]!;
            return (
              <li
                key={file}
                style={groupVars(look)}
                className="club-edge relative isolate flex flex-col overflow-clip rounded-[26px] bg-group p-3 text-white [--club-focus:#fff]"
              >
                <Cloth look={look} />
                <GuideArt id={guide.split("/").at(-1) as BlogSlug} look={look} className="relative h-[150px] rounded-[18px] p-4" />
                <div className="relative flex flex-1 flex-col p-3 pt-4">
                  <h3 className="text-balance text-[25px] font-bold !leading-[1.08]">{label}</h3>
                  <p className="mt-2 text-lg leading-snug">{about}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1 pt-5">
                    <a
                      href={`${KIT_PATH}/${file}`}
                      data-directory-action="kit"
                      download
                      aria-label={`Descargar en ${format}: ${label}`}
                      className="inline-flex min-h-[52px] items-center gap-2 rounded-[14px] bg-club-paper px-5 text-lg font-bold text-club-paper-ink transition-transform duration-100 active:scale-[0.96]"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-current" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
                      </svg>
                      {format}
                    </a>
                    <Link
                      href={guide}
                      aria-label={`Cómo se usa: ${label}`}
                      className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                    >
                      Cómo se usa
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <div className={`${webWidth} pb-14 lg:pb-20`}>
        <Sheet className="grid gap-x-12 gap-y-6 p-6 sm:p-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <h2 id="kit-before" className="text-[clamp(26px,3vw,36px)] font-bold">
              Antes de llenarlas
            </h2>
            <p className="mt-3 text-lg text-club-soft">
              Las de Excel también se abren con Google Sheets. Las de Word, con Google Docs.
            </p>
          </div>
          <ul className="grid gap-3 text-lg leading-snug">
            {[
              "Guarda cada archivo donde solo entre quien lo necesita. Llevan datos de menores.",
              "No escribas motivos médicos, DNI ni datos bancarios.",
              "El permiso de fotos es un modelo general: que lo mire tu asesoría antes de repartirlo.",
            ].map((rule) => (
              <li key={rule} className="rounded-2xl bg-club-fill px-4 py-3.5">
                {rule}
              </li>
            ))}
          </ul>
          {children}
        </Sheet>
      </div>
    </>
  );
}
