"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { resolveLeotards, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { keepListFees } from "@/lib/club-ui/list-fees";
import { ClubRequestError, clubRequest, commandKey, errorText } from "@/lib/club-ui/request";

import { ClubDialog } from "../ClubDialog";
import { ClubButton, GroupChip } from "../controls";
import { Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import {
  addToList,
  groupName,
  groupNames,
  guessProgram,
  many,
  plain,
  readList,
  toTable,
  unusedColumns,
  type Left,
  type ListRow,
  type ReadLine,
} from "./list";
import { SetupActions, SetupFrame } from "./SetupFrame";

interface ListStepProps {
  organizationId: string;
  clubName: string;
  /** Where they can train. Only asked when there are several. */
  sites: Array<{ id: string; name: string }>;
  /** What the club trains first goes first. */
  programs: Array<{ id: string; name: string }>;
  /** The club already has groups: the timetable can be next without a new list. */
  hasGroups: boolean;
  /** Gymnasts already saved: she comes back to bring the ones left. */
  already: number;
  /** Leotards can be stored in this environment. */
  canDress: boolean;
  /** One of the first clubs of the waiting list: six months of Club instead of thirty days. */
  firstClub?: boolean;
}

interface Preview {
  rows: ReadLine[];
  headers?: string[];
  mapping: Record<string, number | null>;
  fees?: { header: number; byRow: Record<number, string> };
  previewToken: string;
  canConfirm: boolean;
  plan: { current: number; limit: number | null };
}

const API = "/api/v1/owner/athlete-import";
const TRIAL = "/api/v1/owner/saas/trial/start";
const NO_LOOK = resolveLeotards([{ id: "none" }]).get("none")!;

/** Her list as she has it. The server reads it, she corrects it on the rack, and only then it is saved. */
export function ListStep({ organizationId, clubName, sites, programs, hasGroups, already, canDress, firstClub = false }: ListStepProps) {
  const router = useRouter();
  const [text, setText] = useState("");
  /** The box is open: at first, and when she wants to paste more. */
  const [pasting, setPasting] = useState(true);
  const [list, setList] = useState<ReturnType<typeof readList>>({ rows: [], left: [], notes: [] });
  const [plan, setPlan] = useState<Preview["plan"]>({ current: 0, limit: null });
  const [siteId, setSiteId] = useState(sites.length === 1 ? sites[0]!.id : null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [informed, setInformed] = useState(false);
  /** Columns of what she pasted that are not kept. */
  const [unused, setUnused] = useState<string | null>(null);
  /** Until when the bigger plan started here lasts, as the server says it. */
  const [trying, setTrying] = useState<string | null>(null);
  const [busy, setBusy] = useState<"read" | "save" | "trial" | null>(null);
  const [error, setError] = useState("");
  /** Saved, but some were refused at the last moment: said before going on. */
  const [refused, setRefused] = useState<{ saved: number; rows: Left[] } | null>(null);
  const keys = useRef(new Map<string, string>());
  /** A confirmation whose answer was lost: it is repeated as it was, not read again. */
  const sent = useRef<{ table: string; mapping: object; previewToken: string } | null>(null);

  const { rows, left, notes } = list;
  const names = groupNames(rows);
  const looks = useMemo(
    () => resolveLeotards(groupNames(rows).flatMap((name) => (name ? [{ id: plain(name) }] : []))),
    [rows]
  );
  const lookOf = (name: string) => looks.get(plain(name));
  const kid = rows.find(({ id }) => id === chosen) ?? null;
  const loose = rows.filter(({ group }) => !group).length;
  const over = plan.limit !== null && plan.current + rows.length > plan.limit;
  const query = new URLSearchParams({ organizationId });
  const goToWeek = () => router.push(`/owner/setup?${query}&paso=horario`);
  const setRows = (next: (rows: ListRow[]) => ListRow[]) => setList((all) => ({ ...all, rows: next(all.rows) }));
  const keyFor = (body: string) => {
    if (!keys.current.has(body)) keys.current.set(body, commandKey("club-setup"));
    return keys.current.get(body)!;
  };

  async function recognise(value: string) {
    if (busy || !value.trim()) return;
    setBusy("read");
    setError("");
    try {
      const body = new FormData();
      body.set("text", value);
      const preview = await clubRequest<Preview>(`${API}/preview?${query}`, { method: "POST", body });
      const next = addToList(list, readList(preview.rows, preview.fees?.byRow));
      setList(next);
      setPlan(preview.plan);
      setUnused(unusedColumns(preview.headers ?? [], preview.mapping, preview.fees?.header));
      if (next.rows.length) {
        setText("");
        setPasting(false);
      }
      // Another list is another declaration.
      setInformed(false);
      if (!next.rows.length && !next.left.length) {
        setError("No reconocemos ningún nombre. Escribe uno por línea, con su grupo detrás de una coma.");
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(null);
    }
  }

  /** The month without paying that the sign-up promises, asked for where it is needed: her list stays as it is. */
  async function startTrial() {
    if (busy) return;
    setBusy("trial");
    setError("");
    try {
      const body = JSON.stringify({ organizationId });
      const { endsAt } = await clubRequest<{ endsAt: string }>(TRIAL, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": keyFor(`${TRIAL} ${body}`) }, body });
      setPlan((now) => ({ ...now, limit: null }));
      setTrying(new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date(endsAt)));
    } catch (cause) {
      setError(errorText(cause));
    }
    setBusy(null);
  }

  async function createGroups(locationId: string) {
    // Read now, not when the page opened: another tab or an earlier try may have created some.
    const { groups } = await clubRequest<{ groups: Array<{ name: string }> }>(`/api/v1/owner/groups?${query}`);
    const known = new Set(groups.map(({ name }) => plain(name)));
    for (const name of names) {
      if (!name || known.has(plain(name))) continue;
      const body = JSON.stringify({
        organizationId,
        locationId,
        programId: guessProgram(name, programs),
        name,
        capacity: null,
      });
      const { id } = await clubRequest<{ id: string }>("/api/v1/owner/groups", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": keyFor(body) },
        body,
      });
      const look = lookOf(name);
      if (canDress && look) {
        // Only how it looks: it can be chosen again in Club, so it never stops the list.
        await clubRequest(`/api/v1/owner/groups/${id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json", "idempotency-key": commandKey("club-setup") },
          body: JSON.stringify({ organizationId, leotard: { color: look.color.base, cut: look.cut.id } }),
        }).catch(() => undefined);
      }
    }
  }

  /** Each thing is asked once: trying again goes on from where it stopped. */
  async function save() {
    if (busy) return;
    if (!names.some(Boolean)) return setError("Ponles un grupo: el horario se hace por grupos.");
    if (!siteId) return setError("Elige dónde entrenan.");
    if (!informed) return setError("Marca antes que has informado a las familias.");
    setBusy("save");
    setError("");
    try {
      const table = toTable(rows);
      const form = (extra: Record<string, string> = {}) => {
        const body = new FormData();
        body.set("file", new Blob([table], { type: "text/csv" }), "lista.csv");
        for (const [name, value] of Object.entries(extra)) body.set(name, value);
        return body;
      };
      if (sent.current?.table !== table) {
        await createGroups(siteId);
        const preview = await clubRequest<Preview>(`${API}/preview?${query}`, { method: "POST", body: form() });
        const wrong = preview.rows.find(({ issues }) => issues.some(({ severity }) => severity === "error"));
        if (wrong || !preview.canConfirm) {
          const why = wrong?.issues.find(({ severity }) => severity === "error")?.message;
          throw new ClubRequestError(
            wrong && why
              ? `${wrong.values.givenName} ${wrong.values.familyName}: ${why}`
              : "No hay ninguna gimnasta nueva que guardar en esta lista.",
            true
          );
        }
        sent.current = { table, mapping: preview.mapping, previewToken: preview.previewToken };
      }
      const { mapping, previewToken } = sent.current!;
      const { created, skipped } = await clubRequest<{
        created: unknown[];
        skipped: Array<{ row: number; message: string }>;
      }>(`${API}/confirm?${query}`, {
        method: "POST",
        headers: { "idempotency-key": keyFor(previewToken) },
        body: form({ mapping: JSON.stringify(mapping), previewToken, legalBasisConfirmed: "true" }),
      });
      keepListFees(organizationId, rows.map(({ group, fee }) => ({ group: plain(group), fee })));
      if (!skipped.length) return goToWeek();
      setRefused({
        saved: created.length,
        rows: skipped.map(({ row, message }) => {
          // The first line of the table is its titles.
          const who = rows[row - 2];
          return { row, name: who ? `${who.givenName} ${who.familyName}` : `Línea ${row}`, why: message };
        }),
      });
    } catch (cause) {
      // The server said no: next time it is read again.
      if (cause instanceof ClubRequestError && cause.answered) sent.current = null;
      setError(errorText(cause));
    }
    setBusy(null);
  }

  /** Puts one, or everybody without a group, in a group that may be new. */
  const moveTo = (written: string, who: (row: ListRow) => boolean) => {
    const name = groupName(written);
    if (!name) return;
    // The spelling already in the list stays.
    const same = names.find((other) => other && plain(other) === plain(name)) ?? name;
    setRows((all) => all.map((row) => (who(row) ? { ...row, group: same } : row)));
    setError("");
  };
  const change = (id: number, next: Partial<ListRow>) =>
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...next } : row)));

  if (refused) {
    return (
      <SetupFrame
        step={1}
        title={
          refused.saved ? `Guardadas ${many(refused.saved, "gimnasta", "gimnastas")}` : "No se ha guardado ninguna"
        }
      >
        <Lines items={refused.rows} className="mb-6 text-lg" />
        <ClubButton onClick={goToWeek}>Seguir con el horario</ClubButton>
      </SetupFrame>
    );
  }

  const some = rows.length > 0;
  const started = trying ? (
    <p role="status" className="my-4 rounded-2xl bg-club-fill px-4 py-3">
      <b className="font-semibold">Tienes Club gratis hasta el {trying}.</b>{some ? " Ya caben todas." : null}
    </p>
  ) : null;
  return (
    <SetupFrame step={1} title={some ? "¿Son estas?" : "Pega tu lista"} wide={some}>
      {some ? null : started}
      {firstClub && !trying && !over ? (
        <div className="mb-5 rounded-2xl border border-club-line p-4">
          <p>
            <b className="font-semibold">Tienes el plan Club gratis 6 meses</b> por ser de los primeros clubes de la lista. Sin
            tarjeta y sin cobro al terminar. Empiezan a contar cuando pulses.
          </p>
          <ClubButton tone="soft" disabled={busy !== null} onClick={() => void startTrial()} className="mt-3">
            {busy === "trial" ? "Un momento…" : "Empezar mis 6 meses"}
          </ClubButton>
        </div>
      ) : null}
      {pasting ? (
        <>
          <p className="mb-5 text-lg leading-snug text-club-soft">
            {already && !some
              ? `Ya tienes ${many(already, "gimnasta guardada", "gimnastas guardadas")}. Pega solo las que falten.`
              : "Cópiala de Excel o de WhatsApp, tal como la tengas. Reconocemos los nombres y los grupos."}
          </p>
          <label className="grid gap-1.5 font-semibold">
            {some ? "Las que faltan" : `Las gimnastas de ${clubName}`}
            <textarea
              autoFocus={some}
              rows={some ? 5 : 9}
              spellCheck={false}
              value={text}
              disabled={busy !== null}
              placeholder={"Ana García, Base 1\nLucía Pérez, Base 1\nVera Santos, Rítmica mini"}
              onChange={(event) => setText(event.target.value)}
              onPaste={(event) => {
                const box = event.currentTarget;
                // After the browser has put it in the box.
                requestAnimationFrame(() => void recognise(box.value));
              }}
              className={`${fieldClass} resize-y py-3 leading-relaxed`}
            />
          </label>
        </>
      ) : null}
      <p aria-live="polite" className="mt-2 min-h-6 text-lg">
        {busy === "read" ? (
          "Leyendo tu lista…"
        ) : some ? (
          <>
            <b>{many(rows.length, "gimnasta", "gimnastas")}</b> en{" "}
            <b>{many(names.filter(Boolean).length, "grupo", "grupos")}</b>. Si alguna no está en su sitio, tócala.
          </>
        ) : left.length ? (
          "Aquí no hay ninguna gimnasta nueva que guardar."
        ) : null}
      </p>

      {some ? (
        <div className="mt-4 grid gap-5">
          {names.map((name) => (
            <section key={name || "none"} aria-label={name || "Sin grupo"}>
              <p className="mb-1.5">
                <b className="font-semibold">{name || "Sin grupo"}</b>{" "}
                {rows.filter(({ group }) => group === name).length}
              </p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(74px,1fr))] gap-1">
                {rows
                  .filter(({ group }) => group === name)
                  .map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => setChosen(row.id)}
                        className="grid h-full w-full content-start justify-items-center gap-1 rounded-xl px-1 py-1.5 text-center text-sm leading-tight hover:bg-club-fill"
                      >
                        <Leotard
                          look={lookOf(name) ?? NO_LOOK}
                          name={`${row.givenName} ${row.familyName}`}
                          empty={!name}
                          className="w-9"
                        />
                        <span className="max-w-full break-words">
                          {row.givenName} {row.familyName.split(" ")[0]}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          {loose ? (
            <NewGroup
              label={
                loose === rows.length
                  ? "En qué grupo están"
                  : `Un grupo para ${loose === 1 ? "la que no tiene" : `las ${loose} que no tienen`}`
              }
              onPut={(name) => moveTo(name, ({ group }) => !group)}
            />
          ) : null}
          {sites.length > 1 ? (
            <div className="grid gap-1.5">
              <span id="setup-site" className="font-semibold">
                Dónde entrenan
              </span>
              <div role="group" aria-labelledby="setup-site" className="flex flex-wrap gap-1.5">
                {sites.map((site) => (
                  <GroupChip
                    key={site.id}
                    name={site.name}
                    pressed={site.id === siteId}
                    onClick={() => {
                      setSiteId(site.id);
                      setError("");
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <Folded title={many(left.length, "línea que no se guardará", "líneas que no se guardarán")} items={left} />
      <Folded title={many(notes.length, "dato que no se guardará", "datos que no se guardarán")} items={notes} />
      {rows.some(({ fee, group }) => group && fee && /\d/.test(fee)) ? (
        <p className="mt-4 rounded-2xl bg-club-fill px-4 py-3">Tu lista trae las cuotas. Te las propondremos en Cobros, en este mismo aparato, cuando pongas la de cada grupo.</p>
      ) : null}
      {some && unused ? <p className="mt-4 rounded-2xl bg-club-fill px-4 py-3">{unused}</p> : null}
      {some && !pasting ? (
        <p className="mt-3">
          <ClubButton tone="ghost" disabled={busy !== null} onClick={() => setPasting(true)} className="underline">
            Pegar más gimnastas
          </ClubButton>
        </p>
      ) : null}
      {some && over ? (
        <div role="status" className="mt-4 rounded-2xl bg-club-fill px-4 py-3">
          <p>
            <b className="font-semibold">
              Son {plan.current + rows.length} y tu plan llega a {plan.limit}.
            </b>{" "}
            {firstClub ? "Tienes el plan Club gratis 6 meses" : "Prueba el plan Club 30 días"}, sin tarjeta y sin cobro al terminar. No se borra nada; para seguir con más de{" "}
            {plan.limit}, contratas Club.
          </p>
        </div>
      ) : null}
      {some ? started : null}
      {some && !pasting ? (
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-club-fill p-4">
          <input
            type="checkbox"
            checked={informed}
            disabled={busy !== null}
            onChange={(event) => {
              setInformed(event.target.checked);
              setError("");
            }}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          Declaro que tengo base legal para tratar estos datos y que he informado a las familias.
        </label>
      ) : null}
      <SetupActions>
        {error ? (
          <p role="alert" className="mb-3 font-semibold text-club-due">
            {error}
          </p>
        ) : null}
        <p className="flex flex-wrap gap-2">
          {pasting ? (
            <ClubButton disabled={busy !== null || !text.trim()} onClick={() => void recognise(text)}>
              {busy === "read" ? "Leyendo…" : some ? "Añadirlas" : "Ver a mis gimnastas"}
            </ClubButton>
          ) : over ? (
            <ClubButton disabled={busy !== null} onClick={() => void startTrial()}>
              {busy === "trial" ? "Un momento…" : firstClub ? "Empezar mis 6 meses" : "Probar Club 30 días"}
            </ClubButton>
          ) : (
            <ClubButton disabled={busy !== null} onClick={() => void save()}>
              {busy === "save" ? "Guardando…" : "Son estas"}
            </ClubButton>
          )}
          {some && pasting ? (
            <ClubButton
              tone="ghost"
              disabled={busy !== null}
              onClick={() => {
                setText("");
                setPasting(false);
                setError("");
              }}
            >
              Cancelar
            </ClubButton>
          ) : null}
          {hasGroups && !some ? (
            <ClubButton tone="soft" disabled={busy !== null} onClick={goToWeek}>
              Poner el horario
            </ClubButton>
          ) : null}
          {some && pasting ? null : (
            <ClubButton tone="ghost" disabled={busy !== null} onClick={() => router.push(`/owner?${query}`)}>
              Ahora no
            </ClubButton>
          )}
        </p>
      </SetupActions>

      <ClubDialog
        open={kid !== null}
        onClose={() => setChosen(null)}
        label="Corregir"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {kid ? (
          <FixGymnast
            key={kid.id}
            kid={kid}
            groups={names.filter(Boolean).map((name) => ({ name, look: lookOf(name) }))}
            onDone={({ group, ...person }) => {
              change(kid.id, person);
              moveTo(group, ({ id }) => id === kid.id);
              setChosen(null);
            }}
            onRemove={() => {
              setChosen(null);
              setRows((all) => all.filter(({ id }) => id !== kid.id));
            }}
          />
        ) : null}
      </ClubDialog>
    </SetupFrame>
  );
}

/** Which group she is in comes first: it is what is usually wrong. */
function FixGymnast({
  kid,
  groups,
  onDone,
  onRemove,
}: {
  kid: ListRow;
  groups: Array<{ name: string; look?: LeotardLook }>;
  onDone: (next: { group: string; givenName: string; familyName: string }) => void;
  onRemove: () => void;
}) {
  const [group, setGroup] = useState(kid.group);
  const [other, setOther] = useState("");
  const [givenName, setGivenName] = useState(kid.givenName);
  const [familyName, setFamilyName] = useState(kid.familyName);
  const title = useRef<HTMLHeadingElement>(null);
  // Not a field: on a phone its keyboard would cover the groups.
  useEffect(() => title.current?.focus(), []);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onDone({ group: other.trim() || group, givenName: givenName.trim(), familyName: familyName.trim() });
      }}
      className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6"
    >
      <h2 ref={title} tabIndex={-1} className="break-words text-[28px] font-bold outline-none">
        {kid.givenName} {kid.familyName}
      </h2>
      <div className="grid gap-1.5">
        <span className="font-semibold">Su grupo</span>
        <div role="group" aria-label="Su grupo" className="flex flex-wrap gap-1.5">
          {groups.map(({ name, look }) => (
            <GroupChip
              key={name}
              name={name}
              look={look}
              pressed={!other.trim() && name === group}
              onClick={() => {
                setGroup(name);
                setOther("");
              }}
            />
          ))}
        </div>
        <input
          aria-label="Otro grupo"
          placeholder="Otro grupo"
          value={other}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setOther(event.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          Nombre
          <input
            required
            maxLength={100}
            autoComplete="off"
            value={givenName}
            onChange={(event) => setGivenName(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1.5 font-semibold">
          Apellidos
          <input
            required
            maxLength={100}
            autoComplete="off"
            value={familyName}
            onChange={(event) => setFamilyName(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit">Hecho</ClubButton>
        <ClubButton tone="ghost" onClick={onRemove}>
          Quitar de la lista
        </ClubButton>
      </p>
    </form>
  );
}

function NewGroup({ label, onPut }: { label: string; onPut: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid min-w-[180px] flex-1 gap-1.5 font-semibold">
        {label}
        <input
          value={name}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
        />
      </label>
      <ClubButton
        tone="soft"
        disabled={!name.trim()}
        onClick={() => {
          onPut(name);
          setName("");
        }}
      >
        Poner
      </ClubButton>
    </div>
  );
}

function Lines({ items, className = "" }: { items: Left[]; className?: string }) {
  return (
    <ul className={`grid gap-2 ${className}`}>
      {items.map(({ row, name, why }, index) => (
        <li key={`${row}-${index}`} className="[overflow-wrap:anywhere]">
          <b className="font-semibold">{name}</b>: {why}
        </li>
      ))}
    </ul>
  );
}

function Folded({ title, items }: { title: string; items: Left[] }) {
  if (!items.length) return null;
  return (
    <details className="mt-4 rounded-2xl bg-club-fill px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
        {title}
      </summary>
      <Lines items={items} className="pb-4" />
    </details>
  );
}
