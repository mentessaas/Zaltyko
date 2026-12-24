import type { Metadata } from "next";
import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { SPAIN, SPAIN_FAQ_QUESTIONS } from "@/app/(site)/landings/landing-copy";
import { CLUB_SALE_NOTE, publicFaqs } from "@/lib/launch/public-faqs";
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
import { GymWords } from "@/app/(site)/landings/GymWords";
import { RfegLevels } from "@/app/(site)/landings/RfegLevels";
import { PlanCalculator } from "@/app/(site)/mat/story/PlanCalculator";
import { TryIt } from "@/app/(site)/mat/HomeSections";
import { TryListBand } from "@/components/club/web/WebPieces";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

const c = SPAIN;
const faqs = publicFaqs().filter((faq) =>
  SPAIN_FAQ_QUESTIONS.includes(
    faq.question as (typeof SPAIN_FAQ_QUESTIONS)[number]
  )
);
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

/** The calculator, and whether Club can be paid for yet. */
function SpainPrice(): JSX.Element {
  if (!isNewUiEnabled()) return <PlanCalculator interval="month" />;
  return (
    <div className="grid w-full max-w-[560px] gap-3">
      <PlanCalculator interval="month" club />
      {CLUB_SALE_NOTE ? (
        <p className="font-semibold">{CLUB_SALE_NOTE}</p>
      ) : null}
    </div>
  );
}

export default function SpainLandingPage(): JSX.Element {
  return (
    <PublicPageShell look="espana" structuredData={<Schema json={faqJsonLd(faqs)} />}>
      <LandingHero copy={c} piece={<SpainPrice />} />
      {isNewUiEnabled() ? null : (
        <LandingStatement
          id="spain-hours"
          tone="chalk"
          ghost="17:30"
          title={
            <>
              Península o Canarias: <TapeBlue>cada sede, a su hora.</TapeBlue>
            </>
          }
          body="Cada sede tiene su zona horaria. Las sesiones y los vencimientos de las cuotas usan la hora local de la sede."
          piece={<TimezonePiece country="ES" />}
        />
      )}
      <LandingStatement
        id="spain-words"
        tone="mat"
        flip
        title={
          <>
            Con las palabras <TapeBlue>de vuestro gimnasio.</TapeBlue>
          </>
        }
        body="La biblioteca de artística está escrita como se habla en los gimnasios de España: kippe, molino, flik-flak, rondada o vuelta de plantas."
      >
        <GymWords />
      </LandingStatement>
      {isNewUiEnabled() ? null : (
        <LandingStatement
          id="spain-rfeg"
          tone="chalk"
          ghost="2027"
          title={
            <>
              Los niveles RFEG, <TapeBlue>listos para cargar.</TapeBlue>
            </>
          }
          body="En artística cargas los niveles del programa técnico RFEG 2027 con lo que pide cada aparato, como una copia que puedes editar. Consulta siempre el documento oficial antes de competir: Zaltyko no está afiliado a la RFEG."
        >
          <RfegLevels />
        </LandingStatement>
      )}
      {isNewUiEnabled() ? <TryListBand /> : <TryIt />}
      <LandingFacts facts={c.facts} />
      <LandingFaq faqs={faqs} />
      <LandingLinks current={c.slug} />
      <LandingClose
        copy={c}
        secondary={{ href: "/pricing", label: "Ver planes y precios" }}
      />
    </PublicPageShell>
  );
}
