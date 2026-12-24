import type { ReactNode } from "react";

import type { BlogPost, BlogSource } from "@/lib/seo/blog";
import { KIT_PATH, type KitFile } from "@/lib/seo/club-kit";

import { Cloth, groupVars } from "../../Leotard";
import { topicLook } from "../looks";
import type { ClipName } from "../story/gymnast-types";
import { Sheet, webWidth } from "../WebFrame";
import { WebHero } from "../WebPieces";
import { GuideArt } from "./GuideArt";
import { GuideText, partId, partsOf } from "./GuideText";
import { GuideTile } from "./TopicBlock";

/** In rhythmic she only does the wheel, and the boys' levels are not hers to show. */
const CLIPS: Partial<Record<BlogPost["slug"], ClipName>> = {
  "categorias-gimnasia-ritmica-2027": "rueda",
  "niveles-base-rfeg-2027-artistica-femenina": "mortal",
};
const WITHOUT_HER: ReadonlyArray<BlogPost["slug"]> = ["base-rfeg-2027-artistica-masculina"];

/** Download straight away: no form and no email. */
export function DownloadCard({ file, label, format, about }: KitFile) {
  return (
    <a
      href={`${KIT_PATH}/${file}`}
      data-directory-action="kit"
      download
      className="group flex min-h-14 items-center gap-3 rounded-2xl bg-club-paper p-3.5 text-club-paper-ink transition-transform duration-150 active:scale-[0.98] motion-reduce:transform-none"
    >
      <span
        aria-hidden="true"
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--group-light),#ffffff_40%)]"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-club-paper-ink" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block font-bold underline-offset-4 group-hover:underline">Descargar en {format}</span>
        <span className="block text-[15px] leading-snug text-[#5a5f80]">
          {label}. {about}
        </span>
      </span>
    </a>
  );
}

/** Where the facts come from and when somebody last read it. */
export function SourcesNote({ sources, checkedOn }: { sources: readonly BlogSource[]; checkedOn: ReactNode }) {
  if (sources.length === 0) return null;
  return (
    <section
      aria-labelledby="sources-title"
      className="mt-12 rounded-[20px] bg-[color-mix(in_srgb,var(--group-light)_18%,var(--club-bg))] p-5 sm:p-6"
    >
      <h2 id="sources-title" className="text-[22px] font-bold">
        De dónde sale
      </h2>
      <p className="mt-2 text-club-soft">
        Leído el {checkedOn}. Si algo no coincide, manda el documento oficial. Zaltyko no está vinculado a la RFEG ni a
        ninguna administración.
      </p>
      <ul className="mt-2">
        {sources.map(({ title, url }) => (
          <li key={url}>
            <a href={url} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
              {title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One guide: to read on white, with its colour all around. */
export function GuideScreen({
  post,
  checkedOn,
  related,
  downloads,
}: {
  post: BlogPost;
  checkedOn: string;
  related: ReadonlyArray<Pick<BlogPost, "slug" | "title">>;
  downloads: readonly KitFile[];
}) {
  const look = topicLook(post.category);
  const parts = partsOf(post.content);
  return (
    <>
      <WebHero
        id="guide-title"
        look={look}
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={post.title}
        lede={post.excerpt}
        meta={
          <>
            Revisado el <time dateTime={post.dateModified}>{checkedOn}</time>
          </>
        }
        size="guide"
        clip={CLIPS[post.slug]}
        beside={
          WITHOUT_HER.includes(post.slug) ? (
            <GuideArt id={post.slug} look={look} className="h-[190px] w-full max-w-[420px] rounded-[26px] bg-club-paper p-6 lg:h-[250px] lg:justify-self-center" />
          ) : undefined
        }
      />
      <div className={`${webWidth} grid items-start gap-4 pb-12 lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-6`}>
        <aside className="grid gap-4 lg:sticky lg:top-6 lg:order-2">
          {downloads.length ? (
            <section
              aria-label="Para descargar"
              className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-3 text-white [--club-focus:#fff]"
            >
              <Cloth look={look} />
              <div className="relative grid gap-2">
                <GuideArt id={post.slug} look={look} className="hidden h-[140px] lg:block" />
                {downloads.map((file) => (
                  <DownloadCard key={file.file} {...file} />
                ))}
              </div>
            </section>
          ) : null}
          {parts.length > 2 ? (
            <Sheet className="hidden p-6 lg:block">
              <nav aria-labelledby="parts-title">
                <h2 id="parts-title" className="text-xl font-bold">
                  En esta guía
                </h2>
                <ol className="mt-2">
                  {parts.map((part) => (
                    <li key={part}>
                      <a
                        href={`#${partId(part)}`}
                        className="flex min-h-11 items-center border-t border-club-line py-2 font-medium leading-snug underline-offset-4 hover:underline"
                      >
                        {part}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </Sheet>
          ) : null}
        </aside>
        <Sheet className="px-5 py-8 sm:p-10 lg:p-14">
          <article aria-labelledby="guide-title" className="max-w-[70ch]">
            <GuideText content={post.content} />
            <SourcesNote sources={post.sources} checkedOn={checkedOn} />
          </article>
        </Sheet>
      </div>
      {related.length ? (
        <nav aria-labelledby="related-title" className={`${webWidth} pb-12 lg:pb-16`}>
          <h2 id="related-title" className="text-[clamp(28px,3.4vw,42px)] font-bold">
            Sigue por aquí
          </h2>
          <ul style={groupVars(look)} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {related.map(({ slug, title }) => (
              <GuideTile key={slug} look={look} card={{ href: `/blog/${slug}`, title, art: slug }} />
            ))}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
