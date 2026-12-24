import { ContactForm } from "@/components/contact/ContactForm";

import { Cloth, groupVars } from "../Leotard";
import { pageLook } from "./looks";
import { Sheet, webWidth } from "./WebFrame";
import { WebHero } from "./WebPieces";

/** The form first: who gets here already knows what to ask. */
export function ContactScreen({ reason, plan, entry }: { reason?: string; plan?: string; entry?: string }) {
  const look = pageLook("contact-title");
  return (
    <>
      <WebHero
        id="contact-title"
        look={look}
        title="Escríbenos"
        lede="Te contestamos por correo, de lunes a viernes."
        straight
      />
      <section
        aria-label="Escribir a Zaltyko"
        className={`${webWidth} grid items-start gap-4 pb-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:pb-20`}
      >
        <Sheet className="p-5 sm:p-8 lg:p-10">
          <ContactForm defaultReason={reason} defaultPlan={plan} directoryEntryId={entry} />
        </Sheet>
        <div
          style={groupVars(look)}
          className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-6 text-white [--club-focus:#fff] sm:p-8"
        >
          <Cloth look={look} />
          <div className="relative">
            <h2 className="text-[28px] font-bold !leading-tight">¿Prefieres tu propio correo?</h2>
            <a
              href="mailto:hola@zaltyko.com"
              className="mt-5 inline-flex min-h-14 items-center rounded-[14px] bg-club-paper px-5 text-lg font-bold text-club-paper-ink"
            >
              hola@zaltyko.com
            </a>
            <p className="mt-5 text-lg leading-snug">No escribas contraseñas ni datos de tus gimnastas.</p>
          </div>
        </div>
      </section>
    </>
  );
}
