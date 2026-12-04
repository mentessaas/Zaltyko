import { Check, Minus } from "lucide-react";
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
