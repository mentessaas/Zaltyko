import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import Navbar from "@/app/(site)/Navbar";
import Footer from "@/app/(site)/Footer";
import { DisclosureAccordion } from "@/components/ui/disclosure-accordion";
import { SkipLink } from "@/components/ui/skip-link";
import type { Leotard } from "@/lib/club-ui/design";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { partId } from "@/components/club/web/guides/GuideText";
import { pageLook } from "@/components/club/web/looks";
import { PartsNav } from "@/components/club/web/PartsNav";
import { Sheet, WebFrame, webWidth } from "@/components/club/web/WebFrame";
import { WebClose, WebFaqList, WebHero } from "@/components/club/web/WebPieces";
import { cn } from "@/lib/utils";

/* ─────────────────────────────────────────────────────────────────────────
   Piezas comunes de las páginas públicas secundarias (producto, preguntas,
   contacto, ayuda, guías y legales), con el mismo lenguaje que la portada y
   los precios: barra y pie del mundo, banda de tapiz con marco de cinta para
   la cabecera, listas regladas sobre magnesio y cierre de vuelta al tapiz.
   Cada página conserva su metadata y su JSON-LD; el h1 abre la banda sin
   antetítulo encima (The Label Is Data Rule).
   ───────────────────────────────────────────────────────────────────────── */

/** CTA blanco tipo cinta sobre tapiz (el de la portada). */
export const tapeButtonClass =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-md bg-white px-7 text-base font-extrabold text-mat-deep transition-colors duration-150 ease-out hover:bg-chalk focus-visible:ring-white focus-visible:ring-offset-mat [&_svg]:size-4 [&_svg]:shrink-0";

/** Pareja del CTA de cinta: contorno blanco de 2 px que se aclara al pasar. */
export const tapeOutlineButtonClass =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-md border-2 border-white/60 px-7 text-base font-bold text-white transition-colors duration-150 ease-out hover:border-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-mat [&_svg]:size-4 [&_svg]:shrink-0";

/** The same button says the same thing on every page of each look. */
export const registerLabel = () => (isNewUiEnabled() ? "Crear mi club gratis" : "Crear academia gratis");

/** Contenedor público: 80 rem con márgenes de 24 / 40 / 56 px. */
export const publicContainerClass = "mx-auto max-w-7xl px-6 sm:px-10 lg:px-14";

/**
 * Barra pública, contenido principal y pie, iguales en todas las páginas.
 * `structuredData` (JSON-LD) se pinta tras el pie, donde ya estaba.
 */
export function PublicPageShell({
  children,
  structuredData,
  look,
}: {
  children: ReactNode;
  structuredData?: ReactNode;
  /** In the redesign the whole page wears this leotard: itself, or the id of its title (looks.ts). */
  look?: string | Leotard;
}) {
  if (isNewUiEnabled()) {
    return (
      <WebFrame structuredData={structuredData} look={typeof look === "string" ? pageLook(look) : look}>
        {children}
      </WebFrame>
    );
  }
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SkipLink href="#main-content">Saltar al contenido principal</SkipLink>
      <Navbar />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      {structuredData}
    </div>
  );
}

type PublicPageHeaderProps = {
  /** Id del h1, para `aria-labelledby` de la banda. */
  titleId: string;
  title: ReactNode;
  /**
   * Metadato pequeño bajo el titular (p. ej. la categoría de una guía). Nunca
   * va encima como antetítulo: el h1 abre la banda (The Label Is Data Rule).
   */
  meta?: ReactNode;
  lede?: ReactNode;
  /** Enlace de vuelta, en blanco sobre el tapiz. */
  back?: { href: string; label: string };
  /** `headline` para páginas de producto; `title` para guías y legales. */
  size?: "headline" | "title";
  /** Datos de la página bajo el lede (fecha de actualización, acciones…). */
  children?: ReactNode;
};

/**
 * Cabecera de página pública: banda de tapiz a sangre bajo la barra, con el
 * marco de cinta abierto por abajo (como la portada de precios), titular
 * condensado en mayúsculas y lede en blanco al 85 %.
 */
