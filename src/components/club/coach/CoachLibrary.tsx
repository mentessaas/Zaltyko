"use client";

import { useEffect, useId, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { BODY_GROUPS, elementGroupName, formatCatalogValue, formatFigReference, valueNote } from "@/components/element-library/format";
import {
  CATALOG_APPARATUS_BY_DISCIPLINE,
  catalogApparatusLabel,
  isOfficialDocumentUrl,
  type CatalogApparatus,
  type CatalogDiscipline,
} from "@/modules/element-library/domain/element-library";
import { CATALOG_SEARCH_LIMIT_MAX } from "@/modules/element-library/domain/library-requests";
import type {
  PersonCatalogResult,
  PersonElementCard,
  PersonElementSummary,
} from "@/modules/element-library/application/person-reads";
import { ElementAnimation } from "@/modules/element-library/animation/ElementAnimation";
import { ElementSymbol, hasElementSymbol } from "@/components/element-library/ElementSymbol";
import { toSessionPlanApparatus } from "@/modules/shared/domain/discipline-keys";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton, Segmented } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { planLook } from "./words";

const DISCIPLINE: Record<CatalogDiscipline, string> = {
  artistic_female: "Femenina",
  artistic_male: "Masculina",
  rhythmic: "Rítmica",
};

const CHIP =
  "min-h-11 shrink-0 rounded-[14px] bg-black/20 px-4 font-semibold aria-pressed:bg-club-paper aria-pressed:text-club-paper-ink";

/** The club whose library it is, and the site she looks at it from. */
export interface LibraryClub {
  organizationId: string;
  locationId: string;
}

/** Both doors give the same catalogue; the one of a club asks for her place in it. */
export const libraryUrl = (club: LibraryClub | undefined, path = "", query: Record<string, string> = {}) => {
  const params = new URLSearchParams({ ...(club ?? {}), ...query }).toString();
  return `/api/v1/${club ? "owner/element-library" : "coach/library"}${path}${params ? `?${params}` : ""}`;
};

export interface CoachLibraryProps {
  /** The ones with elements to show. */
  disciplines: readonly CatalogDiscipline[];
  animations: boolean;
  /** Where to start; with `fixed` she cannot leave it: it is the apparatus of a part of her plan. */
  start?: { discipline: CatalogDiscipline; apparatus: CatalogApparatus };
  fixed?: boolean;
  /** The title of the page, or of a dialog. */
  as?: "h1" | "h2";
  /** Without it, the one of her own account. It has to be the same object while it is open. */
  club?: LibraryClub;
  /** What to do with an element she has opened. */
  action?: (element: PersonElementSummary) => ReactNode;
  /** What the club adds to an element that is open. */
  details?: ElementDetails;
}

/** With the note that has just been saved, the list knows who has one; and the element can be read again. */
type ElementDetails = (
  card: PersonElementCard,
  on: { onNote: (note: unknown) => void; onReload: () => void }
) => ReactNode;

