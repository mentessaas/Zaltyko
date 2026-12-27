"use client";

import { useMemo } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { ALONE_WITH_LITTLE_ONES } from "@/modules/class-builder/domain/build-class";
import { classOf, LEVEL, type SeasonRequest, type SeasonWeek } from "@/modules/group-season/domain/season";
import { fullDay, listed, lower, nameOf, upper } from "@/modules/group-season/domain/words";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { MadePart } from "../plan/ClassBuilder";

/** The class of one day of the year, made by the same builder as «Prepárame la clase». Only to look at: it is written in its plan. */
export function SeasonClassDialog({
  request,
  week,
  index,
  look,
  plan,
  onClose,
}: {
  request: SeasonRequest;
  week: SeasonWeek;
  index: number;
  look: LeotardLook;
  /** The plan of that class, if it is already in the timetable. */
  plan: string | null;
  onClose: () => void;
}) {
  const { date, goals } = week.classes[index]!;
  const draft = useMemo(() => classOf(request, goals, week.load), [goals, request, week.load]);
  const level = LEVEL[request.who];
  const names = listed(goals.map((id) => lower(nameOf(id))));
  return (
    <ClubDialog open label={`La clase del ${fullDay(date)}`} onClose={onClose} className="w-[min(720px,calc(100%-24px))]">
      <div
        style={groupVars(look)}
        className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
      >
        <Cloth look={look} />
        <div className="relative min-w-0">
          <h2 className="text-[27px] font-bold leading-tight">{upper(fullDay(date))}</h2>
          <p className="mt-1.5">Que salga: {names}</p>
        </div>
        <ClubButton tone="onGroup" className="relative" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-5 sm:p-7">
        <h3 className="sr-only">Parte a parte</h3>
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
          {draft.parts.map((part, at) => (
            <MadePart key={at} part={part} look={part.apparatus ? look : null} level={level} />
          ))}
        </ol>
        {draft.free ? (
          <section className="grid gap-2 rounded-[22px] bg-club-fill p-4">
            <h3 className="flex items-baseline gap-2.5 text-lg font-semibold">
              <span className="shrink-0 whitespace-nowrap font-club-display text-[26px] font-bold leading-none">
                {draft.free}
                <span className="text-sm font-medium"> min</span>
              </span>
              Libres, para lo vuestro
            </h3>
          </section>
        ) : null}
        {level === 1 && request.girls > ALONE_WITH_LITTLE_ONES ? (
          <p className="font-semibold text-club-due">Con más de {ALONE_WITH_LITTLE_ONES} peques hace falta otra persona contigo.</p>
        ) : null}
        <p className="text-club-soft">Cuántas veces se hace cada ejercicio lo propone Zaltyko: cámbialo a tu grupo.</p>
        {plan ? (
          <ClubButton asChild className="justify-self-start">
            <a href={plan}>Ir al plan de esta clase</a>
          </ClubButton>
        ) : null}
      </div>
    </ClubDialog>
  );
}
