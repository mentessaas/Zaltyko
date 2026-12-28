"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import type {
  OrganisedEvent,
  OrganiserEntry,
} from "@/modules/club-events/application/organiser";
import type { EventCategory } from "@/modules/club-events/domain/club-event";
import {
  isArtistic,
  isWhole,
  places,
  RANKING_RULE,
  readScore,
  rotationOf,
  scoreText,
  TEAM_COUNTS_MAX,
  teamRule,
  teamPlaces,
  totalOf,
  unitOf,
} from "@/modules/club-events/domain/competition";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import type { useEventCommand } from "./useEventCommand";
import { dayText } from "./words";

type Command = ReturnType<typeof useEventCommand>[0];

/** What passes with one number: a gymnast, or a team of one club. */
interface Unit {
  key: string;
  /** Any of its gymnasts: the server scores and moves the whole team. */
  entryId: string;
  name: string;
  /** Who is in the team. */
  members: string | null;
  /** Artistic: the team that her scores add to. */
  team: string | null;
  club: string;
  order: number | null;
  scores: (number | null)[];
}

/** Her club may erase her name after the event; her place stays. */
const nameOf = (entry: OrganiserEntry) =>
  entry.givenName ? `${entry.givenName} ${entry.familyName}` : "Nombre borrado";

export function unitsOf(event: OrganisedEvent, categoryId: string): Unit[] {
  const units = new Map<string, Unit>();
  for (const club of event.clubs) {
    for (const entry of club.entries) {
      if (entry.status !== "accepted" || entry.categoryId !== categoryId)
        continue;
      const key = unitOf(
        { ...entry, clubId: club.id },
        event.poster.discipline
      );
      const together = key !== entry.id;
      const known = units.get(key);
      if (known) known.members = `${known.members}, ${nameOf(entry)}`;
      else {
        units.set(key, {
          key,
          entryId: entry.id,
          name: together ? entry.team! : nameOf(entry),
          members: together ? nameOf(entry) : null,
          team: together ? null : entry.team,
          club: club.name,
          order: entry.order,
          scores: entry.scores,
        });
      }
    }
  }
  return [...units.values()].sort(
    (a, b) =>
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      a.name.localeCompare(b.name, "es")
  );
}

/** A part of the page that opens when she needs it, and says how it is while it is closed. */
export function FoldPiece({
  title,
  state,
  print = false,
  children,
}: {
  title: string;
  state: string;
  print?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={cn(
        "group min-w-0 rounded-[24px] bg-club-bg px-5 sm:px-7 lg:rounded-[28px] lg:px-9",
        !print && "print:hidden"
      )}
    >
      <summary className="flex min-h-[76px] cursor-pointer list-none items-center justify-between gap-3 py-3 print:hidden [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-club-display text-2xl font-bold leading-tight">
            {title}
          </span>
          <span className="text-club-soft">{state}</span>
        </span>
        <ClubIcon
          name="siguiente"
          className="text-club-soft group-open:rotate-180"
        />
      </summary>
      {open ? (
        <div className="pb-6 lg:pb-9">
          <h2 className="mb-3 hidden text-2xl font-bold print:block">
            {title}
          </h2>
          {children}
        </div>
      ) : null}
    </details>
  );
}

const Heading = ({
  category,
  detail,
  onPaper = false,
}: {
  category: EventCategory;
  detail?: string | null;
  /** On the screen it is in a field beside it. */ onPaper?: boolean;
}) => (
  <h3 className="text-lg font-semibold">
    {category.name}
    {detail ? (
      <span
        className={cn(
          "font-normal text-club-soft",
          onPaper && "hidden print:inline"
        )}
      >
        {" "}
        {detail}
      </span>
    ) : null}
  </h3>
);

const hourOf = (category: EventCategory, days: boolean) =>
  [
    days && category.passesOn ? dayText(category.passesOn) : null,
    category.passesAt,
  ]
    .filter(Boolean)
    .join(", ");

