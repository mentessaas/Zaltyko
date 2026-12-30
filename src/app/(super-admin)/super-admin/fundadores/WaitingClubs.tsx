import { FIRST_CLUBS_PLACES, type WaitingClub } from "@/modules/saas-billing/application/first-clubs";

const SPORTS: Record<string, string> = { femenina: "Femenina", masculina: "Masculina", ritmica: "Rítmica", otra: "Otra" };
const SIZES: Record<string, string> = { "hasta-30": "hasta 30 gimnastas", "31-100": "de 31 a 100 gimnastas", "mas-de-100": "más de 100 gimnastas" };
const NEEDS: Record<string, string> = {
  cobros: "cobros",
  listas: "pasar lista",
  familias: "familias",
  temporada: "temporada",
  captar: "conseguir gimnastas",
  otra: "otra cosa",
};
const countries = new Intl.DisplayNames(["es"], { type: "region" });
const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

/** Who put a club on the waiting list, and who has started its six months. */
export function WaitingClubs({ given, clubs }: { given: number; clubs: WaitingClub[] }) {
  return (
    <section aria-labelledby="waiting-clubs" className="rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5">
      <h2 id="waiting-clubs" className="font-semibold">
        Seis meses gratis para los primeros clubes
      </h2>
      <p className="mt-1 text-sm text-white/70">
        {given} de {FIRST_CLUBS_PLACES} plazas usadas. Los meses empiezan solos cuando la directora pulsa el botón al pegar su lista o en
        «Plan y facturación». {clubs.length ? "Estos clubes se apuntaron cuando la web estaba en pausa:" : null}
      </p>
      {clubs.length ? (
        <ul className="mt-3 divide-y divide-white/10">
          {clubs.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
              <div className="min-w-0 break-words">
                <b className="font-semibold">{item.club}</b> · <a href={`mailto:${item.email}`}>{item.email}</a>
                <p className="text-xs text-white/60">
                  {[
                    item.sports.map((one) => SPORTS[one] ?? one).join(" y "),
                    item.country ? countries.of(item.country) : "",
                    SIZES[item.gymnasts ?? ""] ?? "",
                    NEEDS[item.need ?? ""] ? `le quita tiempo: ${NEEDS[item.need!]}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className="text-xs text-white/70">
                {item.started ? "Ha empezado" : "Esperando"} · {day.format(new Date(item.joinedAt))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