/** The library of elements: find one, read it and see how it moves. */
export function CoachLibrary({ disciplines, animations, start, fixed = false, as: Title = "h2", club, action, details }: CoachLibraryProps) {
  const id = useId();
  const [discipline, setDiscipline] = useState(start?.discipline ?? disciplines[0]!);
  const [apparatus, setApparatus] = useState<CatalogApparatus>(
    start?.apparatus ?? CATALOG_APPARATUS_BY_DISCIPLINE[discipline][0]
  );
  const look = planLook([toSessionPlanApparatus(apparatus) ?? apparatus]);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [found, setFound] = useState<PersonCatalogResult | null>(null);
  const [failed, setFailed] = useState("");
  const [again, setAgain] = useState(0);
  const [open, setOpen] = useState<PersonElementSummary | null>(null);
  /** Rhythmic has one list: jumps, balances… are what she chooses between. They stay while she searches. */
  const [families, setFamilies] = useState<string[]>([]);
  const [family, setFamily] = useState<string | null>(null);
  /** The notes of a club written since the list was read. */
  const [noted, setNoted] = useState<Record<string, boolean>>({});
  const hasNote = (element: PersonElementSummary) => noted[element.id] ?? ("hasNote" in element && element.hasNote === true);
  const shown = (found?.elements ?? []).filter(({ group }) => !family || group === family);

  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(text.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const stop = new AbortController();
    const query = { discipline, apparatus, limit: String(CATALOG_SEARCH_LIMIT_MAX), ...(asked.length > 1 ? { q: asked } : {}) };
    clubRequest<PersonCatalogResult>(libraryUrl(club, "", query), { signal: stop.signal })
      .then((result) => {
        setFound(result);
        setFailed("");
        if (apparatus === "body" && asked.length < 2) setFamilies([...new Set(result.elements.map(({ group }) => group))].sort());
      })
      .catch((cause: unknown) => {
        if (!stop.signal.aborted) setFailed(errorText(cause));
      });
    return () => stop.abort();
  }, [discipline, apparatus, asked, again, club]);

  const change = (next: CatalogDiscipline) => {
    setDiscipline(next);
    setApparatus(CATALOG_APPARATUS_BY_DISCIPLINE[next][0]);
    setFound(null);
    setFamily(null);
  };

  return (
    <div>
      <div
        style={groupVars(look)}
        className="club-edge relative isolate grid gap-4 overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] lg:rounded-[30px] lg:p-8"
      >
        <Cloth look={look} />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <Title className="text-[clamp(30px,5vw,52px)] font-bold leading-none">{catalogApparatusLabel(apparatus)}</Title>
          {fixed || disciplines.length < 2 ? null : (
            <Segmented
              onGroup
              label="Disciplina"
              options={disciplines.map((value) => ({ value, label: DISCIPLINE[value] }))}
              value={discipline}
              onChange={change}
            />
          )}
        </div>
        {fixed || CATALOG_APPARATUS_BY_DISCIPLINE[discipline].length < 2 ? null : (
          <div role="group" aria-label="Aparato" className="relative -mx-5 flex gap-1.5 overflow-x-auto px-5 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
            {(CATALOG_APPARATUS_BY_DISCIPLINE[discipline] as readonly CatalogApparatus[]).map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={one === apparatus}
                onClick={() => {
                  setApparatus(one);
                  setFound(null);
                }}
                className={CHIP}
              >
                {catalogApparatusLabel(one)}
              </button>
            ))}
          </div>
        )}
        {apparatus === "body" && families.length > 1 ? (
          <div role="group" aria-label="Familia" className="relative flex flex-wrap gap-1.5 py-1">
            {[null, ...families].map((one) => (
              <button key={one ?? "all"} type="button" aria-pressed={one === family} onClick={() => setFamily(one)} className={CHIP}>
                {one ? (BODY_GROUPS[one] ?? one) : "Todas"}
              </button>
            ))}
          </div>
        ) : null}
        <label className="relative flex items-center gap-2.5 rounded-2xl bg-club-paper px-4 text-club-paper-ink focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-club-paper">
          <ClubIcon name="buscar" />
          <span className="sr-only">Buscar un elemento</span>
          <input
            type="search"
            value={text}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            placeholder="Busca por nombre o número"
            className="min-h-[54px] min-w-0 flex-1 bg-transparent text-club-paper-ink outline-none [--club-focus:transparent] placeholder:text-club-paper-ink/70"
          />
        </label>
      </div>

      {failed ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3">
          <p className="flex-1">{failed}</p>
          <ClubButton tone="soft" onClick={() => setAgain((value) => value + 1)}>
            Volver a intentarlo
          </ClubButton>
        </div>
      ) : (
        <p id={`${id}-count`} role="status" className="mt-4 text-club-soft">
          {!found
            ? "Buscando…"
            : shown.length
              ? `${shown.length === 1 ? "1 elemento" : `${shown.length} elementos`}${found.truncated ? ". Hay más: escribe parte del nombre" : ""}`
              : family && found.elements.length
                ? `Ninguno con ese nombre en ${(BODY_GROUPS[family] ?? "").toLowerCase()}. Mira en «Todas».`
                : details && !found.edition
                  ? "Todavía no hay elementos revisados."
                  : "No hay ninguno con ese nombre en este aparato."}
        </p>
      )}

      <ul aria-describedby={`${id}-count`} className="mt-2 grid gap-1.5 lg:grid-cols-2 lg:gap-2">
        {(failed ? [] : shown).map((element) => (
          <li key={element.id} className="[contain-intrinsic-size:auto_72px] [content-visibility:auto]">
            <button
              type="button"
              onClick={() => setOpen(element)}
              className="flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl bg-club-fill p-2.5 pr-4 text-left hover:bg-club-fill-2"
            >
              {hasElementSymbol(element.elementKey) ? (
                <ElementSymbol elementKey={element.elementKey} className="h-14 w-14 rounded-xl bg-club-bg p-1.5" />
              ) : (
                <Value element={element} className="grid h-12 w-14 place-items-center rounded-xl bg-club-bg" />
              )}
              <span className="min-w-0 flex-1">
                <b className="block font-semibold leading-snug">{element.shortName}</b>
                <span className="block text-[15px] text-club-soft">
                  {elementGroupName(element)}
                  {hasNote(element) ? ". Con nota del club" : ""}
                </span>
              </span>
              {hasElementSymbol(element.elementKey) ? <Value element={element} /> : null}
            </button>
          </li>
        ))}
      </ul>

      <ClubDialog open={Boolean(open)} label={open?.shortName ?? "Elemento"} onClose={() => setOpen(null)}>
        {open ? (
          <ElementSheet key={open.id} element={open} animations={animations} club={club} details={details} onNote={(note) => setNoted((all) => ({ ...all, [open.id]: Boolean(note) }))} onClose={() => setOpen(null)}>
            {action?.(open)}
          </ElementSheet>
        ) : null}
      </ClubDialog>
    </div>
  );
}

