import { cn } from "@/lib/utils";
import type { Period } from "@/modules/group-season/domain/macro/macro";
import type { Block, Session } from "@/modules/group-season/domain/macro/micro";
import type { App } from "@/modules/group-season/domain/macro/programme";
import { APP_WORDS, artText, doseOf, namesText, PHASE_WORDS, routineText } from "@/modules/group-season/domain/macro/words";

import { PlaceIcon } from "../PlaceIcon";

export const PLACE: Record<App, "salto" | "paralelas" | "barra" | "suelo"> = { VT: "salto", UB: "paralelas", BB: "barra", FX: "suelo" };

const minutes = "font-semibold tabular-nums";
const line = "grid grid-cols-[30px_minmax(0,1fr)] gap-1.5";

/** One session, part by part: also in the plan of its class. */
export function SessionParts({ session, period, seen = false }: { session: Session; period?: Period; /** What she has not marked yet is said somewhere else. */ seen?: boolean }) {
  const { eve, rehearsal, warm, basics, blocks, art, physical, strength, calm } = session;
  return (
    <ol className="grid gap-2.5 text-[15px] leading-snug">
      <li className={line}>
        <b className={minutes}>{warm}′</b>
        <p className="text-club-soft">
          {eve ? <b className="block font-semibold text-club-ink">Última antes de competir, sin cansar</b> : null}
          {rehearsal ? <b className="block font-semibold text-club-ink">Ensayo: los cuatro aparatos seguidos, con alguien que puntúe</b> : null}
          Calentamiento. {basics}
        </p>
      </li>
      {blocks.map((block) => (
        <li key={block.app} className={cn(line, "border-t border-club-line pt-2.5")}>
          <b className={minutes}>{block.minutes}′</b>
          <Apparatus block={seen ? { ...block, unseen: [] } : block} />
        </li>
      ))}
      {art ? (
        <li className={cn(line, "border-t border-club-line pt-2.5")}>
          <b className={minutes}>{art}′</b>
          <p className="text-club-soft">{artText(period)}</p>
        </li>
      ) : null}
      {physical ? (
        <li className={line}>
          <b className={minutes}>{physical}′</b>
          <div>
            <h5 className="font-club-display text-base font-bold">Preparación física</h5>
            <ul className="mt-1 grid gap-1">
              {strength.map(({ name, dose, why }) => (
                <li key={name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <span>
                    {name}
                    <span className="block text-sm text-club-soft print:hidden">Para {why}</span>
                  </span>
                  <b className="whitespace-nowrap font-semibold tabular-nums">{dose}</b>
                </li>
              ))}
            </ul>
          </div>
        </li>
      ) : null}
      <li className={line}>
        <b className={minutes}>{calm}′</b>
        <p className="text-club-soft">Vuelta a la calma</p>
      </li>
    </ol>
  );
}

function Apparatus({ block }: { block: Block }) {
  const { app, work, without, unseen, pending } = block;
  const routine = routineText(block);
  return (
    <div>
      <h5 className="flex items-center gap-2 font-club-display text-base font-bold">
        <PlaceIcon place={PLACE[app]} className="h-[22px] w-[22px]" />
        {APP_WORDS[app]}
      </h5>
      {routine ? <p className="mt-1 font-semibold">{routine}</p> : null}
      {without.length ? <p className="mt-1 text-sm text-club-soft">Adaptado, todavía sin: {namesText(without)}</p> : null}
      {unseen.length ? <p className="mt-1 text-sm text-club-soft">Solo quien ya lo tenga a 3: {namesText(unseen)}</p> : null}
      {pending.length ? <p className="mt-1 text-sm text-club-soft">Requisitos de composición: elige tú los elementos</p> : null}
      <ul className="mt-1.5 grid gap-2">
        {work.map((one, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
            <span>
              {one.code ? <span className="mr-1.5 inline-block min-w-[28px] rounded-md bg-[--step-1] px-1.5 text-center text-[13px] font-bold">{one.code}</span> : null}
              {one.names.join(" + ")}
              <span className="block text-sm text-club-soft">
                {PHASE_WORDS[one.phase]}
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
