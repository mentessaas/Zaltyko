"use client";

import { useState } from "react";

import { Select } from "@/components/ui/select";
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

/** The last cut of any table is «2003 y anteriores»: older years give the same answer. */
const OLDEST = 2003;
/** One year that is still too young, so that the answer to it can be seen. */
const YOUNGEST = 2022;
const YEARS = Array.from({ length: YOUNGEST - OLDEST + 1 }, (_, index) => YOUNGEST - index);

const labelClass = "grid gap-1.5 font-semibold text-mat-night";
const rowClass = "border-t border-chalk-line py-3";

function Category({ name, apparatus, byList, note }: AgeCategory) {
  return (
    <li className={rowClass}>
      <span className="block text-lg font-semibold text-mat-night">{name}</span>
      {apparatus ? <span className="block text-ramp-600">Con {apparatus}</span> : null}
      {byList ? <span className="block text-ramp-600">Solo si está en la lista de la RFEG</span> : null}
      {note ? <span className="block text-ramp-600">{note}</span> : null}
    </li>
  );
}

function recommendation(levels: readonly number[]): string {
  const last = levels.at(-1);
  const names = levels.length === 1 ? `Base ${last}` : `Base ${levels.slice(0, -1).join(", ")} o ${last}`;
  return `Por su edad, la RFEG recomienda ${names}`;
}

/** Works in the browser: nothing is stored or sent. */
export function CategoryCalculator() {
  const [discipline, setDiscipline] = useState<DisciplineId>("gaf");
  const [year, setYear] = useState(2017);
  const { youngestAllowed } = getDiscipline(discipline);

  return (
    <div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={labelClass}>
          Modalidad
          <Select value={discipline} onValueChange={(value) => setDiscipline(value as DisciplineId)}>
            {DISCIPLINES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Año de nacimiento
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            {YEARS.map((option) => (
              <option key={option} value={option}>
                {option === OLDEST ? `${OLDEST} o antes` : option}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <div data-testid="answer" className="mt-8">
        {/* Only this line is read aloud on each change: the whole answer would be too long. */}
        <p role="status" className="font-display text-2xl font-black uppercase leading-tight text-mat-night">
          En {SEASON} cumple {ageInSeason(year)} años{year === OLDEST ? " o más" : ""}
        </p>
        {year > youngestAllowed ? (
          <p className="mt-3 text-lg text-ramp-600">
            Todavía no puede ir a las competiciones nacionales de esta modalidad. En {SEASON} entra quien haya nacido en{" "}
            {youngestAllowed} o antes.
          </p>
        ) : (
          <>
            {discipline === "gaf" ? (
              <section className="mt-6">
                <h3 className="text-lg font-bold text-mat-night">Campeonato Nacional Base</h3>
                <ul className="mt-2">
                  <li className={rowClass}>
                    <span className="block text-lg font-semibold text-mat-night">De Base 1 a Base 10, la que domine</span>
                    <span className="block text-ramp-600">{recommendation(recommendedWomenBaseLevels(year))}</span>
                  </li>
                </ul>
              </section>
            ) : null}
            {categoriesFor(discipline, year).map(({ competition, categories }) => (
              <section key={competition.name} className="mt-6">
                <h3 className="text-lg font-bold text-mat-night">{competition.name}</h3>
                {categories.length > 0 ? (
                  <ul className="mt-2">
                    {categories.map((category) => (
                      <Category key={category.name} {...category} />
                    ))}
                  </ul>
                ) : (
                  <p className={`mt-2 text-ramp-600 ${rowClass}`}>No hay categoría para su año.</p>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
