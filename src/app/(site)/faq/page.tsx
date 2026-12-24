import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import {
  PublicFaqList,
  PublicPageClose,
  PublicPageHeader,
  PublicPageShell,
  publicContainerClass,
  registerLabel,
  tapeButtonClass,
  tapeOutlineButtonClass,
} from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { QuestionsBand } from "@/components/club/web/help/HelpScreen";
import { pageLook } from "@/components/club/web/looks";
import { WebHero } from "@/components/club/web/WebPieces";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { publicFaqs } from "@/lib/launch/public-faqs";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { cn } from "@/lib/utils";

const baseUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: "Preguntas frecuentes sobre software para academias de gimnasia",
  description:
    "Precios, plan gratis sin tarjeta, importación desde Excel y acceso de entrenadoras: lo que una academia pregunta antes de empezar con Zaltyko.",
  alternates: {
    canonical: `${baseUrl}/faq`,
  },
  openGraph: {
    title: "Preguntas frecuentes sobre Zaltyko",
    description:
      "Precios, plan gratis sin tarjeta, importación desde Excel y acceso de entrenadoras: lo que una academia pregunta antes de empezar con Zaltyko.",
    url: `${baseUrl}/faq`,
    type: "website",
  },
};

const categories = [{
  title: "Antes de empezar",
  questions: publicFaqs().map(({ question, answer }) => ({ q: question, a: answer })),
}];

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: categories.flatMap((category) =>
    category.questions.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    }))
  ),
};

const faqLede = (
  <>
    Resolvemos las dudas más comunes. ¿No encuentras tu respuesta?{" "}
    <Link href="/contact" className="font-semibold underline decoration-2 underline-offset-4 hover:decoration-[3px]">
      Contacta con nosotros
    </Link>
  </>
);

const faqClose = (
  <PublicPageClose
    titleId="faq-close-title"
    title="Empieza hoy con tu academia"
    text="Crea tu cuenta gratis en unos minutos, sin tarjeta. Si te queda alguna duda, escríbenos."
    actions={
      <>
        <Link href="/auth/register?role=owner" className={tapeButtonClass}>
          {registerLabel()}
          <ArrowRight aria-hidden />
        </Link>
        <Link href="/contact" className={tapeOutlineButtonClass}>
          Contactar
        </Link>
      </>
    }
  />
);

export default function FaqPage() {
  if (isNewUiEnabled()) {
    return (
      <PublicPageShell look="faq-page-title" structuredData={<Schema json={faqSchema} />}>
        <WebHero
          id="faq-page-title"
          look={pageLook("faq-page-title")}
          title="Preguntas frecuentes"
          lede={faqLede}
        />
        {categories.map((category, index) => (
          <QuestionsBand
            key={category.title}
            id={`faq-category-${index}`}
            title={category.title}
            idPrefix={`faq-${index}`}
            items={category.questions.map((item) => ({ question: item.q, answer: item.a }))}
          />
        ))}
        {faqClose}
      </PublicPageShell>
    );
  }
  return (
    <PublicPageShell
      structuredData={
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      }
    >
      <PublicPageHeader
        titleId="faq-page-title"
        title="Preguntas Frecuentes"
        lede={faqLede}
      />

      {/* Categorías: titular a la izquierda y preguntas en lista reglada, como
          las preguntas de la portada. */}
      {categories.map((category, index) => (
        <section
          key={category.title}
          aria-labelledby={`faq-category-${index}`}
          className="chalk-field border-b border-chalk-line"
        >
          <div className={cn(publicContainerClass, "grid gap-10 py-20 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-24")}>
            <h2
              id={`faq-category-${index}`}
              className="font-display text-[clamp(2rem,4.5vw,3.5rem)] font-black uppercase leading-[0.95] text-mat-night lg:sticky lg:top-28 lg:self-start"
            >
              {category.title}
            </h2>
            <PublicFaqList
              idPrefix={`faq-${index}`}
              items={category.questions.map((item) => ({ question: item.q, answer: item.a }))}
            />
          </div>
        </section>
      ))}

      {faqClose}
    </PublicPageShell>
  );
}
