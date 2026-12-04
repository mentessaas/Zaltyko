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
              {label}
            </h3>
            <ol
              className="mt-5 flex flex-wrap items-end gap-2"
              aria-label={`Niveles RFEG 2027 de ${label.toLowerCase()}`}
            >
              {Array.from({ length: levels }, (_, i) => (
                <li
                  key={i}
                  className="flex w-[4.5rem] flex-col justify-end rounded-sm bg-mat px-2 pb-2 pt-3 text-white"
                  style={{ height: `${3.5 + i * 0.55}rem` }}
                >
                  <span className="text-[0.6875rem] font-bold uppercase text-white/80">
                    Base
                  </span>
                  <span className="font-display text-[2rem] font-black leading-none tabular [font-stretch:64%]">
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
