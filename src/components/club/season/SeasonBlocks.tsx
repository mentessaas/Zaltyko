"use client";

import { cn } from "@/lib/utils";
import { ASKED, NO_CARD } from "@/modules/group-season/domain/levels";
import { placeOf, plus, withSteps, type BlockGoal, type Place, type Season, type SeasonBlock, type SeasonRequest } from "@/modules/group-season/domain/season";
import { competes, listed, lower, monthOf, monthsOf, nameOf, PLACE_WORDS, seasonNotes, spanText, upper, WHO_WORDS } from "@/modules/group-season/domain/words";

import { ClubIcon } from "../ClubIcon";
import { PlaceIcon } from "./PlaceIcon";

const KINDS: Record<BlockGoal["kind"], string> = { nuevo: "Nuevo", sigue: "Sigue", repaso: "Se repasa", siguiente: "Del nivel siguiente" };
const PLACES = ["salto", "paralelas", "barra", "suelo"] as const;

/** What the level asks for, or what she wants, each thing with its date. */
export function SeasonAsked({ request, season }: { request: SeasonRequest; season: Season }) {
  const need = ASKED[request.who];
  const notes = seasonNotes(request, season);
  const wanted = need ?? request.wish;
  if (!wanted.length && !notes.length) return null;
  const known = withSteps([...request.known, ...Object.keys(request.out)]);
  const late = new Set(season.later.map(({ id }) => id));
  const started = new Set(request.started);
  const state = (id: string) => (late.has(id) ? "no llega" : known.has(id) ? "ya sale" : (monthsOf(season, id) ?? "ya sale"));
  const own = (place: Place) =>
    (NO_CARD[request.who] ?? []).filter((one) => one.place === place).map((one) => {
      const block = season.blocks.find((each) => each.own.includes(one));
      return { ...one, state: started.has(one.id) ? "ya empezado" : block ? `desde ${monthOf(plus(block.from, 13))}` : "no llega" };
    });
  const row = (key: string, text: string, when: string, hers = false) => (
    <li key={key} className={cn("flex items-baseline justify-between gap-4 py-1.5", when === "no llega" && "font-semibold text-club-due")}>
      <span className="min-w-0">
        {text}
        {hers ? <span className="text-sm text-club-soft"> lo pones tú</span> : null}
      </span>
      <span className={cn("max-w-[52%] shrink-0 text-right", when === "ya sale" || when === "ya empezado" ? "text-club-soft" : "font-semibold")}>{when}</span>
    </li>
  );
  return (
    <section className="mt-9">
      <h2 className="text-[26px] font-bold lg:text-[32px]">{need ? `Lo que pide ${WHO_WORDS[request.who]}` : wanted.length ? "Lo que tú quieres que salga" : "Ten en cuenta"}</h2>
      {notes.map((note) => (
        <p key={note} className="mt-3 max-w-[76ch] rounded-[18px] bg-club-fill p-4 font-medium">{note}</p>
      ))}
      <ul className="mt-4 grid gap-x-12 gap-y-6 lg:grid-cols-2">
        {PLACES.map((place) => {
          const ids = wanted.filter((id) => placeOf(id) === place);
          const hers = own(place);
          return ids.length + hers.length ? (
            <li key={place}>
              <h3 className="flex items-center gap-2.5 text-xl font-bold">
                <PlaceIcon place={place} />
                {PLACE_WORDS[place]}
              </h3>
              <ul className="mt-1 divide-y divide-club-line">
                {ids.map((id) => row(id, nameOf(id), state(id)))}
                {hers.map((one) => row(one.id, upper(one.text), one.state, !one.card))}
              </ul>
            </li>
          ) : null;
        })}
      </ul>
      {need ? (
        <p className="mt-4 max-w-[76ch] text-club-soft">
          «Lo pones tú» es lo que pide el nivel y la biblioteca todavía no sabe enseñar. Tiene su fecha, y el ejercicio lo escribes tú en el plan.
        </p>
      ) : null}
    </section>
  );
}

const HEAD: Partial<Record<SeasonBlock["stage"], string>> = { partes: "Unir y medio ejercicio", entero: "El ejercicio entero" };

