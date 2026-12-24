import type { Metadata } from "next";
import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { EXCEL } from "@/app/(site)/landings/landing-copy";
import { LandingHero } from "@/app/(site)/landings/LandingHero";
import { LandingStatement, Tape } from "@/app/(site)/landings/LandingStatement";
import { LandingFacts } from "@/app/(site)/landings/LandingFacts";
import { LandingFaq, faqJsonLd } from "@/app/(site)/landings/LandingFaq";
import { LandingLinks } from "@/app/(site)/landings/LandingLinks";
import { LandingClose } from "@/app/(site)/landings/LandingClose";
import { ExcelColumns } from "@/app/(site)/landings/ExcelColumns";
import { ImportSteps } from "@/app/(site)/landings/ImportSteps";
import { ImportPiece } from "@/app/(site)/mat/story/ImportPiece";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { StoryProvider } from "@/app/(site)/mat/story/StoryProvider";

const c = EXCEL;
const newUi = isNewUiEnabled();
const GROUPS_QUESTION = "¿Tengo que crear antes los grupos?";
/** The setup of a club makes the groups of the list; a list brought later still needs them. */
const faqs = c.faqs.map((faq) =>
  newUi && faq.question === GROUPS_QUESTION
    ? {
        ...faq,
        answer:
          "Al crear tu club, no: Zaltyko prepara los grupos con los nombres que trae tu lista. Si subes otro Excel más adelante, el grupo tiene que existir ya con el mismo nombre; si está lleno, esa fila se queda fuera y lo ves antes de guardar.",
      }
    : faq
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

export default function ExcelLandingPage(): JSX.Element {
  return (
    <PublicPageShell look="pasar-de-excel" structuredData={<Schema json={faqJsonLd(faqs)} />}>
      <StoryProvider>
        <LandingHero copy={c} piece={<ImportPiece />} />
        <LandingStatement
          id="excel-columns"
          tone="chalk"
          ghost="A1"
          title={
            <>
              Las columnas <Tape>que entiende.</Tape>
            </>
          }
          body="Solo Nombre y Apellidos son obligatorias. Si tu hoja usa otros títulos, también los reconoce: estos son algunos."
        >
          <ExcelColumns />
        </LandingStatement>
        {newUi ? null : (
          <LandingStatement
            id="excel-steps"
            tone="mat"
            title={
              <>
                Cuatro pasos <Tape>y está dentro.</Tape>
              </>
            }
            body="Lo haces desde la cuenta de la propiedad o de la administración."
          >
            <ImportSteps fromStart={newUi} />
          </LandingStatement>
        )}
        <LandingFacts facts={c.facts} />
        <LandingFaq faqs={faqs} />
        <LandingLinks current={c.slug} />
        <LandingClose
          copy={
            newUi
              ? {
                  ...c,
                  closeText:
                    "Crea tu club y pega la lista: en unos minutos tienes a tus gimnastas en su grupo.",
                }
              : c
          }
          secondary={{ href: "/demo?origen=pasar-de-excel", label: "Ver demo" }}
        />
      </StoryProvider>
    </PublicPageShell>
  );
}
