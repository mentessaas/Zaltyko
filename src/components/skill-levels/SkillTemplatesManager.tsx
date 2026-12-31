"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubIcon } from "@/components/club/ClubIcon";
import { ClubNotice } from "@/components/club/ClubNotice";
import { ClubButton } from "@/components/club/controls";
import { StageHeader } from "@/components/club/EmptyStage";
import { Leotard } from "@/components/club/Leotard";
import { fieldClass } from "@/components/club/schedule/fields";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";

import {
  apparatusLabel,
  CATALOG_LINK_APPARATUS_MISMATCH_LABEL,
  DESCRIPTION_MAX,
  ELEMENT_NAME_MAX,
  GENERAL_APPARATUS_LABEL,
  LEVEL_NAME_MAX,
  MAX_ELEMENTS_PER_LEVEL,
  MAX_LEVELS_PER_TEMPLATE,
  SKILL_APPARATUS_BY_DISCIPLINE,
  SKILL_DISCIPLINES,
  skillDisciplineLabels,
  TEMPLATE_NAME_MAX,
  templateCatalogLinkLabels,
  type SkillApparatus,
  type SkillDiscipline,
  type SkillTemplateSummary,
  type SkillTemplatesListView,
  type SkillTemplateView,
  type TemplateCatalogLink,
} from "@/modules/skill-levels/domain/skill-levels";

import { CatalogElementPicker } from "@/components/element-library/CatalogElementPicker";

import {
  fetchTemplate,
  fetchTemplates,
  newClientRequestId,
  postTemplate,
  putTemplate,
  SKILL_UNAVAILABLE_MESSAGE,
  type CreateTemplateBody,
  type SkillScope,
} from "./skill-levels-client";

type ListState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; data: SkillTemplatesListView };

/** A group of this site, to say what its gymnasts can do. */
export interface LevelsGroup {
  id: string;
  name: string;
  href: string;
  look: LeotardLook | null;
}

function Alert({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="font-semibold text-club-due">
      {children}
    </p>
  ) : null;
}

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

/**
 * The levels of the club. With them chosen, what is done every day is saying what a group can do: that comes first. Choosing
 * them is done once: from the federation, from an example or from nothing. Everything goes through the API, which asks for
 * direction, administration or coordination to write.
 */
