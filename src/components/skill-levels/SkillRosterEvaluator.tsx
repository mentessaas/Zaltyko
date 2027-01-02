"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import {
  apparatusLabel,
  computeLevelCompletion,
  elementStatusLabels,
  skillDisciplineLabels,
  statusOf,
  type ElementStatus,
  type RosterAthleteView,
  type SkillRosterView,
  type SkillTemplateSummary,
} from "@/modules/skill-levels/domain/skill-levels";

import { ClubButton } from "@/components/club/controls";
import { ClubNotice } from "@/components/club/ClubNotice";
import { StageHeader } from "@/components/club/EmptyStage";
import { Cloth, groupVars } from "@/components/club/Leotard";
import { fieldClass } from "@/components/club/schedule/fields";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";

import {
  athleteSheetHref,
  fetchRoster,
  fetchTemplates,
  newClientRequestId,
  postEvaluation,
  postLevelPass,
  SKILL_UNAVAILABLE_MESSAGE,
  type RosterSource,
  type SkillScope,
} from "./skill-levels-client";
import { ProgressMeter } from "./SkillTemplateProgress";

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; data: SkillRosterView };

const MARK_ACTIONS: ReadonlyArray<{ status: ElementStatus; tone: "go" | "soft" | "ghost" }> = [
  { status: "achieved", tone: "go" },
  { status: "in_progress", tone: "soft" },
  { status: "not_started", tone: "ghost" },
];

const errorText = "font-semibold text-club-due";
/** Something to tap on and off: an element, or a gymnast. */
const CHIP =
  "inline-flex min-h-12 max-w-full items-center gap-2 rounded-[14px] bg-club-fill px-4 py-2 text-left font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";

/**
 * Evaluación rápida de un grupo o de una clase: se eligen los elementos de un
 * nivel, se marcan varias gimnastas a la vez y se guarda el estado de una vez.
 * Pensado para el móvil en el tapiz: filas y botones grandes, una sola acción
 * visible abajo. La vista de progreso por nivel está debajo. Todo pasa por la
 * API, que vuelve a autorizar cada gimnasta, la sede y el plan.
 */
