"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, ClubRequestError, errorText } from "@/lib/club-ui/request";
import { planMinutes, type CoachPlanSummary } from "@/modules/coach-account/domain/coach-account";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { ClassDay } from "@/modules/group-season/domain/class-day";
import {
  PLAN_DISCIPLINES,
  PLAN_OBJECTIVES_MAX,
  type BlockMarkResult,
  type PlanDiscipline,
  type SessionPlanBlockView,
  type SessionPlanObjectiveView,
  type SessionPlanPageView,
  type SessionPlanWriteResult,
} from "@/modules/session-plans/domain/session-plan";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { planCard, PlanFace } from "../coach/PlanFace";
import { kindWord, planSize } from "../coach/words";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { SessionParts } from "../season/macro/SessionParts";
import { DayThings } from "../season/SeasonWeek";
import { SeasonCountry } from "../season/words-of-country";
import { PlanForm, type BuilderStart, type PlanContent, type PlanDraft } from "./PlanForm";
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
  /** «Prepárame la clase» is on, with what is known of this class. */
  builder?: BuilderStart;
  /** The season of its group: what it has for this day, or the way to prepare one. */
  season?: { groupName: string; href: string; ready: boolean; day: ClassDay | null; country?: string | null } | null;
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
  const { organizationId, locationId, name, look, when, view, library, animations, builder, mine, copied, here, back } = props;
  const { session, plan, template } = view;
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  // The frame says why; the server says no again.
  const closed = session.cancelled || (policy.status === "ready" && policy.readOnly);
  /** The form is open, over the plan of that revision: a change of somebody else is not covered without saying it. */
  const [editing, setEditing] = useState<{ revision: number | null; build?: boolean; season?: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  /** Making it the usual one: asked for when there is one to lose, and done. */
  const [usual, setUsual] = useState<"asking" | "done" | null>(null);
  /** What was just tapped, until the server says it. */
  const [tapped, setTapped] = useState<Record<string, boolean>>({});
  const [chosen, setChosen] = useState<string[] | null>(null);
  const objectives = chosen ?? plan?.objectives.map(({ objectiveId }) => objectiveId) ?? [];
  /** A class that begins while this is on the screen. */
  const [begun, setBegun] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const taps = useRef<Promise<unknown>>(Promise.resolve());
  /** Of each part: the last tap, and what the server has said since the page was read. */
  const last = useRef<Record<string, number>>({});
  const sure = useRef<Record<string, boolean>>({});
  const pending = useRef(0);
  const keys = useRef(new Map<string, string>());
  const club = useMemo(() => ({ organizationId, locationId }), [organizationId, locationId]);
  const url = `/api/v1/owner/sessions/${session.id}/plan`;
  const revision = plan?.revision ?? 0;
  /** The revision that she has just written, until the page has it. */
  const [wrote, setWrote] = useState<number | null>(null);

  const writing = !closed && Boolean(editing || (copied && !plan));
  /** Of who competes, the session of that day is already made: it is put in the form, and she changes what she wants. */
  const ofSeason = props.season?.day?.kind === "macro" ? props.season.day : null;

  // Saved: what is written is on the page again. A change of somebody else does not close the form under her hands.
  useEffect(() => {
    if (wrote === null || revision < wrote) return;
    setWrote(null);
    setEditing(null);
    setBusy(false);
    setUsual(null);
    setNotice("Plan guardado.");
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      title.current?.focus({ preventScroll: true });
    });
  }, [revision, wrote]);

  // Goals chosen for a plan that she did not save are not for the next one.
  useEffect(() => {
    if (!writing) setChosen(null);
  }, [writing]);

  // The page has been read again: it knows more than the taps, unless one is still on its way.
  useEffect(() => {
    if (pending.current) return;
    sure.current = {};
    setTapped({});
  }, [view]);

  useEffect(() => {
    const wait = Date.parse(session.startsAt) - Date.now();
    if (session.canMarkBlocks || wait > 12 * 3_600_000) return;
    const timer = window.setTimeout(() => setBegun(true), Math.max(wait, 0));
    return () => window.clearTimeout(timer);
  }, [session.canMarkBlocks, session.startsAt]);

  // Coming back to a screen left open, as in Hoy: somebody else may have marked or changed it.
  useEffect(() => {
    if (writing) return;
    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine && !pending.current) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [router, writing]);

  /** The same key for the same words: a second try does not write it twice. */
  const write = async (body: object) => {
    const text = JSON.stringify(body);
    if (!keys.current.has(text)) keys.current.set(text, crypto.randomUUID());
    // What she marked a moment ago gets there first.
    await taps.current;
    const saved = await clubRequest<SessionPlanWriteResult>(url, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ ...club, clientRequestId: keys.current.get(text), ...body }),
    });
    setWrote(saved.revision);
    if (copied) router.replace(here);
    router.refresh();
  };

  const save = (draft: PlanDraft) =>
    write({
      expectedRevision: editing?.revision ?? null,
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
    setUsual(null);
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
      setUsual("done");
      setNotice(`Guardado. Las próximas clases de ${name} podrán empezar con este plan.`);
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const mark = ({ id, kind }: SessionPlanBlockView, done: boolean) => {
    const was = plan?.blocks.find((block) => block.id === id)?.done ?? false;
    const turn = (last.current[id] ?? 0) + 1;
    last.current[id] = turn;
    pending.current += 1;
    setTapped((now) => ({ ...now, [id]: done }));
    // One after the other: the last tap is the one that stays.
    taps.current = taps.current.then(async () => {
      let answered = true;
      try {
        await clubRequest<BlockMarkResult>(`${url}/blocks/${id}`, {
          method: "PUT",
          headers: json,
          body: JSON.stringify({ ...club, done }),
        });
        sure.current[id] = done;
      } catch (cause) {
        answered = cause instanceof ClubRequestError && cause.answered;
        // With a newer tap on the way, that one will say it.
        if (last.current[id] === turn) {
          const saved = sure.current[id] ?? was;
          setTapped((now) => ({ ...now, [id]: saved }));
          // Over the menu and not above the list, which would jump under her thumb.
          setNotice(`No se ha podido marcar «${kindWord(kind)}». ${errorText(cause)}`);
        }
      }
      pending.current -= 1;
      // Read again, so that it is also there when she goes out and comes back. Never without signal: Next would load
      // the whole page, and she would find the one that says that there is no connection.
      if (!pending.current && answered) router.refresh();
    });
  };

  const toSeason = props.season ? (
    <p className="mt-3">
      <Link href={props.season.href} className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-4">
        {props.season.ready ? `La temporada de ${props.season.groupName}` : `Preparar la temporada de ${props.season.groupName}`}
      </Link>
    </p>
  ) : null;

  const goBack = (
    <p className="mb-2">
      <Link href={back} className="inline-flex min-h-11 items-center gap-1.5 px-1 font-semibold underline-offset-4 hover:underline">
        <ClubIcon name="anterior" className="-rotate-90" />
        Volver a la clase
      </Link>
    </p>
  );

  if (writing) {
    const made: PlanContent | null =
      editing?.season && ofSeason ? { ...ofSeason.plan, note: null, blocks: ofSeason.plan.blocks.map((block) => ({ ...block, catalogLink: null })) } : null;
    const written = plan ?? made ?? copied;
    const used = new Set(written?.blocks.map(({ discipline }) => discipline));
    return (
      <>
        <PlanForm
          plan={written}
          of={{ name, when, look }}
          // One that the plan already has can always be changed, and it goes first.
          disciplines={PLAN_DISCIPLINES.filter((one) => props.disciplines.includes(one) || used.has(one)).sort(
            (one, other) => Number(used.has(other)) - Number(used.has(one))
          )}
          library={view.libraryAvailable ? library : []}
          animations={animations}
          club={club}
          keepLinks={!view.libraryAvailable}
          // The session is already made: nothing to prepare over it.
          builder={made ? undefined : builder && { ...builder, open: editing?.build }}
          noteLabel="Notas para el equipo"
          noteHint="Lo lee el equipo del club. Las familias no lo ven."
          extra={<Objectives options={view.objectiveOptions} chosen={objectives} onChange={setChosen} />}
          changed={chosen !== null || Boolean((copied || made) && !plan)}
          onSave={save}
          onCancel={() => (copied && !plan && !made ? router.replace(here) : setEditing(null))}
        >
          {made && !plan ? (
            <p className="px-1">
              <b className="font-semibold">Todavía no está guardado.</b> Es la sesión del macrociclo: cambia lo que haga falta. Lo que cambies aquí no toca la temporada.
            </p>
          ) : null}
          {copied && !plan && !made ? (
            <p className="px-1">
              <b className="font-semibold">Todavía no está guardado.</b> Es una copia de «{copied.title}»: lo que cambies aquí no toca el tuyo.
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
    const canBuild = Boolean(builder) && props.disciplines.includes("gaf");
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
              {ofSeason ? (
                <ClubButton tone="onGroup" onClick={() => setEditing({ revision: null, season: true })} disabled={busy}>
                  Usar la sesión del macrociclo
                </ClubButton>
              ) : null}
              {canBuild ? (
                <ClubButton tone={ofSeason ? "ghost" : "onGroup"} onClick={() => setEditing({ revision: null, build: true })} disabled={busy}>
                  Prepárame la clase
                </ClubButton>
              ) : null}
              <ClubButton tone={template.exists || canBuild || ofSeason ? "ghost" : "onGroup"} onClick={() => setEditing({ revision: null })} disabled={busy}>
                Escribirlo de cero
              </ClubButton>
            </div>
          )}
        </section>
        {alert}
        {props.season?.day ? (
          <section style={groupVars(look)} className="club-scale mt-4 grid content-start gap-3 rounded-[22px] bg-club-fill p-5">
            <h2 className="text-2xl font-bold">Hoy, en su temporada</h2>
            <p>
              <b className="font-semibold">{props.season.day.title}.</b> {props.season.day.text}
            </p>
            {props.season.day.kind === "macro" ? (
              <>
                {props.season.day.other ? (
                  <p className="font-semibold">La sesión es de {props.season.day.other} minutos y esta clase no dura lo mismo: ajústala al ponerla.</p>
                ) : null}
                <div className="max-w-[640px]">
                  <SeasonCountry.Provider value={props.season.country ?? null}>
                    <SessionParts session={props.season.day.session} period={props.season.day.period} />
                  </SeasonCountry.Provider>
                </div>
              </>
            ) : (
              <DayThings one={props.season.day.one} week={props.season.day.week} />
            )}
          </section>
        ) : null}
        {toSeason}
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
  const marking = (session.canMarkBlocks || begun) && !closed;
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
            tone="soft"
            disabled={busy}
            onClick={() => setEditing({ revision: plan.revision })}
          >
            Cambiarlo
          </ClubButton>
          {view.canManageTemplate && blocks.length && usual !== "done" ? (
            <ClubButton
              tone="ghost"
              onClick={() => (template.exists ? setUsual("asking") : makeItTheUsual())}
              disabled={busy}
            >
              {template.exists ? "Cambiar el plan de siempre por este" : "Guardarlo como plan de siempre"}
            </ClubButton>
          ) : null}
        </div>
      )}
      {alert}
      {toSeason}
      <PlanParts blocks={blocks} look={look} explain={Boolean(builder)} onDone={marking ? (block) => mark(block, !block.done) : undefined} />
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
      <ClubDialog open={usual === "asking"} label="Cambiar el plan de siempre" onClose={() => setUsual(null)}>
        <div className="grid gap-4 p-5 sm:p-6">
          <h2 className="text-2xl font-bold">¿Cambiar el plan de siempre de {name}?</h2>
          <p>El que había se pierde. Las clases que ya tienen su plan no cambian.</p>
          <div className="flex flex-wrap gap-2">
            <ClubButton onClick={makeItTheUsual}>Sí, cambiarlo</ClubButton>
            <ClubButton tone="soft" onClick={() => setUsual(null)}>
              Dejarlo
            </ClubButton>
          </div>
        </div>
      </ClubDialog>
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
