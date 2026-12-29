"use client";

import { cn } from "@/lib/utils";
import type { Period } from "@/modules/group-season/domain/macro/macro";
import type { Block, Session } from "@/modules/group-season/domain/macro/micro";
import type { Exercise } from "@/modules/group-season/domain/macro/physical";
import type { App, Sport } from "@/modules/group-season/domain/macro/programme";
import { artText, doseOf, eveText, phaseText, rehearsalText, routineText, SIDE_WORDS, someNames } from "@/modules/group-season/domain/macro/words";

import { PlaceIcon, type SeasonPlace } from "../PlaceIcon";
import { useAppWord } from "../words-of-country";

export const PLACE: Record<App, SeasonPlace> = {
  VT: "salto",
  UB: "paralelas",
  BB: "barra",
  FX: "suelo",
  PH: "arcos",
  SR: "anillas",
  PB: "paralelas-simetricas",
  HB: "barra-fija",
  DB: "cuerpo",
  AP: "aparato",
  CJ: "conjunto",
  EJ: "ejercicio",
};

const minutes = "font-semibold tabular-nums";
const line = "grid grid-cols-[30px_minmax(0,1fr)] gap-1.5 print:break-inside-avoid";
const ruled = cn(line, "border-t border-club-line pt-2.5 print:pt-1.5");

/** One session, part by part: also in the plan of its class. */
export function SessionParts({ session, period, seen = false }: { session: Session; period?: Period; /** What she has not marked yet is said somewhere else. */ seen?: boolean }) {
  const { sport, eve, rehearsal, warm, basics, care, checks, blocks, art, barre, physical, strength, rest, stretch, calm } = session;
  const dance = art ? (
    <li className={ruled}>
      <b className={minutes}>{art}′</b>
      {barre?.length ? (
        <div>
          <h5 className="font-club-display text-base font-bold">{artText(period, sport)}</h5>
          <Doses all={barre} />
        </div>
      ) : (
        <p className="text-club-soft">{artText(period, sport)}</p>
      )}
    </li>
  ) : null;
  return (
    <ol className="grid gap-2.5 text-[15px] leading-snug print:gap-1.5">
      <li className={line}>
        <b className={minutes}>{warm}′</b>
        <div className="text-club-soft">
          {checks.map((one) => (
            <b key={one} className="block font-semibold text-club-ink">
              {one}
            </b>
          ))}
          {eve ? <b className="block font-semibold text-club-ink">{eveText}</b> : null}
          {rehearsal ? <b className="block font-semibold text-club-ink">{rehearsalText(session)}</b> : null}
          Calentamiento. {basics}
          <div className="mt-1.5 text-club-ink">
            <h6 className="font-club-display text-[15px] font-bold">{SIDE_WORDS.prevencion}</h6>
            <Doses all={care} />
          </div>
        </div>
      </li>
      {/* In rhythmic the barre opens the class. */}
      {sport === "gr" ? dance : null}
      {blocks.map((block) => (
        <li key={`${block.app} ${block.label ?? ""}`} className={ruled}>
          <b className={minutes}>{block.minutes}′</b>
          <Apparatus block={seen ? { ...block, unseen: [] } : block} sport={sport} />
        </li>
      ))}
      {sport === "gr" ? null : dance}
      {physical ? (
        <li className={ruled}>
          <b className={minutes}>{physical}′</b>
          <div>
            <h5 className="font-club-display text-base font-bold">Preparación física</h5>
            {[...new Set(strength.map(({ side }) => side))].map((side) => (
              <div key={side}>
                <h6 className="mt-1.5 font-club-display text-[15px] font-bold">{SIDE_WORDS[side]}</h6>
                <Doses all={strength.filter((one) => one.side === side)} />
              </div>
            ))}
            {rest ? <p className="mt-1.5 text-sm text-club-soft print:hidden">Descanso entre series: {rest}</p> : null}
          </div>
        </li>
      ) : null}
      <li className={stretch.length ? ruled : line}>
        <b className={minutes}>{calm}′</b>
        {stretch.length ? (
          <div>
            <h5 className="font-club-display text-base font-bold">Flexibilidad y vuelta a la calma</h5>
            <Doses all={stretch} />
          </div>
        ) : (
          <p className="text-club-soft">Vuelta a la calma</p>
        )}
      </li>
    </ol>
  );
}

/** On paper, all in one sentence: a week has to fit in one sheet. */
function Doses({ all }: { all: readonly Exercise[] }) {
  return (
    <>
      <p className="hidden print:block">{all.map(({ name, dose }) => `${name}, ${dose}`).join(". ")}</p>
      <ul className="mt-1 grid gap-1 print:hidden">
        {all.map(({ name, dose, why }) => (
          <li key={name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <span>
              {name}
              {why ? <span className="block text-sm text-club-soft">Para {why}</span> : null}
            </span>
            <b className="max-w-[92px] text-right font-semibold tabular-nums">{dose}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Apparatus({ block, sport }: { block: Block; sport: Sport }) {
  const appWord = useAppWord();
  const { app, label, note, work, without, unseen, pending } = block;
  const routine = routineText(block);
  return (
    <div>
      <h5 className="flex items-center gap-2 font-club-display text-base font-bold">
        <PlaceIcon place={PLACE[app]} className="h-[22px] w-[22px]" />
        {label ?? appWord(app)}
      </h5>
      {routine ? <p className="mt-1 font-semibold">{routine}</p> : null}
      {note ? <p className="mt-1 text-sm text-club-soft">{note}</p> : null}
      {without.length ? <p className="mt-1 text-sm text-club-soft">Adaptado, sin: {someNames(without)}</p> : null}
      {unseen.length ? <p className="mt-1 text-sm text-club-soft">Solo quien ya lo tenga a 3: {someNames(unseen)}</p> : null}
      {pending.length ? <p className="mt-1 text-sm text-club-soft">Requisitos de composición: elige tú los elementos</p> : null}
      <ul className="mt-1.5 grid gap-2">
        {work.map((one, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
            <span>
              {one.code ? <span className="mr-1.5 inline-block min-w-[28px] rounded-md bg-[--step-1] px-1.5 text-center text-[13px] font-bold">{one.code}</span> : null}
              {one.names.join(" + ")}
              <span className={cn("block text-sm text-club-soft", !one.how && "print:hidden")}>
                {phaseText(one.phase, sport)}
                {one.how ? `, ${one.how}` : ""}
              </span>
            </span>
            <b className="whitespace-nowrap font-semibold tabular-nums">{doseOf(app, one)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