export function PublicPageHeader({
  titleId,
  title,
  meta,
  lede,
  back,
  size = "headline",
  children,
}: PublicPageHeaderProps) {
  if (isNewUiEnabled()) {
    return (
      <WebHero
        id={titleId}
        look={pageLook(titleId)}
        title={title}
        meta={meta}
        lede={lede}
        back={back}
        quiet={size === "title"}
      >
        {children}
      </WebHero>
    );
  }
  return (
    <section aria-labelledby={titleId} className="mat-field relative overflow-hidden pt-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-3 bottom-0 top-[4.75rem] border-x-[3px] border-t-[3px] border-white/80 sm:inset-x-6 sm:top-[5.5rem]"
      />
      <div className="relative mx-auto max-w-7xl px-8 pb-14 pt-12 sm:px-14 lg:pb-16 lg:pt-16">
        {back ? (
          <Link
            href={back.href}
            className="-ml-1 mb-6 inline-flex min-h-11 items-center gap-2 rounded-sm px-1 text-sm font-semibold text-white/85 transition-colors hover:text-white focus-visible:ring-white focus-visible:ring-offset-mat"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {back.label}
          </Link>
        ) : null}
        <h1
          id={titleId}
          className={cn(
            "font-display max-w-4xl font-black uppercase text-white",
            size === "title"
              ? "text-[clamp(2rem,3.5vw,3rem)] leading-[0.95]"
              : "text-[clamp(2.25rem,5vw,4rem)] leading-[0.92]"
          )}
        >
          {title}
        </h1>
        {meta ? <p className="mt-4 text-sm font-semibold text-white/85">{meta}</p> : null}
        {lede ? <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">{lede}</p> : null}
        {children ? <div className="mt-6">{children}</div> : null}
      </div>
    </section>
  );
}

type PublicPageCloseProps = {
  titleId: string;
  title: ReactNode;
  text?: ReactNode;
  /** Enlaces de acción, con `tapeButtonClass` / `tapeOutlineButtonClass`. */
  actions: ReactNode;
  note?: ReactNode;
};

/** Cierre de página: de vuelta al tapiz con el marco de cinta, como la portada. */
export function PublicPageClose({ titleId, title, text, actions, note }: PublicPageCloseProps) {
  if (isNewUiEnabled()) return <WebClose id={titleId} title={title} text={text} actions={actions} note={note} />;
  return (
    <section aria-labelledby={titleId} className="mat-field relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-3 border-[3px] border-white/80 sm:inset-6" />
      <div className="relative mx-auto grid max-w-7xl gap-8 px-8 py-20 sm:px-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:py-24">
        <div>
          <h2
            id={titleId}
            className="font-display max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] font-black uppercase leading-[0.95] text-white"
          >
            {title}
          </h2>
          {text ? <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">{text}</p> : null}
        </div>
        <div className="flex flex-col gap-3 lg:items-end">
          <div className="flex flex-col gap-3 sm:flex-row">{actions}</div>
          {note ? <p className="text-sm text-white/80">{note}</p> : null}
        </div>
      </div>
    </section>
  );
}

type PublicFaqListProps = {
  idPrefix: string;
  items: readonly { question: string; answer: string }[];
  className?: string;
};

/**
 * Preguntas sobre <details> nativo, como las de la portada: regla de 3 px
 * arriba y filas regladas. Todas abiertas al cargar, para que el texto
 * visible sea el mismo que el de los datos estructurados de la página.
 */
export function PublicFaqList({ idPrefix, items, className }: PublicFaqListProps) {
  if (isNewUiEnabled()) return <WebFaqList idPrefix={idPrefix} items={items} className={className} />;
  const entries = items.map((item, i) => ({
    id: `${idPrefix}-${i}`,
    title: item.question,
    content: <p>{item.answer}</p>,
  }));
  return (
    <DisclosureAccordion
      items={entries}
      exclusive={false}
      defaultOpen={entries.map((entry) => entry.id)}
      className={cn("rounded-none border-x-0 border-b-0 border-t-[3px] border-t-mat-night bg-transparent", className)}
      classNames={{
        item: "bg-transparent open:bg-white/70",
        trigger: "px-0 py-5 text-lg font-bold text-mat-night hover:bg-transparent group-open:text-mat sm:px-2",
        marker: "text-mat",
        content: "px-0 pb-6 text-base leading-relaxed text-ramp-600 sm:px-2",
      }}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Plantilla de lectura de las páginas legales: columna de unos 68 caracteres
   sobre blanco, texto de trabajo a 1 rem con interlineado 1,75 y apartados
   en lista reglada (regla de 3 px arriba, línea de magnesio entre apartados).
   El texto llega tal cual desde cada página.
   ───────────────────────────────────────────────────────────────────────── */

export function PublicReadingColumn({ children, parts }: { children: ReactNode; parts?: readonly string[] }) {
  if (isNewUiEnabled()) {
    return (
      <div className={cn(webWidth, "pb-14 lg:pb-20", parts && "grid items-start gap-4 lg:grid-cols-[auto_minmax(0,380px)] lg:justify-between")}>
        <Sheet className="px-5 py-8 sm:w-fit sm:p-10 lg:p-14">
          <div className="max-w-full sm:w-[56ch]">{children}</div>
        </Sheet>
        {parts ? (
          <div className="rounded-[26px] lg:sticky lg:top-6 lg:max-h-[calc(100dvh-108px)] lg:overflow-y-auto lg:[body:has(header.fixed)_&]:top-[84px]">
            <PartsNav title="En esta página" parts={parts} />
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="bg-white">
      <div className={cn(publicContainerClass, "py-14 lg:py-20")}>
        <div className="max-w-[68ch]">{children}</div>
      </div>
    </div>
  );
}

/** A piece of a legal text: a paragraph, a list or a table. */
export type LegalPiece =
  | string
  | { list: readonly string[] }
  | { table: { caption: string; head: readonly string[]; rows: readonly (readonly string[])[] } }
  | { link: { href: string; label: string } };
export type LegalSection = { title: string; paragraphs: readonly LegalPiece[] };

function LegalBlock({ piece }: { piece: LegalPiece }) {
  if (typeof piece === "string") return <p>{piece}</p>;
  if ("list" in piece) {
    return (
      <ul className="list-disc space-y-2 pl-5">
        {piece.list.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }
  if ("link" in piece) {
    return (
      <p>
        <a className="font-semibold underline decoration-2 underline-offset-4" href={piece.link.href}>
          {piece.link.label}
        </a>
      </p>
    );
  }
  // On a phone each row is read as a small list: the heads of the columns go with their cell.
  const { caption, head, rows } = piece.table;
  return (
    <table className="block w-full border-collapse text-left text-sm leading-relaxed sm:table">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col" className="border-b border-chalk-line py-2 pr-4 align-bottom font-semibold text-mat-night">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block sm:table-row-group">
        {rows.map((row) => (
          <tr key={row[0]} className="block border-b border-chalk-line py-3 sm:table-row sm:py-0">
            {row.map((cell, column) => (
              <td key={head[column]} className={cn("block py-0.5 align-top sm:table-cell sm:py-3 sm:pr-4", column === 0 && "font-semibold text-mat-night")}>
                {column > 0 ? <span className="font-semibold sm:hidden">{head[column]}: </span> : null}
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PublicLegalSections({
  sections,
}: {
  sections: readonly LegalSection[];
}) {
  return (
    <div className="mt-12 border-t-[3px] border-mat-night">
      {sections.map((section) => (
        <article key={section.title} className="border-b border-chalk-line py-8">
          <h2
            id={partId(section.title)}
            className="scroll-mt-24 font-display text-xl font-extrabold uppercase leading-tight text-mat-night"
          >
            {section.title}
          </h2>
          <div className="mt-4 space-y-4 text-base leading-[1.75] text-ramp-600">
            {section.paragraphs.map((piece, index) => (
              <LegalBlock key={index} piece={piece} />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
