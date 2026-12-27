"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { COACH_PLAN_TITLE_MAX, planMinutes, type CoachPlanBlock } from "@/modules/coach-account/domain/coach-account";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { BuilderSeason } from "@/modules/group-season/domain/class-day";
import {
  BLOCK_CONTENT_MAX,
  BLOCK_DURATION_MAX,
  BLOCK_KINDS,
  blockCatalogTarget,
  BLOCKS_MAX,
  PLAN_APPARATUS_BY_DISCIPLINE,
  PLAN_FOCUS_MAX,
  PLAN_NOTE_MAX,
  type BlockKind,
  type PlanApparatus,
  type PlanDiscipline,
} from "@/modules/session-plans/domain/session-plan";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { CoachLibrary, type LibraryClub } from "../coach/CoachLibrary";
import { apparatusWord, disciplineWords, kindWord, planLook, planSize } from "../coach/words";
import { ElementSymbol } from "@/components/element-library/ElementSymbol";
import type { MadeClass } from "./ClassBuilder";
import { Chips, Step } from "./pieces";

/** With it come all the exercises: only whoever asks for a class downloads them. */
const ClassBuilder = dynamic(() => import("./ClassBuilder").then((module) => module.ClassBuilder), { ssr: false });

type Part = {
  key: number;
  /** Of a part that is already saved: with it goes whether it was done. */
  id?: string;
  kind: BlockKind;
  discipline: PlanDiscipline | null;
  apparatus: PlanApparatus | null;
  content: string;
  minutes: string;
  element: { id: string; name: string; elementKey?: string } | null;
};

/** What the form starts with. */
export interface PlanContent {
  title?: string;
  focus: string | null;
  note: string | null;
  blocks: ReadonlyArray<CoachPlanBlock & { id?: string }>;
}

/** What is known of the class that is being prepared. */
export interface BuilderStart {
  minutes?: number;
  girls?: number;
  /** What the season of the group has for that day. */
  season?: BuilderSeason;
  /** She came here to have it made: it opens by itself. */
  open?: boolean;
}

/** What the form ends with. */
export interface PlanDraft {
  title: string;
  focus: string;
  note: string;
  blocks: Array<{
    id?: string;
    kind: BlockKind;
    discipline: PlanDiscipline | null;
    apparatus: PlanApparatus | null;
    content: string;
    durationMinutes: number | null;
    catalogElementId: string | null;
  }>;
}

interface PlanFormProps {
  /** Null for a new one. */
  plan: PlanContent | null;
  /** The plan of a class of the club: its name and its colours are the ones of the class. */
  of?: { name: string; when: string; look: LeotardLook };
  /** What can be coached here: with one discipline there is nothing to choose. */
  disciplines: readonly PlanDiscipline[];
  /** The disciplines with a library, or none if it is off. */
  library: readonly CatalogDiscipline[];
  animations: boolean;
  /** Whose library it is. Without it, the one of her own account. */
  club?: LibraryClub;
  /** The library is off and these links are kept as they are: so is the apparatus they are of. */
  keepLinks?: boolean;
  /** «Prepárame la clase» is on. It only knows women's artistic. */
  builder?: BuilderStart;
  noteLabel: string;
  noteHint: string;
  /** Said under the title: where this comes from. */
  children?: ReactNode;
  /** Before the notes. */
  extra?: ReactNode;
  /** There is something to lose besides what is written here. */
  changed?: boolean;
  /** It fails with the sentence to show. */
  onSave: (draft: PlanDraft) => Promise<void>;
  onCancel?: () => void;
}

const field = "min-h-[50px] w-full min-w-0 rounded-[14px] bg-club-fill px-3.5 font-medium";
/** How long the parts of a class of an hour and a half usually are. What is done in them, she writes. */
const START: ReadonlyArray<[BlockKind, string]> = [
  ["warmup", "15"],
  ["technique", "45"],
  ["conditioning", "20"],
  ["cooldown", "10"],
];

const longer = (minutes: string, by: number) => {
  const next = Math.min(Math.max((Number(minutes) || 0) + by, 0), BLOCK_DURATION_MAX);
  return next ? String(next) : "";
};

/** What she sees is what is saved: "12,5" is twelve and not 125, and no part is longer than the most. */
const typedMinutes = (text: string) => {
  const whole = text.split(/[.,]/)[0]!.replace(/\D/g, "").slice(0, 3);
  return Number(whole) > BLOCK_DURATION_MAX ? String(BLOCK_DURATION_MAX) : whole;
};

