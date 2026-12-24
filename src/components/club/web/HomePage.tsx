import type { ReactNode } from "react";

import { CLUB_FAQS, CLUB_SALE_NOTE } from "@/lib/launch/public-faqs";
import { cn } from "@/lib/utils";

import { AfternoonClock } from "./AfternoonClock";
import { DressGroup } from "./DressGroup";
import { FamilyPhone } from "./FamilyPhone";
import { HomePrices } from "./HomePrices";
import { HomeStory } from "./story/HomeStory";
import { TryList } from "./TryList";
import { webWidth } from "./WebFrame";
import { StartButton, WebClose, WebFaqList } from "./WebPieces";

const band = "py-14 lg:py-24";
const heading = "text-balance text-[clamp(34px,4.6vw,58px)] font-bold !leading-[1.02]";

/** The public home. Everything it shows is a real piece of the app, with an invented club. */
export function HomePage() {
  return (
    <>
      <HomeStory />

      <section aria-labelledby="home-list" className={cn(webWidth, band)}>
        <Words id="home-list" title="Pasa lista tocando a quien falta">
          Todas empiezan dentro. Tocas el maillot de la que no ha venido, guardas y vuelves al tapiz. Pruébalo con este
          grupo de ejemplo.
        </Words>
        <div className="mt-8">
          <TryList />
        </div>
      </section>

      <DressGroup />

      <section aria-labelledby="home-afternoon" className={cn(webWidth, band)}>
        <AfternoonClock>
          <Words id="home-afternoon" title="La tarde entera, de un vistazo">
            Sabes quién está en el tapiz, quién llega después y qué listas están ya guardadas.
          </Words>
        </AfternoonClock>
      </section>

      <section
        aria-labelledby="home-family"
        className={cn(webWidth, "grid items-center gap-x-16 gap-y-9 pb-14 lg:grid-cols-2 lg:pb-24")}
      >
        <Words id="home-family" title="Las familias dejan de preguntar">
          Cada una ve a su gimnasta y a nadie más. Míralo como lo ve la familia: toca cada apartado. Va incluido en el
          plan Club.
        </Words>
        <FamilyPhone />
      </section>

      <HomePrices saleNote={CLUB_SALE_NOTE} />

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
