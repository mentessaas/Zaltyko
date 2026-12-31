"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  ELEMENT_STATUSES,
  elementStatusLabels,
  type AthleteSkillsView,
  type ElementStateView,
  type ElementStatus,
  type LevelStateView,
  type TemplateProgressView,
} from "@/modules/skill-levels/domain/skill-levels";

import { ClubButton, Segmented } from "@/components/club/controls";
import { ClubNotice } from "@/components/club/ClubNotice";
import { StageHeader } from "@/components/club/EmptyStage";
import { fieldClass } from "@/components/club/schedule/fields";

import {
  diplomaHref,
  fetchAthleteSkills,
  newClientRequestId,
  postEvaluation,
  postLevelPass,
  SKILL_UNAVAILABLE_MESSAGE,
  type SkillScope,
} from "./skill-levels-client";
import { SkillTemplateProgress } from "./SkillTemplateProgress";

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; data: AthleteSkillsView };

/**
 * Hoja de niveles de una gimnasta: estado de cada elemento, nivel actual,
 * paso de nivel y diploma. Lee y escribe solo por la API, que vuelve a
 * autorizar rol, sede, gimnasta y plan. Con el plan en solo lectura o la
 * gimnasta archivada se puede consultar, pero los controles quedan desactivados.
 */
export function SkillAthletePanel({
  organizationId,
  locationId,
  athleteId,
}: {
  organizationId: string;
  locationId: string;
  athleteId: string;
}) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [notice, setNotice] = useState("");
  const [requestedTemplateId, setRequestedTemplateId] = useState<string | null>(null);
  const sequence = useRef(0);
  const scope: SkillScope = { organizationId, locationId };

  const load = useCallback(async () => {
    const current = ++sequence.current;
    setState((previous) => (previous.status === "ready" ? previous : { status: "loading" }));
    const result = await fetchAthleteSkills({ organizationId, locationId }, athleteId, requestedTemplateId);
    if (current !== sequence.current) return;
    if (result.status === "ok") setState({ status: "ready", data: result.data });
    else if (result.status === "unavailable") setState({ status: "unavailable" });
    else setState({ status: "error", message: result.message });
  }, [organizationId, locationId, athleteId, requestedTemplateId]);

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

  const name = state.status === "ready" ? state.data.athlete.name : "";
  return (
    <section aria-label="Niveles">
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
      <StageHeader of="gimnastas" title={name ? `Lo que ya le sale a ${name.split(" ")[0]}` : "Sus niveles"}>
        {name ? <p className="mt-2 text-lg">{name}</p> : null}
      </StageHeader>
      <div className="mt-6">
        {state.status === "loading" ? (
          <p className="text-club-soft" role="status">
            Un momento…
          </p>
        ) : null}
        {state.status === "unavailable" ? <p>{SKILL_UNAVAILABLE_MESSAGE}</p> : null}
        {state.status === "error" ? (
          <div className="grid justify-items-start gap-3">
            <p role="alert" className="font-semibold text-club-due">
              {state.message}
            </p>
            <ClubButton tone="soft" onClick={() => void load()}>
              Volver a intentarlo
            </ClubButton>
          </div>
        ) : null}
        {state.status === "ready" ? (
          <AthleteSkillsContent scope={scope} athleteId={athleteId} data={state.data} onSaved={afterWrite} onPickTemplate={setRequestedTemplateId} />
        ) : null}
      </div>
    </section>
  );
}

function AthleteSkillsContent({
  scope,
  athleteId,
  data,
  onSaved,
  onPickTemplate,
}: {
  scope: SkillScope;
  athleteId: string;
  data: AthleteSkillsView;
  onSaved: (message: string) => Promise<void>;
  onPickTemplate: (templateId: string | null) => void;
}) {
  const writable = data.canWrite && !data.readOnly;
  const shownIds = new Set(data.templates.map((entry) => entry.template.id));
  const pickable = data.availableTemplates.filter((template) => !shownIds.has(template.id));
  return (
    <div className="grid gap-6">
      {data.athlete.archived ? (
        <p className="font-semibold">Ya no está en el club: sus niveles se pueden mirar, pero no cambiar.</p>
      ) : null}
      {data.readOnly && !data.athlete.archived ? (
        <p className="font-semibold">Tu club pasa de lo que incluye su plan: se puede mirar, pero no apuntar.</p>
      ) : null}

      {data.templates.length === 0 ? (
        <p>
          {data.availableTemplates.length === 0
            ? "El club todavía no ha puesto sus niveles. La dirección los elige una vez para todos los grupos."
            : "Todavía no hay nada apuntado. Elige con qué niveles empieza."}
        </p>
      ) : null}

      {data.templates.map((progress) => (
        <TemplateBlock
          key={progress.template.id}
          scope={scope}
          athleteId={athleteId}
          progress={progress}
          writable={writable && !progress.template.archived}
          onSaved={onSaved}
        />
      ))}

      {pickable.length > 0 ? (
        <label className="grid gap-1.5 font-semibold">
          {data.templates.length ? "Mirar también otros niveles" : "Con qué niveles"}
          <select
            className={fieldClass}
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) onPickTemplate(event.target.value);
            }}
          >
            <option value="">Elige</option>
            {pickable.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}

function TemplateBlock({
  scope,
  athleteId,
  progress,
  writable,
  onSaved,
}: {
  scope: SkillScope;
  athleteId: string;
  progress: TemplateProgressView;
  writable: boolean;
  onSaved: (message: string) => Promise<void>;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function setStatus(element: ElementStateView, status: ElementStatus) {
    if (busyKey || element.state.status === status) return;
    setBusyKey(element.id);
    setError("");
    const result = await postEvaluation(scope, {
      clientRequestId: newClientRequestId(),
      templateId: progress.template.id,
      athleteIds: [athleteId],
      elementIds: [element.id],
      status,
    });
    setBusyKey(null);
    if (result.status === "ok") await onSaved(`«${element.name}»: ${elementStatusLabels[status].toLowerCase()}.`);
    else setError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
  }

  async function passLevel(level: LevelStateView) {
    if (busyKey) return;
    setBusyKey(level.id);
    setError("");
    const result = await postLevelPass(scope, athleteId, {
      clientRequestId: newClientRequestId(),
      templateId: progress.template.id,
      levelId: level.id,
    });
    setBusyKey(null);
    if (result.status === "ok") await onSaved(`Ha pasado «${level.name}». Ya puedes imprimir su diploma.`);
    else setError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
  }

  return (
    <div className="grid gap-3">
      <SkillTemplateProgress
        progress={progress}
        diplomaHrefFor={(passId) => diplomaHref(scope, athleteId, passId)}
        renderElementActions={
          writable
            ? (element) => (
                <Segmented<ElementStatus>
                  label={`Estado de ${element.name}`}
                  options={ELEMENT_STATUSES.map((value) => ({ value, label: elementStatusLabels[value] }))}
                  value={element.state.status}
                  disabled={busyKey !== null}
                  onChange={(status) => void setStatus(element, status)}
                />
              )
            : undefined
        }
        renderLevelActions={
          writable
            ? (level) =>
                level.current && progress.readyToPass ? (
                  <ClubButton className="justify-self-start" disabled={busyKey !== null} onClick={() => void passLevel(level)}>
                    {busyKey === level.id ? "Guardando…" : `Pasa ${level.name}`}
                  </ClubButton>
                ) : null
            : undefined
        }
      />
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </div>
  );
}
