import type { Metadata } from "next";
import Link from "next/link";

import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { ClubButton } from "@/components/club/controls";
import { pageLook } from "@/components/club/web/looks";
import { Sheet, webWidth } from "@/components/club/web/WebFrame";
import { WebHero } from "@/components/club/web/WebPieces";
import { FIRST_CLUBS_MONTHS, FIRST_CLUBS_PLACES } from "@/modules/saas-billing/application/first-clubs";

export const metadata: Metadata = {
  title: "Ya puedes abrir tu club",
  description: "Si apuntaste tu club a la lista, crea tu cuenta con el mismo correo y empieza tus seis meses gratis.",
  robots: { index: false, follow: true },
};

/** Where the links to the waiting list lead once accounts are open again: the list was here while the site was paused. */
export default function ListIsOverPage() {
  return (
    <PublicPageShell look="contact-title">
      <WebHero
        id="contact-title"
        look={pageLook("contact-title")}
        title="Ya puedes abrir tu club"
        lede="Si apuntaste tu club a la lista, crea tu cuenta con el mismo correo."
        straight
      >
        <div className="mt-7 flex flex-wrap gap-2.5">
          <ClubButton asChild tone="onGroup">
            <Link href="/auth/register?role=owner&origen=lista">Crear mi club</Link>
          </ClubButton>
          <ClubButton asChild tone="ghost">
            <Link href="/demo">Probar la demo</Link>
          </ClubButton>
        </div>
      </WebHero>
      <section aria-labelledby="lista-oferta" className={`${webWidth} pb-14 lg:pb-20`}>
        <Sheet className="p-5 sm:p-8 lg:p-10">
          <h2 id="lista-oferta" className="text-[28px] font-bold leading-tight">
            Los seis meses gratis
          </h2>
          <ul className="mt-4 grid max-w-[62ch] list-disc gap-3 pl-5 text-lg leading-snug">
            <li>
              Son para los {FIRST_CLUBS_PLACES} primeros clubes de la lista que creen su cuenta y pulsen «Empezar mis {FIRST_CLUBS_MONTHS}{" "}
              meses». El botón sale al pegar tu lista de gimnastas y en «Plan y facturación».
            </li>
            <li>Usa el correo con el que te apuntaste. Si ahora tienes otro, escríbenos a hola@zaltyko.com.</li>
            <li>Tienes todo el plan Club, sin tarjeta. Al acabar no se cobra nada: pasas a Gratis y tus datos siguen ahí.</li>
            <li>Si no estabas en la lista, puedes probar Club 30 días, también sin tarjeta.</li>
          </ul>
        </Sheet>
      </section>
    </PublicPageShell>
  );
}