let keys = 0;
const part = (kind: BlockKind, minutes: string, discipline: PlanDiscipline | null): Part => ({
  key: ++keys,
  kind,
  discipline,
  apparatus: null,
  content: "",
  minutes,
  element: null,
});

/** A class by its parts: in the space of a coach and in the plan of a class of the club. */
export function PlanForm({
  plan,
  of,
  disciplines,
  library,
  animations,
  club,
  keepLinks = false,
  builder,
  noteLabel,
  noteHint,
  children,
  extra,
  changed = false,
  onSave,
  onCancel,
}: PlanFormProps) {
  const id = useId();
  const only = disciplines.length === 1 ? disciplines[0]! : null;
  const [title, setTitle] = useState(plan?.title ?? "");
  const [focus, setFocus] = useState(plan?.focus ?? "");
  const [note, setNote] = useState(plan?.note ?? "");
  const [parts, setParts] = useState<Part[]>(() =>
    plan
      ? plan.blocks.map((block) => ({
          key: ++keys,
          id: block.id,
          kind: block.kind,
          discipline: block.discipline,
          apparatus: block.apparatus,
          content: block.content,
          minutes: block.durationMinutes ? String(block.durationMinutes) : "",
          element: block.catalogLink ? { id: block.catalogLink.id, name: block.catalogLink.name, elementKey: block.catalogLink.elementKey } : null,
        }))
      : START.map(([kind, minutes]) => part(kind, minutes, null))
  );
  /** One part open at a time: the rest of the class stays in sight. */
  const [open, setOpen] = useState<number | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const canBuild = Boolean(builder) && disciplines.includes("gaf");
  const [building, setBuilding] = useState(canBuild && Boolean(builder?.open));
  /** Where she is left when the class is made, and when she closes it without one. */
  const size = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<number | null>(null);
  const dirty = useRef(false);
  const more = useRef(changed);
  /** Where a link was taking her with the plan not saved. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    more.current = changed;
  }, [changed]);

  // Closing the page asks by itself. The menu is right under the button to save: a link asks too.
  useEffect(() => {
    const unsaved = () => dirty.current || more.current;
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved()) event.preventDefault();
    };
    const ask = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || !unsaved() || link.target === "_blank" || link.getAttribute("href")!.startsWith("#")) return;
      // An email or a phone number opens something else and this page stays.
      if (event.metaKey || event.ctrlKey || event.shiftKey || !link.protocol.startsWith("http")) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(link.href);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", ask, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", ask, true);
    };
  }, []);

  const change = (key: number, next: Partial<Part>) => {
    dirty.current = true;
    setParts((all) => all.map((one) => (one.key === key ? { ...one, ...next } : one)));
  };
  const move = (index: number, by: -1 | 1) => {
    dirty.current = true;
    setParts((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by]!, next[index]!];
      return next;
    });
  };
  const minutes = planMinutes(parts.map(({ minutes: value }) => ({ durationMinutes: Number(value) || null })));
  const look = of?.look ?? planLook(parts.flatMap(({ apparatus }) => (apparatus ? [apparatus] : [])));
  const chosen = parts.find(({ key }) => key === picking);
  const target = chosen ? blockCatalogTarget(chosen) : null;

  const useMade = (made: MadeClass) => {
    dirty.current = true;
    setBuilding(false);
    setOpen(null);
    setMissing(null);
    setError("");
    setParts(
      made.blocks.map((block) => ({
        ...part(block.kind, String(block.durationMinutes), block.discipline),
        apparatus: block.apparatus,
        content: block.content,
      }))
    );
    // Her own words stay; the ones of the class made before, no.
    setFocus((now) => (!now.trim() || now.startsWith(made.focusStart) ? made.focus : now));
    setTitle((now) => (now.trim() ? now : made.title));
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      size.current?.focus({ preventScroll: true });
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const empty = parts.find(({ content }) => !content.trim());
    if (empty) {
      setMissing(empty.key);
      setOpen(empty.key);
      setError("Escribe qué se hace en cada parte, o quita la que sobre.");
      requestAnimationFrame(() => document.getElementById(`${id}-${empty.key}`)?.focus());
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        title,
        focus,
        note,
        blocks: parts.map((one) => ({
          ...(one.id ? { id: one.id } : {}),
          kind: one.kind,
          discipline: one.discipline,
          apparatus: one.apparatus,
          content: one.content,
          durationMinutes: Math.min(Number(one.minutes), BLOCK_DURATION_MAX) || null,
          catalogElementId: one.element?.id ?? null,
        })),
      });
      dirty.current = false;
      more.current = false;
    } catch (cause) {
      setError(errorText(cause));
      setSaving(false);
      requestAnimationFrame(() => alert.current?.focus());
    }
  };

  return (
    <form onSubmit={save} className="grid grid-cols-[minmax(0,1fr)] gap-2.5 lg:gap-3">
      <div
        style={groupVars(look)}
        className="club-edge relative isolate grid gap-4 overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-8"
      >
        <Cloth look={look} />
        {of ? (
          <div className="relative">
            <h1 className="break-words text-[clamp(32px,5vw,56px)] font-bold leading-none">{of.name}</h1>
            <p className="mt-2">{of.when}</p>
          </div>
        ) : (
          <>
            <h1 className="sr-only">{plan ? "Cambiar el plan" : "Nuevo plan"}</h1>
            <label className="relative">
              <span className="sr-only">Nombre</span>
              <input
                required
                maxLength={COACH_PLAN_TITLE_MAX}
                value={title}
                autoFocus={!plan}
                autoComplete="off"
                onChange={(event) => {
                  dirty.current = true;
                  setTitle(event.target.value);
                }}
                placeholder="Ponle un nombre"
                className="w-full rounded-lg bg-transparent font-club-display text-[clamp(32px,5vw,56px)] font-bold leading-tight text-club-paper [--club-focus:#ffffff] placeholder:text-club-paper/75"
              />
            </label>
          </>
        )}
        <label className="relative">
          <span className="sr-only">Qué buscas hoy</span>
          <input
            maxLength={PLAN_FOCUS_MAX}
            value={focus}
            autoComplete="off"
            onChange={(event) => {
              dirty.current = true;
              setFocus(event.target.value);
            }}
            placeholder="¿Qué buscas hoy? (si quieres)"
            className="min-h-11 w-full rounded-lg bg-transparent text-xl text-club-paper [--club-focus:#ffffff] placeholder:text-club-paper/80"
          />
        </label>
        {/* The class, as long as it is: each part takes its minutes. */}
        <div aria-hidden="true" className="relative flex h-12 gap-1">
          {parts.map((one) => (
            <span
              key={one.key}
              style={{ flexGrow: Math.max(Number(one.minutes) || 5, 5) }}
              className={cn(
                "grid min-w-[26px] basis-0 place-items-center rounded-xl bg-club-paper font-club-display text-lg font-bold text-club-paper-ink transition-[flex-grow]",
                open !== null && open !== one.key && "opacity-70"
              )}
            >
              {one.minutes || "–"}
            </span>
          ))}
        </div>
        <p ref={size} tabIndex={-1} role="status" className="relative font-semibold outline-none">
          {planSize(parts.length, minutes)}
        </p>
      </div>
      {children}
      {canBuild ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-club-fill p-4 sm:px-5">
          <p className="min-w-0 flex-1 basis-56 text-lg leading-snug">Dime qué quieres que salga y te monto la clase entera.</p>
          <ClubButton ref={opener} tone="soft" className="bg-club-bg" onClick={() => setBuilding(true)}>
            Prepárame la clase
          </ClubButton>
        </div>
      ) : null}

      <ol className="grid grid-cols-[minmax(0,1fr)] gap-2.5 lg:gap-3">
        {parts.map((one, index) => {
          const dress = one.apparatus ? (of?.look ?? planLook([one.apparatus])) : null;
          if (open !== one.key) {
            return (
              <li key={one.key}>
                <button
                  type="button"
                  aria-expanded={false}
                  onClick={() => setOpen(one.key)}
                  style={dress ? groupVars(dress) : undefined}
                  className={cn(
                    "relative isolate flex min-h-[84px] w-full items-center gap-4 overflow-clip rounded-[22px] p-4 text-left [--club-focus-offset:3px]",
                    dress ? "club-edge bg-group text-club-paper" : "bg-club-fill hover:bg-club-fill-2"
                  )}
                >
                  {dress ? <Cloth look={dress} /> : null}
                  <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-club-paper font-club-display text-2xl font-bold text-club-paper-ink">
                    {one.minutes || "–"}
                    <span className="sr-only"> minutos</span>
                  </span>
                  <span className="relative min-w-0 flex-1">
                    <b className="block text-lg font-semibold leading-tight">
                      {kindWord(one.kind)}
                      {one.apparatus ? `, ${apparatusWord(one.apparatus).toLowerCase()}` : ""}
                    </b>
                    <span className={cn("line-clamp-2 block", !dress && "text-club-soft")}>
                      {one.content.trim() || "Toca para escribir qué se hace"}
                    </span>
                  </span>
                </button>
              </li>
            );
          }
          return (
            <li key={one.key} className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[26px] bg-club-fill p-4 sm:p-5">
              <Chips
                label="Qué es"
                options={BLOCK_KINDS.map((kind) => ({ value: kind, label: kindWord(kind) }))}
                value={one.kind}
                onChange={(kind) => change(one.key, { kind })}
              />
              <label>
                <span className="sr-only">Qué se hace</span>
                <textarea
                  id={`${id}-${one.key}`}
                  rows={2}
                  maxLength={BLOCK_CONTENT_MAX}
                  value={one.content}
                  placeholder="¿Qué se hace?"
                  aria-invalid={missing === one.key && !one.content.trim() ? true : undefined}
                  onChange={(event) => change(one.key, { content: event.target.value })}
                  className="w-full rounded-[18px] bg-club-bg px-4 py-3.5 text-xl leading-snug [field-sizing:content] placeholder:text-club-soft aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--club-due)]"
                />
              </label>
              <div
                role="group"
                aria-label={`Minutos: ${one.minutes || "sin poner"}`}
                className="flex items-center gap-2"
              >
                <Step
                  label="Quitar 5 minutos"
                  sign="−"
                  onClick={() => change(one.key, { minutes: longer(one.minutes, -5) })}
                />
                <label className="grid min-w-[92px] justify-items-center font-club-display text-[28px] font-bold leading-none">
                  <input
                    aria-label="Minutos"
                    type="text"
                    inputMode="numeric"
                    value={one.minutes}
                    placeholder="–"
                    onChange={(event) =>
                      change(one.key, { minutes: typedMinutes(event.target.value) })
                    }
                    className="h-10 w-[72px] rounded-lg bg-transparent text-center text-[28px] font-bold [font-family:inherit]"
                  />
                  <span aria-hidden="true" className="text-sm font-medium [font-family:var(--font-club-body)]">
                    minutos
                  </span>
                </label>
                <Step
                  label="Poner 5 minutos más"
                  sign="+"
                  onClick={() => change(one.key, { minutes: longer(one.minutes, 5) })}
                />
              </div>
              {(one.element && keepLinks ? [] : disciplines).map((discipline) => (
                <Chips
                  key={discipline}
                  label={only ? "Aparato" : `Aparato, ${disciplineWords[discipline].toLowerCase()}`}
                  shown={!only}
                  options={PLAN_APPARATUS_BY_DISCIPLINE[discipline].map((value) => ({
                    value,
                    label: apparatusWord(value),
                  }))}
                  value={one.discipline === discipline ? one.apparatus : null}
                  // The same tap that puts it takes it away.
                  onChange={(value) =>
                    change(
                      one.key,
                      one.discipline === discipline && one.apparatus === value
                        ? { discipline: null, apparatus: null, element: null }
                        : { discipline, apparatus: value as PlanApparatus, element: null }
                    )
                  }
                />
              ))}
              {one.element ? (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <ElementSymbol elementKey={one.element.elementKey} className="h-14 w-14 rounded-2xl bg-club-bg p-1.5" />
                  <span className="font-semibold">De la biblioteca: {one.element.name}</span>
                  {keepLinks ? null : (
                    <button
                      type="button"
                      onClick={() => change(one.key, { element: null })}
                      className="min-h-11 font-semibold underline underline-offset-4"
                    >
                      Quitarlo
                    </button>
                  )}
                </p>
              ) : (library as readonly string[]).includes(blockCatalogTarget(one)?.discipline ?? "") ? (
                <ClubButton className="justify-self-start" onClick={() => setPicking(one.key)}>
                  Elegir de la biblioteca
                </ClubButton>
              ) : null}
              <div className="flex flex-wrap items-center gap-1 border-t border-club-line pt-3">
                <PartButton
                  label={`Subir la parte ${index + 1}`}
                  disabled={!index}
                  onClick={() => move(index, -1)}
                  icon="anterior"
                />
                <PartButton
                  label={`Bajar la parte ${index + 1}`}
                  disabled={index === parts.length - 1}
                  onClick={() => move(index, 1)}
                  icon="siguiente"
                />
                <button
                  type="button"
                  aria-label={`Quitar la parte ${index + 1}`}
                  onClick={() => {
                    dirty.current = true;
                    setOpen(null);
                    setParts((all) => all.filter(({ key }) => key !== one.key));
                  }}
                  className="min-h-11 px-3 font-semibold underline underline-offset-4"
                >
                  Quitar
                </button>
                <ClubButton tone="ghost" className="ml-auto" onClick={() => setOpen(null)}>
                  Listo
                </ClubButton>
              </div>
            </li>
          );
        })}
      </ol>
      {parts.length < BLOCKS_MAX ? (
        <button
          type="button"
          onClick={() => {
            dirty.current = true;
            const next = part("technique", "", null);
            setParts((all) => [...all, next]);
            setOpen(next.key);
          }}
          className="flex min-h-[64px] items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-club-line font-semibold hover:bg-club-fill"
        >
          <ClubIcon name="mas" />
          Otra parte
        </button>
      ) : null}

      {extra}
      <label className="grid gap-1.5 font-semibold">
        {noteLabel}
        <textarea
          rows={3}
          maxLength={PLAN_NOTE_MAX}
          value={note}
          aria-describedby={`${id}-names`}
          onChange={(event) => {
            dirty.current = true;
            setNote(event.target.value);
          }}
          className={cn(field, "py-3")}
        />
      </label>
      <p id={`${id}-names`} className="text-club-soft">
        {noteHint}
      </p>
      {/* On a phone, always under the thumb: a long class would hide it. */}
      <div className="sticky bottom-[var(--club-tabs-height,0px)] z-10 -mx-4 flex flex-wrap gap-2 bg-club-bg px-4 py-3 lg:static lg:mx-0 lg:px-0">
        <p
          ref={alert}
          tabIndex={-1}
          role="alert"
          className="basis-full font-semibold text-club-due outline-none empty:hidden"
        >
          {error}
        </p>
        <ClubButton type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar el plan"}
        </ClubButton>
        {onCancel ? (
          <ClubButton tone="ghost" onClick={onCancel}>
            Cancelar
          </ClubButton>
        ) : null}
      </div>

      <ClubDialog open={leaving !== null} label="Salir sin guardar" onClose={() => setLeaving(null)}>
        <div className="grid gap-4 p-5 sm:p-6">
          <h2 className="text-2xl font-bold">¿Salir sin guardar el plan?</h2>
          <p>Lo que has preparado aquí se pierde.</p>
          <div className="flex flex-wrap gap-2">
            <ClubButton onClick={() => setLeaving(null)}>Seguir con el plan</ClubButton>
            <ClubButton
              tone="soft"
              onClick={() => {
                dirty.current = false;
                more.current = false;
                window.location.assign(leaving!);
              }}
            >
              Salir sin guardar
            </ClubButton>
          </div>
        </div>
      </ClubDialog>
      {building ? (
        <ClassBuilder
          look={of?.look}
          minutes={builder?.minutes}
          girls={builder?.girls}
          season={builder?.season}
          replaces={parts.some(({ content }) => content.trim())}
          onUse={useMade}
          onClose={() => {
            setBuilding(false);
            requestAnimationFrame(() => opener.current?.focus());
          }}
        />
      ) : null}
      <ClubDialog
        open={Boolean(target)}
        label="Elegir de la biblioteca"
        onClose={() => setPicking(null)}
        className="w-[min(760px,calc(100%-24px))]"
      >
        {target && chosen ? (
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex justify-end">
              <ClubButton tone="soft" onClick={() => setPicking(null)}>
                Cerrar
              </ClubButton>
            </div>
            <CoachLibrary
              disciplines={library}
              animations={animations}
              club={club}
              start={target as { discipline: CatalogDiscipline; apparatus: never }}
              fixed
              action={(element) => (
                <ClubButton
                  onClick={() => {
                    change(chosen.key, {
                      element: { id: element.id, name: element.shortName, elementKey: element.elementKey },
                      content: chosen.content.trim() ? chosen.content : element.shortName,
                    });
                    setPicking(null);
                  }}
                >
                  Ponerlo en el plan
                </ClubButton>
              )}
            />
          </div>
        ) : null}
      </ClubDialog>
    </form>
  );
}

function PartButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: "anterior" | "siguiente";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-11 w-11 place-items-center rounded-full bg-club-bg disabled:opacity-40"
    >
      <ClubIcon name={icon} />
    </button>
  );
}
