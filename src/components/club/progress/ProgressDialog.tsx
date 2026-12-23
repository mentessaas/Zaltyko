"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { ClubRequestError, clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import {
  OBSERVATION_BODY_MAX,
  type AthleteObservationView,
  type AthleteProgressView,
} from "@/modules/athlete-progress/domain/athlete-progress";
import {
  apparatusLabel,
  type AthleteSkillsView,
  type ElementStatus,
  type LevelStateView,
} from "@/modules/skill-levels/domain/skill-levels";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { longDay } from "../gymnasts/facts";
import { Leotard } from "../Leotard";

/** What the club has: each part has a switch and tables of its own. */
export interface ProgressTools {
  notes: boolean;
  levels: boolean;
}

export interface ProgressTarget {
  athleteId: string;
  name: string;
  look: LeotardLook | null;
  organizationId: string;
  /** The site where she is written down: a coach only has hers. */
  locationId: string;
  /** Opened from a list: the note belongs to that class. */
  session?: { id: string; enrollmentId: string; date?: string };
}

const JSON_HEADERS = { "content-type": "application/json" };

/** Her level and a note, at hand after a list or from her record. */
export function ProgressDialog({
  target,
  tools,
  onClose,
}: {
  target: ProgressTarget | null;
  tools: ProgressTools;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [leaving, setLeaving] = useState(false);
  /** Taps the server has not answered yet, and whether she is waiting for them to leave. */
  const [sending, setSending] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const leave = () => {
    setDraft("");
    setLeaving(false);
    setWaiting(false);
    onClose();
  };
  const close = () => {
    if (draft.trim() && !leaving) return setLeaving(true);
    // Closed now, a tap that fails would be lost without a word.
    if (sending) return setWaiting(true);
    leave();
  };
  const settled = (failed: boolean) => {
    setSending((count) => count - 1);
    // What could not be saved has to be read before leaving.
    if (failed) setWaiting(false);
  };
  useEffect(() => {
    if (waiting && sending === 0) leave();
    // Only the last answer closes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, waiting]);
  return (
    <ClubDialog
      open={Boolean(target)}
      onClose={close}
      keep={Boolean(draft.trim())}
      label={target ? `Apuntar de ${target.name}` : "Apuntar"}
      className="m-auto max-h-[calc(100dvh-24px)]"
    >
      {target ? (
        <div className="p-5 lg:p-7">
          <header className="flex items-center gap-3.5">
            {target.look ? <Leotard look={target.look} name={target.name} className="w-12 shrink-0" /> : null}
            <h2 className="min-w-0 flex-1 break-words text-[26px] font-bold leading-tight">{target.name}</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Cerrar"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill hover:bg-club-fill-2"
            >
              <ClubIcon name="cerrar" />
            </button>
          </header>
          {leaving ? (
            <div role="alert" className="mt-4 rounded-2xl bg-club-fill p-4">
              <p className="font-semibold">Tienes una nota sin guardar.</p>
              <p className="mt-3 flex flex-wrap gap-1.5">
                <ClubButton onClick={() => setLeaving(false)}>Volver a la nota</ClubButton>
                <ClubButton tone="ghost" onClick={close}>
                  Cerrar sin guardarla
                </ClubButton>
              </p>
            </div>
          ) : null}
          <p role="status" className="mt-4 rounded-2xl bg-club-fill px-4 py-3 font-semibold empty:hidden">
            {waiting ? "Guardando lo que has marcado…" : ""}
          </p>
          {tools.levels ? (
            <Levels target={target} onSend={() => setSending((count) => count + 1)} onSettled={settled} />
          ) : null}
          {tools.notes ? (
            <Notes
              target={target}
              text={draft}
              onText={(text) => {
                setDraft(text);
                setLeaving(false);
              }}
            />
          ) : null}
        </div>
      ) : null}
    </ClubDialog>
  );
}

const Trouble = ({ text, onRetry }: { text: string; onRetry: () => void }) => (
  <div role="alert" className="grid justify-items-start gap-2.5">
    <p className="font-semibold text-club-due">{text}</p>
    <ClubButton tone="soft" onClick={onRetry}>
      Volver a intentarlo
    </ClubButton>
  </div>
);

/** All of what counts for the level. Without any marked as such, all of them do. */
const isComplete = (level: LevelStateView, statusOf: (id: string) => ElementStatus) => {
  const needed = level.elements.filter(({ required }) => required);
  const all = needed.length ? needed : level.elements;
  return all.length > 0 && all.every(({ id }) => statusOf(id) === "achieved");
};

function Levels({
  target,
  onSend,
  onSettled,
}: {
  target: ProgressTarget;
  onSend: () => void;
  onSettled: (failed: boolean) => void;
}) {
  const { athleteId, organizationId, locationId, name } = target;
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [view, setView] = useState<AthleteSkillsView | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  /** What was tapped here, on top of what was read. */
  const [tapped, setTapped] = useState<Record<string, ElementStatus>>({});
  const [refused, setRefused] = useState("");
  const [passing, setPassing] = useState<"ask" | "saving" | null>(null);
  const [passed, setPassed] = useState<{ levelId: string; text: string } | null>(null);
  /** Something she had from another day: taking it away loses the date the family sees. */
  const [undoing, setUndoing] = useState<{ id: string; name: string } | null>(null);
  const passKey = useRef(crypto.randomUUID());
  /** One tap after another, in order: the last one is the one that stays. */
  const turn = useRef<Promise<void>>(Promise.resolve());
  const first = name.split(" ")[0];
  const again = () => setAttempt((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ organizationId, locationId, ...(templateId ? { templateId } : {}) });
    clubRequest<AthleteSkillsView>(`/api/v1/owner/athletes/${athleteId}/skills?${query}`, { signal: controller.signal })
      .then((read) => {
        setError("");
        // The club works with one programme: there is nothing to choose, only to read it.
        const only = !read.templates.length && read.availableTemplates.length === 1 && read.availableTemplates[0]!.id;
        if (only && only !== templateId) return setTemplateId(only);
        setView(read);
        setTapped({});
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      });
    return () => controller.abort();
  }, [athleteId, organizationId, locationId, templateId, attempt]);

  if (error) {
    return (
      <Part title="Su nivel">
        <Trouble text={error} onRetry={again} />
      </Part>
    );
  }
  if (!view) {
    return (
      <Part title="Su nivel">
        <p role="status" className="text-club-soft">
          Buscando su nivel…
        </p>
      </Part>
    );
  }
  const track = view.templates.find(({ template }) => template.id === templateId) ?? view.templates[0];
  // Without a programme in the club there is nothing to mark here.
  if (!track && !view.availableTemplates.length) return null;
  const others = view.availableTemplates.filter(({ id }) => id !== track?.template.id);
  const level = track?.levels.find(({ id }) => id === track.currentLevelId);
  const canWrite = view.canWrite && !view.readOnly && !view.athlete.archived;
  const statusOf = (id: string): ElementStatus =>
    tapped[id] ?? level?.elements.find((item) => item.id === id)?.state.status ?? "not_started";

  function toggle(id: string, sure = false) {
    if (!track || !level) return;
    const programme = track.template.id;
    const before = statusOf(id);
    const element = level.elements.find((item) => item.id === id)!;
    const read = element.state.status;
    if (before === "achieved" && read === "achieved" && !sure) return setUndoing({ id, name: element.name });
    setUndoing(null);
    // Taken back: it is again what it was.
    const status: ElementStatus = before !== "achieved" ? "achieved" : read === "achieved" ? "not_started" : read;
    setTapped((all) => ({ ...all, [id]: status }));
    setRefused("");
    const send = () =>
      clubRequest("/api/v1/owner/skill-evaluations", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          organizationId,
          locationId,
          clientRequestId: crypto.randomUUID(),
          templateId: programme,
          athleteIds: [athleteId],
          elementIds: [id],
          status,
          ...(status === "achieved" && target.session?.date ? { achievedOn: target.session.date } : {}),
        }),
      });
    onSend();
    turn.current = turn.current.then(send).then(
      () => onSettled(false),
      (cause: unknown) => {
        onSettled(true);
        setTapped((all) => (all[id] === status ? { ...all, [id]: before } : all));
        setRefused(errorText(cause));
      }
    );
  }

  async function pass() {
    if (!track || !level || passing === "saving") return;
    setPassing("saving");
    setRefused("");
    try {
      await turn.current;
      await clubRequest(`/api/v1/owner/athletes/${athleteId}/skills/level-passes`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          organizationId,
          locationId,
          clientRequestId: passKey.current,
          templateId: track.template.id,
          levelId: level.id,
          ...(target.session?.date ? { passedOn: target.session.date } : {}),
        }),
      });
      passKey.current = crypto.randomUUID();
      setPassed({ levelId: level.id, text: `${first} ha superado ${level.name}.` });
      again();
    } catch (cause) {
      setRefused(errorText(cause));
    } finally {
      setPassing(null);
    }
  }

  const groups = new Map<string, LevelStateView["elements"]>();
  for (const element of level?.elements ?? []) {
    const label = apparatusLabel(element.apparatus);
    groups.set(label, [...(groups.get(label) ?? []), element]);
  }
  // The first one with something left: as it was read, so it does not close under her finger.
  const next = [...groups].find(([, elements]) => elements.some(({ state }) => state.status !== "achieved"))?.[0];
  const got = level?.elements.filter(({ id }) => statusOf(id) === "achieved").length ?? 0;
  return (
    <Part title={track ? track.template.name : "¿Qué programa sigue?"}>
      <p role="status" className="mb-3 rounded-2xl bg-club-ink px-4 py-3 font-semibold text-club-bg empty:hidden">
        {passed?.text}
      </p>
      {level ? (
        <>
          <p className="mb-2">
            <b className="text-xl font-bold">{level.name}</b>
            <span className="block text-club-soft">
              {got} de {level.elements.length} conseguidos.{canWrite ? " Toca lo que ya le sale: se guarda solo." : ""}
            </span>
          </p>
          <div className="grid">
            {[...groups].map(([label, elements]) => (
              <details key={label} open={label === next} className="group border-t border-club-line first:border-0">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                  <span>
                    {label}{" "}
                    <span className="font-medium text-club-soft">
                      {elements.filter(({ id }) => statusOf(id) === "achieved").length} de {elements.length}
                    </span>
                  </span>
                  <ClubIcon name="siguiente" className="text-club-soft group-open:rotate-180" />
                </summary>
                <ul className="mb-3 grid gap-1.5">
                  {elements.map((element) => {
                    const status = statusOf(element.id);
                    const has = status === "achieved";
                    return (
                      <li key={element.id}>
                        <button
                          type="button"
                          aria-pressed={has}
                          disabled={!canWrite}
                          onClick={() => toggle(element.id)}
                          className={cn(
                            "flex min-h-12 w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left font-medium",
                            has ? "bg-club-ink text-club-bg" : "bg-club-fill enabled:hover:bg-club-fill-2"
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-current",
                              !has && "opacity-40"
                            )}
                          >
                            {has ? (
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor">
                                <path
                                  d="M6 12.5l4 4 8-9"
                                  strokeWidth={3}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1 break-words leading-snug">
                            {element.name}
                            {status === "in_progress" ? <span className="block text-sm">En ello</span> : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ))}
          </div>
          {undoing ? (
            <div role="alert" className="mt-3 rounded-2xl bg-club-fill p-4">
              <p className="font-semibold">¿Quitar «{undoing.name}»? Se pierde el día en que lo consiguió.</p>
              <p className="mt-3 flex flex-wrap gap-1.5">
                <ClubButton tone="danger" onClick={() => toggle(undoing.id, true)}>
                  Sí, quitarlo
                </ClubButton>
                <ClubButton tone="ghost" onClick={() => setUndoing(null)}>
                  Dejarlo
                </ClubButton>
              </p>
            </div>
          ) : null}
          {canWrite && passed?.levelId !== level.id && isComplete(level, statusOf) ? (
            passing ? (
              <div role="alert" className="mt-3 rounded-2xl bg-club-fill p-4">
                <p className="font-semibold">¿Ha superado {level.name}? Queda en su ficha y su familia puede verlo.</p>
                <p className="mt-3 flex flex-wrap gap-1.5">
                  <ClubButton aria-disabled={passing === "saving" || undefined} onClick={() => void pass()}>
                    {passing === "saving" ? "Guardando…" : "Sí, superado"}
                  </ClubButton>
                  <ClubButton tone="ghost" disabled={passing === "saving"} onClick={() => setPassing(null)}>
                    Todavía no
                  </ClubButton>
                </p>
              </div>
            ) : (
              <ClubButton className="mt-3" onClick={() => setPassing("ask")}>
                Ya puede pasar de nivel
              </ClubButton>
            )
          ) : null}
        </>
      ) : track ? (
        <p>Ha superado todos los niveles.</p>
      ) : null}
      {refused ? (
        <p role="alert" className="mt-3 font-semibold text-club-due">
          {refused}
        </p>
      ) : null}
      {others.length ? (
        <div className={cn("flex flex-wrap items-center gap-1.5", track && "mt-4")}>
          {track ? <span className="mr-1 text-club-soft">Otro programa:</span> : null}
          {others.map((item) => (
            <ClubButton
              key={item.id}
              tone="soft"
              className="min-h-11 px-4 py-1.5 text-[15px]"
              onClick={() => {
                setPassed(null);
                setTemplateId(item.id);
              }}
            >
              {item.name}
            </ClubButton>
          ))}
        </div>
      ) : null}
    </Part>
  );
}

function Notes({ target, text, onText }: { target: ProgressTarget; text: string; onText: (text: string) => void }) {
  const { athleteId, organizationId, locationId, session } = target;
  const id = useId();
  const [notes, setNotes] = useState<AthleteObservationView[] | null>(null);
  const [canWrite, setCanWrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [saved, setSaved] = useState(false);
  // The same note asked twice, after a lost answer, is one note. Changed since then, it is another.
  const key = useRef(crypto.randomUUID());
  const unanswered = useRef(false);

  const read = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const query = new URLSearchParams({ organizationId, locationId });
        const progress = await clubRequest<AthleteProgressView>(
          `/api/v1/owner/athletes/${athleteId}/progress?${query}`,
          { signal }
        );
        setNotes(progress.observations.slice(0, 3));
        setCanWrite(progress.canWrite);
        setReadError("");
      } catch (cause) {
        if (!signal?.aborted) setReadError(errorText(cause));
      }
    },
    [athleteId, locationId, organizationId]
  );
  useEffect(() => {
    const controller = new AbortController();
    void read(controller.signal);
    return () => controller.abort();
  }, [read]);

  async function save() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest(
        session
          ? `/api/v1/owner/sessions/${session.id}/observations`
          : `/api/v1/owner/athletes/${athleteId}/observations`,
        {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            organizationId,
            locationId,
            clientRequestId: key.current,
            body: text.trim(),
            visibility: "team",
            ...(session ? { enrollmentId: session.enrollmentId } : { objectiveId: null }),
          }),
        }
      );
      key.current = crypto.randomUUID();
      unanswered.current = false;
      onText("");
      setSaved(true);
      await read();
    } catch (cause) {
      unanswered.current = !(cause instanceof ClubRequestError && cause.answered);
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Part title="Una nota">
      {canWrite ? (
        <div className="grid justify-items-start gap-2.5">
          <label htmlFor={id} className="text-club-soft">
            Cómo va, qué le cuesta, qué toca el próximo día. La ve solo el equipo del club.
          </label>
          <textarea
            id={id}
            value={text}
            maxLength={OBSERVATION_BODY_MAX}
            rows={3}
            readOnly={busy}
            onChange={(event) => {
              setSaved(false);
              if (unanswered.current) {
                key.current = crypto.randomUUID();
                unanswered.current = false;
              }
              onText(event.target.value);
            }}
            className="w-full rounded-2xl bg-club-fill px-4 py-3 text-club-ink placeholder:text-club-soft"
          />
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
            </p>
          ) : null}
          <ClubButton disabled={!text.trim()} aria-disabled={busy || undefined} onClick={() => void save()}>
            {busy ? "Guardando…" : "Guardar nota"}
          </ClubButton>
        </div>
      ) : null}
      <p role="status" className="mt-2 font-semibold empty:hidden">
        {saved ? "Nota guardada." : ""}
      </p>
      {readError ? (
        <div className="mt-3">
          <Trouble text={readError} onRetry={() => void read()} />
        </div>
      ) : null}
      {notes?.length ? (
        <ul className="mt-4 grid gap-3">
          {notes.map((note) => (
            <li key={note.id} className="border-l-[3px] border-club-fill-2 pl-3.5">
              <p className="whitespace-pre-line break-words">{note.body}</p>
              <p className="text-[15px] text-club-soft">
                {note.authorName}, el {longDay(note.observedOn)}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </Part>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-6">
      <h3 className="mb-2.5 text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}