export function SkillTemplatesManager({
  organizationId,
  locationId,
  groups = [],
  libraryHref = null,
}: {
  organizationId: string;
  locationId: string;
  groups?: readonly LevelsGroup[];
  libraryHref?: string | null;
}) {
  const scope: SkillScope = { organizationId, locationId };
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const current = ++sequence.current;
    const result = await fetchTemplates({ organizationId, locationId }, true);
    if (current !== sequence.current) return;
    if (result.status === "ok") setState({ status: "ready", data: result.data });
    else if (result.status === "unavailable") setState({ status: "unavailable" });
    else setState({ status: "error", message: result.message });
  }, [organizationId, locationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const library = libraryHref ? (
    <ClubButton asChild tone="ghost" className="max-sm:px-0">
      <Link href={libraryHref} className="underline">
        Ver los elementos
      </Link>
    </ClubButton>
  ) : null;

  if (state.status !== "ready") {
    return (
      <>
        <StageHeader of="gimnastas" title="Niveles" />
        <div className="mt-5 grid justify-items-start gap-3">
          {state.status === "loading" ? (
            <p className="text-club-soft" role="status">
              Un momento…
            </p>
          ) : state.status === "unavailable" ? (
            <p>{SKILL_UNAVAILABLE_MESSAGE}</p>
          ) : (
            <>
              <Alert>{state.message}</Alert>
              <ClubButton tone="soft" onClick={() => void load()}>
                Volver a intentarlo
              </ClubButton>
            </>
          )}
        </div>
      </>
    );
  }

  const { data } = state;
  const writable = data.canManage && !data.readOnly;
  const active = data.templates.filter(({ archived }) => !archived);
  const shown = showArchived ? data.templates : active;

  if (editingId) {
    return (
      <TemplateEditor
        scope={scope}
        templateId={editingId}
        writable={writable}
        onClose={async (message) => {
          setEditingId(null);
          if (message) setNotice(message);
          await load();
        }}
      />
    );
  }

  async function setArchived(template: SkillTemplateSummary, archived: boolean) {
    setError("");
    setNotice("");
    const full = await fetchTemplate(scope, template.id);
    if (full.status !== "ok") {
      setError(full.status === "error" ? full.message : SKILL_UNAVAILABLE_MESSAGE);
      return;
    }
    const result = await putTemplate(scope, template.id, {
      expectedRevision: full.data.revision,
      name: full.data.name,
      description: full.data.description,
      archived,
      levels: full.data.levels.map((level) => ({
        id: level.id,
        name: level.name,
        description: level.description,
        elements: level.elements.map((element) => ({
          id: element.id,
          name: element.name,
          apparatus: element.apparatus,
          description: element.description,
          required: element.required,
        })),
      })),
    });
    if (result.status === "ok") {
      setNotice(archived ? `«${template.name}» ya no se usa. Lo que apuntaste se guarda.` : `«${template.name}» vuelve a usarse.`);
      await load();
    } else {
      setError(result.status === "error" ? result.message : SKILL_UNAVAILABLE_MESSAGE);
    }
  }

  return (
    <>
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
      {active.length ? (
        <StageHeader of="gimnastas" title={groups.length ? "¿A qué grupo miras hoy?" : "Los niveles de tu club"}>
          <p className="mt-2 max-w-[44ch] text-lg leading-snug">
            {groups.length ? "Tócalo y apunta lo que ya les sale." : "Cuando tengas grupos, aquí apuntas lo que le sale a cada gimnasta."}
          </p>
          {library ? <div className="mt-3">{library}</div> : null}
        </StageHeader>
      ) : (
        <StageHeader of="gimnastas" title={writable ? "Elige los niveles de tu club" : "Tu club no tiene niveles todavía"}>
          <p className="mt-2 max-w-[46ch] text-lg leading-snug">
            {writable
              ? "Se eligen una vez y valen para todos los grupos. Después apuntas lo que le sale a cada gimnasta."
              : data.readOnly
                ? "Tu club pasa de lo que incluye su plan. Hasta arreglarlo no se pueden elegir."
                : "Los elige la dirección, una vez para todos los grupos."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {writable ? <ClubButton onClick={() => setChoosing(true)}>Elegir los niveles</ClubButton> : null}
            {library}
          </div>
        </StageHeader>
      )}
      {error ? (
        <div className="mt-5">
          <Alert>{error}</Alert>
        </div>
      ) : null}

      {active.length && groups.length ? (
        <ul aria-label="Grupos" className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <li key={group.id}>
              <Link href={group.href} className="flex min-h-[72px] items-center gap-4 rounded-2xl bg-club-fill px-4 py-3 text-[17px] font-semibold hover:bg-club-fill-2">
                {group.look ? <Leotard look={group.look} className="w-10 shrink-0" /> : null}
                <span className="min-w-0 flex-1 break-words">{group.name}</span>
                <ClubIcon name="siguiente" className="-rotate-90 shrink-0 text-club-soft" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {shown.length ? (
        <section aria-labelledby="skills-own-title" className="mt-10">
          <h2 id="skills-own-title" className="mb-1 text-2xl font-bold">
            Los niveles que usas
          </h2>
          {data.readOnly ? <p className="mb-2">Tu club pasa de lo que incluye su plan: se pueden mirar, pero no cambiar.</p> : null}
          <ul>
            {shown.map((template) => (
              <li key={template.id} className="flex min-h-[72px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-club-line py-3 first:border-0">
                <p className="min-w-[200px] flex-1">
                  <b className="block break-words text-[17px] font-semibold leading-snug">{template.name}</b>
                  <span className="block text-[15px] text-club-soft">
                    {skillDisciplineLabels[template.discipline]}, {count(template.levelCount, "nivel", "niveles")} y{" "}
                    {count(template.elementCount, "elemento", "elementos")}
                    {template.archived ? ". Ya no se usa" : ""}
                  </span>
                  {template.sourceLabel ? <span className="block text-[15px] text-club-soft">{template.sourceLabel}</span> : null}
                </p>
                <span className="flex flex-wrap gap-1">
                  <ClubButton tone="soft" aria-label={`${writable && !template.archived ? "Cambiar" : "Ver"} ${template.name}`} onClick={() => setEditingId(template.id)}>
                    {writable && !template.archived ? "Cambiar" : "Ver"}
                  </ClubButton>
                  {writable ? (
                    <ClubButton
                      tone="ghost"
                      className="font-medium text-club-soft"
                      aria-label={`${template.archived ? "Volver a usar" : "Dejar de usar"} ${template.name}`}
                      onClick={() => void setArchived(template, !template.archived)}
                    >
                      {template.archived ? "Volver a usar" : "Dejar de usar"}
                    </ClubButton>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="mt-4 flex flex-wrap items-center gap-2">
        {writable && active.length ? (
          <ClubButton tone="soft" onClick={() => setChoosing(true)}>
            Añadir otros niveles
          </ClubButton>
        ) : null}
        {active.length < data.templates.length ? (
          <ClubButton tone="ghost" className="font-medium text-club-soft max-sm:px-0" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "Ver solo los que usas" : "Ver también los que ya no usas"}
          </ClubButton>
        ) : null}
      </p>

      <ClubDialog open={choosing && writable} onClose={() => setChoosing(false)} label="Elegir los niveles" className="m-auto max-h-[calc(100dvh-24px)]">
        <CreateTemplateForm
          scope={scope}
          data={data}
          onClose={() => setChoosing(false)}
          onCreated={async (message, newId) => {
            setChoosing(false);
            setNotice(message);
            await load();
            setEditingId(newId);
          }}
        />
      </ClubDialog>
    </>
  );
}

type Source = "federation" | "starter" | "blank" | "copy";

/** One choice of a list: its name, and what it is. */
function Choice({ name, checked, onChange, title, children }: { name: string; checked: boolean; onChange: () => void; title: string; children?: ReactNode }) {
  return (
    <label className="flex min-h-[60px] cursor-pointer items-start gap-3 rounded-2xl bg-club-fill px-4 py-3 has-[:checked]:shadow-[inset_0_0_0_2px_var(--club-ink)]">
      <input type="radio" name={name} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--club-go)]" checked={checked} onChange={onChange} />
      <span className="min-w-0">
        <span className="block break-words font-semibold">{title}</span>
        {children ? <span className="block text-[15px] text-club-soft">{children}</span> : null}
      </span>
    </label>
  );
}

function CreateTemplateForm({
  scope,
  data,
  onClose,
  onCreated,
}: {
  scope: SkillScope;
  data: SkillTemplatesListView;
  onClose: () => void;
  onCreated: (message: string, templateId: string) => Promise<void>;
}) {
  const federationTemplates = data.federationTemplates ?? [];
  const activeTemplates = data.templates.filter((entry) => !entry.archived);
  const [source, setSource] = useState<Source>(federationTemplates.length ? "federation" : data.starters.length ? "starter" : "blank");
  const [starterKey, setStarterKey] = useState(data.starters[0]?.key ?? "");
  const [federationTemplateKey, setFederationTemplateKey] = useState(federationTemplates[0]?.key ?? "");
  const [copyId, setCopyId] = useState(activeTemplates[0]?.id ?? "");
  const [discipline, setDiscipline] = useState<SkillDiscipline>("artistic_female");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(newClientRequestId());
  const id = useId();
  const needsName = source === "blank" || source === "copy";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const own = name.trim();
    if (needsName && own.length < 2) return setError("Ponles un nombre.");
    const body: CreateTemplateBody =
      source === "blank"
        ? { source, discipline, name: own }
        : source === "copy"
          ? { source, templateId: copyId, name: own }
          : source === "starter"
            ? { source, starterKey, name: own || null }
            : { source, federationTemplateKey, name: own || null };
    setBusy(true);
    setError("");
    const result = await postTemplate(scope, { ...body, clientRequestId: requestId.current });
    setBusy(false);
    if (result.status === "ok") {
      requestId.current = newClientRequestId();
      setName("");
      await onCreated("Ya los tienes. Míralos y cambia lo que quieras.", result.data.id);
    } else {
      setError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
    }
  }

  const choice = (value: Source, title: string) => (
    <button
      type="button"
      aria-pressed={source === value}
      disabled={busy}
      onClick={() => setSource(value)}
      className="min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
    >
      {title}
    </button>
  );
  return (
    <form onSubmit={submit} aria-label="Elegir los niveles" className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="text-[28px] font-bold">¿Cuáles usa tu club?</h2>
      <div role="group" aria-label="De dónde salen" className="flex flex-wrap gap-1.5">
        {federationTemplates.length ? choice("federation", "Los de la RFEG") : null}
        {data.starters.length ? choice("starter", "Un ejemplo") : null}
        {choice("blank", "Los míos, desde cero")}
        {activeTemplates.length ? choice("copy", "Copiar unos que tengo") : null}
      </div>

      {source === "federation" ? (
        <fieldset disabled={busy} className="grid min-w-0 gap-2">
          <legend className="sr-only">Programa de la RFEG</legend>
          {federationTemplates.map((template) => (
            <Choice key={template.key} name={`${id}-federation`} title={template.name} checked={federationTemplateKey === template.key} onChange={() => setFederationTemplateKey(template.key)}>
              {skillDisciplineLabels[template.discipline]}, {count(template.levelCount, "nivel", "niveles")}. Fuente: RFEG,{" "}
              {template.description.match(/Programa técnico[^;]*/)?.[0] ?? "programa técnico"}
            </Choice>
          ))}
          <p className="text-club-soft">Es una copia que puedes cambiar. Antes de competir, mira el documento oficial: Zaltyko no está afiliado a la RFEG.</p>
        </fieldset>
      ) : null}
      {source === "starter" ? (
        <fieldset disabled={busy} className="grid min-w-0 gap-2">
          <legend className="sr-only">Ejemplo</legend>
          {data.starters.map((starter) => (
            <Choice key={starter.key} name={`${id}-starter`} title={starter.name} checked={starterKey === starter.key} onChange={() => setStarterKey(starter.key)}>
              {skillDisciplineLabels[starter.discipline]}, {count(starter.levelCount, "nivel", "niveles")} y {count(starter.elementCount, "elemento", "elementos")}
            </Choice>
          ))}
          <p className="text-club-soft">Lo ha hecho Zaltyko para empezar: no es el programa de ninguna federación. Cámbialo a tu manera.</p>
        </fieldset>
      ) : null}
      {source === "blank" ? (
        <label className="grid gap-1.5 font-semibold">
          Para quién
          <select className={fieldClass} value={discipline} disabled={busy} onChange={(event) => setDiscipline(event.target.value as SkillDiscipline)}>
            {SKILL_DISCIPLINES.map((entry) => (
              <option key={entry} value={entry}>
                {skillDisciplineLabels[entry]}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {source === "copy" ? (
        <label className="grid gap-1.5 font-semibold">
          Cuáles copias
          <select className={fieldClass} value={copyId} disabled={busy} onChange={(event) => setCopyId(event.target.value)}>
            {activeTemplates.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="grid gap-1.5 font-semibold">
        {needsName ? "Cómo se llaman" : "Otro nombre, si quieres"}
        <input
          className={fieldClass}
          value={name}
          maxLength={TEMPLATE_NAME_MAX}
          disabled={busy}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
      </label>
      <Alert>{error}</Alert>
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Usar estos"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}

/* ------------------------------------------------------------------------ */
/* Editor                                                                    */
/* ------------------------------------------------------------------------ */

type DraftElement = {
  key: string;
  id: string | null;
  name: string;
  apparatus: SkillApparatus | null;
  description: string | null;
  required: boolean;
  /** Enlace con la biblioteca que se ve ahora (o null). */
  catalogLink: TemplateCatalogLink | null;
  /** Solo si cambió se manda `catalogElementId`; si no, el servidor conserva el guardado. */
  linkChanged: boolean;
};
type DraftLevel = { key: string; id: string | null; name: string; description: string | null; elements: DraftElement[] };

function toDraft(template: SkillTemplateView): DraftLevel[] {
  return template.levels.map((level) => ({
    key: level.id,
    id: level.id,
    name: level.name,
    description: level.description,
    elements: level.elements.map((element) => ({
      key: element.id,
      id: element.id,
      name: element.name,
      apparatus: element.apparatus,
      description: element.description,
      required: element.required,
      catalogLink: element.catalogLink ?? null,
      linkChanged: false,
    })),
  }));
}

/** Aparato que comparten todos los elementos del nivel, para abrir el selector ya filtrado. */
function levelApparatus(level: DraftLevel): SkillApparatus | null {
  const apparatus = new Set(level.elements.map((element) => element.apparatus));
  return apparatus.size === 1 ? ([...apparatus][0] ?? null) : null;
}

function move<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item!);
  return copy;
}

function TemplateEditor({
  scope,
  templateId,
  writable,
  onClose,
}: {
  scope: SkillScope;
  templateId: string;
  writable: boolean;
  onClose: (message?: string) => Promise<void>;
}) {
  const [template, setTemplate] = useState<SkillTemplateView | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [levels, setLevels] = useState<DraftLevel[]>([]);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerLevel, setPickerLevel] = useState<number | null>(null);
  /** One level open, and in it one element: the rest are names. */
  const [openLevel, setOpenLevel] = useState<string | null>(null);
  const [openElement, setOpenElement] = useState<string | null>(null);
  const nameId = useId();
  const descId = useId();

  const load = useCallback(async () => {
    const result = await fetchTemplate(scope, templateId);
    if (result.status === "ok") {
      setTemplate(result.data);
      setName(result.data.name);
      setDescription(result.data.description ?? "");
      setLevels(toDraft(result.data));
      setOpenLevel((current) => current ?? result.data.levels[0]?.id ?? null);
      setLoadError("");
    } else {
      setLoadError(result.status === "error" ? result.message : SKILL_UNAVAILABLE_MESSAGE);
    }
  }, [scope, templateId]);

  useEffect(() => {
    void load();
    // scope es estable por valor (organizationId y locationId).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  if (loadError) {
    return (
      <div className="grid justify-items-start gap-3">
        <Alert>{loadError}</Alert>
        <ClubButton tone="soft" onClick={() => void onClose()}>
          Volver a los niveles
        </ClubButton>
      </div>
    );
  }
  if (!template) {
    return (
      <p className="text-club-soft" role="status">
        Un momento…
      </p>
    );
  }

  const discipline = template.discipline;
  const apparatusOptions = SKILL_APPARATUS_BY_DISCIPLINE[discipline] as readonly SkillApparatus[];
  const editable = writable && !template.archived;
  // La API solo lo indica con la biblioteca activa y una disciplina con catálogo.
  const libraryEditable = editable && template.libraryAvailable;

  function updateLevel(index: number, patch: Partial<DraftLevel>) {
    setLevels((list) => list.map((level, i) => (i === index ? { ...level, ...patch } : level)));
  }
  function updateElement(levelIndex: number, elementIndex: number, patch: Partial<DraftElement>) {
    setLevels((list) =>
      list.map((level, i) =>
        i === levelIndex
          ? { ...level, elements: level.elements.map((element, j) => (j === elementIndex ? { ...element, ...patch } : element)) }
          : level
      )
    );
  }

  async function save(archived: boolean) {
    if (busy || !template) return;
    setBusy(true);
    setSaveError("");
    const result = await putTemplate(scope, template.id, {
      expectedRevision: template.revision,
      name: name.trim(),
      description: description.trim() ? description.trim() : null,
      archived,
      levels: levels.map((level) => ({
        id: level.id,
        name: level.name.trim(),
        description: level.description,
        elements: level.elements.map((element) => ({
          id: element.id,
          name: element.name.trim(),
          apparatus: element.apparatus,
          description: element.description,
          required: element.required,
          ...(element.linkChanged ? { catalogElementId: element.catalogLink?.id ?? null } : {}),
        })),
      })),
    });
    setBusy(false);
    if (result.status === "ok") {
      await onClose(archived ? `«${name.trim()}» ya no se usa. Lo que apuntaste se guarda.` : `«${name.trim()}», guardado.`);
    } else {
      setSaveError(result.status === "unavailable" ? SKILL_UNAVAILABLE_MESSAGE : result.message);
    }
  }

  const problems = levels.filter((level) => level.name.trim().length === 0 || level.elements.some((element) => element.name.trim().length === 0));

  return (
    <>
      <ClubButton tone="ghost" className="px-0 text-club-soft" onClick={() => void onClose()}>
        <ClubIcon name="siguiente" className="rotate-90" />
        Volver a los niveles
      </ClubButton>
      <h1 className="mb-1 mt-1 break-words text-[31px] font-bold lg:text-[40px]">{name || "Tus niveles"}</h1>
      <p className="text-club-soft">
        {skillDisciplineLabels[discipline]}. {editable ? "Toca un nivel para ver sus elementos. Lo que quites no borra lo que ya apuntaste." : template.archived ? "Ya no se usan: vuelve a usarlos desde la lista para cambiarlos." : "Solo se pueden mirar."}
      </p>
      {template.sourceLabel ? <p className="mt-1 text-club-soft">{template.sourceLabel.replace(/\.+$/, "")}. Antes de competir, mira el documento oficial de la RFEG.</p> : null}

      <ol className="mt-5 grid gap-2.5">
        {levels.map((level, levelIndex) => {
          const isOpen = openLevel === level.key;
          return (
            <li key={level.key} className="rounded-[26px] border border-club-line">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  setOpenLevel(isOpen ? null : level.key);
                  setOpenElement(null);
                }}
                className="flex min-h-[68px] w-full items-center gap-4 px-5 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <b className="block break-words font-club-display text-xl font-bold leading-tight">{level.name || `Nivel ${levelIndex + 1}`}</b>
                  <span className="text-club-soft">{count(level.elements.length, "elemento", "elementos")}</span>
                </span>
                <ClubIcon name="siguiente" className={isOpen ? "shrink-0 rotate-180 text-club-soft" : "shrink-0 text-club-soft"} />
              </button>
              {isOpen ? (
                <div className="grid gap-3 px-5 pb-5">
                  {editable ? (
                    <label className="grid gap-1.5 font-semibold">
                      Nombre del nivel
                      <input
                        className={fieldClass}
                        value={level.name}
                        maxLength={LEVEL_NAME_MAX}
                        onChange={(event) => updateLevel(levelIndex, { name: event.target.value })}
                      />
                    </label>
                  ) : null}
                  <ul>
                    {level.elements.map((element, elementIndex) => {
                      const link = element.catalogLink;
                      const label = element.name || "el elemento";
                      const warnings = [
                        ...(link && link.status !== "current" ? [templateCatalogLinkLabels[link.status]] : []),
                        ...(link?.apparatusMismatch ? [CATALOG_LINK_APPARATUS_MISMATCH_LABEL] : []),
                      ];
                      const editing = editable && openElement === element.key;
                      return (
                        <li key={element.key} className="border-t border-club-line py-2 first:border-0">
                          <div className="flex min-h-[52px] items-center gap-3">
                            <p className="min-w-0 flex-1">
                              <b className="block break-words font-semibold">{element.name || "Sin nombre"}</b>
                              <span className="block text-[15px] text-club-soft">
                                {[apparatusLabel(element.apparatus), element.required ? "" : "opcional", link?.status === "current" ? templateCatalogLinkLabels.current.toLowerCase() : ""].filter(Boolean).join(", ")}
                              </span>
                              {element.description?.startsWith("Fuente: RFEG,") ? <span className="block break-words text-[15px] text-club-soft">{element.description}</span> : null}
                              {warnings.map((text) => (
                                <span key={text} className="block text-[15px] font-semibold">
                                  {text}
                                </span>
                              ))}
                            </p>
                            {editable ? (
                              <ClubButton
                                tone="ghost"
                                className="font-medium text-club-soft"
                                aria-expanded={editing}
                                aria-label={editing ? `Listo: ${label}` : `Cambiar ${label}`}
                                onClick={() => setOpenElement(editing ? null : element.key)}
                              >
                                {editing ? "Listo" : "Cambiar"}
                              </ClubButton>
                            ) : null}
                          </div>
                          {editing ? (
                            <div className="mb-2 mt-1 grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
                              <label className="grid gap-1.5 font-semibold">
                                Elemento
                                <input
                                  autoFocus={!element.name}
                                  className={fieldClass}
                                  value={element.name}
                                  maxLength={ELEMENT_NAME_MAX}
                                  onChange={(event) => updateElement(levelIndex, elementIndex, { name: event.target.value })}
                                />
                              </label>
                              <label className="grid gap-1.5 font-semibold">
                                Aparato
                                <select
                                  className={fieldClass}
                                  value={element.apparatus ?? ""}
                                  // In rhythmic an element is of the body: any apparatus will do, but one.
                                  disabled={libraryEditable && link !== null && discipline !== "rhythmic"}
                                  onChange={(event) =>
                                    updateElement(levelIndex, elementIndex, { apparatus: (event.target.value || null) as SkillApparatus | null })
                                  }
                                >
                                  {discipline === "rhythmic" && link ? null : <option value="">{GENERAL_APPARATUS_LABEL}</option>}
                                  {apparatusOptions.map((apparatus) => (
                                    <option key={apparatus} value={apparatus}>
                                      {apparatusLabel(apparatus)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                                <input
                                  type="checkbox"
                                  className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
                                  checked={element.required}
                                  onChange={(event) => updateElement(levelIndex, elementIndex, { required: event.target.checked })}
                                />
                                Hace falta para pasar de nivel
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {libraryEditable && link?.replacementId ? (
                                  <ClubButton
                                    tone="soft"
                                    aria-label={`Actualizar enlace de ${label}`}
                                    onClick={() =>
                                      updateElement(levelIndex, elementIndex, {
                                        catalogLink: { id: link.replacementId!, name: link.name, status: "current", replacementId: null, apparatusMismatch: false },
                                        linkChanged: true,
                                      })
                                    }
                                  >
                                    Usar el nuevo de la biblioteca
                                  </ClubButton>
                                ) : null}
                                {libraryEditable && link ? (
                                  <ClubButton
                                    tone="soft"
                                    aria-label={`Quitar enlace de ${label}`}
                                    onClick={() => updateElement(levelIndex, elementIndex, { catalogLink: null, linkChanged: true })}
                                  >
                                    Soltarlo de la biblioteca
                                  </ClubButton>
                                ) : null}
                                <ClubButton
                                  tone="soft"
                                  disabled={elementIndex === 0}
                                  aria-label={`Subir ${label}`}
                                  onClick={() => updateLevel(levelIndex, { elements: move(level.elements, elementIndex, -1) })}
                                >
                                  Subir
                                </ClubButton>
                                <ClubButton
                                  tone="soft"
                                  disabled={elementIndex === level.elements.length - 1}
                                  aria-label={`Bajar ${label}`}
                                  onClick={() => updateLevel(levelIndex, { elements: move(level.elements, elementIndex, 1) })}
                                >
                                  Bajar
                                </ClubButton>
                                <ClubButton
                                  tone="ghost"
                                  className="font-medium text-club-due"
                                  aria-label={`Quitar ${label}`}
                                  onClick={() => updateLevel(levelIndex, { elements: level.elements.filter((_, at) => at !== elementIndex) })}
                                >
                                  Quitar
                                </ClubButton>
                              </div>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {editable ? (
                    <>
                      <p className="flex flex-wrap gap-2">
                        {libraryEditable ? (
                          <ClubButton tone="soft" disabled={level.elements.length >= MAX_ELEMENTS_PER_LEVEL} onClick={() => setPickerLevel(levelIndex)}>
                            Añadir de la biblioteca
                          </ClubButton>
                        ) : null}
                        <ClubButton
                          tone="soft"
                          disabled={level.elements.length >= MAX_ELEMENTS_PER_LEVEL}
                          onClick={() => {
                            const key = crypto.randomUUID();
                            updateLevel(levelIndex, {
                              elements: [
                                ...level.elements,
                                { key, id: null, name: "", apparatus: null, description: null, required: true, catalogLink: null, linkChanged: false },
                              ],
                            });
                            setOpenElement(key);
                          }}
                        >
                          Escribir uno
                        </ClubButton>
                      </p>
                      <p className="flex flex-wrap gap-1 text-club-soft">
                        <ClubButton
                          tone="ghost"
                          disabled={levelIndex === 0}
                          aria-label={`Subir el nivel ${level.name}`}
                          onClick={() => setLevels((list) => move(list, levelIndex, -1))}
                        >
                          Subir nivel
                        </ClubButton>
                        <ClubButton
                          tone="ghost"
                          disabled={levelIndex === levels.length - 1}
                          aria-label={`Bajar el nivel ${level.name}`}
                          onClick={() => setLevels((list) => move(list, levelIndex, 1))}
                        >
                          Bajar nivel
                        </ClubButton>
                        <ClubButton
                          tone="ghost"
                          disabled={levels.length === 1}
                          aria-label={`Quitar el nivel ${level.name}`}
                          onClick={() => setLevels((list) => list.filter((_, at) => at !== levelIndex))}
                        >
                          Quitar nivel
                        </ClubButton>
                      </p>
                    </>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {editable ? (
        <>
          <ClubButton
            tone="soft"
            className="mt-3"
            disabled={levels.length >= MAX_LEVELS_PER_TEMPLATE}
            onClick={() => {
              const key = crypto.randomUUID();
              setLevels((list) => [...list, { key, id: null, name: `Nivel ${list.length + 1}`, description: null, elements: [] }]);
              setOpenLevel(key);
              setOpenElement(null);
            }}
          >
            Añadir un nivel
          </ClubButton>
          <details className="mt-6 rounded-[26px] border border-club-line px-5">
            <summary className="flex min-h-14 cursor-pointer items-center font-semibold">Cambiar cómo se llaman</summary>
            <div className="grid gap-4 pb-5 sm:grid-cols-2">
              <label className="grid gap-1.5 font-semibold">
                Nombre
                <input className={fieldClass} value={name} maxLength={TEMPLATE_NAME_MAX} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="grid gap-1.5 font-semibold">
                Algo más, si quieres
                <input
                  className={fieldClass}
                  value={description}
                  maxLength={DESCRIPTION_MAX}
                  disabled={Boolean(template.sourceLabel)}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
            </div>
          </details>
          <div className="sticky bottom-[calc(var(--club-tabs-height,0px)+10px)] z-20 mt-6 grid gap-2 rounded-[22px] bg-club-bg p-3 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030]">
            {problems.length ? <p className="font-semibold text-club-due">Falta algún nombre en {problems.map((level) => level.name || "un nivel").join(", ")}.</p> : null}
            <Alert>{saveError}</Alert>
            <p className="flex flex-wrap gap-2">
              <ClubButton disabled={busy || problems.length > 0} onClick={() => void save(false)}>
                {busy ? "Guardando…" : "Guardar"}
              </ClubButton>
              <ClubButton tone="ghost" className="font-medium text-club-soft" disabled={busy} onClick={() => void save(true)}>
                Dejar de usarlos
              </ClubButton>
            </p>
          </div>
        </>
      ) : null}

      {libraryEditable && pickerLevel !== null && levels[pickerLevel] ? (
        <CatalogElementPicker
          organizationId={scope.organizationId}
          locationId={scope.locationId}
          discipline={discipline}
          apparatus={levelApparatus(levels[pickerLevel]!)}
          onClose={() => setPickerLevel(null)}
          onSelect={(picked) => {
            const levelIndex = pickerLevel;
            const key = crypto.randomUUID();
            setPickerLevel(null);
            setOpenElement(key);
            setLevels((list) =>
              list.map((level, i) =>
                i === levelIndex && level.elements.length < MAX_ELEMENTS_PER_LEVEL
                  ? {
                      ...level,
                      elements: [
                        ...level.elements,
                        {
                          key,
                          id: null,
                          // El nombre de la academia exige 2 caracteres: si el corto no llega, el largo.
                          name: picked.shortName.trim().length >= 2 ? picked.shortName : picked.name,
                          apparatus: discipline === "rhythmic" ? (levelApparatus(level) ?? picked.apparatus) : picked.apparatus,
                          description: null,
                          required: true,
                          catalogLink: {
                            id: picked.id,
                            name: picked.name,
                            status: "current",
                            replacementId: null,
                            apparatusMismatch: false,
                          },
                          linkChanged: true,
                        },
                      ],
                    }
                  : level
              )
            );
          }}
        />
      ) : null}
    </>
  );
}
