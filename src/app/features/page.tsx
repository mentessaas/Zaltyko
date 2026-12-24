import type { Metadata } from "next";
import Link from "next/link";

import FeaturesSection from "@/app/(site)/FeaturesSection";
import {
  PublicPageClose,
  PublicPageHeader,
  PublicPageShell,
  registerLabel,
  tapeButtonClass,
  tapeOutlineButtonClass,
} from "@/app/(site)/mat/PublicPage";
import { FeaturesPage as ClubFeaturesPage } from "@/components/club/web/FeaturesPage";
import { StartButton } from "@/components/club/web/WebPieces";
import { Schema } from "@/components/Schema";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

const baseUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: "Funcionalidades para academias de gimnasia",
  description:
    "Gestión de gimnastas, grupos, cuotas manuales, asistencia y familias para academias de gimnasia artística y rítmica.",
  alternates: {
    canonical: `${baseUrl}/features`,
  },
  openGraph: {
    title: "Funcionalidades de Zaltyko | Software para gimnasia",
    description:
      "Gestión de gimnastas, grupos, cuotas manuales, asistencia y familias para academias de gimnasia artística y rítmica.",
    url: `${baseUrl}/features`,
    siteName: "Zaltyko",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Funcionalidades de Zaltyko",
    description:
      "Todo lo que necesitas para administrar tu academia de gimnasia.",
  },
};

const featureSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Zaltyko",
  applicationCategory: "BusinessApplication",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "EUR",
    description: "Plan Gratis: hasta 30 gimnastas, grupos y clases sin límite",
  },
};

export default function FeaturesPage() {
  return (
    <PublicPageShell look="features-title" structuredData={<Schema json={featureSchema} />}>
      <PublicPageHeader
        titleId="features-title"
        title={
          <>
            Todo lo que hace Zaltyko,{" "}
            <span className="tape-strip">pieza a pieza.</span>
          </>
        }
        lede="Gimnastas, clases, asistencia y cuotas en un solo sitio, con tu equipo dentro."
      >
        {isNewUiEnabled() ? <StartButton origin="producto" onSunny /> : null}
      </PublicPageHeader>
      {isNewUiEnabled() ? <ClubFeaturesPage /> : <FeaturesSection />}

      <PublicPageClose
        titleId="features-close-title"
        title="Prueba Zaltyko con tu academia"
        text="Crea tu cuenta gratis, configura tu academia y añade tus gimnastas, grupos y clases."
        actions={
          <>
            <Link href="/auth/register?role=owner" className={tapeButtonClass}>
              {registerLabel()}
            </Link>
            <Link href="/pricing" className={tapeOutlineButtonClass}>
              Ver planes y precios
            </Link>
          </>
        }
        note="Gratis hasta 30 gimnastas · Sin tarjeta"
      />
    </PublicPageShell>
  );
}