/** One element of the library, whole: also from the season of a group. */
export function ElementSheet({
  element,
  animations,
  club,
  details,
  onNote = () => undefined,
  onClose,
  children,
}: {
  element: PersonElementSummary;
  animations: boolean;
  club?: LibraryClub;
  details?: ElementDetails;
  onNote?: (note: unknown) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [card, setCard] = useState<PersonElementCard | null>(null);
  const note = valueNote(element);
  const [failed, setFailed] = useState("");
  const [reading, setReading] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    clubRequest<PersonElementCard>(libraryUrl(club, `/${element.id}`), { signal: stop.signal })
      .then(setCard)
      .catch((cause: unknown) => {
        if (!stop.signal.aborted) setFailed(errorText(cause));
      });
    return () => stop.abort();
  }, [element.id, club, reading]);

  return (
    <article className="grid gap-4 p-5 sm:p-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold leading-tight">{element.name}</h2>
          <p className="mt-1.5 text-club-soft">
            {catalogApparatusLabel(element.apparatus)}, {elementGroupName(element).toLowerCase()}, valor{" "}
            {formatCatalogValue(element)}
            {element.figReference ? <span className="block">{formatFigReference(element.figReference)} del Código</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill"
        >
          <ClubIcon name="cerrar" />
        </button>
      </header>
      {hasElementSymbol(element.elementKey) ? (
        <div className="grid place-items-center rounded-2xl bg-club-fill p-3">
          <ElementSymbol elementKey={element.elementKey} className="h-36 w-36" />
        </div>
      ) : null}
      {failed ? <p role="alert">{failed}</p> : null}
      {card && animations ? (
        <ElementAnimation elementId={card.id} edition={card.edition.code} elementKey={card.elementKey} {...club} />
      ) : null}
      {card?.description ? <p className="whitespace-pre-line text-lg leading-snug">{card.description}</p> : null}
      {note ? <p className="text-club-soft">{note}</p> : null}
      {card?.localVocabulary ? (
        <p className="text-club-soft">
          En {card.localVocabulary.countryName}:{" "}
          {card.localVocabulary.terms.map(({ es, local }) => `«${es}» es «${local.join("» o «")}»`).join("; ")}
        </p>
      ) : null}
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
      {card && details ? details(card, { onNote, onReload: () => setReading((value) => value + 1) }) : null}
      {card ? <Attribution text={card.attribution} url={card.edition.documentUrl} symbol={hasElementSymbol(card.elementKey)} /> : null}
    </article>
  );
}

const Value = ({ element, className }: { element: PersonElementSummary; className?: string }) => (
  <span className={cn("shrink-0 font-club-display text-lg font-bold", className)}>
    {element.valueLetter ?? formatCatalogValue(element).replace(" p.", "")}
  </span>
);

/** The fixed footer, with the address of the official document behind its name: written out it takes four lines. */
function Attribution({ text, url, symbol }: { text: string; url: string; symbol: boolean }) {
  const name = "documento oficial";
  const [before, after] = text.split(`${name}: ${url}`);
  return (
    <p className="text-sm text-club-soft [overflow-wrap:anywhere]">
      {after !== undefined && isOfficialDocumentUrl(url) ? (
        <>
          {before}
          <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
            {name}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
          {after}
        </>
      ) : (
        text
      )}
      {symbol ? " El símbolo lo ha dibujado Zaltyko, con la notación que usan los jueces." : null}
    </p>
  );
}
