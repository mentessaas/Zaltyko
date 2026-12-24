import Link from "next/link";

import { PublicPageClose, registerLabel, tapeButtonClass, tapeOutlineButtonClass } from "@/app/(site)/mat/PublicPage";
import { KIT_PATH, type KitFile } from "@/lib/seo/club-kit";
import type { BlogSource } from "@/lib/seo/blog";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

const DATE = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });

/** «2026-12-24» → «24 de diciembre de 2026», the same on any server. */
export const longDate = (isoDate: string) => DATE.format(new Date(`${isoDate}T00:00:00Z`));

/** The path of a guide, for the structured data. */
export const guideBreadcrumb = (name: string, item: string) => ({
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Inicio", item: getPublicSiteUrl() },
    { "@type": "ListItem", position: 2, name: "Guías y plantillas", item: `${getPublicSiteUrl()}/blog` },
    { "@type": "ListItem", position: 3, name, item },
  ],
});

/** Download straight away: no form and no email. */
export function KitDownloads({ files }: { files: readonly KitFile[] }) {
  return (
    <ul>
      {files.map(({ file, label, format, about }) => (
        <li key={file} className="border-t border-chalk-line last:border-b">
          <a
            href={`${KIT_PATH}/${file}`}
            data-directory-action="kit"
            download
            className="flex min-h-16 items-center justify-between gap-4 py-3 text-mat-night underline-offset-4 hover:underline"
          >
            <span className="min-w-0">
              <span className="block text-lg font-semibold">{label}</span>
              <span className="block text-base text-ramp-600">{about}</span>
            </span>
            <span className="shrink-0 text-[15px] font-medium text-ramp-600">Descargar {format}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Where the facts come from and when somebody last read it. */
export function Sources({ sources, checkedOn }: { sources: readonly BlogSource[]; checkedOn: string }) {
  if (sources.length === 0) return null;
  return (
    <section aria-labelledby="sources-title" className="mt-14 border-t border-chalk-line pt-6">
      <h2 id="sources-title" className="font-display text-xl font-extrabold uppercase leading-tight text-mat-night">
        De dónde sale
      </h2>
      <p className="mt-2 text-ramp-600">
        Leído el {longDate(checkedOn)}. Si algo no coincide, manda el documento oficial. Zaltyko no está vinculado a la
        RFEG ni a ninguna administración.
      </p>
      <ul className="mt-3">
        {sources.map(({ title, url }) => (
          <li key={url}>
            <a href={url} className="inline-flex min-h-11 items-center font-semibold text-mat-night underline underline-offset-4">
              {title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The end of every guide: the kit for who is not ready, the club for who is. */
export function GuideClose() {
  return (
    <PublicPageClose
      titleId="guide-close"
      title="¿Y si esto lo llevara un programa?"
      text="Zaltyko organiza los grupos, las clases, la asistencia y las cuotas de tu club de gimnasia en un solo sitio."
      actions={
        <>
          <Link href="/auth/register?role=owner&origen=blog" className={tapeButtonClass}>
            {registerLabel()}
          </Link>
          <Link href="/demo?origen=blog" className={tapeOutlineButtonClass}>
            Ver demo
          </Link>
        </>
      }
      note="Gratis hasta 30 gimnastas y dos personas en el equipo."
    />
  );
}
