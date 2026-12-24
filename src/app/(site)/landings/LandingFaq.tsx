import type { LandingFaq as LandingFaqItem } from "./landing-copy";
import { PublicFaqList } from "@/app/(site)/mat/PublicPage";
import { QuestionsBand } from "@/components/club/web/help/HelpScreen";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

export function LandingFaq({
  faqs,
}: {
  faqs: readonly LandingFaqItem[];
}): JSX.Element {
  if (isNewUiEnabled())
    return <QuestionsBand id="landing-faq-title" title="Preguntas" idPrefix="landing-faq" items={faqs} />;
  return (
    <section aria-labelledby="landing-faq-title" className="chalk-field">
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(56px,6.2vw,90px)]">
        <div className="max-w-4xl">
          <h2
            id="landing-faq-title"
            className="mb-10 font-display text-[clamp(2.25rem,4.6vw,4rem)] font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance]"
          >
            Preguntas
          </h2>
          <PublicFaqList idPrefix="landing-faq" items={faqs} />
        </div>
      </div>
    </section>
  );
}

export function faqJsonLd(faqs: readonly LandingFaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}
