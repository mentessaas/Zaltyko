"use client";

import { useState } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import {
  ageInSeason,
  categoriesFor,
  DISCIPLINES,
  getDiscipline,
  recommendedWomenBaseLevels,
  SEASON,
  type AgeCategory,
  type DisciplineId,
} from "@/lib/rfeg/categories-2027";
import { cn } from "@/lib/utils";

import { ClubIcon } from "../../ClubIcon";
import { Cloth, groupVars, Leotard } from "../../Leotard";
import { webLook } from "../looks";

/** The last cut of any table is «2003 y anteriores»: older years give the same answer. */
const OLDEST = 2003;
/** One year that is still too young, so that the answer to it can be seen. */
const YOUNGEST = 2022;
const YEARS = Array.from({ length: YOUNGEST - OLDEST + 1 }, (_, index) => YOUNGEST - index);

const singlet = (look: LeotardLook): LeotardLook => ({ ...look, shape: "singlet" });
const LOOKS: Record<DisciplineId, LeotardLook> = {
  gaf: webLook("frambuesa", "v"),
  gam: singlet(webLook("cielo", "band")),
  gr: webLook("violeta", "wave"),
  "gr-masculina": singlet(webLook("esmeralda", "diag")),
};

function recommendation(levels: readonly number[]): string {
  const last = levels.at(-1);
  const names = levels.length === 1 ? `Base ${last}` : `Base ${levels.slice(0, -1).join(", ")} o ${last}`;
  return `Por su edad, la RFEG recomienda ${names}`;
}

/** What she competes with, drawn: the hoop is a hoop. */
const DRAWN: Array<[RegExp, string]> = [
  [/aro/i, "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z"],
  [/pelota/i, "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM8.6 9.8A4.4 4.4 0 0 1 11 8"],
  [/maza/i, "M6 20l4-9M18 20l-4-9M10.6 6.4a2 2 0 1 0-1.4 3.7M13.4 6.4a2 2 0 1 1 1.4 3.7"],
  [/cinta/i, "M4 20V5M4 6q4-3 5 1t5 1 5 1-5 4-4 4"],
  [/cuerda/i, "M4 5c0 16 16 16 16 0M4 5v2M20 5v2"],
];
function Apparatus({ name }: { name: string }) {
  const path = DRAWN.find(([kind]) => kind.test(name))?.[1];
  return path ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7 shrink-0 fill-none stroke-current" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  ) : null;
}

const tile = "rounded-[18px] bg-club-paper p-4 text-club-paper-ink";
const small = "mt-1 block text-[15px] leading-snug text-[#5a5f80]";

function Category({ name, apparatus, byList, note }: AgeCategory) {
  return (
    <li className={cn(tile, "flex items-start justify-between gap-3")}>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight">{name}</span>
        {apparatus ? <span className={small}>Con {apparatus}</span> : null}
        {byList ? <span className={small}>Solo si está en la lista de la RFEG</span> : null}
        {note ? <span className={small}>{note}</span> : null}
      </span>
      {apparatus ? <Apparatus name={apparatus} /> : null}
    </li>
  );
}

/** Works in the browser: nothing is stored or sent. */
export function ClubCalculator() {
  const [discipline, setDiscipline] = useState<DisciplineId>("gaf");
  const [year, setYear] = useState(2017);
  const { youngestAllowed } = getDiscipline(discipline);
  const look = LOOKS[discipline];
  const step = (by: number) => setYear((now) => Math.min(Math.max(now + by, OLDEST), YOUNGEST));
  const round =
    "grid h-14 w-14 shrink-0 place-items-center rounded-full bg-club-paper text-club-paper-ink transition-transform duration-100 active:scale-90 aria-disabled:opacity-40";

  return (
    <div>
      <div role="group" aria-label="Modalidad" className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
        {DISCIPLINES.map(({ id, label }) => {
          const chosen = id === discipline;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={chosen}
              onClick={() => setDiscipline(id)}
              style={groupVars(LOOKS[id])}
              className={cn(
                "relative isolate flex min-h-[76px] items-center gap-3 overflow-clip rounded-[20px] p-3 text-left text-lg font-bold leading-tight transition-transform duration-100 active:scale-[0.97]",
                chosen ? "bg-group text-white" : "bg-club-paper text-club-paper-ink"
              )}
            >
              {chosen ? <Cloth look={LOOKS[id]} /> : null}
              <span className={cn("relative rounded-xl px-1.5 py-1", chosen && "bg-club-paper")}>
                <Leotard look={LOOKS[id]} className="w-9" />
              </span>
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>

      <div
        style={groupVars(look)}
        className="club-edge relative isolate mt-3 overflow-clip rounded-[30px] bg-group p-5 text-white [--club-focus:#fff] sm:p-8 lg:p-10"
      >
        <Cloth look={look} />
        <div className="relative grid grid-cols-[minmax(0,1fr)] gap-7 lg:grid-cols-[330px_minmax(0,1fr)] lg:gap-12">
          <div>
            <label htmlFor="birth-year" className="text-lg font-semibold">
              Año de nacimiento
            </label>
            <div className="mt-2 flex items-center gap-2.5">
              <button type="button" aria-label="Un año antes" aria-disabled={year === OLDEST || undefined} onClick={() => step(-1)} className={round}>
                <ClubIcon name="anterior" className="-rotate-90" />
              </button>
              <select
                id="birth-year"
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                className="club-year h-[76px] min-w-0 flex-1 appearance-none rounded-[20px] text-center font-club-display font-bold"
              >
                {YEARS.map((option) => (
                  <option key={option} value={option}>
                    {option === OLDEST ? `${OLDEST} o antes` : option}
                  </option>
                ))}
              </select>
              <button type="button" aria-label="Un año después" aria-disabled={year === YOUNGEST || undefined} onClick={() => step(1)} className={round}>
                <ClubIcon name="siguiente" className="-rotate-90" />
              </button>
            </div>
            {/* Only this line is read aloud on each change: the whole answer would be too long. */}
            <p role="status" className="mt-7 text-balance font-club-display text-[clamp(30px,3.6vw,44px)] font-bold !leading-[1.02]">
              En {SEASON} cumple {ageInSeason(year)} años{year === OLDEST ? " o más" : ""}
            </p>
          </div>

          <div data-testid="answer" key={`${discipline}-${year}`} className="club-turn grid content-start gap-6">
            {year > youngestAllowed ? (
              <p className={cn(tile, "p-6 text-xl leading-snug")}>
                Todavía no puede ir a las competiciones nacionales de esta modalidad. En {SEASON} entra quien haya nacido
                en {youngestAllowed} o antes.
              </p>
            ) : (
              <>
                {discipline === "gaf" ? (
                  <section>
                    <h3 className="text-xl font-bold">Campeonato Nacional Base</h3>
                    <ul className="mt-2.5">
                      <li className={tile}>
                        <span className="block text-xl font-bold leading-tight">De Base 1 a Base 10, la que domine</span>
                        <span className={small}>{recommendation(recommendedWomenBaseLevels(year))}</span>
                      </li>
                    </ul>
                  </section>
                ) : null}
                {categoriesFor(discipline, year).map(({ competition, categories }) => (
                  <section key={competition.name}>
                    <h3 className="text-xl font-bold">{competition.name}</h3>
                    {categories.length > 0 ? (
                      <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {categories.map((category) => (
                          <Category key={category.name} {...category} />
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5">No hay categoría para su año.</p>
                    )}
                  </section>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
