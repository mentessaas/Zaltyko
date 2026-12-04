import { LIBRARY_COUNTS } from "./landing-copy";

const DISCIPLINES = [
  { key: "GAF", name: "Artística femenina" },
  { key: "GAM", name: "Artística masculina" },
] as const;

export function LibraryScoreboard(): JSX.Element {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {DISCIPLINES.map(({ key, name }) => {
        const entries = LIBRARY_COUNTS[key];
        const total = entries.reduce((sum, entry) => sum + entry.count, 0);
        return (
          <section key={key} aria-label={name} className="min-w-0">
            <div className="mb-6 flex items-end justify-between gap-4 border-b-[3px] border-mat-night pb-3">
              <h3 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-black uppercase leading-[0.9] [font-stretch:64%]">
                {name}
              </h3>
              <span className="font-display text-[clamp(2.75rem,5vw,4.5rem)] font-black leading-none tabular text-mat [font-stretch:64%]">
                {total.toLocaleString("es-ES")}
              </span>
            </div>
            <dl className="space-y-5">
              {entries.map(({ apparatus, count }) => (
                <div
                  key={apparatus}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3"
                >
                  <dt className="text-[1.0625rem] font-semibold">
                    {apparatus}
                  </dt>
                  <dd className="font-display text-[clamp(2.5rem,4vw,3.75rem)] font-black leading-none tabular text-mat [font-stretch:64%]">
                    {count}
                  </dd>
                  <dd
                    aria-hidden="true"
                    className="col-span-2 mt-2 h-1.5 bg-chalk-line"
                  >
                    <div
                      className="h-full bg-mat"
                      style={{ width: `${(count / 198) * 100}%` }}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
