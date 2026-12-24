import type { Metadata } from "next";

import { PublicPageHeader, PublicPageShell, PublicReadingColumn } from "@/app/(site)/mat/PublicPage";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import StatusLivePanel from "./StatusLivePanel";

const baseUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: "Estado del servicio",
  description: "Estado operativo de Zaltyko.",
  robots: { index: false, follow: true },
  alternates: { canonical: `${baseUrl}/status` },
};

export default function StatusPage() {
  return (
    <PublicPageShell look="status-title">
      <PublicPageHeader
        titleId="status-title"
        size="title"
        title="Estado del servicio"
        lede="Las señales que Zaltyko comprueba en este momento. Si notas algo raro, escríbenos desde Contacto."
      />
      <PublicReadingColumn>
        <StatusLivePanel />
      </PublicReadingColumn>
    </PublicPageShell>
  );
}
