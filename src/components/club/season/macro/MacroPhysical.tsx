import type { MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { GROWING, TESTS } from "@/modules/group-season/domain/macro/guide";
import { gradeOf, physicalYear, type PhysicalBlock } from "@/modules/group-season/domain/macro/physical";
import { sportOf } from "@/modules/group-season/domain/macro/programme";
import { dayText } from "@/modules/group-season/domain/words-of-days";

import { ClubIcon } from "../../ClubIcon";

/** Mesocycles that come one after the other with the same work are one line. */
function joined(blocks: readonly PhysicalBlock[]): PhysicalBlock[] {
  const out: PhysicalBlock[] = [];
  for (const block of blocks) {
    const last = out.at(-1);
    if (last && last.name === block.name && last.period === block.period && last.general === block.general) last.to = block.to;
    else out.push({ ...block });
  }
  return out;
}
const GRADES = ["para quien empieza", "para quien lleva unos años", "para quien entrena mucho"] as const;
const cell = "py-2.5 pr-3 align-top";

/** The physical preparation of the year: how much of it is general and how much special, with which doses, and how it is measured. */
export function MacroPhysical({ season }: { season: MacroSeason }) {
  const { plan, weeks } = season;
  const { level, youngest } = plan.input;
  const sport = sportOf(level);
  const who = { sport, stage: plan.stage, youngest };
  const blocks = joined(physicalYear(who, plan.mesos));
  const tests = weeks.filter(({ controls }) => controls.includes("Tests físicos"));
  const battery = TESTS[sport];
  const growing = GROWING[sport];
  return (
    <section className="mt-9 print:mt-4 print:break-inside-avoid print:[zoom:0.74]">
      <h2 className="text-[26px] font-bold lg:text-[32px]">Preparación física del año</h2>
      <p className="mt-2 max-w-[76ch] print:hidden">
        La general es para todo el cuerpo; la especial, para los elementos de este nivel. Los ejercicios cambian en cada mesociclo. Series y repeticiones, {GRADES[gradeOf(who)]}.
      </p>
      <table className="mt-4 w-full border-collapse text-left leading-snug max-md:block">
        <thead className="text-sm text-club-soft max-md:sr-only">
          <tr>
            <th className="pb-1.5 pr-3 font-semibold">Mesociclo</th>
            <th className="pb-1.5 pr-3 font-semibold">General y especial</th>
            <th className="pb-1.5 pr-3 font-semibold">General</th>
            <th className="pb-1.5 pr-3 font-semibold">Especial</th>
            <th className="pb-1.5 pr-3 font-semibold">Rápidos</th>
            <th className="pb-1.5 font-semibold">Descanso</th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {blocks.map((one) => (
            <tr key={one.n} className="border-t border-club-line max-md:grid max-md:grid-cols-3 max-md:gap-x-3 max-md:py-3">
              <th scope="row" className={`${cell} font-normal max-md:col-span-3 max-md:p-0`}>
                <b className="font-semibold">{one.name}</b> <span className="whitespace-nowrap text-sm text-club-soft">semanas {one.from + 1} a {one.to + 1}</span>
                <span className="block text-[15px] text-club-soft">{one.aim}</span>
              </th>
              <td className={`${cell} max-md:col-span-3 max-md:px-0 max-md:py-2 md:w-[190px]`}>
                <span role="img" aria-label={`${100 - one.special} % general y ${one.special} % especial`} className="flex h-7 gap-0.5 text-[13px] font-semibold tabular-nums">
                  <span style={{ flexGrow: 100 - one.special }} className="grid min-w-0 basis-0 place-items-center rounded-l-[7px] bg-[--step-1]">{100 - one.special}</span>
                  <span style={{ flexGrow: one.special }} className="grid min-w-0 basis-0 place-items-center rounded-r-[7px] bg-[--step-3]">{one.special}</span>
                </span>
              </td>
              {(
                [
                  ["General", one.general],
                  ["Especial", one.specific],
                  ["Rápidos", one.fast],
                ] as const
              ).map(([name, dose]) => (
                <td key={name} className={`${cell} font-semibold tabular-nums max-md:p-0`}>
                  <span className="block text-sm font-medium text-club-soft md:hidden">{name}</span>
                  {dose}
                </td>
              ))}
              <td className={`${cell} text-[15px] max-md:col-span-3 max-md:px-0 max-md:pb-0 max-md:pt-1.5`}>
                <span className="text-club-soft md:hidden">Descanso: </span>
                {one.rest}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-3 grid max-w-[90ch] gap-1.5">
        <li>Flexibilidad en cada clase, al acabar: 3 × 30 s en cada postura, o 2 si hay poco tiempo. Antes de saltar, movilidad y no estiramientos largos.</li>
        <li>Si duele la muñeca o la espalda, se para y se consulta al médico.</li>
        {youngest <= growing.to ? (
          <li>
            Entre los {growing.from} y los {growing.to} años crecen deprisa. {growing.text}.
          </li>
        ) : null}
      </ul>
      <details className="mt-4 rounded-[22px] bg-club-fill p-4 sm:p-5 print:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xl font-bold [&::-webkit-details-marker]:hidden">
          Tests físicos de la FIG
          <ClubIcon name="siguiente" />
        </summary>
        <p className="mt-2 max-w-[76ch]">
          De 1 a 10 puntos cada uno, para ver cómo va el grupo.{" "}
          {tests.length ? `En este plan: ${tests.map(({ monday }) => `semana del ${dayText(monday)}`).join(", ")}.` : ""}{" "}
          <a href={battery.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Cómo se hacen y cómo se puntúan, {battery.pages}
          </a>
        </p>
        <div className="mt-3 grid gap-x-10 gap-y-4 md:grid-cols-2">
          {(
            [
              ["Flexibilidad", battery.flexibility],
              ["Fuerza, potencia y resistencia", battery.strength],
            ] as const
          ).map(([name, all]) => (
            <div key={name}>
              <h3 className="text-lg font-bold">{name}</h3>
              <ol className="mt-1 list-decimal pl-5">
                {all.map((one) => (
                  <li key={one}>{one}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
