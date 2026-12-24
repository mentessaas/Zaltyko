import type { Metadata } from "next";
import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { RHYTHMIC } from "@/app/(site)/landings/landing-copy";
import { LandingHero } from "@/app/(site)/landings/LandingHero";
import { LandingStatement, Tape } from "@/app/(site)/landings/LandingStatement";
import { LandingFacts } from "@/app/(site)/landings/LandingFacts";
import { LandingFaq, faqJsonLd } from "@/app/(site)/landings/LandingFaq";
import { LandingLinks } from "@/app/(site)/landings/LandingLinks";
import { LandingClose } from "@/app/(site)/landings/LandingClose";
import { RhythmicLevelPiece } from "@/app/(site)/landings/RhythmicLevelPiece";
import { ApparatusWall } from "@/app/(site)/landings/ApparatusWall";
import { FeesPiece } from "@/app/(site)/mat/story/FeesPiece";
import { TryFees } from "@/components/club/web/TryFees";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { StoryProvider } from "@/app/(site)/mat/story/StoryProvider";

const c = RHYTHMIC;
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

export default function RhythmicLandingPage(): JSX.Element {
  return (
    <PublicPageShell look="gimnasia-ritmica" structuredData={<Schema json={faqJsonLd(faqs)} />}>
      <StoryProvider>
        <LandingHero copy={c} piece={<RhythmicLevelPiece />} />
        {isNewUiEnabled() ? null : (
          <LandingStatement
            id="rhythmic-apparatus"
            tone="mat"
            ghost="CINTA"
            title={
              <>
                Tú escribes <Tape>cada nivel.</Tape>
              </>
            }
            body="En rítmica no hay biblioteca cargada: escribes los elementos de cada nivel con tus palabras, los repartes por aparato y marcas cuáles son obligatorios. Cada gimnasta lleva su progreso y, al completar el nivel, su diploma."
          >
            <ApparatusWall />
          </LandingStatement>
        )}
        <LandingStatement
          id="rhythmic-fees"
          tone="chalk"
          flip
          title={
            <>
              {isNewUiEnabled() ? (
                "Prueba a apuntar un pago"
              ) : (
                <>
                  Cuotas al día, <Tape>sin libreta.</Tape>
                </>
              )}
            </>
          }
          body="Emites las cuotas mensuales de cada familia y registras los pagos que recibes: ves al momento qué está pendiente y qué está pagado."
          piece={isNewUiEnabled() ? <TryFees /> : <FeesPiece />}
        />
        <LandingFacts facts={c.facts} />
        <LandingFaq faqs={faqs} />
        <LandingLinks current={c.slug} />
        <LandingClose
          copy={c}
          secondary={{ href: "/features", label: "Ver el producto" }}
        />
      </StoryProvider>
    </PublicPageShell>
  );
}
