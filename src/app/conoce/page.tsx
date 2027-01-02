import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { ClubButton } from "@/components/club/controls";
import { Cloth, groupVars } from "@/components/club/Leotard";
import { pageLook, webLook } from "@/components/club/web/looks";
import { Sheet, webWidth } from "@/components/club/web/WebFrame";
import { StartButton, WebHero } from "@/components/club/web/WebPieces";
import { DEMO_GUIDES, guideFile, type DemoGuideId } from "@/components/demo/club/guides";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

const canonical = `${getPublicSiteUrl()}/conoce`;
const title = "Qué es Zaltyko y quién lo hace";
const description = "Para qué sirve Zaltyko, a quién ayuda en un club de gimnasia y por qué lo creó un entrenador. Con vídeos de cada pantalla.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title: `${title} | Zaltyko`, description, url: canonical, siteName: "Zaltyko", type: "website" },
};

const WHO = [
  { look: webLook("frambuesa", "side"), name: "Si diriges el club", text: "Sabes quién ha venido, quién ha pagado y qué toca hacer esta semana, sin quedarte hasta las diez." },
  { look: webLook("granate", "v"), name: "Si entrenas", text: "Pasas lista en dos toques, ves los niveles de cada gimnasta y llegas a clase sabiendo qué toca." },
  { look: webLook("turquesa", "gems"), name: "Si eres de la familia", text: "Ves los horarios, las cuotas y los avisos sin tener que preguntar por WhatsApp." },
];

const DAILY = [
  "Las listas están en un papel y los avisos de falta, en tres grupos de WhatsApp.",
  "El Excel de las cuotas solo lo entiende quien lo hizo.",
  "Alguien pide probar una clase y se queda sin respuesta.",
  "Una gimnasta deja de venir y nadie se da cuenta hasta el mes siguiente.",
];
const DEEP = [
  { text: "El grupo compite en junio y nadie ha contado si da tiempo a que salga todo lo que pide su nivel.", trying: true },
  { text: "Cada federación tiene sus niveles, sus edades y sus licencias, y cambian de un año a otro." },
  { text: "Lo que sabe la entrenadora se va con ella: qué le sale ya a cada una y qué estaba aprendiendo." },
  { text: "Artística y rítmica no se entrenan igual, ni se puntúan igual, ni usan las mismas palabras." },
];

const CARD = "club-edge relative isolate overflow-clip rounded-[26px] bg-group p-6 text-white [--club-focus:#fff]";

