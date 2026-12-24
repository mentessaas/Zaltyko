import Link from "next/link";

import type { HelpArticle } from "@/lib/help/articles";

import { ClubIcon } from "../../ClubIcon";
import { ClubButton } from "../../controls";
import { Cloth, groupVars } from "../../Leotard";
import { webWidth } from "../WebFrame";
import { WebHero } from "../WebPieces";
import { helpDress } from "./HelpScreen";

/** Four steps, one on each piece. `part` is where its category goes among the others: it keeps its colour. */
export function HelpGuideScreen({
  article,
  part,
  siblings,
}: {
  article: HelpArticle;
  part: number;
  siblings: readonly HelpArticle[];
}) {
  const { look, icon } = helpDress(part);
  return (
    <>
      <WebHero
        id="help-article-title"
        look={look}
        back={{ href: "/ayuda", label: "Todas las guías de ayuda" }}
        title={article.title}
        meta={article.category}
        lede={article.summary}
        size="guide"
      />
      <article aria-labelledby="help-article-title" className={`${webWidth} pb-14 lg:pb-20`}>
        <section
          aria-labelledby="help-steps-title"
          style={groupVars(look)}
          className="club-edge relative isolate overflow-clip rounded-[30px] bg-group p-4 text-white [--club-focus:#fff] sm:p-7 lg:p-9"
        >
          <Cloth look={look} />
          <div className="relative">
            <h2 id="help-steps-title" className="px-1 text-[clamp(28px,3.4vw,42px)] font-bold">
              Paso a paso
            </h2>
            <ol className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:gap-3">
              {article.steps.map((step, index) => (
                <li
                  key={step}
                  className="flex min-h-[132px] flex-col gap-3 rounded-[20px] bg-club-paper p-5 text-club-paper-ink lg:min-h-[168px] lg:p-6"
                >
                  <span className="font-club-display text-[44px] font-bold leading-none text-[var(--group)]">
                    <span className="sr-only">Paso </span>
                    {index + 1}
                  </span>
                  <span className="text-balance text-xl font-semibold leading-snug">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:gap-6">
          {siblings.length ? (
            <nav aria-labelledby="help-more-title" className="rounded-[26px] bg-club-fill p-5 sm:p-7">
              <h2 id="help-more-title" className="flex items-center gap-2.5 text-[24px] font-bold">
                <ClubIcon name={icon} className="h-7 w-7" />
                Más de {article.category.toLowerCase()}
              </h2>
              <ul className="mt-2">
                {siblings.map(({ slug, title }) => (
                  <li key={slug} className="border-t border-club-line first:border-0">
                    <Link
                      href={`/help/${slug}`}
                      className="flex min-h-[56px] items-center justify-between gap-3 py-2 text-lg font-semibold underline-offset-4 hover:underline"
                    >
                      {title}
                      <ClubIcon name="siguiente" className="-rotate-90" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          <section aria-labelledby="help-direct-title" className="rounded-[26px] bg-club-fill p-5 sm:p-7">
            <h2 id="help-direct-title" className="text-[24px] font-bold">
              ¿Sigue sin salir?
            </h2>
            <p className="mb-5 mt-2 text-lg leading-snug">
              Cuéntanos qué estabas haciendo y te decimos el siguiente paso.
            </p>
            <ClubButton asChild className="min-h-14 px-6 text-lg">
              <Link href="/contact?type=support">Escribirnos</Link>
            </ClubButton>
          </section>
        </div>
      </article>
    </>
  );
}
