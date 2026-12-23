import type { Metadata } from "next";
import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { ARTISTIC } from "@/app/(site)/landings/landing-copy";
import { LandingHero } from "@/app/(site)/landings/LandingHero";
import {
  LandingStatement,
  TapeBlue,
} from "@/app/(site)/landings/LandingStatement";
import { LandingFacts } from "@/app/(site)/landings/LandingFacts";
import { LandingFaq, faqJsonLd } from "@/app/(site)/landings/LandingFaq";
import { LandingLinks } from "@/app/(site)/landings/LandingLinks";
import { LandingClose } from "@/app/(site)/landings/LandingClose";
import { LibraryPiece } from "@/app/(site)/landings/LibraryPiece";
import { LibraryScoreboard } from "@/app/(site)/landings/LibraryScoreboard";
import { RfegLevels } from "@/app/(site)/landings/RfegLevels";
import { SessionScriptCard } from "@/app/(site)/landings/SessionScriptCard";
import { LevelsPiece } from "@/app/(site)/mat/story/LevelsPiece";
import { TryListBand } from "@/components/club/web/WebPieces";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { StoryProvider } from "@/app/(site)/mat/story/StoryProvider";

const c = ARTISTIC;
const newUi = isNewUiEnabled();
const faqs = newUi
  ? [
      ...c.faqs,
      {
        question: "¿Qué no hace todavía?",
        answer:
          "No hay vídeos ni animaciones de cada elemento, y Zaltyko no está vinculado a ninguna federación ni gestiona licencias ni competiciones.",
      },
    ]
  : c.faqs;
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

export default function ArtisticLandingPage(): JSX.Element {
  return (
    <PublicPageShell structuredData={<Schema json={faqJsonLd(faqs)} />}>
      <StoryProvider>
        <LandingHero copy={c} piece={<LibraryPiece />} />
        {newUi ? (
          <TryListBand />
        ) : (
          <LandingStatement
            id="artistic-scoreboard"
            tone="chalk"
            ghost="GAF GAM"
            title={
              <>
                Diez aparatos. <TapeBlue>1.301 elementos.</TapeBlue>
              </>
            }
            body="Cada elemento con su número del Código, su grupo y su valor: una letra en los aparatos y puntos en el salto."
          >
            <LibraryScoreboard />
          </LandingStatement>
        )}
        <LandingStatement
          id="artistic-levels"
          tone="white"
          flip
          title={
            <>
              Del elemento <TapeBlue>al diploma.</TapeBlue>
            </>
          }
          body="Montas cada nivel con elementos de la biblioteca o con los tuyos, marcas los que consigue cada gimnasta y, cuando tiene todos los obligatorios, la pasas de nivel. El diploma sale listo para imprimir."
          piece={<LevelsPiece />}
        />
        <LandingStatement
          id="artistic-rfeg"
          tone="chalk"
          ghost="2027"
          title={
            <>
              Los niveles RFEG, <TapeBlue>listos para cargar.</TapeBlue>
            </>
          }
          body="Cargas los niveles del programa técnico RFEG 2027 con lo que pide cada aparato, como una copia que puedes editar. Consulta siempre el documento oficial antes de competir: Zaltyko no está afiliado a la RFEG."
        >
          <RfegLevels />
        </LandingStatement>
        <LandingStatement
          id="artistic-script"
          tone="white"
          title={
            <>
              Y en el guion <TapeBlue>de cada sesión.</TapeBlue>
            </>
          }
          body="Al preparar una sesión añades bloques de trabajo con elementos de la biblioteca, y la entrenadora llega a la pista sabiendo qué toca."
          piece={<SessionScriptCard />}
        />
        {/* The questions below already say it. */}
        {newUi ? null : <LandingFacts facts={c.facts} />}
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
