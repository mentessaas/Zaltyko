"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { planMinutes, type CoachPlanSummary } from "@/modules/coach-account/domain/coach-account";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import {
  PLAN_DISCIPLINES,
  PLAN_OBJECTIVES_MAX,
  type BlockMarkResult,
  type PlanDiscipline,
  type SessionPlanObjectiveView,
  type SessionPlanPageView,
  type SessionPlanWriteResult,
} from "@/modules/session-plans/domain/session-plan";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { planCard, PlanFace } from "../coach/PlanFace";
import { planSize } from "../coach/words";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { PlanForm, type PlanContent, type PlanDraft } from "./PlanForm";
import { PlanParts } from "./PlanParts";

export interface ClassPlanProps {
  organizationId: string;
  locationId: string;
  name: string;
  look: LeotardLook;
  /** The day, the hours, the place and who gives it. */
  when: string;
  view: SessionPlanPageView;
  /** What the club trains. */
  disciplines: readonly PlanDiscipline[];
  library: readonly CatalogDiscipline[];
  animations: boolean;
  /** The plans of whoever is looking, from her own account. Empty without one. */
  mine: readonly CoachPlanSummary[];
  /** The one of hers that this class starts with: a copy, not saved yet. */
  copied: (PlanContent & { title: string; keptNote: boolean }) | null;
  /** This page, and the class it is about. */
  here: string;
  back: string;
}

const json = { "content-type": "application/json" };
/** Of her plans, the ones in sight before asking for all of them. */
const SOME = 6;

