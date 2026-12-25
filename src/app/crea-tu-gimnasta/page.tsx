import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ClubButton } from "@/components/club/controls";
import { MakeGymnast } from "@/components/club/gymnast/MakeGymnast";
import { WebFrame } from "@/components/club/web/WebFrame";
import { StartButton, WebClose } from "@/components/club/web/WebPieces";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

const baseUrl = getPublicSiteUrl();
const title = "Crea tu gimnasta en 3D";
const description =
  "Niña, niño o entrenadora: elige su pelo, su piel y su ropa, y mira cómo hace un mortal, una rueda o una pirueta. Gratis, sin cuenta y sin dar tu nombre.";
const images = [{ url: `${baseUrl}/gimnasta/crea-tu-gimnasta.png`, width: 1200, height: 630, alt: "Una niña, un niño y su entrenadora dibujados en 3D" }];

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${baseUrl}/crea-tu-gimnasta` },
  openGraph: { title, description, url: `${baseUrl}/crea-tu-gimnasta`, siteName: "Zaltyko", type: "website", images },
  twitter: { card: "summary_large_image", title, description, images },
};

export default function MakeGymnastPage() {
  if (!isNewUiEnabled()) notFound();
  return (
    <WebFrame>
      <MakeGymnast
        title="Crea tu gimnasta"
        lede="Elige su pelo, su piel y su ropa, y mira cómo hace un mortal. Gratis y sin cuenta."
      />
      <WebClose
        id="crea-close"
        title="¿Llevas un club de gimnasia?"
        text="Zaltyko lleva tus listas, clases, cuotas y niveles. Estamos preparando que cada gimnasta tenga el suyo en el perfil de su familia."
        actions={
          <>
            <StartButton origin="gimnasta" />
            <ClubButton asChild tone="ghost" className="min-h-14">
              <Link href="/demo?origen=gimnasta">Probar la demo</Link>
            </ClubButton>
          </>
        }
      />
    </WebFrame>
  );
}
