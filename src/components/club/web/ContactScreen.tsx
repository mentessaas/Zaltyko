import { ContactForm } from "@/components/contact/ContactForm";
import { cn } from "@/lib/utils";

import { pageLook } from "./looks";
import { webWidth } from "./WebFrame";
import { WebHero } from "./WebPieces";

/** The form first: who gets here already knows what to ask. */
export function ContactScreen({ reason, plan, entry }: { reason?: string; plan?: string; entry?: string }) {
  return (
    <>
      <WebHero
        id="contact-title"
        look={pageLook("contact-title")}
        title="Escríbenos"
        lede="Te contestamos por correo, de lunes a viernes."
        quiet
      />
      <section aria-label="Escribir a Zaltyko" className={cn(webWidth, "py-10 lg:py-14")}>
        <div className="max-w-[640px]">
          <ContactForm defaultReason={reason} defaultPlan={plan} directoryEntryId={entry} />
          <p className="mt-8 border-t border-club-line pt-6 text-club-soft">
            Si prefieres tu propio correo:{" "}
            <a
              href="mailto:hola@zaltyko.com"
              className="inline-flex min-h-11 items-center font-semibold text-club-ink underline underline-offset-4"
            >
              hola@zaltyko.com
            </a>
          </p>
        </div>
      </section>
    </>
  );
}
