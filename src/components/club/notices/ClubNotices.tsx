"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type { ClubQuestion } from "@/modules/family-answers/domain/family-answers";

import { ClubButton, GroupChip } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { fieldClass } from "../schedule/fields";

export interface SentNotice {
  id: string;
  title: string;
  body: string;
  /** "Base 3", "Todo el club". */
  to: string;
  /** Written in the server, with the calendar of the club. */
  when: string;
  locationId: string;
  read: number;
  people: number;
  question: (ClubQuestion & { lastDay: string }) | null;
}

export interface ClubNoticesProps {
  organizationId: string;
  sites: Array<{ id: string; name: string }>;
  groups: Array<{
    id: string;
    name: string;
    locationId: string;
    look?: Leotard;
  }>;
  classes: Array<{ id: string; name: string; locationId: string }>;
  sent: SentNotice[];
  /** First and last day a question may close on, and the one it starts with. */
  days: { first: string; last: string; usual: string };
}

type Target = {
  kind: "site" | "group" | "class";
  id: string;
  locationId: string;
  name: string;
};

export function ClubNotices({
  organizationId,
  sites,
  groups,
  classes,
  sent,
  days,
}: ClubNoticesProps) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const done = (text: string) => {
    setSaid(text);
    startRefresh(() => router.refresh());
    requestAnimationFrame(() =>
      status.current?.focus({ preventScroll: false })
    );
  };

  return (
    <div className="pt-4">
      <h1 className="text-[31px] font-bold lg:text-[40px]">
        Avisos a las familias
      </h1>
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        className={
          said
            ? "mt-4 rounded-2xl bg-club-fill px-4 py-3 font-semibold outline-none"
            : "sr-only"
        }
      >
        {said}
      </p>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 lg:grid-cols-2">
        <Write
          organizationId={organizationId}
          sites={sites}
          groups={groups}
          classes={classes}
          days={days}
          onSent={done}
        />
        <section aria-label="Enviados" aria-busy={refreshing}>
          <h2 className="text-2xl font-bold">Enviados</h2>
          {sent.length ? (
            <ul className="mt-2">
              {sent.map((notice) => (
                <Sent
                  key={notice.id}
                  organizationId={organizationId}
                  notice={notice}
                  onReminded={done}
                />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-club-soft">
              Aquí verás quién ha leído cada aviso y qué ha contestado.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function Write({
  organizationId,
  sites,
  groups,
  classes,
  days,
  onSent,
}: Omit<ClubNoticesProps, "sent"> & { onSent: (text: string) => void }) {
  const id = useId();
  const [target, setTarget] = useState<Target | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [asks, setAsks] = useState(false);
  const [lastDay, setLastDay] = useState(days.usual);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<{ body: string; value: string } | null>(null);
  const several = sites.length > 1;
  const siteName = (locationId: string) =>
    sites.find((site) => site.id === locationId)?.name;
  const everybody = sites.map((site) => ({
    kind: "site" as const,
    id: site.id,
    locationId: site.id,
    name: several ? `Toda la sede ${site.name}` : "Todo el club",
  }));
  /** Inside a sentence: "todo el club", but "Base 3". */
  const who = target
    ? target.kind === "site"
      ? target.name.replace("Tod", "tod")
      : target.name
    : "";
  const is = (kind: Target["kind"], itsId: string) =>
    target?.kind === kind && target.id === itsId;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!target) return setError("Elige a quién se lo mandas.");
    const command = JSON.stringify({
      organizationId,
      locationId: target.locationId,
      target:
        target.kind === "site"
          ? { kind: "site" }
          : target.kind === "group"
            ? { kind: "group", groupId: target.id }
            : { kind: "class", classTemplateId: target.id },
      title: title.trim(),
      body: body.trim(),
      question: asks ? { lastDay } : null,
    });
    // The same text to the same people, after an answer that was lost, is the same notice.
    if (key.current?.body !== command)
      key.current = { body: command, value: commandKey("club-notice") };
    setBusy(true);
    setError("");
    try {
      const { recipients } = await clubRequest<{ recipients: number }>(
        "/api/v1/owner/family-notices",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key.current.value,
          },
          body: command,
        }
      );
      key.current = null;
      setTitle("");
      setBody("");
      setAsks(false);
      setTarget(null);
      onSent(
        recipients === 0
          ? `Guardado, pero nadie de ${who} tiene acceso al portal todavía. Invita a sus familias desde Club.`
          : `Enviado a ${recipients} ${recipients === 1 ? "persona" : "personas"} de ${who}.`
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Escribir un aviso"
      className="grid content-start gap-6"
    >
      <fieldset className="grid min-w-0 gap-2.5">
        <legend className="mb-2.5 text-2xl font-bold">¿Para quién?</legend>
        <div className="flex flex-wrap gap-1.5">
          {everybody.map((site) => (
            <GroupChip
              key={site.id}
              name={site.name}
              pressed={is("site", site.id)}
              onClick={() => setTarget(site)}
            />
          ))}
          {groups.map(({ id: groupId, name, locationId, look }) => (
            <GroupChip
              key={groupId}
              name={several ? `${name}, ${siteName(locationId)}` : name}
              look={look}
              pressed={is("group", groupId)}
              onClick={() =>
                setTarget({ kind: "group", id: groupId, locationId, name })
              }
            />
          ))}
        </div>
        {classes.length ? (
          <label className="grid max-w-[420px] gap-1.5 font-semibold">
            O a una clase
            <select
              value={target?.kind === "class" ? target.id : ""}
              onChange={({ target: { value } }) => {
                const chosen = classes.find((item) => item.id === value);
                setTarget(
                  chosen
                    ? {
                        kind: "class",
                        id: chosen.id,
                        locationId: chosen.locationId,
                        name: chosen.name,
                      }
                    : null
                );
              }}
              className={fieldClass}
            >
              <option value="">Ninguna</option>
              {classes.map(({ id: classId, name, locationId }) => (
                <option key={classId} value={classId}>
                  {several ? `${name}, ${siteName(locationId)}` : name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </fieldset>
      <label className="grid gap-1.5 font-semibold">
        Título
        <input
          required
          maxLength={140}
          autoComplete="off"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={fieldClass}
        />
      </label>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-body`} className="font-semibold">
          Mensaje
        </label>
        <textarea
          id={`${id}-body`}
          required
          maxLength={2000}
          rows={5}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-describedby={`${id}-care`}
          className={`${fieldClass} py-3 leading-snug`}
        />
        <p id={`${id}-care`} className="text-club-soft">
          Lo leen todas. No pongas nada de salud ni nombres de gimnastas.
        </p>
      </div>
      <div className="rounded-[22px] bg-club-fill p-4">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={asks}
            onChange={(event) => setAsks(event.target.checked)}
            className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          Que contesten «Sí» o «No» por cada gimnasta
        </label>
        {asks ? (
          <label className="mt-2 grid max-w-[240px] gap-1.5 font-semibold">
            Último día para contestar
            <input
              type="date"
              required
              min={days.first}
              max={days.last}
              value={lastDay}
              onChange={(event) => setLastDay(event.target.value)}
              className={cn(fieldClass, "bg-club-bg")}
            />
          </label>
        ) : null}
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-2xl bg-club-fill px-4 py-3 font-semibold text-club-due"
        >
          {error}
        </p>
      ) : null}
      <ClubButton
        type="submit"
        aria-disabled={busy || undefined}
        className="justify-self-start"
      >
        {busy ? "Enviando…" : target ? `Enviar a ${who}` : "Enviar"}
      </ClubButton>
    </form>
  );
}

function Sent({
  organizationId,
  notice,
  onReminded,
}: {
  organizationId: string;
  notice: SentNotice;
  onReminded: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { question } = notice;

  async function remind() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { people } = await clubRequest<{ people: number }>(
        "/api/v1/owner/family-notices/remind",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            organizationId,
            locationId: notice.locationId,
            noticeId: notice.id,
          }),
        }
      );
      onReminded(
        people
          ? `Se lo recordamos a ${people} ${people === 1 ? "persona" : "personas"} por correo.`
          : "Las que faltan no quieren correos o no tienen acceso. Mejor, dilo en persona."
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const said = (test: (gymnast: ClubQuestion["gymnasts"][number]) => boolean) =>
    (question?.gymnasts ?? []).filter(test).map(({ name }) => name);
  const yes = said(({ answer }) => answer === "yes");
  const no = said(({ answer }) => answer === "no");
  const waiting = said(({ answer, reachable }) => !answer && reachable);
  const unreachable = said(({ answer, reachable }) => !answer && !reachable);
  const lists = [
    { label: "Sí", who: yes },
    { label: "No", who: no },
    {
      label: question?.open ? "Sin contestar" : "No contestaron",
      who: waiting,
    },
    { label: "Sin acceso al portal: díselo tú", who: unreachable },
  ].filter(({ who }) => who.length);

  return (
    <li className="border-t border-club-line py-5 first:border-0">
      <h3 className="break-words text-lg font-semibold leading-snug">
        {notice.title}
      </h3>
      <p className="text-club-soft">
        {notice.to}, {notice.when}
      </p>
      <p className="mt-1.5 line-clamp-3 whitespace-pre-line break-words">
        {notice.body}
      </p>
      {question ? (
        <>
          <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1">
            {[
              ["Sí", yes.length],
              ["No", no.length],
              [
                question.open ? "Faltan" : "No contestaron",
                waiting.length + unreachable.length,
              ],
            ].map(([label, count]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-club-soft">{label}</dt>
                <dd className="font-club-display text-[28px] font-bold leading-none">
                  {count}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-club-soft">
            {question.open
              ? `Pueden contestar hasta el ${question.lastDay}.`
              : `Se cerró el ${question.lastDay}.`}
          </p>
          <details className="mt-1">
            <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
              Ver quién
            </summary>
            <dl className="grid gap-3 pb-2">
              {lists.map(({ label, who }) => (
                <div key={label}>
                  <dt className="font-semibold">{label}</dt>
                  <dd className="break-words">{joinNames(who)}</dd>
                </div>
              ))}
            </dl>
          </details>
          {question.canRemind && waiting.length ? (
            <ClubButton
              tone="soft"
              aria-disabled={busy || undefined}
              onClick={() => void remind()}
              className="mt-1"
            >
              {busy ? "Enviando…" : "Recordárselo a las que faltan"}
            </ClubButton>
          ) : null}
        </>
      ) : (
        <p className="mt-1.5 text-club-soft">
          {notice.people
            ? `Leído por ${notice.read} de ${notice.people}.`
            : "Ninguna de esas familias tiene acceso al portal."}
        </p>
      )}
      {error ? (
        <p
          role="alert"
          className="mt-2 rounded-2xl bg-club-fill px-4 py-3 font-semibold text-club-due"
        >
          {error}
        </p>
      ) : null}
    </li>
  );
}
