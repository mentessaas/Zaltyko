import Link from "next/link";
import type { ReactNode } from "react";

import { CLUB_FAQS, CLUB_SALE_NOTE } from "@/lib/launch/public-faqs";
import { PUBLIC_PRODUCT_PLANS } from "@/lib/plans/catalog";
import { cn } from "@/lib/utils";
import { quoteSpanishVat } from "@/modules/saas-billing/domain/spanish-vat";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { money } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { HomeHero } from "./HomeHero";
import { AfternoonPiece, BASE1, BASE3, FamilyPiece, LevelPiece, MINI, OwedPiece } from "./pieces";
import { TryList } from "./TryList";
import { webWidth } from "./WebFrame";
import { WebClose, WebFaqList, StartButton } from "./WebPieces";

const PASTED = [
  ["Aina Bosch", "Mini"],
  ["Carlota Riera", "Mini"],
  ["Duna Vila", "Mini"],
  ["Elsa Comas", "Mini"],
  ["Gina Salvat", "Base 3"],
  ["Iris Camps", "Base 3"],
  ["Jana Roig", "Base 3"],
] as const;
const band = "py-14 lg:py-24";
const heading = "text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]";

/** The public home. Everything it shows is a real piece of the app, with an invented club. */
export function HomePage() {
  return (
    <>
      <HomeHero />

      <section aria-labelledby="home-list" className={cn(webWidth, band)}>
        <Words id="home-list" title="Pasa lista tocando a quien falta">
          Todas empiezan dentro. Tocas el maillot de la que no ha venido, guardas y vuelves al tapiz. Pruébalo con este
          grupo de ejemplo.
        </Words>
        <div className="mt-8">
          <TryList />
        </div>
      </section>

      <section
        aria-labelledby="home-afternoon"
        className={cn(
          webWidth,
          "grid items-center gap-x-16 gap-y-8 pb-14 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:pb-24"
        )}
      >
        <Words id="home-afternoon" title="La tarde entera, de un vistazo">
          Cada grupo lleva su maillot en el horario, en las listas y en el móvil de las familias. Reconoces la clase
          antes de leerla.
        </Words>
        <AfternoonPiece />
      </section>

      <section
        aria-labelledby="home-excel"
        style={groupVars(BASE1)}
        className="relative isolate overflow-clip bg-group text-club-paper [--club-focus:#fff]"
      >
        <Cloth look={BASE1} />
        <div
          className={cn(
            webWidth,
            band,
            "relative grid items-center gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
          )}
        >
          <div className="lg:order-2">
            <h2 id="home-excel" className={heading}>
              Tu Excel, convertido en club
            </h2>
            <p className="mt-4 max-w-[44ch] text-xl leading-snug">
              Pegas la lista que ya tienes y Zaltyko prepara las gimnastas, los grupos y la primera lista.
            </p>
            <p className="mt-6">
              <ClubButton asChild tone="onGroup" className="min-h-14 px-6 text-lg">
                <Link href="/auth/register?role=owner&origen=excel">Traer mi lista</Link>
              </ClubButton>
            </p>
          </div>
          <ul className="rounded-[28px] bg-club-paper px-5 py-2 text-club-paper-ink sm:px-7">
            {PASTED.map(([name, group]) => (
              <li
                key={name}
                className="grid min-h-[60px] grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-3 border-t border-[#e2e2ed] first:border-0"
              >
                <span className="font-semibold">{name}</span>
                <span className="text-[#5a5f80]">{group}</span>
                <Leotard look={group === "Mini" ? MINI : BASE3} name={name} className="w-9" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="home-after" className={cn(webWidth, band)}>
        <Words id="home-after" title="Y cuando acaba la clase">
          Las cuotas, los niveles y las familias salen de la misma lista. No hay otra libreta que cuadrar.
        </Words>
        <div className="mt-9 grid gap-x-10 gap-y-11 lg:grid-cols-3">
          <Piece
            title="Quién ha pagado"
            text="Ves quién debe, cuánto y desde cuándo. El pago lo apuntas tú: Zaltyko no cobra a las familias."
          >
            <OwedPiece />
          </Piece>
          <Piece
            title="Qué le falta para subir"
            text="Cada nivel con sus elementos. Cuando los tiene, pasa de nivel y sale su diploma."
          >
            <LevelPiece />
          </Piece>
          <Piece
            title="Qué ve la familia"
            text="Su gimnasta y nada más: cuándo entrena, si ha venido, su nivel y su cuota. Con el plan Club."
          >
            <FamilyPiece />
          </Piece>
        </div>
      </section>

      <Prices />

      <section
        aria-labelledby="home-faq"
        className={cn(webWidth, "grid gap-x-16 gap-y-7 pb-14 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:pb-24")}
      >
        <h2 id="home-faq" className={heading}>
          Lo que suelen preguntar
        </h2>
        <WebFaqList idPrefix="home-faq" items={CLUB_FAQS} firstOnly />
      </section>

      <WebClose
        id="home-close"
        title="Pasa tu primera lista esta tarde"
        text="Creas el club, pegas tu lista y ya tienes a las gimnastas en su grupo."
        actions={<StartButton origin="cierre" />}
        note="Gratis hasta 30 gimnastas. Sin tarjeta."
      />
    </>
  );
}

function Words({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div>
      <h2 id={id} className={heading}>
        {title}
      </h2>
      <p className="mt-4 max-w-[48ch] text-xl leading-snug text-club-soft">{children}</p>
    </div>
  );
}

function Piece({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-4">
      <div>
        <h3 className="text-[26px] font-bold">{title}</h3>
        <p className="mt-1.5 max-w-[42ch] text-club-soft">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Prices() {
  const [free, club] = PUBLIC_PRODUCT_PLANS;
  const withVat = (cents: number) => money(quoteSpanishVat(cents).totalCents, "EUR");
  return (
    <section aria-labelledby="home-prices" id="precios" className={cn(webWidth, "scroll-mt-6 pb-14 lg:pb-24")}>
      <h2 id="home-prices" className={heading}>
        Gratis para empezar
      </h2>
      <div className="mt-8 grid gap-3 lg:grid-cols-2">
        <article className="grid content-between gap-7 rounded-[30px] bg-club-fill p-6 sm:p-9">
          <div>
            <h3 className="text-2xl font-bold">{free!.publicName}</h3>
            <p className="mt-2 font-club-display text-[64px] font-extrabold leading-none tracking-[-0.03em]">0 €</p>
            <p className="mt-4 text-lg">Hasta {free!.athleteLimit} gimnastas y dos personas en el equipo.</p>
          </div>
          <ClubButton asChild tone="soft" className="min-h-14 w-full bg-club-bg text-lg">
            <Link href="/auth/register?role=owner&origen=precios">Crear mi club</Link>
          </ClubButton>
        </article>
        <article className="grid content-between gap-7 rounded-[30px] bg-[#161a3a] p-6 text-white [--club-focus:#fff] sm:p-9">
          <div>
            <h3 className="text-2xl font-bold">{club!.publicName}</h3>
            <p className="mt-2 font-club-display text-[64px] font-extrabold leading-none tracking-[-0.03em]">
              {withVat(club!.priceEurCents)} <small className="text-xl font-semibold tracking-normal">al mes</small>
            </p>
            <p className="mt-4 text-lg">
              Sin tope de gimnastas y con acceso para las familias. O {withVat(club!.annualPriceEurCents!)} al año. IVA
              incluido en España peninsular y Baleares.
            </p>
            {CLUB_SALE_NOTE ? <p className="mt-3 text-[#c9cbe4]">{CLUB_SALE_NOTE}</p> : null}
          </div>
          <ClubButton asChild tone="onGroup" className="min-h-14 w-full text-lg">
            <Link href={club!.ctaHref}>Probar 30 días sin tarjeta</Link>
          </ClubButton>
        </article>
      </div>
      <p className="mt-4">
        <Link
          href="/pricing"
          className="inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline"
        >
          Comparar los dos planes
          <ClubIcon name="siguiente" className="-rotate-90" />
        </Link>
      </p>
    </section>
  );
}
