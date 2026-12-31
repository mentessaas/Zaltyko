import Link from "next/link";
import type { ReactNode } from "react";

import { SPORT_WORDS } from "@/modules/group-season/domain/macro/words";
import type { Sport } from "@/modules/group-season/domain/macro/programme";
import { dayText } from "@/modules/group-season/domain/words-of-days";
import { countryName, docsFor, DOC_COUNTRIES, isPast, KIND_WORDS, kindsWaiting, LANGUAGE_WORDS, lastLooked, type DocKind, type OfficialDoc } from "@/modules/official-docs/links";

import { disciplineLook } from "../coach/words";
import { STAGES } from "../EmptyStage";
import { Cloth, groupVars, Leotard } from "../Leotard";

const SPORTS = ["gaf", "gam", "gr"] as const satisfies readonly Sport[];

/** What the federation of the club publishes, by sport, with what the FIG adds. The rest of the countries, one tap away. */
export function OfficialDocs({ organizationId, country, own, today }: { organizationId: string; country: string; /** Where the club is. */ own: string; today: string }) {
  const at = (code: string) => `/owner/documentos?${new URLSearchParams({ organizationId, pais: code })}`;
  const all = docsFor(country, null, today);
  const waiting = kindsWaiting(country, null, today);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-5">
      <header className="mb-2">
        <h1 className="text-balance text-[clamp(33px,5vw,60px)] font-bold leading-none">Documentos oficiales de {countryName(country)}</h1>
        <p className="mt-3 max-w-[60ch] text-lg">En la web de quien los publica. Comprobados el {dayText(lastLooked(country))}.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        {SPORTS.map((sport) => (
          <SportDocs key={sport} sport={sport} country={country} today={today} />
        ))}
      </div>
      {all.length || waiting.length ? (
        <Panel id="docs-all" style={groupVars(STAGES.club.look)} cloth={<Cloth look={STAGES.club.look} />} title="Para todo el club">
          <Rows docs={all} today={today} wide />
          <Waiting kinds={waiting} />
        </Panel>
      ) : null}
      <nav aria-labelledby="docs-others" className="mt-3">
        <h2 id="docs-others" className="text-xl font-bold">Otros países</h2>
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {DOC_COUNTRIES.map((code) => (
            <li key={code}>
              <Link
                href={at(code)}
                aria-current={code === country ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
              >
                {countryName(code)}
                {code === own ? <span className="sr-only">, el tuyo</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="max-w-[76ch] text-club-soft">
        Zaltyko no está afiliado a ninguna federación ni guarda copia de sus documentos. Si uno no se abre o hay otro más nuevo, escríbenos desde Ayuda.
      </p>
    </div>
  );
}

function SportDocs({ sport, country, today }: { sport: Sport; country: string; today: string }) {
  const look = disciplineLook[sport];
  const national = docsFor(country, sport, today);
  const waiting = kindsWaiting(country, sport, today);
  return (
    <Panel
      id={`docs-${sport}`}
      style={groupVars(look)}
      cloth={<Cloth look={look} />}
      title={`${SPORT_WORDS[sport].charAt(0).toUpperCase()}${SPORT_WORDS[sport].slice(1)}`}
      mark={<Leotard look={look} className="w-9" />}
    >
      {national.length ? <Rows docs={national} today={today} /> : waiting.length ? null : <p className="py-3 text-club-soft">Su federación no tiene publicado nada propio de esta modalidad.</p>}
      <Waiting kinds={waiting} />
      <h3 className="mt-3 border-t border-club-line pb-1 pt-3.5 text-base font-semibold text-club-soft">De la federación internacional</h3>
      <Rows docs={docsFor("INT", sport, today)} today={today} />
    </Panel>
  );
}

function Panel({ id, title, cloth, mark, style, children }: { id: string; title: string; cloth: ReactNode; mark?: ReactNode; style: React.CSSProperties; children: ReactNode }) {
  return (
    <section aria-labelledby={id} style={style} className="grid grid-rows-[auto_1fr] rounded-[26px] bg-group p-1.5 lg:rounded-[30px]">
      <div className="club-edge relative isolate flex min-h-[92px] items-end justify-between gap-3 overflow-clip rounded-[21px] p-4 text-club-paper lg:rounded-[25px]">
        {cloth}
        <h2 id={id} className="relative text-[26px] font-bold leading-none">{title}</h2>
        {mark ? <span className="relative rounded-xl bg-club-bg p-1.5">{mark}</span> : null}
      </div>
      <div className="rounded-[21px] bg-club-bg px-4 py-1.5 lg:rounded-[25px]">{children}</div>
    </section>
  );
}

/** The edition of last year is not shown: that the new one is missing is said instead. */
function Waiting({ kinds }: { kinds: DocKind[] }) {
  if (!kinds.length) return null;
  return <p className="py-2.5 text-[15px] text-club-soft">Sin edición en vigor por ahora: {new Intl.ListFormat("es").format(kinds.map((kind) => KIND_WORDS[kind].toLowerCase()))}.</p>;
}

function Rows({ docs, today, wide = false }: { docs: OfficialDoc[]; today: string; wide?: boolean }) {
  return (
    <ul className={wide ? "grid gap-x-8 lg:grid-cols-2" : "grid"}>
      {docs.map((one) => (
        <li key={one.url}>
          <a href={one.url} target="_blank" rel="noopener noreferrer" className="group/doc -mx-2 grid gap-0.5 rounded-xl px-2 py-2.5 leading-snug hover:bg-club-fill">
            <b className="font-semibold underline decoration-club-line decoration-2 underline-offset-4 group-hover/doc:decoration-current">{one.title}</b>
            <span className="text-[15px] text-club-soft">{detail(one)}</span>
            {isPast(one, today) ? <span className="text-[15px] font-semibold">Es la última publicada, de {one.edition}</span> : null}
            <span className="sr-only">Se abre en otra pestaña</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** «Reglas, RFEG. PDF en español». */
function detail({ publisher, kind, type, language, about }: OfficialDoc): string {
  const file = type === "pdf" ? "PDF" : "";
  const said = language === "es" ? file : `${file || "Página"} en ${LANGUAGE_WORDS[language]}`;
  return [about.replace(/\.$/, ""), `${kind === "home" ? "" : `${KIND_WORDS[kind]}, `}${publisher}`, said].filter(Boolean).join(". ");
}
