import Link from "next/link";
import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import type { HelpCategory } from "@/lib/help/articles";

import { ClubIcon, type IconName } from "../../ClubIcon";
import { Cloth, groupVars } from "../../Leotard";
import { pageLook, webLook } from "../looks";
import { Sheet, webWidth } from "../WebFrame";
import { WebFaqList, WebHero } from "../WebPieces";

/** The colour and the sign of each part of the panel, in the order of the categories. */
const DRESS: Array<{ look: LeotardLook; icon: IconName }> = [
  { look: webLook("violeta", "sun"), icon: "hoy" },
  { look: webLook("frambuesa", "v"), icon: "gimnastas" },
  { look: webLook("cielo", "band"), icon: "horario" },
  { look: webLook("esmeralda", "diag"), icon: "cobros" },
  { look: webLook("mandarina", "side"), icon: "club" },
];
export const helpDress = (index: number) => DRESS[index % DRESS.length]!;

/** The help: each part of the panel in its colour, with its guides on white. */
export function HelpScreen({
  categories,
  faqs,
}: {
  categories: readonly HelpCategory[];
  faqs: readonly { question: string; answer: string }[];
}) {
  return (
    <>
      <WebHero
        id="help-title"
        look={pageLook("help-title")}
        title="¿En qué te ayudamos?"
        lede="Guías de cuatro pasos. Y si no está lo tuyo, nos escribes."
        straight
      />
      <section aria-labelledby="help-categories-title" className={`${webWidth} pb-14 lg:pb-20`}>
        <h2 id="help-categories-title" className="sr-only">
          Explorar por categoría
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:gap-4">
          {categories.map((category, index) => {
            const { look, icon } = helpDress(index);
            return (
              <li
                key={category.title}
                style={groupVars(look)}
                // Three and two: the row is always full.
                className={`club-edge relative isolate flex flex-col overflow-clip rounded-[26px] bg-group p-4 text-white [--club-focus:#fff] ${
                  index < 2 ? "lg:col-span-3" : "lg:col-span-2"
                } ${index === categories.length - 1 && categories.length % 2 ? "sm:max-lg:col-span-2" : ""}`}
              >
                <Cloth look={look} />
                <div className="relative flex items-start justify-between gap-3 px-1.5 pb-5 pt-1.5">
                  <div>
                    <h3 className="text-[30px] font-bold !leading-none">{category.title}</h3>
                    <p className="mt-2 text-lg leading-snug">{category.description}</p>
                  </div>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-club-paper text-club-paper-ink">
                    <ClubIcon name={icon} className="h-7 w-7" />
                  </span>
                </div>
                <ul className="relative mt-auto grid gap-1.5">
                  {category.articles.map((article) => (
                    <li key={article.slug}>
                      <Link
                        href={`/help/${article.slug}`}
                        className="flex min-h-[58px] items-center justify-between gap-3 rounded-2xl bg-club-paper px-4 py-3 text-lg font-semibold leading-snug text-club-paper-ink transition-transform duration-100 active:scale-[0.98]"
                      >
                        {article.title}
                        <ClubIcon name="siguiente" className="-rotate-90" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </section>
      <QuestionsBand id="help-faq-title" title="Preguntas frecuentes" idPrefix="help-faq" items={faqs} />
    </>
  );
}

/** Questions on their white piece, with their title on the cloth. */
export function QuestionsBand({
  id,
  title,
  idPrefix,
  items,
  children,
}: {
  id: string;
  title: ReactNode;
  idPrefix: string;
  items: readonly { question: string; answer: string }[];
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`${webWidth} grid items-start gap-x-10 gap-y-6 pb-14 lg:grid-cols-[minmax(0,0.62fr)_minmax(0,1.38fr)] lg:pb-20`}
    >
      <div className="lg:sticky lg:top-10">
        <h2 id={id} className="text-balance text-[clamp(34px,4.6vw,60px)] font-bold !leading-none">
          {title}
        </h2>
        {children}
      </div>
      <Sheet className="px-5 py-2 sm:px-8">
        <WebFaqList idPrefix={idPrefix} items={items} className="[&>details:first-child]:border-t-0 [&>details:last-child]:border-b-0" />
      </Sheet>
    </section>
  );
}
