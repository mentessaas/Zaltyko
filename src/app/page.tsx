import type { Metadata } from "next";
import { Schema } from "@/components/Schema";
import Navbar from "@/app/(site)/Navbar";
import Footer from "@/app/(site)/Footer";
import MatHero from "@/app/(site)/mat/MatHero";
import {
  AfternoonMoments,
  FirstDay,
  ImplementedNow,
  MatClose,
  MatFaq,
  OneBoard,
  PlansLine,
  SpeaksGymnastics,
  TryIt,
} from "@/app/(site)/mat/HomeSections";
import { ApparatusBand } from "@/app/(site)/mat/story/ApparatusBand";
import { LastNight } from "@/app/(site)/mat/story/LastNight";
import { StoryClock } from "@/app/(site)/mat/story/StoryClock";
import { StoryProvider } from "@/app/(site)/mat/story/StoryProvider";
import { HomePage as ClubHomePage } from "@/components/club/web/HomePage";
import { WebFrame } from "@/components/club/web/WebFrame";
import { SkipLink } from "@/components/ui/skip-link";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { homeStructuredData } from "@/lib/launch/home-structured-data";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { firstClubsPlacesLeft } from "@/modules/saas-billing/application/first-clubs";

// Home «Magnesio sobre tapiz». El contenido sale del catálogo público del
// lanzamiento (ESSENTIAL_FEATURES y ESSENTIAL_FAQS); el visible y los datos
// estructurados deben decir lo mismo.
const baseUrl = getPublicSiteUrl();
const description = "Software de gestión en español para academias de gimnasia de cualquier país: clases, pase de lista y cuotas. Gratis hasta 30 gimnastas. Foco: España y México.";
const structuredData = homeStructuredData({ description, url: baseUrl });
export const metadata: Metadata = {
  title: "Zaltyko – Software para academias de gimnasia",
  description,
  alternates: { canonical: baseUrl },
  openGraph: { title: "Zaltyko", description, url: baseUrl, locale: "es_ES", type: "website" },
};

export default async function HomePage() {
  const schemas = (
    <>
      <Schema json={structuredData.softwareApplication} />
      <Schema json={structuredData.faqPage} />
    </>
  );
  if (isNewUiEnabled()) {
    return (
      <WebFrame structuredData={schemas}>
        <ClubHomePage placesLeft={await firstClubsPlacesLeft()} />
      </WebFrame>
    );
  }
  return (
    <>
      <SkipLink href="#main-content">Saltar al contenido principal</SkipLink>
      <Navbar extra={<StoryClock />} />
      <main id="main-content" className="overflow-x-clip">
        <StoryProvider>
          <MatHero />
          <ApparatusBand />
          <LastNight />
          <OneBoard />
          <AfternoonMoments />
          <SpeaksGymnastics />
          <FirstDay />
          <TryIt />
          <ImplementedNow />
          <PlansLine />
          <MatFaq />
          <MatClose />
        </StoryProvider>
      </main>
      <Footer />
      {schemas}
    </>
  );
}