export function SkillRosterEvaluator({
  organizationId,
  locationId,
  source,
  initialTemplateId,
  chooseHref,
  look = null,
}: {
  organizationId: string;
  locationId: string;
  source: RosterSource;
  initialTemplateId: string | null;
  /** Where the levels of the club are chosen, for who may do it. */
  chooseHref?: string | null;
  /** The leotard of the group; a class of several has none. */
  look?: LeotardLook | null;
}) {
  const scope = useMemo<SkillScope>(() => ({ organizationId, locationId }), [organizationId, locationId]);
  const [templates, setTemplates] = useState<SkillTemplateSummary[] | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(initialTemplateId);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);
  const templateSelectId = useId();

  // Plantillas activas de la academia, para elegir con cuál se evalúa.
  useEffect(() => {
    let cancelled = false;
    void fetchTemplates(scope).then((result) => {
      if (cancelled) return;
      if (result.status === "ok") {
        const active = result.data.templates.filter((template) => !template.archived);
        setTemplates(active);
        setTemplateId((current) => current ?? active[0]?.id ?? null);
        if (active.length === 0) setState({ status: "ready", data: emptyRoster() });
      } else if (result.status === "unavailable") setState({ status: "unavailable" });
      else setState({ status: "error", message: result.message });
    });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  const load = useCallback(async () => {
    if (!templateId) return;
    const current = ++sequence.current;
    setState((previous) => (previous.status === "ready" ? previous : { status: "loading" }));
    const result = await fetchRoster(scope, source, templateId);
    if (current !== sequence.current) return;
    if (result.status === "ok") setState({ status: "ready", data: result.data });
    else if (result.status === "unavailable") setState({ status: "unavailable" });
    else setState({ status: "error", message: result.message });
  }, [scope, source, templateId]);

  useEffect(() => {
    void load();
  }, [load]);

  const afterWrite = useCallback(
    async (message: string) => {
      setNotice(message);
      await load();
    },
    [load]
  );

  const label = state.status === "ready" ? state.data.label : "";
  const title = label ? `¿Qué le sale a ${label}?` : "¿Qué les sale ya?";
  return (
    <section aria-label="Lo que les sale">
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
      {look ? (
        <header style={groupVars(look)} className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper sm:p-8 lg:rounded-[30px]">
          <Cloth look={look} />
          <h1 className="relative max-w-[18ch] break-words text-[31px] font-bold !leading-[1.05] lg:text-[44px]">{title}</h1>
        </header>
      ) : (
        <StageHeader of="gimnastas" title={title} />
      )}
      {(templates?.length ?? 0) > 1 ? (
        <label className="mt-5 grid gap-1.5 font-semibold">
          Con qué niveles
          <select
            id={templateSelectId}
            className={fieldClass}
            value={templateId ?? ""}
            onChange={(event) => {
              setNotice("");
              setTemplateId(event.target.value || null);
            }}
          >
            {(templates ?? []).map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}, {skillDisciplineLabels[template.discipline].toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="mt-6">
        {state.status === "loading" ? (
          <p className="text-club-soft" role="status">
            Un momento…
          </p>
        ) : null}
        {state.status === "unavailable" ? <p>{SKILL_UNAVAILABLE_MESSAGE}</p> : null}
        {state.status === "error" ? (
          <div className="grid justify-items-start gap-3">
            <p role="alert" className={errorText}>
              {state.message}
            </p>
            <ClubButton tone="soft" onClick={() => void load()}>
              Volver a intentarlo
            </ClubButton>
          </div>
        ) : null}
        {state.status === "ready" && state.data.template.id === "" ? <NoLevels chooseHref={chooseHref} /> : null}
        {state.status === "ready" && state.data.template.id !== "" ? (
          <RosterContent key={state.data.template.id} scope={scope} data={state.data} onSaved={afterWrite} />
        ) : null}
      </div>
    </section>
  );
}

/** A club without levels: who can choose them goes there, and a coach knows whom to ask. */
export function NoLevels({ chooseHref }: { chooseHref?: string | null }) {
  return (
    <div className="grid justify-items-start gap-3 rounded-2xl bg-club-fill p-4">
      <p>
        {chooseHref
          ? "Tu club todavía no tiene niveles. Se eligen una vez, los de la federación o los tuyos, y valen para todos los grupos."
          : "El club todavía no ha puesto sus niveles. Díselo a la dirección: se eligen una vez para todos los grupos."}
      </p>
      {chooseHref ? (
        <ClubButton asChild>
          <Link href={chooseHref}>Elegir los niveles</Link>
        </ClubButton>
      ) : null}
    </div>
  );
}

function emptyRoster(): SkillRosterView {
  return {
    label: "",
    template: { id: "", name: "", discipline: "artistic_female", archived: false, levels: [] },
    athletes: [],
    truncated: false,
    canWrite: false,
    readOnly: false,
    availableTemplates: [],
  };
}

function RosterContent({
  scope,
  data,
  onSaved,
}: {
  scope: SkillScope;
  data: SkillRosterView;
  onSaved: (message: string) => Promise<void>;
}) {
  const { template, athletes } = data;
  const writable = data.canWrite && !data.readOnly && !template.archived;
  // Nivel por defecto: el más bajo en el que trabaja alguien del grupo.
  const defaultLevelId = useMemo(() => {
    const workingIds = new Set(athletes.map((athlete) => athlete.currentLevelId).filter(Boolean));
    return template.levels.find((level) => workingIds.has(level.id))?.id ?? template.levels[0]?.id ?? "";
  }, [athletes, template.levels]);
  const [levelId, setLevelId] = useState(defaultLevelId);
  const [selectedElements, setSelectedElements] = useState<string[]>([]);
  const [selectedAthletes, setSelectedAthletes] = useState<string[]>([]);
  const [achievedOn, setAchievedOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

  const level = template.levels.find((entry) => entry.id === levelId) ?? template.levels[0] ?? null;
  const allAthleteIds = athletes.map((athlete) => athlete.id);

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  async function mark(status: ElementStatus) {
    if (busy || selectedElements.length === 0 || selectedAthletes.length === 0) return;
    setBusy(true);
    setError("");
    const result = await postEvaluation(scope, {
      clientRequestId: newClientRequestId(),
      templateId: template.id,
      athleteIds: selectedAthletes,
      elementIds: selectedElements,
      status,
      achievedOn: status === "achieved" && achievedOn ? achievedOn : null,
    });
    setBusy(false);
    if (result.status === "ok") {
      setSelectedAthletes([]);
      await onSaved(
        result.data.changed === 0
          ? "Sin cambios: ya estaba así."
          : `${result.data.changed === 1 ? "Una marca guardada" : `${result.data.changed} marcas guardadas`} como «${elementStatusLabels[status].toLowerCase()}».`
      );
    } else {
      setError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
    }
  }

  async function passLevel(athlete: RosterAthleteView) {
    if (busy || !athlete.currentLevelId) return;
    setBusy(true);
    setError("");
    const result = await postLevelPass(scope, athlete.id, {
      clientRequestId: newClientRequestId(),
      templateId: template.id,
      levelId: athlete.currentLevelId,
    });
    setBusy(false);
    if (result.status === "ok") await onSaved(`${athlete.name} ha superado el nivel.`);
    else setError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
  }

  const ready = athletes.filter((athlete) => athlete.readyToPass);

  const chosen = selectedElements.length > 0 && selectedAthletes.length > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      {data.readOnly ? <p className="font-semibold">Tu club pasa de lo que incluye su plan: se puede mirar, pero no apuntar.</p> : null}
      {template.archived ? <p className="font-semibold">Estos niveles ya no se usan: solo se pueden mirar.</p> : null}
      {data.truncated ? <p>Salen las {athletes.length} primeras gimnastas.</p> : null}
      {athletes.length === 0 ? <p>Todavía no hay ninguna gimnasta aquí.</p> : null}

      {athletes.length > 0 && level && writable ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          {template.levels.length > 1 ? (
            <label className="grid gap-1.5 font-semibold">
              Nivel
              <select
                className={fieldClass}
                value={level.id}
                disabled={busy}
                onChange={(event) => {
                  setLevelId(event.target.value);
                  setSelectedElements([]);
                }}
              >
                {template.levels.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div role="group" aria-labelledby={`${id}-elements`}>
            <h2 id={`${id}-elements`} className="mb-2.5 text-2xl font-bold">
              Toca lo que ha salido
            </h2>
            {level.elements.length === 0 ? (
              <p className="text-club-soft">Este nivel todavía no tiene elementos.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {level.elements.map((element) => (
                  <button
                    key={element.id}
                    type="button"
                    aria-pressed={selectedElements.includes(element.id)}
                    disabled={busy}
                    onClick={() => setSelectedElements((list) => toggle(list, element.id))}
                    className={CHIP}
                  >
                    <span className="min-w-0">
                      <span className="block break-words leading-snug">{element.name}</span>
                      <span className="block text-sm font-medium">
                        {apparatusLabel(element.apparatus)}
                        {element.required ? "" : ", opcional"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div role="group" aria-labelledby={`${id}-girls`}>
            <h2 id={`${id}-girls`} className="mb-2.5 text-2xl font-bold">
              ¿A quién?
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {athletes.length > 1 ? (
                <button
                  type="button"
                  aria-pressed={selectedAthletes.length === athletes.length}
                  disabled={busy}
                  onClick={() => setSelectedAthletes(selectedAthletes.length === athletes.length ? [] : allAthleteIds)}
                  className={CHIP}
                >
                  A todas
                </button>
              ) : null}
              {athletes.map((athlete) => {
                const single = selectedElements.length === 1 ? statusOf(new Map(Object.entries(athlete.statuses)), selectedElements[0]!) : null;
                return (
                  <button
                    key={athlete.id}
                    type="button"
                    aria-pressed={selectedAthletes.includes(athlete.id)}
                    disabled={busy}
                    onClick={() => setSelectedAthletes((list) => toggle(list, athlete.id))}
                    className={CHIP}
                  >
                    <span className="min-w-0">
                      <span className="block break-words leading-snug">{athlete.name}</span>
                      {single && single !== "not_started" ? <span className="block text-sm font-medium">{elementStatusLabels[single]}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div
            role="group"
            aria-label="Apuntar"
            className="sticky bottom-[calc(var(--club-tabs-height,0px)+10px)] z-20 grid gap-2 rounded-[22px] bg-club-bg p-3 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030]"
          >
            {error ? (
              <p role="alert" className={errorText}>
                {error}
              </p>
            ) : null}
            {chosen ? (
              <>
                <p className="flex flex-wrap gap-1.5">
                  {MARK_ACTIONS.map((action) => (
                    <ClubButton key={action.status} tone={action.tone} className={action.tone === "ghost" ? "px-1 font-medium text-club-soft" : "px-4"} disabled={busy} onClick={() => void mark(action.status)}>
                      {busy && action.status === "achieved" ? "Guardando…" : elementStatusLabels[action.status]}
                    </ClubButton>
                  ))}
                </p>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium text-club-soft">¿Fue otro día?</summary>
                  <label className="grid max-w-xs gap-1.5 pb-1 font-semibold">
                    El día que lo consiguió
                    <input type="date" className={fieldClass} value={achievedOn} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setAchievedOn(event.target.value)} />
                  </label>
                </details>
              </>
            ) : (
              <p className="px-1 text-club-soft">Toca algún elemento y a quién le sale.</p>
            )}
          </div>
        </div>
      ) : null}

      {ready.length > 0 && writable ? (
        <section aria-labelledby={`${id}-ready`}>
          <h2 id={`${id}-ready`} className="mb-1 text-2xl font-bold">
            Pueden pasar de nivel
          </h2>
          <ul>
            {ready.map((athlete) => {
              const current = template.levels.find((entry) => entry.id === athlete.currentLevelId);
              return (
                <li key={athlete.id} className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-club-line py-2.5 first:border-0">
                  <p className="min-w-[160px] flex-1">
                    <b className="block break-words text-[17px] font-semibold leading-snug">{athlete.name}</b>
                    <span className="text-club-soft">Tiene todo lo de {current?.name}</span>
                  </p>
                  <ClubButton tone="soft" aria-label={`Pasar de nivel a ${athlete.name}`} disabled={busy} onClick={() => void passLevel(athlete)}>
                    Pasar de nivel
                  </ClubButton>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {athletes.length > 0 && level ? <Progress scope={scope} data={data} /> : null}
    </div>
  );
}

/** Where each one is: the level she works on and how much of it she has. */
function Progress({ scope, data }: { scope: SkillScope; data: SkillRosterView }) {
  const { template, athletes } = data;
  return (
    <section aria-labelledby="skills-progress-title">
      <h2 id="skills-progress-title" className="mb-1 text-2xl font-bold">
        Cómo va cada una
      </h2>
      <ul>
        {athletes.map((athlete) => {
          const statuses = new Map(Object.entries(athlete.statuses) as Array<[string, ElementStatus]>);
          const current = template.levels.find(({ id }) => id === athlete.currentLevelId);
          const { percent, requiredElements } = current
            ? computeLevelCompletion(
                { id: current.id, position: current.position, elements: current.elements.map(({ id, required }) => ({ id, required })) },
                statuses
              )
            : { percent: 100, requiredElements: 0 };
          const passed = athlete.passedLevelIds.length;
          return (
            <li key={athlete.id} className="border-t border-club-line first:border-0">
              <Link href={athleteSheetHref(scope, athlete.id)} className="grid min-h-[68px] gap-x-6 gap-y-1.5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
                <span className="min-w-0">
                  <b className="block break-words text-[17px] font-semibold leading-snug underline-offset-4 hover:underline">{athlete.name}</b>
                  <span className="block text-[15px] text-club-soft">
                    {current ? `Trabaja ${current.name}` : "Tiene todos los niveles"}
                    {passed ? `. ${passed === 1 ? "Ha pasado 1" : `Ha pasado ${passed}`}` : ""}
                  </span>
                </span>
                {current && requiredElements ? (
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <ProgressMeter percent={percent} label={`${current.name}: ${athlete.name}`} />
                    </span>
                    <span className="w-12 shrink-0 text-right font-semibold tabular-nums">{percent} %</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
