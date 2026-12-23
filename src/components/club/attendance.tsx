"use client";

import type { CSSProperties, ReactNode } from "react";

import { shortNames, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { ClubButton, Segmented } from "./controls";
import { Cloth, Leotard, groupVars } from "./Leotard";

/** The four values `attendance_records.status` accepts. */
export type AttendanceMark = "present" | "absent" | "excused" | "late";

const REASONS = [
  { value: "absent", label: "Falta" },
  { value: "excused", label: "Avisó" },
  { value: "late", label: "Tarde" },
] as const;
const REASON_LABEL: Record<AttendanceMark, string> = { present: "viene", absent: "Falta", excused: "Avisó", late: "Tarde" };

interface GroupPanelProps {
  look: LeotardLook;
  name: string;
  /** Short facts under the name: time, room, coach. */
  facts: readonly string[];
  /** The class is happening right now. */
  live?: boolean;
  children: ReactNode;
}

/** One group on its own cloth: the class being worked on. */
export function GroupPanel({ look, name, facts, live = false, children }: GroupPanelProps) {
  return (
    <section
      aria-label={name}
      style={groupVars(look)}
      className="relative scroll-m-3 overflow-clip rounded-[26px] bg-group p-3.5 text-club-paper [--club-focus-offset:3px] [--club-focus:#fff] lg:rounded-[30px] lg:p-[26px]"
    >
      <Cloth look={look} />
      <div className="relative grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-7">
        <header className="px-1">
          <h2 className="text-[32px] font-bold lg:text-[44px]">{name}</h2>
          <p className="mt-2 flex flex-wrap gap-x-3 text-base leading-snug lg:mt-3 lg:grid lg:text-[17px]">
            {facts.map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </p>
          {live ? (
            <p className="mt-2 flex items-center gap-2 font-bold before:h-[11px] before:w-[11px] before:rounded-full before:bg-group-light lg:mt-3">
              En el tapiz ahora
            </p>
          ) : null}
        </header>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

export interface RollCallGymnast {
  id: string;
  name: string;
  trial?: boolean;
}

interface RollCallProps {
  look: LeotardLook;
  gymnasts: readonly RollCallGymnast[];
  /** Only who is not simply present. Everyone else is here. */
  marks: Readonly<Record<string, AttendanceMark | undefined>>;
  onMark: (gymnastId: string, mark: AttendanceMark) => void;
  onSave: () => void;
  saving?: boolean;
  /** The list was saved before: this is a correction. */
  saved?: boolean;
  /** Something the coach has to know: no connection, it could not be saved. */
  notice?: ReactNode;
}

/**
 * The rack of leotards. Everyone starts in; tap who is missing and save.
 * It holds no state and records nothing by itself.
 */
export function RollCall({ look, gymnasts, marks, onMark, onSave, saving = false, saved = false, notice }: RollCallProps) {
  const names = shortNames(gymnasts);
  const markOf = (id: string): AttendanceMark => marks[id] ?? "present";
  const isOut = (mark: AttendanceMark) => mark === "absent" || mark === "excused";
  const marked = gymnasts.filter(({ id }) => markOf(id) !== "present");
  const out = marked.filter(({ id }) => isOut(markOf(id))).length;
  const here = gymnasts.length - out;
  const columns = Math.max(4, Math.ceil(gymnasts.length / (gymnasts.length > 14 ? 3 : 2)));

  return (
    <div className="grid gap-3.5" style={{ "--rack": columns } as CSSProperties}>
      <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-[repeat(var(--rack),minmax(0,1fr))] lg:gap-2">
        {gymnasts.map(({ id, name, trial }) => {
          const mark = markOf(id);
          return (
            <li key={id} className="min-w-0">
              <button
                type="button"
                disabled={saving}
                aria-label={`${name}: ${REASON_LABEL[mark].toLowerCase()}${trial ? ", de prueba" : ""}`}
                onClick={() => onMark(id, mark === "present" ? "absent" : "present")}
                className={cn(
                  "grid h-full min-h-24 w-full content-start justify-items-center gap-1.5 rounded-[18px] px-1 pb-2 pt-3 text-center text-club-ink transition-transform duration-100 [--club-focus-offset:-5px] [--club-focus:var(--club-ink)] active:scale-[0.96] lg:min-h-28",
                  isOut(mark) ? "club-absent" : "bg-club-bg",
                )}
              >
                <Leotard
                  look={look}
                  name={name}
                  empty={isOut(mark)}
                  className={cn("w-[42px] lg:w-[52px]", !isOut(mark) && "club-hop")}
                />
                <span className="line-clamp-2 max-w-full break-words text-sm font-semibold leading-tight lg:text-[15px]">
                  {names.get(id)}
                </span>
                {mark !== "present" || trial ? (
                  <span className={cn("text-sm font-bold leading-none", mark === "absent" && "text-club-due")}>
                    {mark === "present" ? "Prueba" : REASON_LABEL[mark]}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {marked.length ? (
        <ul className="grid gap-1.5">
          {marked.map(({ id, name }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-[#ffffff26] py-1 pl-4 pr-1 font-semibold"
            >
              {name}
              <Segmented
                onGroup
                label={`Motivo de ${name}`}
                options={REASONS}
                value={markOf(id)}
                onChange={(mark) => onMark(id, mark)}
                disabled={saving}
              />
            </li>
          ))}
        </ul>
      ) : null}

      {notice ? (
        <div role="alert" className="rounded-2xl bg-club-bg px-4 py-3 font-medium text-club-ink">
          {notice}
        </div>
      ) : null}

      {/* Always reachable with the thumb; the shell says how much its tab bar covers. */}
      <div className="sticky bottom-[var(--club-tabs-height,0px)] -mx-3.5 -mb-3.5 flex items-center justify-between gap-3.5 bg-group p-3.5 lg:static lg:m-0 lg:bg-transparent lg:p-0">
        <p aria-live="polite" className="leading-snug lg:text-lg">
          <b>{here}</b> {here === 1 ? "viene" : "vienen"}
          {out ? (
            <>
              , <b>{out}</b> {out === 1 ? "falta" : "faltan"}
            </>
          ) : (
            ". Toca a quien falte"
          )}
        </p>
        <ClubButton tone="onGroup" onClick={onSave} disabled={saving || gymnasts.length === 0}>
          {saving ? "Guardando…" : saved ? "Guardar cambios" : "Guardar lista"}
        </ClubButton>
      </div>
    </div>
  );
}

/** The last classes at a glance. `null` is a class without a list. */
export function AttendanceDots({ marks }: { marks: readonly (AttendanceMark | null)[] }) {
  const known = marks.filter((mark) => mark !== null);
  if (!known.length) return <span className="text-club-soft">Todavía no ha tenido clases</span>;
  const came = known.filter((mark) => mark === "present" || mark === "late").length;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="sr-only">
        Ha venido a {came} de {known.length}
      </span>
      {marks.map((mark, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            "h-[18px] w-2.5 rounded",
            mark === "present" && "bg-club-ink",
            mark === "late" && "bg-gradient-to-t from-club-ink from-50% to-club-fill-2 to-50%",
            (mark === "absent" || mark === "excused") && "border-2 border-club-soft",
            mark === null && "bg-club-fill-2",
          )}
        />
      ))}
    </span>
  );
}