/** Before the demo: what it is, who it is for, what it puts right and who is behind. */
export default function KnowPage() {
  return (
    <PublicPageShell look="conoce-title">
      <WebHero
        id="conoce-title"
        look={pageLook("conoce-title")}
        title="Lleva el club para que tú entrenes"
        lede="Zaltyko junta las listas, el horario, las cuotas y los niveles de un club de gimnasia. Para artística femenina, masculina y rítmica."
        beside={
          <video
            src={guideFile("que-es", "mp4")}
            poster={guideFile("que-es", "jpg")}
            controls
            playsInline
            preload="none"
            aria-label="Vídeo: qué es Zaltyko, en menos de un minuto"
            className="mx-auto aspect-[9/16] max-h-[620px] w-full max-w-[350px] rounded-[30px] border-[6px] border-[#161a3a] bg-[#161a3a] object-cover"
          />
        }
        straight
      >
        <div className="mt-7 flex flex-wrap gap-2.5">
          <StartButton origin="conoce" onSunny />
          <ClubButton asChild tone="ghost"><Link href="/demo?origen=conoce">Probar la demo</Link></ClubButton>
        </div>
      </WebHero>

      <div className={`${webWidth} grid gap-14 pb-16 lg:gap-20 lg:pb-24`}>
        <section aria-labelledby="para-quien">
          <h2 id="para-quien" className="text-[clamp(30px,4vw,48px)] font-bold leading-none">Para quién es</h2>
          <ul className="mt-6 grid gap-3 lg:grid-cols-3">
            {WHO.map(({ look, name, text }) => (
              <li key={name} style={groupVars(look)} className={CARD}>
                <Cloth look={look} />
                <h3 className="relative text-[26px] font-bold leading-tight">{name}</h3>
                <p className="relative mt-2 text-lg leading-snug">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="arregla">
          <h2 id="arregla" className="text-[clamp(30px,4vw,48px)] font-bold leading-none">Lo que quita de en medio</h2>
          <div className="mt-6 grid items-start gap-3 lg:grid-cols-2">
            <Sheet className="p-6 sm:p-8">
              <h3 className="text-2xl font-bold">Lo de cada tarde</h3>
              <ul className="mt-4 grid gap-3.5 text-lg leading-snug">
                {DAILY.map((one) => <li key={one}>{one}</li>)}
              </ul>
            </Sheet>
            <Sheet className="p-6 sm:p-8">
              <h3 className="text-2xl font-bold">Lo que solo entiende quien es de gimnasia</h3>
              <ul className="mt-4 grid gap-3.5 text-lg leading-snug">
                {DEEP.map(({ text, ...one }) => (
                  <li key={text}>
                    {text} {"trying" in one ? <span className="whitespace-nowrap rounded-[10px] bg-club-fill px-2.5 py-1 text-[15px] font-semibold">En pruebas</span> : null}
                  </li>
                ))}
              </ul>
            </Sheet>
          </div>
        </section>

        <section id="quien" aria-labelledby="quien-title" className="scroll-mt-24">
          <Sheet className="grid items-center gap-6 overflow-clip p-6 sm:p-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:p-10">
            <div style={groupVars(webLook("violeta", "sun"))} className="relative isolate mx-auto aspect-square w-full max-w-[320px] overflow-clip rounded-[26px] bg-group-light">
              <Image src="/videos/demo/elvis.webp" alt="Elvis, creador de Zaltyko" width={480} height={480} className="absolute bottom-0 h-full w-full object-contain object-bottom" />
            </div>
            <div className="max-w-[60ch] text-lg leading-relaxed">
              <h2 id="quien-title" className="text-[clamp(30px,4vw,48px)] font-bold leading-none">Soy Elvis, y lo hice porque me hacía falta</h2>
              <p className="mt-5">Soy cubano y empecé en la gimnasia con seis años, en Cuba. He sido entrenador de artística allí, en México y ahora en Marbella, y también he llevado un club.</p>
              <p className="mt-3">Entrenando perdía tiempo de tapiz con listas, cuotas y mensajes. Y veía lo mismo en otros clubes: Excel, papel y WhatsApp para todo, y siempre la misma persona hasta las diez de la noche.</p>
              <p className="mt-3">Los programas que había valen para cualquier gimnasio, pero no saben de niveles, de aparatos ni de licencias. Por eso hice Zaltyko.</p>
              <p className="mt-3">Y quiero algo más: que los clubes que hablamos español compartamos eventos, ideas y formas de trabajar.</p>
              <p className="mt-5"><a href="mailto:hola@zaltyko.com" className="font-semibold underline underline-offset-4">Escríbeme a hola@zaltyko.com</a></p>
            </div>
          </Sheet>
        </section>

        <section aria-labelledby="videos">
          <h2 id="videos" className="text-[clamp(30px,4vw,48px)] font-bold leading-none">Mira cómo se usa cada pantalla</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-snug">Alguien usa cada pantalla y te lo va contando, en un minuto o menos. En la demo los tienes también en su sitio.</p>
          <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {(Object.keys(DEMO_GUIDES) as DemoGuideId[]).map((id) => (
              <li key={id}>
                <video src={guideFile(id, "mp4")} poster={guideFile(id, "jpg")} controls playsInline preload="none" aria-label={`Vídeo: ${DEMO_GUIDES[id].title}`} className="aspect-[9/16] w-full rounded-[22px] bg-white object-cover" />
                <Link href={DEMO_GUIDES[id].href} className="mt-1 flex min-h-11 items-center font-semibold leading-tight underline-offset-4 hover:underline">{DEMO_GUIDES[id].title}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PublicPageShell>
  );
}
