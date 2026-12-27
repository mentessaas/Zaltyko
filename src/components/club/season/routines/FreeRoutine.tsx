"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import type { Macro, Track } from "@/modules/group-season/domain/macro/macro";
import { decimal } from "@/modules/group-season/domain/macro/words";
import { EL, same, type Cls, type El, type Free } from "@/modules/group-season/domain/routines/elements";
import { broken } from "@/modules/group-season/domain/routines/follow";
import { choices, ideas, without, type Idea } from "@/modules/group-season/domain/routines/ideas";
import { markOfLine, trackOf } from "@/modules/group-season/domain/routines/marks";
import { RULES } from "@/modules/group-season/domain/routines/rules";
import { LINES_IN_ROUTINE } from "@/modules/group-season/domain/routines/saved";
import { score, total } from "@/modules/group-season/domain/routines/score";
import type { Line } from "@/modules/group-season/domain/routines/start";
import { kept, SURE, today } from "@/modules/group-season/domain/routines/today";
import { changeText, checksOf, CLASS_WORDS, elementText, lowered, questionsOf, signed } from "@/modules/group-season/domain/routines/words";
import { listed } from "@/modules/group-season/domain/words";

import { ClubIcon } from "../../ClubIcon";
import { Segmented } from "../../controls";
import { RoutineDrawing, type Dot } from "./RoutineDrawing";
import { cell, Checks, DScore, field, MarkSelect, NUMBER, Questions, Raises, Requirements, square } from "./RoutineSide";

const kindOf = ({ cls, kind }: El): Dot["kind"] => (cls === "giro" ? "giro" : kind);
/** With a stop after it. */
const loose = ({ link: _link, ...line }: Line): Line => line;
/** How she does an element that is already in another line. */
const markIn = (lines: readonly Line[], id: string, other?: number): Pick<Line, "mark"> => {
  const mark = (lines.find((line) => line.id === id) ?? { mark: other }).mark;
  return mark === undefined ? {} : { mark };
};
/** A line put, taken out or moved keeps the stops of its place. */
function moved(lines: readonly Line[], n: number, to: number): Line[] {
  const next = [...lines];
  [next[n], next[to]] = [lines[to]!, lines[n]!];
  return next.map((line, k) => (lines[k]!.link && k < lines.length - 1 ? { ...loose(line), link: true } : loose(line)));
}
const taken = (lines: readonly Line[], n: number): Line[] =>
  lines.flatMap((line, k) => (k === n ? [] : [(k === n - 1 && !lines[n]!.link) || k === lines.length - 1 || (n === lines.length - 1 && k === n - 1) ? loose(line) : line]));
function added(app: Free, lines: readonly Line[], id: string): Line[] {
  const { cls } = EL[app][id]!;
  const line: Line = { id, ...markIn(lines, id) };
  if (cls === "entrada") return [line, ...lines];
  const off = lines.findIndex((line) => EL[app][line.id]!.cls === "salida");
  if (cls === "salida" || off < 0) return [...lines, line];
  // On bars nothing stops; on beam and floor she says what goes in a row.
  return [...lines.slice(0, off), { ...line, ...(app === "UB" ? { link: true } : {}) }, ...lines.slice(off)];
}

