import { Check, Minus } from "lucide-react";
import { Sheet, webWidth } from "@/components/club/web/WebFrame";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { cn } from "@/lib/utils";
import type { LandingFact } from "./landing-copy";

export function LandingFacts({
  facts,
}: {
  facts: readonly LandingFact[];
}): JSX.Element {
  const sections = [
    { kind: "yes", title: "Hoy" },
    { kind: "not-yet", title: "Todavía no" },
  ] as const;
  if (isNewUiEnabled()) {
    return (
      <section aria-labelledby="facts-title" className={cn(webWidth, "pb-14 lg:pb-20")}>
        <h2 id="facts-title" className="text-balance text-[clamp(34px,4.6vw,60px)] font-bold !leading-none">
          Claro desde el principio
        </h2>
        <div className="mt-7 grid items-start gap-3 lg:grid-cols-2 lg:gap-4">
          {sections.map(({ kind, title }) => (
            <Sheet key={kind} className="p-5 sm:p-8">
              <h3 className="text-[28px] font-bold">{title}</h3>
              <ul className="mt-3">
                {facts
                  .filter((fact) => fact.kind === kind)
                  .map((fact) => (
                    <li key={fact.text} className="flex gap-3.5 border-t border-club-line py-3.5 text-lg leading-snug first:border-0">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full",
                          kind === "yes" ? "bg-group text-white" : "bg-club-fill-2"
                        )}
                      >
                        {kind === "yes" ? <Check className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                      </span>
                      <span>{fact.text}</span>
                    </li>
                  ))}
              </ul>
            </Sheet>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section
      aria-labelledby="facts-title"
      className="border-b border-chalk-line bg-white"
    >
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(56px,6.2vw,90px)]">
        <h2
          id="facts-title"
          className="font-display text-[clamp(2.25rem,4.6vw,4rem)] font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance]"
        >
          Claro desde el principio
        </h2>
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          {sections.map(({ kind, title }) => (
            <div key={kind}>
              <h3 className="floor-label border-b-[3px] border-mat-night pb-2 text-mat-night">
                {title}
              </h3>
              <ul>
                {facts
                  .filter((fact) => fact.kind === kind)
                  .map((fact) => (
                    <li
                      key={fact.text}
                      className="flex gap-3 border-b border-chalk-line py-4 text-[1.0625rem] leading-relaxed"
                    >
                      <span className="mt-1 shrink-0">
                        {kind === "yes" ? (
                          <Check
                            aria-hidden="true"
                            className="h-5 w-5 text-mat"
                          />
                        ) : (
                          <Minus
                            aria-hidden="true"
                            className="h-5 w-5 text-ochre-ink"
                          />
                        )}
                      </span>
                      <span>{fact.text}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
