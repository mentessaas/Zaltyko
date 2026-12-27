import { cn } from "@/lib/utils";
import type { Track } from "@/modules/group-season/domain/macro/macro";
import type { Level } from "@/modules/group-season/domain/macro/programme";
import { decimal } from "@/modules/group-season/domain/macro/words";
import { isOfSeason, namedElement, type GivenBlock, type GivenRoutine as Given } from "@/modules/group-season/domain/routines/compulsory";
import type { Free } from "@/modules/group-season/domain/routines/elements";
import type { Given as Saved } from "@/modules/group-season/domain/routines/saved";
import { total } from "@/modules/group-season/domain/routines/score";
import { SURE } from "@/modules/group-season/domain/routines/today";
import { checksOfGiven, elementText, lowered } from "@/modules/group-season/domain/routines/words";

import { ClubIcon } from "../../ClubIcon";
import { ClubButton } from "../../controls";
import { RoutineDrawing, type Dot } from "./RoutineDrawing";
import { cell, Checks, DScore, field, MarkSelect, NUMBER, Raises, Requirements, square } from "./RoutineSide";

const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? "" : "."}`;

/** What to do with a requirement that is not ready. */
const adviceFor = ({ parts, risk }: GivenBlock): string =>
  risk || parts.some(({ mark }) => mark < SURE - 1)
    ? "fuera mientras no lo haga sola: −0,50, y −1,00 de la nota final."
    : "que lo intente. Si no sale, −0,50; si lo omite, −1,00 más.";

/** A routine of Base 1 to 5: the content is the one of the programme, and she says the order and what the page leaves open. */
export function GivenRoutine({
  level,
  app,
  routine,
  saved,
  trackOf,
  onGiven,
  onMark,
  onPick,
}: {
  level: Level;
  app: Free;
  routine: Given;
  /** What she has changed of it. */
  saved: Saved;
  trackOf: (skill: string) => Track | undefined;
  /** Missing for who cannot change it now. */
  onGiven?: (given: Saved, pressed: string, said: string) => void;
  onMark?: (track: Track, mark: number) => void;
  onPick?: (track: Track, fig: string) => void;
}) {
  const { blocks, joined, rc, bonus, d, now } = routine;
  const movable = app !== "UB";
  const asked = blocks.flatMap(({ asked: one }, k) => (one ? [k] : []));
  const elements = blocks.flatMap((one, b) =>
    one.parts.flatMap(({ elements: all }, p) => all.map((element, k) => ({ element, last: p === one.parts.length - 1 && k === all.length - 1, b })))
  );
  const dots = elements.map(({ element: { name, kind }, last, b }, n): Dot => {
    const { block } = blocks[b]!;
    const end = block.code === "Entrada" ? "in" : block.code === "Salida" ? "out" : undefined;
    return { n: n + 1, name, kind, link: !last || (joined && Boolean(block.joins)), ...(app === "UB" ? { bar: n === elements.length - 1 ? "off" : "low" } : {}), ...(end ? { end } : {}) };
  });
  const joins = blocks.find(({ block }) => block.joins)?.block.joins;
  const vertical = blocks.flatMap(({ parts }) => parts.flatMap((part) => part.elements)).find(({ id, from }) => id === "bb-vert10" && from.includes("bb-vert2s"));
  const open = blocks.filter((one) => one.asked && !one.ready && !one.problem);
  const pick = (key: string, id: string) => onGiven?.({ ...saved, picks: { ...saved.picks, [key]: id } }, `${key} id`, `${namedElement(app, "", id).name}, en la hoja.`);
  const swap = (k: number, to: number) => {
    const order = blocks.map(({ place }) => place);
    [order[k], order[to]] = [order[to]!, order[k]!];
    onGiven?.({ ...saved, order }, `block ${blocks[k]!.block.code} ${to < k ? "up" : "down"}`, `${blocks[k]!.block.code}, ${to < k ? "antes" : "después"} de ${blocks[to]!.block.code}.`);
  };
  const numbers = new Map(elements.map(({ element }, n) => [element.key, n + 1]));

  return (
    <>
      <div className="mt-5 grid gap-x-9 gap-y-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] print:mt-3 print:grid-cols-2 print:gap-x-8 print:gap-y-3 print:text-sm">
        <RoutineDrawing app={app} dots={dots} />
        <div className="grid content-start gap-7 lg:row-span-2 print:row-span-1">
          <DScore
            d={d}
            parts={[
              ["Requisitos, 0,50 cada uno", rc],
              [["Bonificaciones", ...bonus.map(({ text }) => text)].join(". "), total(bonus)],
            ]}
          >
            <p className="mt-3 flex items-baseline justify-between gap-3 rounded-[14px] bg-club-fill px-4 py-3 font-semibold print:hidden">
              Con lo que ya dominan <b className="font-club-display text-2xl font-bold tabular-nums">{decimal(now)}</b>
            </p>
            {open.length ? (
              <ul className="mt-3 grid gap-1.5 leading-snug" aria-label="Qué hacer con lo que no está listo">
                {open.map((one) => (
                  <li key={one.block.code}>
                    <b className="font-semibold">{one.block.code}</b>: {adviceFor(one)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-club-soft">El contenido es obligatorio: a partir de aquí, la nota sube con la ejecución.</p>
            )}
          </DScore>
          <Raises
            none={`Nada más suma aquí: 2,00 de requisitos${bonus.length ? " y la bonificación" : ""} es el máximo del nivel.`}
            raises={[
              ...(joins && !joined ? [{ key: "joins", gain: 0.3, text: <b className="font-semibold">{joins}</b>, why: "Por bonificación", ...(onGiven ? { onTry: () => onGiven({ ...saved, joins: true }, "joins", "Seguidos, sin parar.") } : {}) }] : []),
              ...(vertical
                ? [{ key: "vertical", gain: 0.3, text: <b className="font-semibold">Vertical mantenida 2 s</b>, why: "Por bonificación", ...(onGiven ? { onTry: () => pick(vertical.key, "bb-vert2s") } : {}) }]
                : []),
            ]}
          />
        </div>
        <Requirements
          title="Requisitos"
          asked={blocks
            .filter((one) => one.asked)
            .sort((a, b) => a.place - b.place)
            .map(({ block, parts, problem }) => ({
              code: block.code,
              text: parts.flatMap((part) => part.elements).map(({ name }, k) => (k ? lowered(name) : name)).join(" + "),
              note: problem ? `${problem}: sin requisito` : "",
              met: !problem,
              points: 0.5,
            }))}
        />
      </div>

      <h2 className="mt-9 text-2xl font-bold print:mt-3 print:text-base">La hoja del ejercicio</h2>
      <p className="mt-1.5 max-w-[76ch] text-club-soft print:hidden">
        {movable
          ? "El orden de los requisitos es libre. Los elementos de un mismo requisito van seguidos: con una pausa no hay requisito, y −1,00 de la nota final."
          : "El orden es el del programa. Una pausa dentro de un requisito son −0,50, y se pierde el requisito."}{" "}
        El dominio es el mismo de la temporada.
      </p>
      <ol aria-label="La hoja del ejercicio" className="mt-3 border-b border-club-line print:mt-1.5 print:columns-2 print:gap-8">
        {blocks.map((one, k) => {
          const { block, parts, problem } = one;
          return (
            <li key={block.code} className={cn(cell, "grid items-start gap-x-4 gap-y-2 sm:grid-cols-[74px_minmax(0,1fr)_96px] print:grid-cols-[52px_minmax(0,1fr)] print:gap-x-2 print:break-inside-avoid print:py-0.5 print:text-sm")}>
              <b className="font-club-display pt-1 text-lg print:text-sm">{block.code}</b>
              <div className="grid gap-2.5 print:gap-1">
                {parts.map(({ skill, name, mark, elements: all }) => {
                  const track = trackOf(skill);
                  return (
                    <div key={skill} className="grid items-start gap-x-4 gap-y-1.5 md:grid-cols-[minmax(0,1fr)_150px] print:grid-cols-1">
                      <ul className="grid gap-1.5 print:gap-0.5">
                        {all.map(({ key, id, name: what, fig, value, kind, from }) => {
                          const count = numbers.get(key);
                          return (
                            <li key={key} className="grid grid-cols-[30px_minmax(0,1fr)] items-start gap-x-2.5">
                              <span className={cn("mt-1 grid h-7 w-7 place-items-center rounded-full text-sm font-bold tabular-nums print:mt-0 print:h-6 print:w-6 print:text-xs", NUMBER[kind])}>{count}</span>
                              {from.length && (isOfSeason(skill) ? onPick && track : onGiven) ? (
                                <span>
                                  <select
                                    aria-label={`${block.code}, elemento ${count}`}
                                    data-mark={`${key} id`}
                                    value={id}
                                    onChange={(event) => (isOfSeason(skill) ? onPick!(track!, event.target.value) : pick(key, event.target.value))}
                                    className={cn(field, "print:hidden")}
                                  >
                                    {from.map((other) => {
                                      const element = namedElement(app, skill, other);
                                      return (
                                        <option key={other} value={other}>
                                          {element.fig || element.value ? elementText(element as Parameters<typeof elementText>[0]) : element.name}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  <b className="hidden font-semibold print:block">{what}</b>
                                </span>
                              ) : (
                                <p className="pt-1.5 leading-snug print:pt-0.5">
                                  <b className="font-semibold">{what}</b>
                                  {fig ? <span className="block text-sm text-club-soft print:text-xs">Código {fig}{value ? `, ${value}` : ""}</span> : null}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      <div className="pl-10 md:pl-0 print:hidden">
                        <MarkSelect mark={mark} what={name} id={`${skill} mark`} onMark={onMark && track ? (to) => onMark(track, to) : undefined} />
                      </div>
                    </div>
                  );
                })}
                {problem ? <p className="font-semibold text-club-due">{problem}: sin requisito.</p> : null}
                {block.notes.length ? <p className="text-sm leading-snug text-club-soft print:text-xs">{block.notes.map(sentence).join(" ")}</p> : null}
                {block.joins ? (
                  <ClubButton
                    tone="soft"
                    className="min-h-11 justify-self-start px-4 text-[15px] aria-pressed:bg-[--step-2] print:hidden"
                    aria-pressed={joined}
                    data-mark="joins"
                    disabled={!onGiven}
                    onClick={() => onGiven?.({ ...saved, joins: !joined }, "joins", joined ? "Con una parada." : "Seguidos, sin parar.")}
                  >
                    {block.joins}: +0,30
                  </ClubButton>
                ) : null}
              </div>
              {movable && one.asked && onGiven ? (
                <div className="flex gap-1 sm:justify-self-end print:hidden">
                  <button type="button" className={square} data-mark={`block ${block.code} up`} disabled={k === asked[0]} aria-label={`Subir ${block.code}`} onClick={() => swap(k, k - 1)}>
                    <ClubIcon name="anterior" />
                  </button>
                  <button type="button" className={square} data-mark={`block ${block.code} down`} disabled={k === asked.at(-1)} aria-label={`Bajar ${block.code}`} onClick={() => swap(k, k + 1)}>
                    <ClubIcon name="siguiente" />
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="mt-9 print:mt-3">
        <Checks checks={checksOfGiven(level, app)} />
      </div>
    </>
  );
}
