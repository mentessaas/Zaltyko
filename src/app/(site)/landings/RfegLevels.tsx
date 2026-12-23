import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { RFEG_LEVELS } from "./landing-copy";

/** The RFEG 2027 base levels an academy can load, as a ladder per discipline. */
export function RfegLevels(): JSX.Element {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {(Object.keys(RFEG_LEVELS) as (keyof typeof RFEG_LEVELS)[]).map((key) => {
        const { label, levels } = RFEG_LEVELS[key];
        return (
          <div key={key} className="min-w-0">
            <h3 className="border-b-[3px] border-mat-night pb-3 font-display text-[clamp(1.75rem,3vw,2.5rem)] font-black uppercase leading-[0.9] [font-stretch:64%]">
              {isNewUiEnabled() ? `${label}, de Base 1 a Base ${levels}` : label}
            </h3>
            <ol
              className="mt-5 grid grid-cols-10 items-end gap-1 sm:gap-1.5"
              aria-label={`Niveles RFEG 2027 de ${label.toLowerCase()}`}
            >
              {Array.from({ length: levels }, (_, i) => (
                <li
                  key={i}
                  className="flex min-w-0 flex-col justify-end rounded-sm bg-mat px-1 pb-2 pt-3 text-center text-white sm:px-1.5"
                  style={{ height: `${3.5 + i * 0.55}rem` }}
                >
                  <span className="web-level-word sr-only text-[0.625rem] font-bold uppercase text-white/80 sm:not-sr-only sm:block">
                    Base
                  </span>
                  <span className="font-display text-[clamp(1.25rem,2.4vw,2rem)] font-black leading-none tabular [font-stretch:64%]">
                    {i + 1}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
