import type { Metadata } from "next";
import Link from "next/link";

import { PublicPageShell } from "@/app/(site)/mat/PublicPage";
import { ClubButton } from "@/components/club/controls";
import { pageLook } from "@/components/club/web/looks";
import { Sheet, webWidth } from "@/components/club/web/WebFrame";
import { WebHero } from "@/components/club/web/WebPieces";
import { FIRST_CLUBS_MONTHS, FIRST_CLUBS_PLACES, firstClubsPlacesLeft } from "@/modules/saas-billing/application/first-clubs";

export const metadata: Metadata = {
  title: "Club gratis 6 meses para los 50 primeros clubes",
  description: "Los 50 primeros clubes de gimnasia que abren su cuenta tienen el plan Club gratis seis meses, sin tarjeta.",
  robots: { index: false, follow: true },
};
/** The places left are counted when somebody looks. */
export const dynamic = "force-dynamic";

/** The offer of the first clubs and its conditions. The address is the one of the old waiting list. */
export default async function FirstClubsPage() {
  const left = await firstClubsPlacesLeft();
  const over = left === 0;
  return (
    <PublicPageShell look="contact-title">
      <WebHero
        id="contact-title"
        look={pageLook("contact-title")}
        title={over ? "Las 50 plazas ya tienen club" : `Club gratis ${FIRST_CLUBS_MONTHS} meses`}
        lede={
          over
            ? "Puedes abrir tu club gratis y probar el plan Club 30 días, sin tarjeta."
            : `Para los ${FIRST_CLUBS_PLACES} primeros clubes que abren su cuenta. Sin tarjeta.`
        }
        meta={left ? (left === 1 ? "Queda 1 plaza" : `Quedan ${left} plazas`) : null}
        straight
      >
        <div className="flex flex-wrap gap-2.5">
          <ClubButton asChild tone="onGroup">
            <Link href="/auth/register?role=owner&origen=lista">Crear mi club</Link>
          </ClubButton>
          <ClubButton asChild tone="ghost">
            <Link href="/demo">Probar la demo</Link>
          </ClubButton>
        </div>
      </WebHero>
      {over ? null : (
        <section aria-labelledby="oferta" className={`${webWidth} pb-14 lg:pb-20`}>
          <Sheet className="p-5 sm:p-8 lg:p-10">
            <h2 id="oferta" className="text-[28px] font-bold leading-tight">
              Cómo se consiguen
            </h2>
            <ol className="mt-4 grid max-w-[62ch] list-decimal gap-3 pl-6 text-lg leading-snug">
              <li>Crea tu cuenta y confirma tu correo.</li>
              <li>Ponle nombre a tu club.</li>
              <li>
                Pulsa «Empezar mis {FIRST_CLUBS_MONTHS} meses». El botón sale al pegar tu lista de gimnastas y en «Plan y facturación».
              </li>
            </ol>
            <h2 className="mt-9 text-[28px] font-bold leading-tight">Las condiciones</h2>
            <ul className="mt-4 grid max-w-[62ch] list-disc gap-3 pl-6 text-lg leading-snug">
              <li>La plaza es tuya cuando pulsas el botón, no al crear la cuenta. Los {FIRST_CLUBS_MONTHS} meses empiezan a contar ahí.</li>
              <li>Tienes todo el plan Club. Una plaza por persona, y se da una sola vez.</li>
              <li>
                Al acabar no se cobra nada: pasas a Gratis y tus datos siguen ahí. Si tienes más de 30 gimnastas, lo ves todo, pero no
                puedes cambiar nada hasta que archives las que sobran o contrates Club.
              </li>
              <li>
                Contratar Club todavía no está abierto. Cuando se abra, al principio será para clubes con la sede fiscal en la Península
                o Baleares. Si la tuya está en otro sitio, puedes usar los {FIRST_CLUBS_MONTHS} meses igual; después, tu club sigue en Gratis.
              </li>
              <li>Cuando se den las {FIRST_CLUBS_PLACES} plazas, los demás clubes pueden probar Club 30 días, también sin tarjeta.</li>
            </ul>
            <p className="mt-5 text-lg">
              En lo demás valen las{" "}
              <Link href="/terminos" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
                condiciones de Zaltyko
              </Link>
              .
            </p>
          </Sheet>
        </section>
      )}
    </PublicPageShell>
  );
}