/** What a class does today: read it in the gym, mark what is done, write it or start from another plan. */
export function ClassPlan(props: ClassPlanProps) {
  const { organizationId, locationId, name, look, when, view, library, animations, mine, copied, here, back } = props;
  const { session, plan, template } = view;
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  // The frame says why; the server says no again.
  const closed = session.cancelled || (policy.status === "ready" && policy.readOnly);
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  /** What was just tapped, until the server says it. */
  const [tapped, setTapped] = useState<Record<string, boolean>>({});
  const [objectives, setObjectives] = useState<string[]>(() => plan?.objectives.map(({ objectiveId }) => objectiveId) ?? []);
  const title = useRef<HTMLHeadingElement>(null);
  const taps = useRef<Promise<unknown>>(Promise.resolve());
  const keys = useRef(new Map<string, string>());
  const club = useMemo(() => ({ organizationId, locationId }), [organizationId, locationId]);
  const url = `/api/v1/owner/sessions/${session.id}/plan`;
  const revision = plan?.revision ?? 0;
  const read = useRef(revision);

  // Saved, here or by somebody else: what is written is on the page again.
  useEffect(() => {
    if (read.current === revision) return;
    read.current = revision;
    setEditing(false);
    setBusy(false);
    setTapped({});
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      title.current?.focus({ preventScroll: true });
    });
  }, [revision]);

  /** The same key for the same words: a second try does not write it twice. */
  const write = async (body: object) => {
    const text = JSON.stringify(body);
    if (!keys.current.has(text)) keys.current.set(text, crypto.randomUUID());
    // What she marked a moment ago gets there first.
    await taps.current;
    await clubRequest<SessionPlanWriteResult>(url, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ ...club, clientRequestId: keys.current.get(text), ...body }),
    });
    if (copied) router.replace(here);
    router.refresh();
  };

  const save = (draft: PlanDraft) =>
    write({
      expectedRevision: plan?.revision ?? null,
      source: "manual",
      focus: draft.focus,
      note: draft.note,
      // Without the library a link is not named, and the saved one stays.
      blocks: draft.blocks.map(({ catalogElementId, ...block }) =>
        view.libraryAvailable ? { ...block, catalogElementId } : block
      ),
      objectiveIds: objectives,
    });

  const useTheUsual = async () => {
    setBusy(true);
    setError("");
    try {
      await write({ expectedRevision: null, source: "template" });
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  const makeItTheUsual = async () => {
    if (!plan) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest<SessionPlanWriteResult>(`/api/v1/owner/classes/${session.classTemplateId}/plan-template`, {
        method: "PUT",
        headers: json,
        body: JSON.stringify({
          ...club,
          expectedRevision: template.revision,
          focus: plan.focus,
          note: plan.note,
          blocks: plan.blocks.map(({ kind, discipline, apparatus, content, durationMinutes, catalogLink }) => ({
            kind,
            discipline,
            apparatus,
            content,
            durationMinutes,
            // Only what is still in the library can be linked again.
            ...(view.libraryAvailable
              ? { catalogElementId: catalogLink?.status === "current" ? catalogLink.id : null }
              : {}),
          })),
        }),
      });
      setNotice(`Guardado. Las próximas clases de ${name} podrán empezar con este plan.`);
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const mark = (id: string, done: boolean) => {
    setError("");
    setTapped((now) => ({ ...now, [id]: done }));
    // One after the other: the last tap is the one that stays.
    taps.current = taps.current.then(() =>
      clubRequest<BlockMarkResult>(`${url}/blocks/${id}`, {
        method: "PUT",
        headers: json,
        body: JSON.stringify({ ...club, done }),
      }).catch((cause: unknown) => {
        setError(errorText(cause));
        setTapped((now) => ({ ...now, [id]: !done }));
      })
    );
  };

  const goBack = (
    <p className="mb-2">
      <Link href={back} className="inline-flex min-h-11 items-center gap-1.5 px-1 font-semibold underline-offset-4 hover:underline">
        <ClubIcon name="anterior" className="-rotate-90" />
        Volver a la clase
      </Link>
    </p>
  );

  if (!closed && (editing || (copied && !plan))) {
    const written = plan ?? copied;
    const used = new Set(written?.blocks.map(({ discipline }) => discipline));
    return (
      <>
        {goBack}
        <PlanForm
          plan={written}
          of={{ name, when, look }}
          // One that the plan already has can always be read and changed.
          disciplines={PLAN_DISCIPLINES.filter((one) => props.disciplines.includes(one) || used.has(one))}
          library={view.libraryAvailable ? library : []}
          animations={animations}
          club={club}
          keepLinks={!view.libraryAvailable}
          noteLabel="Notas para el equipo"
          noteHint="Lo lee el equipo del club. Las familias no lo ven."
          extra={<Objectives options={view.objectiveOptions} chosen={objectives} onChange={setObjectives} />}
          onSave={save}
          onCancel={() => (copied && !plan ? router.replace(here) : setEditing(false))}
        >
          {copied && !plan ? (
            <p className="px-1">
              Es una copia de «{copied.title}»: lo que cambies aquí no toca el tuyo.
              {copied.keptNote ? " Tus notas se quedan en el tuyo." : ""}
            </p>
          ) : null}
        </PlanForm>
      </>
    );
  }

  const alert = (
    <p role="alert" className="mt-3 font-semibold text-club-due empty:hidden">
      {error}
    </p>
  );

  if (!plan) {
    const shown = all ? mine : mine.slice(0, SOME);
    return (
      <>
        {goBack}
        <section
          style={groupVars(look)}
          className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] lg:rounded-[30px] lg:p-10"
        >
          <Cloth look={look} />
          <h1 className="relative max-w-[18ch] text-balance break-words text-[clamp(34px,5vw,60px)] font-bold leading-none">
            {closed ? `${name} no tiene plan` : `¿Qué toca en ${name}?`}
          </h1>
          <p className="relative mt-3 text-lg">{when}</p>
          {session.cancelled ? <p className="relative mt-2 font-semibold">Esta clase está cancelada.</p> : null}
          {closed ? null : (
            <div className="relative mt-6 flex flex-wrap gap-2">
              {template.exists ? (
                <ClubButton tone="onGroup" onClick={useTheUsual} disabled={busy}>
                  {busy ? "Copiando…" : "El de siempre en esta clase"}
                </ClubButton>
              ) : null}
              <ClubButton tone={template.exists ? "ghost" : "onGroup"} onClick={() => setEditing(true)} disabled={busy}>
                Escribirlo de cero
              </ClubButton>
            </div>
          )}
        </section>
        {alert}
        {!closed && mine.length ? (
          <section className="mt-7 lg:mt-9">
            <h2 className="text-[26px] font-bold lg:text-[32px]">Uno de tus planes</h2>
            <p className="mt-1 text-lg text-club-soft">Se copia en esta clase. El tuyo no cambia.</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {shown.map((one) => (
                <li key={one.id}>
                  <Link href={`${here}&${new URLSearchParams({ mio: one.id })}`} {...planCard(one)}>
                    <PlanFace plan={one} as="h3" />
                  </Link>
                </li>
              ))}
            </ul>
            {shown.length < mine.length ? (
              <ClubButton tone="soft" className="mt-4" onClick={() => setAll(true)}>
                Ver los {mine.length}
              </ClubButton>
            ) : null}
          </section>
        ) : null}
      </>
    );
  }

  const blocks = plan.blocks.map((block) => ({ ...block, done: tapped[block.id] ?? block.done }));
  const done = blocks.filter((block) => block.done).length;
  const marking = session.canMarkBlocks && !closed;
  return (
    <article>
      {goBack}
      <header
        style={groupVars(look)}
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-10"
      >
        <Cloth look={look} />
        <h1
          ref={title}
          tabIndex={-1}
          className="relative break-words text-[clamp(34px,5vw,60px)] font-bold leading-none outline-none"
        >
          {name}
        </h1>
        <p className="relative mt-3">{when}</p>
        {plan.focus ? <p className="relative mt-4 text-[22px] font-semibold leading-snug lg:text-[28px]">{plan.focus}</p> : null}
        <p role="status" className="relative mt-3 font-semibold">
          {session.cancelled ? "Esta clase está cancelada. " : ""}
          {planSize(blocks.length, planMinutes(blocks))}
          {marking && blocks.length ? `. ${done === blocks.length ? "Todo hecho" : `Hechas ${done} de ${blocks.length}`}` : ""}
        </p>
      </header>
      {closed ? null : (
        <div className="mt-3 flex flex-wrap gap-2">
          <ClubButton
            tone={marking ? "soft" : "go"}
            disabled={busy}
            onClick={() => {
              setObjectives(plan.objectives.map(({ objectiveId }) => objectiveId));
              setEditing(true);
            }}
          >
            Cambiarlo
          </ClubButton>
          {view.canManageTemplate && blocks.length && !notice ? (
            <ClubButton tone="ghost" onClick={makeItTheUsual} disabled={busy}>
              {template.exists ? "Cambiar el plan de siempre por este" : "Guardarlo como plan de siempre"}
            </ClubButton>
          ) : null}
        </div>
      )}
      {alert}
      <PlanParts blocks={blocks} onDone={marking ? (block) => mark(block.id, !block.done) : undefined} />
      {plan.objectives.length ? (
        <section className="mt-7">
          <h2 className="text-2xl font-bold">Quién trabaja qué</h2>
          <ul className="mt-2 grid gap-1 text-lg">
            {plan.objectives.map(({ objectiveId, athleteName, title: goal }) => (
              <li key={objectiveId}>
                <b className="font-semibold">{athleteName}</b>: {goal}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {plan.note ? (
        <section className="mt-7">
          <h2 className="text-2xl font-bold">Notas</h2>
          <p className="mt-2 max-w-[56ch] whitespace-pre-line break-words text-lg">{plan.note}</p>
        </section>
      ) : null}
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
    </article>
  );
}

/** What each gymnast of the class is after, to work on it that day. */
function Objectives({
  options,
  chosen,
  onChange,
}: {
  options: readonly SessionPlanObjectiveView[];
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  if (!options.length) return null;
  return (
    <details className="rounded-[22px] bg-club-fill px-4 py-1 sm:px-5">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 text-lg font-semibold">
        Objetivos de cada gimnasta
        <span className="text-base font-medium text-club-soft">
          {chosen.length ? `${chosen.length} para esta clase` : "Si quieres"}
        </span>
      </summary>
      <ul className="grid gap-1.5 pb-4">
        {options.map(({ objectiveId, athleteName, title }) => {
          const on = chosen.includes(objectiveId);
          return (
            <li key={objectiveId}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!on && chosen.length >= PLAN_OBJECTIVES_MAX}
                onClick={() => onChange(on ? chosen.filter((id) => id !== objectiveId) : [...chosen, objectiveId])}
                className="flex min-h-12 w-full items-center gap-3 rounded-[14px] bg-club-bg px-3.5 py-2 text-left disabled:opacity-55 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                <span className="min-w-0 flex-1 break-words">
                  <b className="font-semibold">{athleteName}</b>: {title}
                </span>
                {on ? <ClubIcon name="hecho" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
