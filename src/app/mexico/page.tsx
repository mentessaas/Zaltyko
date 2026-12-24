import type { Metadata } from "next";
import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { MEXICO } from "@/app/(site)/landings/landing-copy";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { LandingHero } from "@/app/(site)/landings/LandingHero";
import {
  LandingStatement,
  TapeBlue,
} from "@/app/(site)/landings/LandingStatement";
import { LandingFacts } from "@/app/(site)/landings/LandingFacts";
import { LandingFaq, faqJsonLd } from "@/app/(site)/landings/LandingFaq";
import { LandingLinks } from "@/app/(site)/landings/LandingLinks";
import { LandingClose } from "@/app/(site)/landings/LandingClose";
import { TimezonePiece } from "@/app/(site)/landings/TimezonePiece";
import { PesoFeesPiece } from "@/app/(site)/landings/PesoFeesPiece";
import { MexicoToday } from "@/app/(site)/landings/MexicoToday";

const c = MEXICO;
const faqs = c.faqs;
const canonical = `${getPublicSiteUrl()}${c.path}`;

export const metadata: Metadata = {
  title: c.metaTitle,
  description: c.metaDescription,
  alternates: { canonical },
  openGraph: {
    title: `${c.metaTitle} | Zaltyko`,
    description: c.metaDescription,
    url: canonical,
    siteName: "Zaltyko",
    type: "website",
  },
};

export default function MexicoLandingPage(): JSX.Element {
  return (
    <PublicPageShell look="mexico" structuredData={<Schema json={faqJsonLd(faqs)} />}>
      <LandingHero copy={c} piece={<PesoFeesPiece />} />
      {isNewUiEnabled() ? null : (
        <LandingStatement
          id="mexico-hours"
          tone="chalk"
          ghost="MX"
          title={
            <>
              De Tijuana a Cancún, <TapeBlue>cada sede a su hora.</TapeBlue>
            </>
          }
          body="Cada sede tiene su zona horaria. Las sesiones y los vencimientos de las cuotas usan la hora local de la sede."
          piece={<TimezonePiece country="MX" />}
        />
      )}
      <LandingStatement
        id="mexico-today"
        tone="white"
        title={
          <>
            Lo que ya funciona <TapeBlue>en el plan Gratis.</TapeBlue>
          </>
        }
        body="Todo lo que necesitas para la tarde de tu academia, sin pagar nada."
      >
        <MexicoToday />
      </LandingStatement>
      <LandingFacts facts={c.facts} />
      <LandingFaq faqs={faqs} />
      <LandingLinks current={c.slug} />
      <LandingClose
        copy={c}
        secondary={{ href: "/contact", label: "Escríbenos" }}
      />
    </PublicPageShell>
  );
}
