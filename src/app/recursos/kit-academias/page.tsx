import type { Metadata } from "next";
import Link from "next/link";

import { GuideClose, KitDownloads, guideBreadcrumb } from "@/app/(site)/blog/GuidePieces";
import { PublicPageHeader, PublicPageShell, PublicReadingColumn } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { KitScreen } from "@/components/club/web/guides/KitScreen";
import { DirectoryMeasurement } from "@/components/directory/DirectoryMeasurement";
import { SubscriptionForm } from "@/components/directory/SubscriptionForm";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { flag } from "@/lib/directory/contracts";
import { KIT_FILES, KIT_PATH } from "@/lib/seo/club-kit";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

const TITLE = "Plantillas gratis para clubes de gimnasia";
const DESCRIPTION =
  "Excel de asistencia, cuotas y grupos, permiso de fotos en Word y lista de la temporada 2027. Se descargan sin registro y se editan a tu gusto.";
const canonical = `${getPublicSiteUrl()}${KIT_PATH}`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: canonical,
    siteName: "Zaltyko",
    type: "website",
    images: ["/og-image.png"],
  },
};

const ENTRY_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": canonical,
      url: canonical,
      name: TITLE,
      description: DESCRIPTION,
      inLanguage: "es",
      isPartOf: { "@id": `${getPublicSiteUrl()}/#website` },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: KIT_FILES.map(({ file, label }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: label,
          url: `${canonical}/${file}`,
        })),
      },
    },
    guideBreadcrumb(TITLE, canonical),
  ],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ directoryEntryId?: string }> }) {
  const { directoryEntryId } = await searchParams;
  const originEntryId = directoryEntryId && ENTRY_ID.test(directoryEntryId) ? directoryEntryId : undefined;
  if (isNewUiEnabled()) {
    return (
      <PublicPageShell look="kit-title" structuredData={<Schema json={structuredData} />}>
        <DirectoryMeasurement id="kit" kind="resource" originEntryId={originEntryId} />
        <KitScreen title={TITLE}>{flag("communications") ? <SubscriptionForm purpose="kit" /> : null}</KitScreen>
        <GuideClose />
      </PublicPageShell>
    );
  }
  return (
    <PublicPageShell structuredData={<Schema json={structuredData} />}>
      <DirectoryMeasurement id="kit" kind="resource" originEntryId={originEntryId} />
      <PublicPageHeader
        titleId="kit-title"
        size="title"
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={TITLE}
        lede="Sin registrarte. Los nombres de los ejemplos son inventados: pon los tuyos."
      />
      <PublicReadingColumn>
        <KitDownloads files={KIT_FILES} />
        <p className="mt-5 text-ramp-600">Las de Excel también se abren con Google Sheets. Las de Word, con Google Docs.</p>

        <section aria-labelledby="kit-guides" className="mt-14 border-t border-chalk-line pt-6">
          <h2 id="kit-guides" className="font-display text-2xl font-black uppercase leading-tight text-mat-night">
            Cómo sacarles partido
          </h2>
          <ul className="mt-3">
            {KIT_FILES.map(({ file, label, guide }) => (
              <li key={file}>
                <Link
                  href={guide}
                  className="inline-flex min-h-11 items-center font-semibold text-mat-night underline underline-offset-4"
                >
                  Guía: {label.toLowerCase()}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="kit-before" className="mt-14 border-t border-chalk-line pt-6 text-lg text-ramp-600">
          <h2 id="kit-before" className="font-display text-2xl font-black uppercase leading-tight text-mat-night">
            Antes de llenarlas
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-6">
            <li>Guarda cada archivo donde solo entre quien lo necesita. Llevan datos de menores.</li>
            <li>No escribas motivos médicos, DNI ni datos bancarios.</li>
            <li>El permiso de fotos es un modelo general: que lo mire tu asesoría antes de repartirlo.</li>
          </ul>
        </section>
        {flag("communications") ? <SubscriptionForm purpose="kit" /> : null}
      </PublicReadingColumn>
      <GuideClose />
    </PublicPageShell>
  );
}