/** Block by block: what is new, what goes on, and whether it comes out. */
export function SeasonBlocks({
  request,
  season,
  week,
  today,
  onMark,
  onWeek,
}: {
  request: SeasonRequest;
  season: Season;
  week: number;
  today: string;
  /** Missing for who cannot change it now. */
  onMark?: (id: string, mark: "out" | "more") => void;
  onWeek: (week: number) => void;
}) {
  const draw = (block: SeasonBlock) => {
    const fresh = block.goals.filter(({ kind }) => kind !== "repaso");
    const again = block.goals.filter(({ kind }) => kind === "repaso").map(({ id }) => lower(nameOf(id)));
    const day = block.stage === "competir";
    const head = HEAD[block.stage] ?? (day ? (competes(request.who) ? "La competición" : "La clase abierta") : null);
    // What is behind is not dealt again: there, nothing to mark.
    const marks = onMark && block.to >= today && (block.stage === "aprender" || block.stage === "seguir" || block.stage === "partes");
    return (
      <li
        key={block.n}
        className={cn("grid content-start gap-3 rounded-[22px] bg-club-fill p-4 sm:p-5", block.weeks.includes(week) && "shadow-[inset_0_0_0_3px_var(--club-ink)]")}
      >
        <button type="button" onClick={() => onWeek(block.weeks[0]!)} className={cn("min-h-11 text-left font-club-display text-xl font-bold leading-tight underline-offset-4 hover:underline", block.to < today && "text-club-soft")}>
          {spanText(block.from, block.to)}
        </button>
        {head ? <h3 className="text-lg font-semibold">{head}</h3> : null}
        {head && fresh.length + block.own.length ? <p className="text-club-soft">Aparte, lo que todavía falta:</p> : null}
        {fresh.length + block.own.length ? (
          <ul className="grid gap-3">
            {fresh.map(({ id, kind, asked }) => (
              <li key={id} className="grid grid-cols-[26px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5">
                <PlaceIcon place={placeOf(id)} />
                <p className="leading-tight">
                  <b className="block font-semibold">{nameOf(id)}</b>
                  <span className="text-sm text-club-soft">
                    {KINDS[kind]}
                    {asked && !competes(request.who) ? ", lo que querías" : ""}
                  </span>
                </p>
                {marks ? (
                  <div role="group" aria-label={nameOf(id)} className="col-start-2 flex flex-wrap gap-1.5">
                    {([["out", "Ya sale", id in request.out], ["more", "Todavía no", Boolean(request.more[id])]] as const).map(([mark, text, on]) => (
                      <button
                        key={mark}
                        type="button"
                        aria-pressed={on}
                        data-mark={`${id} ${mark}`}
                        onClick={() => onMark(id, mark)}
                        className="min-h-11 rounded-[14px] bg-club-bg px-3.5 text-[15px] font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
            {block.own.map(({ id, place, text, note, card }) => (
              <li key={id} className="grid grid-cols-[26px_minmax(0,1fr)] items-center gap-x-2.5">
                <PlaceIcon place={place} />
                <p className="leading-tight">
                  <b className="block font-semibold">{upper(text)}</b>
                  <span className="text-sm text-club-soft">{card ? upper(note ?? "nuevo") : `Lo pones tú${note ? `: ${note}` : ""}`}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {block.stage === "partes" ? <p className="text-club-soft">Dos aparatos cada día: los elementos del ejercicio, seguidos, y a la altura de competir quien ya los hace sola.</p> : null}
        {block.stage === "entero" ? <p className="text-club-soft">Los cuatro aparatos cada semana, enteros. Nada nuevo.</p> : null}
        {day && competes(request.who) ? <p className="text-club-soft">Menos veces, y el último día los cuatro aparatos.</p> : null}
        {day && again.length ? <p className="text-club-soft">Enseñan, por ejemplo, {listed(again)}.</p> : null}
        {!day && again.length ? (
          <details>
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-club-soft [&::-webkit-details-marker]:hidden">
              {fresh.length ? "Y se repasa, por turnos" : "Se repasa, por turnos"}
              <ClubIcon name="siguiente" className="h-4 w-4" />
            </summary>
            <p className="text-club-soft">{upper(listed(again))}.</p>
          </details>
        ) : null}
        {block.stage === "seguir" && !fresh.length ? <p className="text-club-soft">Aquí empezaría lo del nivel siguiente. Todavía no está en la biblioteca: lo pones tú.</p> : null}
      </li>
    );
  };
  const grid = "mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3";
  const blocks = season.blocks.filter(({ stage }) => stage !== "descanso");
  // What is behind steps back, until she looks for it or the year is over.
  const behind = blocks.some(({ to }) => to >= today) ? blocks.filter(({ to }) => to < today) : [];
  return (
    <section className="mt-9">
      <h2 className="text-[26px] font-bold lg:text-[32px]">{request.who === "peques" ? "A qué juegan" : "Qué trabajan y cuándo"}</h2>
      {behind.length ? (
        <details className="mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            Lo que ya ha pasado
            <ClubIcon name="siguiente" className="h-4 w-4" />
          </summary>
          <ol className={grid}>{behind.map(draw)}</ol>
        </details>
      ) : null}
      <ol className={grid}>{blocks.slice(behind.length).map(draw)}</ol>
    </section>
  );
}