/** When each category passes and in which order: hours, a draw by chance, and one press so that the clubs read theirs. */
export function OrderOfPassing({
  event,
  mayWrite,
  command,
  printing,
  onPrint,
}: {
  event: OrganisedEvent;
  mayWrite: boolean;
  command: Command;
  printing: boolean;
  onPrint: () => void;
}) {
  const { poster, categories, orderPublished } = event;
  const days = poster.startsOn !== poster.endsOn;
  const rotate = isArtistic(poster.discipline);
  const [hours, setHours] = useState(() =>
    Object.fromEntries(
      categories.map(({ id, passesOn, passesAt, groups }) => [
        id,
        {
          on: days ? (passesOn ?? "") : poster.startsOn,
          at: passesAt ?? "",
          groups,
        },
      ])
    )
  );
  const busy = command.busy || !mayWrite;
  const all = categories
    .map((category) => ({ category, units: unitsOf(event, category.id) }))
    .filter(({ units }) => units.length);
  const drawn = all.some(({ units }) => units.some(({ order }) => order));
  const pending = all.reduce(
    (sum, { units }) => sum + units.filter(({ order }) => !order).length,
    0
  );
  const changed = categories.some(
    ({ id, passesOn, passesAt, groups }) =>
      hours[id]!.groups !== groups ||
      hours[id]!.at !== (passesAt ?? "") ||
      (days && hours[id]!.on !== (passesOn ?? ""))
  );
  return (
    <FoldPiece
      title="Orden de paso"
      state={
        orderPublished
          ? "Los clubes ya ven el suyo"
          : drawn
            ? "Sorteado. Todavía no lo ve nadie más"
            : "Sin sortear"
      }
      print={printing}
    >
      <p className="max-w-[60ch] print:hidden">
        {orderPublished
          ? "Cada club ve cuándo sale su gente, y nada de los demás. Quien aceptes ahora sale al final."
          : rotate
            ? "Pon la hora de cada categoría y en cuántos grupos rotan: cada uno empieza en un aparato. Después sortea; puedes mover a quien haga falta antes de enseñarlo."
            : "Pon la hora de cada categoría y sortea. Si hay varios ejercicios, primero pasa todo el primero y luego el siguiente, en el mismo orden. Puedes mover a quien haga falta antes de enseñarlo."}
      </p>
      <div className="mt-5 grid gap-7">
        {all.map(({ category, units }) => (
          <section key={category.id} aria-label={category.name}>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <Heading
                category={category}
                detail={hourOf(category, days)}
                onPaper={mayWrite}
              />
              {mayWrite ? (
                <span className="flex flex-wrap items-end gap-2 print:hidden">
                  {days ? (
                    <label className="grid gap-1 text-[15px] font-semibold">
                      Día
                      <input
                        type="date"
                        min={poster.startsOn}
                        max={poster.endsOn}
                        value={hours[category.id]!.on}
                        onChange={(typed) =>
                          setHours((now) => ({
                            ...now,
                            [category.id]: {
                              ...now[category.id]!,
                              on: typed.target.value,
                            },
                          }))
                        }
                        className={cn(fieldClass, "w-[164px]")}
                      />
                    </label>
                  ) : null}
                  <label className="grid gap-1 text-[15px] font-semibold">
                    Empieza a las
                    <input
                      type="time"
                      value={hours[category.id]!.at}
                      onChange={(typed) =>
                        setHours((now) => ({
                          ...now,
                          [category.id]: {
                            ...now[category.id]!,
                            at: typed.target.value,
                          },
                        }))
                      }
                      className={cn(fieldClass, "w-[164px]")}
                    />
                  </label>
                  {rotate &&
                  category.programme.length > 1 &&
                  units.length > 1 ? (
                    <label className="grid gap-1 text-[15px] font-semibold">
                      Grupos
                      <select
                        value={hours[category.id]!.groups}
                        disabled={orderPublished}
                        onChange={(typed) =>
                          setHours((now) => ({
                            ...now,
                            [category.id]: {
                              ...now[category.id]!,
                              groups: Number(typed.target.value),
                            },
                          }))
                        }
                        className={cn(fieldClass, "w-[84px]")}
                      >
                        {Array.from(
                          {
                            length: Math.min(
                              category.programme.length,
                              units.length
                            ),
                          },
                          (_, index) => (
                            <option key={index} value={index + 1}>
                              {index + 1}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                  ) : null}
                </span>
              ) : null}
            </div>
            <ol className="mt-2">
              {units.map((unit, index) => {
                // With several groups the number is the one of her group, and each group says where it starts.
                const turn =
                  rotate && category.groups > 1 && unit.order
                    ? rotationOf(
                        unit.order,
                        category.passOf ?? units.length,
                        category.groups
                      )
                    : null;
                return (
                  <li
                    key={unit.key}
                    className="grid min-h-14 break-inside-avoid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2 border-b border-club-line py-1.5 print:min-h-0 print:py-1"
                  >
                    {turn?.place === 1 ? (
                      <p className="col-span-full pt-2 font-semibold">
                        Grupo {turn.group}. Empieza en{" "}
                        {category.programme[turn.group - 1]}
                      </p>
                    ) : null}
                    <b className="font-club-display text-xl font-bold">
                      {turn?.place ?? unit.order ?? (
                        <span className="text-club-soft">–</span>
                      )}
                    </b>
                    <span className="min-w-0 break-words leading-snug">
                      <span className="font-semibold">{unit.name}</span>
                      <span className="block text-[15px] text-club-soft">
                        {unit.club}
                        {unit.members ? `. ${unit.members}` : ""}
                        {unit.team ? `, ${unit.team}` : ""}
                      </span>
                    </span>
                    {mayWrite && drawn && !orderPublished ? (
                      <span className="flex print:hidden">
                        {(
                          [
                            ["Subir", -1, "-rotate-180"],
                            ["Bajar", 1, ""],
                          ] as const
                        ).map(([label, step, turn]) => (
                          <button
                            key={label}
                            type="button"
                            aria-label={`${label} a ${unit.name}`}
                            disabled={
                              busy ||
                              index + step < 0 ||
                              index + step >= units.length
                            }
                            onClick={() =>
                              void command.send(
                                [
                                  {
                                    action: "move",
                                    entryId: unit.entryId,
                                    to: index + step + 1,
                                  },
                                ],
                                `${unit.name}, en el puesto ${index + step + 1}.`
                              )
                            }
                            className="grid h-11 w-11 place-items-center rounded-full hover:bg-club-fill disabled:opacity-30"
                          >
                            <ClubIcon name="siguiente" className={turn} />
                          </button>
                        ))}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      {mayWrite ? (
        <div className="mt-6 flex flex-wrap gap-2 print:hidden">
          {changed ? (
            <ClubButton
              tone={drawn ? "go" : "soft"}
              disabled={busy}
              onClick={() =>
                void command.send(
                  [
                    {
                      action: "schedule",
                      categories: categories.map(({ id }) => ({
                        id,
                        passesOn:
                          hours[id]!.at || days ? hours[id]!.on || null : null,
                        passesAt: hours[id]!.at || null,
                        groups: hours[id]!.groups,
                      })),
                    },
                  ],
                  "Horas guardadas."
                )
              }
            >
              Guardar las horas
            </ClubButton>
          ) : null}
          {orderPublished ? (
            <ClubButton
              tone="soft"
              disabled={busy}
              onClick={() =>
                void command.send(
                  [{ action: "hide_order" }],
                  "Los clubes ya no ven el orden. Puedes cambiarlo."
                )
              }
            >
              Quitarlo de la vista de los clubes
            </ClubButton>
          ) : (
            <>
              <ClubButton
                tone={drawn ? "soft" : "go"}
                disabled={busy}
                onClick={() =>
                  void command.send(
                    [{ action: "draw", categoryId: null }],
                    "Sorteado."
                  )
                }
              >
                {drawn ? "Sortear otra vez" : "Sortear el orden"}
              </ClubButton>
              {drawn && !changed ? (
                <ClubButton
                  disabled={busy}
                  onClick={() =>
                    void command.send(
                      [{ action: "publish_order" }],
                      "Hecho: cada club ya ve cuándo sale su gente."
                    )
                  }
                >
                  Enseñarlo a los clubes
                </ClubButton>
              ) : null}
            </>
          )}
          {drawn ? (
            <ClubButton tone="soft" onClick={onPrint}>
              Imprimir el orden
            </ClubButton>
          ) : null}
        </div>
      ) : null}
      {pending && drawn && !orderPublished ? (
        <p className="mt-3 text-club-soft print:hidden">
          {pending === 1 ? "Falta 1 número" : `Faltan ${pending} números`}: al
          enseñarlo salen al final, o sortea otra vez.
        </p>
      ) : null}
    </FoldPiece>
  );
}

/** Scores typed by one person, and the places that come out of them. */
export function Results({
  event,
  mayWrite,
  command,
  printing,
  onPrint,
}: {
  event: OrganisedEvent;
  mayWrite: boolean;
  command: Command;
  printing: boolean;
  onPrint: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [wrong, setWrong] = useState("");
  const all = event.categories
    .filter(({ programme }) => programme.length)
    .map((category) => ({ category, units: unitsOf(event, category.id) }))
    .filter(({ units }) => units.length);
  if (!all.length) return null;
  const units = all.flatMap(({ units: some }) => some);
  const whole = units.filter(isWhole).length;
  const any = units.some((unit) => totalOf(unit) !== null);
  const save = async () => {
    const scores: { entryId: string; line: number; score: number | null }[] =
      [];
    for (const unit of units) {
      for (let line = 0; line < unit.scores.length; line += 1) {
        const written = typed[`${unit.entryId} ${line}`];
        if (written === undefined) continue;
        const score = readScore(written);
        if (Number.isNaN(score)) {
          setWrong(`La nota de ${unit.name} no se entiende. Va así: 12,350.`);
          document.getElementsByName(`${unit.entryId} ${line}`)[0]?.focus();
          return;
        }
        if (score !== unit.scores[line])
          scores.push({ entryId: unit.entryId, line, score });
      }
    }
    setWrong("");
    if (!scores.length) return setTyped({});
    const sent = typed;
    const parts = Array.from(
      { length: Math.ceil(scores.length / 400) },
      (_, part) => ({
        action: "score",
        scores: scores.slice(part * 400, (part + 1) * 400),
      })
    );
    if (
      !(await command.send(
        parts,
        scores.length === 1
          ? "Nota guardada."
          : `${scores.length} notas guardadas.`
      ))
    ) {
      // What she went on typing meanwhile stays.
      setTyped((now) =>
        Object.fromEntries(
          Object.entries(now).filter(([key, written]) => sent[key] !== written)
        )
      );
    }
  };
  return (
    <FoldPiece
      title="Notas y puestos"
      state={
        !any
          ? "Sin notas todavía"
          : `${whole} de ${units.length} con todas sus notas. ${event.resultsPublished ? "Cada club ya ve las suyas" : "Todavía no las ve nadie más"}`
      }
      print={printing}
    >
      <div className="grid gap-8">
        {all.map(({ category, units: some }) => {
          const place = places(
            some.map((unit) => ({ unit: unit.key, scores: unit.scores }))
          );
          const sorted =
            printing && category.ranked
              ? [...some].sort(
                  (a, b) =>
                    (place.get(a.key) ?? Infinity) -
                    (place.get(b.key) ?? Infinity)
                )
              : some;
          return (
            <section key={category.id} aria-label={category.name}>
              <Heading
                category={category}
                detail={category.ranked ? null : "sin puestos, solo notas"}
              />
              <ul className="mt-2">
                {sorted.map((unit) => {
                  const total = totalOf(unit);
                  return (
                    <li
                      key={unit.key}
                      className="grid break-inside-avoid gap-x-4 gap-y-2 border-b border-club-line py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center print:grid-cols-[minmax(0,1fr)_auto] print:py-1"
                    >
                      <span className="min-w-0 break-words leading-snug">
                        <span className="font-semibold">{unit.name}</span>
                        <span className="block text-[15px] text-club-soft">
                          {unit.club}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-end gap-2">
                        {category.programme.map((line, index) => {
                          const key = `${unit.entryId} ${index}`;
                          const now = unit.scores[index];
                          const saved =
                            typeof now === "number" ? scoreText(now) : "";
                          return mayWrite ? (
                            <label
                              key={index}
                              className="grid w-[92px] gap-0.5 text-[15px] text-club-soft print:w-[72px]"
                            >
                              <span className="truncate">{line}</span>
                              <input
                                name={key}
                                inputMode="decimal"
                                aria-label={`${line} de ${unit.name}`}
                                value={typed[key] ?? saved}
                                onChange={(written) => {
                                  setWrong("");
                                  setTyped((all_) => ({
                                    ...all_,
                                    [key]: written.target.value,
                                  }));
                                }}
                                className={cn(
                                  fieldClass,
                                  "px-2.5 text-right tabular-nums text-club-ink print:min-h-0 print:bg-transparent print:p-0"
                                )}
                              />
                            </label>
                          ) : (
                            <span
                              key={index}
                              className="grid w-[92px] text-right text-[15px] text-club-soft"
                            >
                              <span className="truncate">{line}</span>
                              <b className="font-semibold tabular-nums text-club-ink">
                                {saved || "–"}
                              </b>
                            </span>
                          );
                        })}
                        <span className="grid w-[104px] text-right leading-tight">
                          <b className="font-club-display text-xl font-bold tabular-nums">
                            {total === null ? "" : scoreText(total)}
                          </b>
                          <span className="text-[15px] text-club-soft">
                            {category.ranked && place.has(unit.key)
                              ? `Puesto ${place.get(unit.key)}`
                              : total === null
                                ? ""
                                : isWhole(unit)
                                  ? ""
                                  : "Falta alguna"}
                          </span>
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Teams
                event={event}
                categoryId={category.id}
                mayWrite={mayWrite}
                command={command}
              />
            </section>
          );
        })}
      </div>
      {all.some(({ category }) => category.ranked) ? (
        <p className="mt-4 text-[15px] text-club-soft">{RANKING_RULE}</p>
      ) : null}
      {mayWrite ? (
        <>
          <p
            role="alert"
            className="mt-4 font-semibold text-club-due empty:hidden print:hidden"
          >
            {wrong}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            {Object.keys(typed).length ? (
              <ClubButton disabled={command.busy} onClick={() => void save()}>
                {command.busy ? "Guardando…" : "Guardar las notas"}
              </ClubButton>
            ) : event.resultsPublished ? (
              <ClubButton
                tone="soft"
                disabled={command.busy}
                onClick={() =>
                  void command.send(
                    [{ action: "hide_results" }],
                    "Los clubes ya no ven las notas."
                  )
                }
              >
                Quitarlas de la vista de los clubes
              </ClubButton>
            ) : any ? (
              <ClubButton
                disabled={command.busy}
                onClick={() =>
                  void command.send(
                    [{ action: "publish_results" }],
                    "Hecho: cada club ya ve las notas de su gente."
                  )
                }
              >
                Enseñarlas a los clubes
              </ClubButton>
            ) : null}
            {any ? (
              <ClubButton tone="soft" onClick={onPrint}>
                Imprimir los puestos
              </ClubButton>
            ) : null}
          </div>
        </>
      ) : null}
    </FoldPiece>
  );
}

/** Artistic: what each team adds, when three of its gymnasts have a score in every apparatus. */
function Teams({
  event,
  categoryId,
  mayWrite,
  command,
}: {
  event: OrganisedEvent;
  categoryId: string;
  mayWrite: boolean;
  command: Command;
}) {
  if (
    !isArtistic(event.poster.discipline) ||
    !event.categories.find(({ id }) => id === categoryId)?.ranked
  )
    return null;
  const teams = teamPlaces(
    event.clubs.flatMap((club) =>
      club.entries
        .filter(
          ({ status, categoryId: hers }) =>
            status === "accepted" && hers === categoryId
        )
        .map((entry) => ({ ...entry, clubId: club.id }))
    ),
    event.teamCounts
  );
  const has = event.clubs.some(({ entries }) =>
    entries.some(
      ({ status, categoryId: hers, team }) =>
        status === "accepted" && hers === categoryId && team
    )
  );
  if (!has) return null;
  return (
    <div className="mt-4 rounded-[18px] bg-club-fill p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Equipos</h4>
        {mayWrite ? (
          <label className="flex items-center gap-2 text-[15px] print:hidden">
            Notas que cuentan en cada aparato
            <select
              value={event.teamCounts}
              disabled={command.busy}
              onChange={(changed) =>
                void command.send(
                  [
                    {
                      action: "team_counts",
                      counts: Number(changed.target.value),
                    },
                  ],
                  "Hecho: los equipos se han vuelto a sumar."
                )
              }
              className={cn(fieldClass, "w-[72px] bg-club-bg")}
            >
              {Array.from({ length: TEAM_COUNTS_MAX }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {teams.length ? null : (
        <p className="mt-1">Todavía ningún equipo tiene bastantes notas.</p>
      )}
      <ol className="mt-1">
        {teams.map(({ key, team, clubId, total, place }) => (
          <li key={key} className="flex justify-between gap-4 py-1">
            <span className="min-w-0 break-words">
              {place}. {team},{" "}
              {event.clubs.find(({ id }) => id === clubId)?.name}
            </span>
            <b className="font-semibold tabular-nums">{scoreText(total)}</b>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-[15px] text-club-soft">
        {teamRule(event.teamCounts)}
      </p>
    </div>
  );
}
