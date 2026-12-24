"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type { SavedCoachPlan } from "@/modules/coach-account/application/coach-account";
import {
  COACH_PLAN_TITLE_MAX,
  NO_GYMNAST_NAMES,
  planMinutes,
  type CoachPlan,
} from "@/modules/coach-account/domain/coach-account";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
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
import { CoachLibrary } from "./CoachLibrary";
import { apparatusWord, disciplineWords, kindWord, planLook, planSize } from "./words";

type Part = {
  key: number;
  kind: BlockKind;
  discipline: PlanDiscipline | null;
  apparatus: PlanApparatus | null;
  content: string;
  minutes: string;
  element: { id: string; name: string } | null;
};

export interface PlanEditorProps {
  /** Null for a new one. */
  plan: CoachPlan | null;
  /** What she coaches: with one discipline there is nothing to choose. */
  disciplines: readonly PlanDiscipline[];
  /** The disciplines with a library, or none if it is off. */
  library: readonly CatalogDiscipline[];
  animations: boolean;
  onSaved: (id: string) => void;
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

export function PlanEditor({ plan, disciplines, library, animations, onSaved, onCancel }: PlanEditorProps) {
  const id = useId();
  const only = disciplines.length === 1 ? disciplines[0]! : null;
  const [title, setTitle] = useState(plan?.title ?? "");
  const [focus, setFocus] = useState(plan?.focus ?? "");
  const [note, setNote] = useState(plan?.note ?? "");
  const [parts, setParts] = useState<Part[]>(() =>
    plan
      ? plan.blocks.map((block) => ({
          key: ++keys,
          kind: block.kind,
          discipline: block.discipline,
          apparatus: block.apparatus,
          content: block.content,
          minutes: block.durationMinutes ? String(block.durationMinutes) : "",
          element: block.catalogLink ? { id: block.catalogLink.id, name: block.catalogLink.name } : null,
        }))
      : START.map(([kind, minutes]) => part(kind, minutes, only))
  );
  const [picking, setPicking] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<number | null>(null);
  // The same key until it is saved: a second tap does not write a second plan.
  const [requestId] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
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
  const look = planLook(parts.flatMap(({ apparatus }) => (apparatus ? [apparatus] : [])));
  const chosen = parts.find(({ key }) => key === picking);
  const target = chosen ? blockCatalogTarget(chosen) : null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const empty = parts.find(({ content }) => !content.trim());
    if (empty) {
      setMissing(empty.key);
      setError("Escribe qué se hace en cada parte, o quita la que sobre.");
      document.getElementById(`${id}-${empty.key}`)?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await clubRequest<SavedCoachPlan>(
        plan ? `/api/v1/coach/plans/${plan.id}` : "/api/v1/coach/plans",
        {
          method: plan ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            clientRequestId: requestId,
            expectedRevision: plan?.revision ?? null,
            title,
            focus,
            note,
            blocks: parts.map((one) => ({
              kind: one.kind,
              discipline: one.discipline,
              apparatus: one.apparatus,
              content: one.content,
              durationMinutes: one.minutes ? Number(one.minutes) : null,
              catalogElementId: one.element?.id ?? null,
            })),
          }),
        }
      );
      dirty.current = false;
      onSaved(saved.id);
    } catch (cause) {
      setError(errorText(cause));
      setSaving(false);
      requestAnimationFrame(() => alert.current?.focus());
    }
  };

  return (
    <form ref={form} onSubmit={save} onChange={() => (dirty.current = true)} className="grid gap-3 lg:gap-4">
      <div
        style={groupVars(look)}
        className="club-edge relative isolate grid gap-3 overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-8"
      >
        <Cloth look={look} />
        <h1 className="relative text-[31px] font-bold leading-none lg:text-[44px]">{plan ? "Cambiar el plan" : "Nuevo plan"}</h1>
        <div className="relative grid gap-3 lg:grid-cols-2">
          <label className="grid gap-1.5 font-semibold">
            Nombre
            <input
              required
              maxLength={COACH_PLAN_TITLE_MAX}
              value={title}
              autoFocus={!plan}
              autoComplete="off"
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Martes de barra"
              className="min-h-[54px] w-full rounded-[14px] bg-club-paper px-3.5 text-lg font-semibold text-club-paper-ink placeholder:font-medium placeholder:text-club-paper-ink/60"
            />
          </label>
          <label className="grid gap-1.5 font-semibold">
            Qué buscas hoy (si quieres)
            <input
              maxLength={PLAN_FOCUS_MAX}
              value={focus}
              autoComplete="off"
              onChange={(event) => setFocus(event.target.value)}
              className="min-h-[54px] w-full rounded-[14px] bg-club-paper px-3.5 text-lg text-club-paper-ink"
            />
          </label>
        </div>
        <p role="status" className="relative font-semibold">
          {planSize(parts.length, minutes)}
        </p>
      </div>

      <ol className="grid gap-3 lg:gap-4">
        {parts.map((one, index) => {
          const canPick = library.length > 0 && Boolean(blockCatalogTarget(one));
          return (
            <li key={one.key} className="grid gap-3 rounded-[26px] p-4 shadow-[inset_0_0_0_1px_var(--club-line)] sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-xl font-bold">
                  {index + 1}. {kindWord(one.kind)}
                </h2>
                <PartButton label={`Subir la parte ${index + 1}`} disabled={!index} onClick={() => move(index, -1)} icon="anterior" />
                <PartButton
                  label={`Bajar la parte ${index + 1}`}
                  disabled={index === parts.length - 1}
                  onClick={() => move(index, 1)}
                  icon="siguiente"
                />
                <PartButton
                  label={`Quitar la parte ${index + 1}`}
                  onClick={() => {
                    dirty.current = true;
                    setParts((all) => all.filter(({ key }) => key !== one.key));
                  }}
                  icon="cerrar"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <label className="grid gap-1 text-[15px] text-club-soft">
                  Qué es
                  <select
                    value={one.kind}
                    onChange={(event) => change(one.key, { kind: event.target.value as BlockKind })}
                    className={cn(field, "text-club-ink")}
                  >
                    {BLOCK_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kindWord(kind)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-[15px] text-club-soft">
                  Minutos
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={BLOCK_DURATION_MAX}
                    value={one.minutes}
                    onChange={(event) => change(one.key, { minutes: event.target.value })}
                    className={cn(field, "text-club-ink")}
                  />
                </label>
                {only ? null : (
                  <label className="grid gap-1 text-[15px] text-club-soft">
                    Disciplina
                    <select
                      value={one.discipline ?? ""}
                      onChange={(event) =>
                        change(one.key, {
                          discipline: (event.target.value || null) as PlanDiscipline | null,
                          apparatus: null,
                          element: null,
                        })
                      }
                      className={cn(field, "text-club-ink")}
                    >
                      <option value="">Cualquiera</option>
                      {disciplines.map((value) => (
                        <option key={value} value={value}>
                          {disciplineWords[value]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className={cn("grid gap-1 text-[15px] text-club-soft", only && "col-span-2")}>
                  Aparato
                  <select
                    value={one.apparatus ?? ""}
                    disabled={!one.discipline}
                    onChange={(event) =>
                      change(one.key, { apparatus: (event.target.value || null) as PlanApparatus | null, element: null })
                    }
                    className={cn(field, "text-club-ink disabled:opacity-60")}
                  >
                    <option value="">Ninguno</option>
                    {(one.discipline ? PLAN_APPARATUS_BY_DISCIPLINE[one.discipline] : []).map((value) => (
                      <option key={value} value={value}>
                        {apparatusWord(value)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="grid gap-1 text-[15px] text-club-soft">
                Qué se hace
                <textarea
                  id={`${id}-${one.key}`}
                  rows={2}
                  maxLength={BLOCK_CONTENT_MAX}
                  value={one.content}
                  aria-invalid={missing === one.key && !one.content.trim() ? true : undefined}
                  onChange={(event) => change(one.key, { content: event.target.value })}
                  className={cn(field, "py-3 text-lg text-club-ink [field-sizing:content] aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--club-due)]")}
                />
              </label>
              {one.element ? (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">De la biblioteca: {one.element.name}</span>
                  <button
                    type="button"
                    onClick={() => change(one.key, { element: null })}
                    className="min-h-11 font-semibold underline underline-offset-4"
                  >
                    Quitarlo
                  </button>
                </p>
              ) : canPick ? (
                <ClubButton tone="soft" className="justify-self-start" onClick={() => setPicking(one.key)}>
                  Elegir de la biblioteca
                </ClubButton>
              ) : null}
            </li>
          );
        })}
      </ol>
      {parts.length < BLOCKS_MAX ? (
        <ClubButton
          tone="soft"
          className="w-full"
          onClick={() => {
            dirty.current = true;
            setParts((all) => [...all, part("technique", "", only)]);
          }}
        >
          Añadir otra parte
        </ClubButton>
      ) : null}

      <label className="grid gap-1.5 font-semibold">
        Notas para ti
        <textarea
          rows={3}
          maxLength={PLAN_NOTE_MAX}
          value={note}
          aria-describedby={`${id}-names`}
          onChange={(event) => setNote(event.target.value)}
          className={cn(field, "py-3")}
        />
      </label>
      <p id={`${id}-names`} className="text-club-soft">
        {NO_GYMNAST_NAMES}
      </p>
      <p ref={alert} tabIndex={-1} role="alert" className="font-semibold text-club-due outline-none empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar el plan"}
        </ClubButton>
        {onCancel ? (
          <ClubButton tone="ghost" onClick={onCancel}>
            Cancelar
          </ClubButton>
        ) : null}
      </div>

      <ClubDialog
        open={Boolean(target)}
        label="Elegir de la biblioteca"
        onClose={() => setPicking(null)}
        className="w-[min(760px,calc(100%-24px))]"
      >
        {target && chosen ? (
          <div className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{apparatusWord(chosen.apparatus)}</h2>
              <ClubButton tone="soft" onClick={() => setPicking(null)}>
                Cerrar
              </ClubButton>
            </div>
            <CoachLibrary
              disciplines={library}
              animations={animations}
              start={target as { discipline: CatalogDiscipline; apparatus: never }}
              fixed
              action={(element) => (
                <ClubButton
                  onClick={() => {
                    change(chosen.key, {
                      element: { id: element.id, name: element.shortName },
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
  icon: "anterior" | "siguiente" | "cerrar";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-11 w-11 place-items-center rounded-full bg-club-fill hover:bg-club-fill-2 disabled:opacity-40"
    >
      <ClubIcon name={icon} />
    </button>
  );
}
