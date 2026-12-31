import type { ReactNode } from "react";

import {
  apparatusLabel,
  elementStatusLabels,
  skillDisciplineLabels,
  type ElementStateView,
  type ElementStatus,
  type LevelStateView,
  type TemplateProgressView,
} from "@/modules/skill-levels/domain/skill-levels";


/**
 * Progreso de una gimnasta frente a una plantilla de niveles, de solo lectura.
 * Lo usan la ficha del equipo (con acciones por elemento y por nivel) y la
 * sección de /familia (sin acciones). Sin estado ni efectos: se puede pintar
 * en servidor y en cliente.
 */

const statusTone: Record<ElementStatus, string> = {
  not_started: "text-club-soft",
  in_progress: "font-semibold",
  achieved: "font-semibold text-club-go",
};

export function ElementStatusChip({ status }: { status: ElementStatus }) {
  return <span className={`shrink-0 text-[15px] ${statusTone[status]}`}>{elementStatusLabels[status]}</span>;
}

export function ProgressMeter({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-label={label}
      className="h-2.5 overflow-hidden rounded-full bg-club-fill-2"
    >
      <div className="h-full rounded-full bg-club-go" style={{ width: `${value}%` }} />
    </div>
  );
}

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

function levelStateLabel(level: LevelStateView): string {
  if (level.passed) return `Pasado el ${formatDate(level.passed.passedOn)}`;
  if (level.current) return "En este está";
  return "Le falta";
}

export function SkillTemplateProgress({
  progress,
  diplomaHrefFor,
  renderElementActions,
  renderLevelActions,
  headingLevel = 3,
}: {
  progress: TemplateProgressView;
  /** Enlace al diploma de un paso de nivel. Sin él no se muestra el diploma. */
  diplomaHrefFor?: (passId: string) => string;
  renderElementActions?: (element: ElementStateView, level: LevelStateView) => ReactNode;
  renderLevelActions?: (level: LevelStateView) => ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const current = progress.levels.find((level) => level.current) ?? null;
  return (
    <section className="grid gap-4" aria-label={`Progreso en ${progress.template.name}`}>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Heading className="min-w-0 break-words text-2xl font-bold">
            {progress.template.name}
          </Heading>
          <p className="text-club-soft">{skillDisciplineLabels[progress.template.discipline]}</p>
        </div>
        <ProgressMeter percent={progress.overallPercent} label={`Progreso total en ${progress.template.name}`} />
        <p className="text-club-soft">
          {progress.finished
            ? "Ha pasado todos los niveles."
            : current
              ? `Trabaja ${current.name}. Lleva el ${progress.overallPercent} % de todo.`
              : "Aquí no hay niveles todavía."}
          {progress.readyToPass && current ? " Puede pasar de nivel." : ""}
          {progress.template.archived ? " Estos niveles ya no se usan." : ""}
        </p>
      </div>

      {progress.apparatus.length > 1 ? (
        <ul className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Elementos conseguidos por aparato">
          {progress.apparatus.map((entry) => (
            <li key={entry.apparatus ?? "general"} >
              <b className="font-semibold">{apparatusLabel(entry.apparatus)}</b> {entry.achieved} de {entry.total}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-3">
        {progress.levels.map((level) => (
          <details
            key={level.id}
            open={level.current}
            className="rounded-[22px] border border-club-line px-5"
          >
            <summary className="flex min-h-[64px] cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-3">
              <span className="min-w-0 break-words font-club-display text-lg font-bold">{level.name}</span>
              <span className="text-[15px] text-club-soft">
                {levelStateLabel(level)}, {level.completion.achievedRequired} de {level.completion.requiredElements}
              </span>
            </summary>
            <div className="grid gap-3 pb-5">
              {level.description ? <p className="text-club-soft">{level.description}</p> : null}
              <ProgressMeter percent={level.completion.percent} label={`Progreso en ${level.name}`} />
              {level.elements.length === 0 ? (
                <p className="text-club-soft">Este nivel todavía no tiene elementos.</p>
              ) : (
                <ul className="grid gap-2">
                  {level.elements.map((element) => (
                    <li key={element.id} className="grid justify-items-start gap-2 border-t border-club-line pt-3 first:border-t-0 first:pt-0">
                      <div className="flex w-full items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{element.name}</p>
                          <p className="text-[15px] text-club-soft">
                            {apparatusLabel(element.apparatus)}
                            {element.required ? "" : ", opcional"}
                            {element.state.status === "achieved" && element.state.achievedOn
                              ? `, ${formatDate(element.state.achievedOn)}`
                              : ""}
                            {element.state.evaluatedByName && element.state.status !== "not_started"
                              ? `, ${element.state.evaluatedByName}`
                              : ""}
                          </p>
                        </div>
                        {renderElementActions ? null : <ElementStatusChip status={element.state.status} />}
                      </div>
                      {renderElementActions ? renderElementActions(element, level) : null}
                    </li>
                  ))}
                </ul>
              )}
              {level.passed && diplomaHrefFor ? (
                <a href={diplomaHrefFor(level.passed.id)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" target="_blank" rel="noreferrer">
                  Ver diploma de «{level.name}»
                </a>
              ) : null}
              {renderLevelActions ? renderLevelActions(level) : null}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