/** A routine of Base 6 to 10: she composes it, and it is judged at once. */
export function FreeRoutine({
  level,
  app,
  lines,
  plan,
  week,
  onLines,
  onMark,
}: {
  level: string;
  app: Free;
  lines: readonly Line[];
  plan: Macro;
  /** The one that the marks of the season are of. */
  week: number;
  /** Missing for who cannot change it now. */
  onLines?: (lines: Line[], pressed: string, said: string) => void;
  onMark?: (track: Track, mark: number) => void;
}) {
  const [showing, setShowing] = useState<"whole" | "now">("whole");
  const marks = useMemo(() => lines.map((line) => markOfLine(plan, app, line, week)), [lines, plan, app, week]);
  const whole = useMemo(() => score(level, app, lines), [level, app, lines]);
  const day = useMemo(() => today(level, app, lines, new Map(marks.flatMap((mark, n) => (mark < SURE ? [[n, mark] as const] : [])))), [level, app, lines, marks]);
  const raises = useMemo(
    () => (broken(app, lines) ? [] : ideas(level, app, lines, (n) => marks[n]! >= SURE).filter(({ steps }) => steps.length <= LINES_IN_ROUTINE)),
    [level, app, lines, marks]
  );

  const now = showing === "now";
  const one = now ? day.score : whole;
  const steps = now ? day.steps : lines;
  const shown = steps.flatMap((step, n) => (now && day.gone.has(n) ? [] : [{ step, n, el: EL[app][step.id]! }]));
  const number = (n: number) => shown.findIndex((line) => line.n === n) + 1;
  const rules = RULES[level]![app];
  const where = (at: readonly number[]) => `${at.length > 1 ? "Líneas" : "Línea"} ${listed(at.map((n) => String(number(n))))}`;
  const failing = lines.some((_, n) => marks[n]! < SURE);

  const goesUp = ({ step, el }: (typeof shown)[number]) => el.tags.has("sube") || step.id === "1.104";
  const dots = shown.map(({ step, n, el }, k): Dot => {
    const change = el.tags.has("sube") || el.tags.has("baja");
    // She is where the last change of bar left her.
    const last = shown.slice(0, k + 1).reverse().find((line) => goesUp(line) || line.el.tags.has("baja"));
    const place = el.cls === "salida" ? "off" : change ? "between" : last && goesUp(last) ? "high" : "low";
    const end = el.cls === "entrada" ? "in" : el.cls === "salida" ? "out" : undefined;
    return { n: k + 1, name: el.name, kind: kindOf(el), link: Boolean(step.link) && !(now && day.gone.has(n + 1)), ...(app === "UB" ? { bar: place } : {}), ...(end ? { end } : {}) };
  });
  /** What is on the screen, one line after the other. */
  const there = now ? kept(day.steps, day.gone) : lines;
  /** What she only tries is there, and does not count. */
  const tries = new Set(shown.flatMap(({ n }, k) => (now && day.tries.has(n) ? [k] : [])));
  const loses = day.score.neutral.map(({ text, points }) => `${text}: ${signed(-points)} de la nota final.`);
  const below = Number(level.slice(1)) - 1;
  const said = (idea: Idea) => {
    const [was, el] = [EL[app][lines[idea.n]!.id]!, EL[app][idea.id]!];
    const value = el.value ? `, ${el.value}` : "";
    if (idea.kind === "enlaza") return <>Une la línea {idea.n + 1} con la siguiente, sin parar</>;
    if (idea.kind === "cambia") {
      return (
        <>
          <b className="font-semibold">{el.name}</b>
          {value}, en vez de {lowered(was.name)} (línea {idea.n + 1})
        </>
      );
    }
    return (
      <>
        {same(was, el) ? "Repite" : "Añade"} <b className="font-semibold">{lowered(el.name)}</b>
        {value}, después de la línea {idea.n + 1}
      </>
    );
  };
  /** What the idea puts is new for her, but for what was already there. */
  const tryIt = (idea: Idea) => {
    const shift = idea.kind === "añade" ? 1 : 0;
    const next = idea.steps.map((step, k): Line => {
      const old = shift && k === idea.n + 1 ? undefined : lines[shift && k > idea.n ? k - shift : k];
      return old?.id === step.id ? { ...loose(old), ...(step.link ? { link: true } : {}) } : { ...step, ...markIn(lines, step.id, SURE - 1) };
    });
    onLines?.(next, `line ${idea.n + shift} id`, `${EL[app][idea.id]!.name}, en la hoja.`);
  };
  const classes = [...new Set(Object.values(EL[app]).map(({ cls }) => cls))];
  const setMark = (n: number) => (mark: number) => {
    const { id } = lines[n]!;
    const track = trackOf(plan, app, id);
    if (track) onMark?.(track, mark);
    else onLines?.(lines.map((line) => (line.id === id ? { ...line, mark } : line)), `line ${n} mark`, `${EL[app][id]!.name}: ${mark} sobre 4.`);
  };

  return (
    <>
      <div className="mt-5 grid gap-x-9 gap-y-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] print:mt-3 print:grid-cols-2 print:gap-x-8 print:gap-y-3 print:text-sm">
        <RoutineDrawing app={app} dots={dots} />
        <div className="grid content-start gap-7 lg:row-span-2 print:row-span-1">
          <DScore
            d={one.d}
            parts={[
              ["Requisitos", one.rc],
              [`Valor de ${one.counted.length} ${one.counted.length === 1 ? "elemento" : "elementos"}`, one.dv],
              ...(app === "BB" || one.connections.length ? [[["Enlaces", ...one.connections.map(({ text }) => text)].join(". "), total(one.connections)] as const] : []),
              ...(rules.bonus.length ? [[["Bonificaciones", ...one.bonus.map(({ text }) => text)].join(". "), total(one.bonus)] as const] : []),
            ]}
          >
            <Segmented
              label="Qué ejercicio"
              className="mt-3 w-full [&>button]:flex-1 print:hidden"
              value={showing}
              onChange={setShowing}
              options={[
                { value: "whole", label: <Version name="Completo" d={whole.d} /> },
                { value: "now", label: <Version name="Con lo que domina" d={day.score.d} /> },
              ]}
            />
            {failing ? (
              <ul className="mt-3 grid gap-1.5 leading-snug" aria-label="Qué hacer con lo que no está listo">
                {day.changes.map((change) => {
                  const { id } = lines[change.n]!;
                  return (
                    <li key={change.n}>
                      <b className="font-semibold">{EL[app][id]!.name}</b>: {changeText(app, change, id)}.
                    </li>
                  );
                })}
                {[
                  ...loses,
                  ...(day.score.neutral.some(({ kind }) => kind === "requisito") ? [`Con un requisito que aún no hacen, mira si su nivel es Base ${below}.`] : []),
                  ...(day.stuck ? ["Así no enlaza: hay que rehacer esa parte de la hoja."] : []),
                ].map((text) => (
                  <li key={text} className="font-semibold text-club-due">
                    {text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-club-soft">Lo tienen todo a 3 o más. Marca el dominio de cada línea y verás qué llevar ese día.</p>
            )}
          </DScore>
          <Raises
            none={now ? "Vuelve a «Completo» para probar cambios." : broken(app, lines) ? "Primero arregla el orden de la hoja." : "Nada la sube con un solo paso sobre lo que ya dominan."}
            raises={
              now
                ? []
                : raises.map((idea) => ({
                    key: `${idea.kind} ${idea.n} ${idea.id}`,
                    gain: idea.gain,
                    text: said(idea),
                    why: idea.why.length > 1 ? idea.why.map(({ what, points }) => `${what} ${signed(points)}`).join(", ") : `Por ${idea.why[0]!.what === "requisito" ? "un requisito" : idea.why[0]!.what === "valor" ? "su valor" : `${idea.why[0]!.what}`}`,
                    ...(onLines ? { onTry: () => tryIt(idea) } : {}),
                  }))
            }
          />
        </div>
        <div className={cn("grid content-start gap-7 print:gap-3", app === "FX" && "print:col-span-2")}>
          <Requirements
            title="Requisitos"
            note={rules.least === undefined ? undefined : `En este nivel cuentan de ${rules.least} a ${rules.most}.`}
            asked={one.reqs.map(({ code, text, lines: at }) => ({
              code,
              text,
              met: Boolean(at),
              free: rules.least !== undefined,
              points: 0.5,
              note: at ? where(at) : rules.least === undefined ? "Falta: −0,50 de la D, y −1,00 de la nota final si no lo intenta" : "No está",
            }))}
          />
          <Requirements
            title="Bonificaciones"
            asked={rules.bonus.map(({ text }) => {
              const got = one.bonus.find((extra) => extra.text === text);
              return { code: "+0,30", text, met: Boolean(got), free: true, points: 0.3, note: got ? where(got.lines) : "" };
            })}
          />
        </div>
      </div>

      <h2 className="mt-9 text-2xl font-bold print:mt-3 print:text-base">La hoja del ejercicio</h2>
      <p className="mt-1.5 max-w-[76ch] text-club-soft print:hidden">
        {now ? "Esta es la versión con lo que ya dominan. Para cambiar el ejercicio, vuelve a «Completo»." : "El dominio va de 0 a 4. En los elementos que trabaja la temporada es el mismo: lo que marcas aquí queda marcado allí."}
      </p>
      <ol aria-label="La hoja del ejercicio" className="mt-3 border-b border-club-line print:mt-1.5 print:columns-2 print:gap-8 print:text-sm">
        {shown.map(({ step, n, el }, k) => {
          const meets = one.reqs.filter(({ lines: at }) => at?.includes(n)).map(({ code }) => code);
          const again = one.repeated.includes(n);
          const trying = now && day.tries.has(n);
          const loss = without(level, app, lines, n);
          const facts = [
            now && step.id !== lines[n]!.id ? "cambia hoy" : trying ? "que lo intente; si no sale, no suma" : "",
            el.fig ? `Código ${el.fig}` : el.value ? "valor del programa" : "sin valor",
            again ? "repetido, no suma" : el.value && !trying && !one.counted.includes(n) ? "no entra entre los 8" : "",
          ].filter(Boolean);
          return (
            <li
              key={n}
              className={cn(
                cell,
                "grid grid-cols-[34px_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5 print:grid-cols-[24px_minmax(0,1fr)] print:break-inside-avoid print:py-0.5",
                !now && "sm:grid-cols-[34px_minmax(0,1fr)_64px_140px] lg:grid-cols-[34px_minmax(0,1fr)_150px_84px_140px]"
              )}
            >
              <span className={cn("mt-[5px] grid h-[34px] w-[34px] place-items-center rounded-full font-bold tabular-nums print:mt-0 print:h-6 print:w-6 print:text-xs", NUMBER[kindOf(el)])}>{k + 1}</span>
              <div className="min-w-0 sm:col-span-full sm:col-start-2 lg:col-span-1 print:col-span-1 print:flex print:items-center print:gap-2">
                {now || !onLines ? (
                  <b className="block pt-2 font-semibold print:pt-0">{el.name}</b>
                ) : (
                  <>
                    <select
                      aria-label={`Elemento de la línea ${k + 1}`}
                      data-mark={`line ${n} id`}
                      value={el.id}
                      onChange={(event) =>
                        onLines(
                          lines.map((line, i) => (i === n ? { id: event.target.value, ...markIn(lines, event.target.value), ...(line.link ? { link: true } : {}) } : line)),
                          `line ${n} id`,
                          `${EL[app][event.target.value]!.name}, en la línea ${k + 1}.`
                        )
                      }
                      className={cn(field, "print:hidden")}
                    >
                      {choices(level, app, el.cls, el.id).map((other) => (
                        <option key={other.id} value={other.id}>
                          {elementText(other)}
                        </option>
                      ))}
                    </select>
                    <b className="hidden font-semibold print:block">{el.name}</b>
                  </>
                )}
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-club-soft print:mt-0 print:gap-y-0 print:text-xs">
                  <b className={cn("rounded-[7px] px-2 py-0.5 font-bold", el.value && !again ? "bg-club-ink text-club-bg" : "bg-club-fill")}>{el.value ?? "–"}</b>
                  {meets.map((code) => (
                    <b key={code} className="rounded-[7px] bg-[--step-1] px-2 py-0.5 font-bold text-club-ink">
                      {code}
                    </b>
                  ))}
                  <span>{facts.join(" · ")}</span>
                  {!now && onLines && app !== "UB" && k < shown.length - 1 ? (
                    <button
                      type="button"
                      data-mark={`line ${n} link`}
                      aria-pressed={Boolean(step.link)}
                      onClick={() =>
                        onLines(
                          lines.map((line, i) => (i === n ? { ...loose(line), ...(line.link ? {} : { link: true }) } : line)),
                          `line ${n} link`,
                          step.link ? `Con una parada después de la línea ${k + 1}.` : `La línea ${k + 1}, seguida con la siguiente.`
                        )
                      }
                      className="min-h-8 rounded-[9px] bg-club-fill px-2.5 font-semibold text-club-ink aria-pressed:bg-[--step-2] print:hidden"
                    >
                      Seguida con la siguiente
                    </button>
                  ) : null}
                </p>
              </div>
              {now ? null : (
                <div className="col-start-2 grid grid-cols-[minmax(0,1fr)_72px] gap-x-2 gap-y-2 min-[380px]:grid-cols-[minmax(0,1fr)_62px_140px] sm:contents print:hidden">
                  <div className="sm:col-start-2 lg:col-start-auto">
                    <MarkSelect mark={marks[n]!} what={el.name} id={`${trackOf(plan, app, el.id)?.id ?? `line ${n}`} mark`} onMark={onLines ? setMark(n) : undefined} />
                  </div>
                  <p className="text-sm font-semibold">
                    <span className="text-club-soft">Si no sale</span>
                    <span className="block pt-2.5 text-lg leading-tight tabular-nums">{signed(loss.d)}</span>
                    {loss.short ? <span className="block text-sm leading-tight text-club-due">y {signed(-loss.short)} si lo omite</span> : null}
                  </p>
                  {onLines ? (
                    <div className="col-span-2 flex gap-1 min-[380px]:col-span-1 min-[380px]:pt-[22px]">
                      <button type="button" className={square} data-mark={`line ${n} up`} disabled={!n} aria-label={`Subir la línea ${k + 1}, ${el.name}`} onClick={() => onLines(moved(lines, n, n - 1), `line ${n - 1} up`, `${el.name}, en la línea ${k}.`)}>
                        <ClubIcon name="anterior" />
                      </button>
                      <button type="button" className={square} data-mark={`line ${n} down`} disabled={n === lines.length - 1} aria-label={`Bajar la línea ${k + 1}, ${el.name}`} onClick={() => onLines(moved(lines, n, n + 1), `line ${n + 1} down`, `${el.name}, en la línea ${k + 2}.`)}>
                        <ClubIcon name="siguiente" />
                      </button>
                      <button type="button" className={square} data-mark={`line ${n} out`} disabled={lines.length < 2} aria-label={`Quitar la línea ${k + 1}, ${el.name}`} onClick={() => onLines(taken(lines, n), `line ${Math.min(n, lines.length - 2)} out`, `${el.name}, fuera de la hoja.`)}>
                        <ClubIcon name="cerrar" />
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {now || !onLines ? null : (
        <label className="mt-4 grid max-w-[460px] gap-1 text-sm font-semibold print:hidden">
          <span className="text-club-soft">Añadir un elemento</span>
          <select
            data-mark="add"
            value=""
            disabled={lines.length >= LINES_IN_ROUTINE}
            onChange={(event) => onLines(added(app, lines, event.target.value), "add", `${EL[app][event.target.value]!.name}, en la hoja.`)}
            className={cn(field, "text-base")}
          >
            <option value="" disabled>
              {lines.length >= LINES_IN_ROUTINE ? `Hasta ${LINES_IN_ROUTINE} líneas` : "Elige cuál"}
            </option>
            {classes.map((cls: Cls) => {
              const all = choices(level, app, cls);
              return all.length ? (
                <optgroup key={cls} label={CLASS_WORDS[cls]}>
                  {all.map((other) => (
                    <option key={other.id} value={other.id}>
                      {elementText(other)}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
      )}
      <div className="mt-9 grid gap-x-12 gap-y-8 lg:grid-cols-2 print:mt-3">
        <Checks checks={checksOf(level, app, there, now ? score(level, app, there, tries, new Set()) : whole, (n) => n + 1)} />
        <Questions questions={questionsOf(level, app)} />
      </div>
    </>
  );
}

function Version({ name, d }: { name: string; d: number }) {
  return (
    <span className="block leading-tight">
      {name}
      <b className="block font-club-display text-[22px] font-bold tabular-nums">{decimal(d)}</b>
    </span>
  );
}
