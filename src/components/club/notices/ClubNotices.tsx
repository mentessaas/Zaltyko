"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type { ClubQuestion } from "@/modules/family-answers/domain/family-answers";

import { ClubNotice } from "../ClubNotice";
import { StageHeader } from "../EmptyStage";
import { ClubButton, GroupChip } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { Cloth, groupVars, Leotard as Dress } from "../Leotard";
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
  look?: Leotard;
  question:
    | (ClubQuestion & {
        lastDay: string;
        /** Too soon to insist, but it will still be open tomorrow. */
        remindTomorrow: boolean;
      })
    | null;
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
  /** The assistant is offered to this person: it can write the first draft. */
  assistant?: boolean;
}

type Target = {
  kind: "site" | "group" | "class";
  id: string;
  locationId: string;
  name: string;
};

export function ClubNotices({ organizationId, sites, groups, classes, sent, days, assistant = false }: ClubNoticesProps) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const done = (text: string) => {
    setSaid(text);
    startRefresh(() => router.refresh());
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };

  const isWaiting = ({ question }: SentNotice) => question?.open && question.gymnasts.some(({ answer }) => !answer);
  const waiting = sent.filter(isWaiting);
  const told = sent.filter((notice) => !isWaiting(notice));
  const item = (notice: SentNotice) => (
    <Sent key={notice.id} organizationId={organizationId} notice={notice} onReminded={done} />
  );

  return (
    <div className="pt-1">
      <StageHeader of="familia" title="Avisos a las familias">
        {waiting.length ? (
          <ClubButton asChild className="mt-4 lg:hidden">
            <a href="#escribir">Escribir un aviso</a>
          </ClubButton>
        ) : null}
      </StageHeader>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
        {/* On a phone, what they answered is what she comes to see. */}
        {waiting.length ? (
          <section aria-label="Esperando respuesta" aria-busy={refreshing} className="lg:col-start-2 lg:row-start-1">
            <h2 className="text-2xl font-bold">Esperando respuesta</h2>
            <ul className="mt-2">{waiting.map(item)}</ul>
          </section>
        ) : null}
        <Write
          organizationId={organizationId}
          sites={sites}
          groups={groups}
          classes={classes}
          days={days}
          assistant={assistant}
          onSent={done}
        />
        {told.length || !waiting.length ? (
          <section aria-label="Enviados" aria-busy={refreshing} className="lg:col-start-2">
            <h2 className="text-2xl font-bold">Enviados</h2>
            {told.length ? (
              <ul className="mt-2">{told.map(item)}</ul>
            ) : (
              <p className="mt-2 text-club-soft">Aquí verás quién ha leído cada aviso y qué ha contestado.</p>
            )}
          </section>
        ) : null}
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
  assistant,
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
  const siteName = (locationId: string) => sites.find((site) => site.id === locationId)?.name;
  const chips = useRef<HTMLFieldSetElement>(null);
  const choose = (chosen: Target | null) => {
    setTarget(chosen);
    setError("");
  };
  /** Inside a sentence. */
  const who =
    target?.kind === "site" ? (several ? `toda la sede ${target.name}` : "todo el club") : (target?.name ?? "");
  const look = target?.kind === "group" ? groups.find(({ id: groupId }) => groupId === target.id)?.look : undefined;
  const is = (kind: Target["kind"], itsId: string) => target?.kind === kind && target.id === itsId;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!target) {
      setError("Elige a quién se lo mandas.");
      return chips.current?.querySelector("button")?.focus();
    }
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
    if (key.current?.body !== command) key.current = { body: command, value: commandKey("club-notice") };
    setBusy(true);
    setError("");
    try {
      const { recipients } = await clubRequest<{ recipients: number }>("/api/v1/owner/family-notices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key.current.value,
        },
        body: command,
      });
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

  const problem = error ? (
    <p role="alert" className="rounded-2xl bg-club-fill px-4 py-3 font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  return (
    <form
      id="escribir"
      onSubmit={submit}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-24 content-start gap-5 lg:col-start-1 lg:row-span-2 lg:row-start-1"
    >
      <h2 id={`${id}-title`} className="text-2xl font-bold">
        Escribir un aviso
      </h2>
      {assistant ? (
        <p className="-mt-2 text-club-soft">
          ¿No sabes cómo decirlo?{" "}
          <Link
            href={`/owner/ayudante?${new URLSearchParams({ organizationId, hacer: "aviso" })}`}
            className="inline-block py-1.5 font-semibold text-club-ink underline underline-offset-4"
          >
            Que lo escriba el ayudante
          </Link>
        </p>
      ) : null}
      <fieldset ref={chips} className="grid min-w-0 gap-4">
        <legend className="mb-2 text-lg font-semibold">¿Para quién?</legend>
        {target ? null : problem}
        {sites.map((site) => (
          <div key={site.id} role="group" aria-label={several ? site.name : "Grupos"}>
            {several ? <p className="mb-1.5 font-semibold text-club-soft">{site.name}</p> : null}
            <div className="flex flex-wrap gap-1.5">
              <GroupChip
                name={several ? "Toda la sede" : "Todo el club"}
                pressed={is("site", site.id)}
                onClick={() => choose({ kind: "site", id: site.id, locationId: site.id, name: site.name })}
              />
              {groups
                .filter(({ locationId }) => locationId === site.id)
                .map(({ id: groupId, name, locationId, look: leotard }) => (
                  <GroupChip
                    key={groupId}
                    name={name}
                    look={leotard}
                    pressed={is("group", groupId)}
                    onClick={() => choose({ kind: "group", id: groupId, locationId, name })}
                  />
                ))}
            </div>
          </div>
        ))}
        {classes.length ? (
          <label className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-semibold">
            O a una clase
            <select
              value={target?.kind === "class" ? target.id : ""}
              onChange={({ target: { value } }) => {
                const chosen = classes.find((option) => option.id === value);
                choose(
                  chosen ? { kind: "class", id: chosen.id, locationId: chosen.locationId, name: chosen.name } : null
                );
              }}
              className={cn(fieldClass, "w-auto min-w-[180px] flex-1 sm:max-w-[300px]")}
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

      {/* She writes on the notice itself, dressed as the group it is for. */}
      <div
        style={look && groupVars(look)}
        className="club-edge relative overflow-clip rounded-[26px] bg-club-fill lg:rounded-[30px]"
      >
        <p
          className={cn(
            "relative isolate flex min-h-[92px] items-center gap-4 overflow-clip px-5 py-4 text-xl font-bold leading-tight lg:px-7",
            look ? "bg-group text-club-paper" : target ? "bg-club-ink text-club-bg" : "bg-club-fill-2"
          )}
        >
          {look ? (
            <>
              <Cloth look={look} />
              <span className="relative rounded-[14px] bg-club-paper px-2.5 py-2">
                <Dress look={look} className="w-9" />
              </span>
            </>
          ) : null}
          <span className="relative min-w-0 break-words">
            {target ? `Para ${who}` : "Tu aviso"}
            {several && target && target.kind !== "site" ? (
              <span className="block text-base font-medium">{siteName(target.locationId)}</span>
            ) : null}
          </span>
        </p>
        <div className="grid gap-4 p-5 lg:p-7">
          <label className="grid gap-1.5 font-semibold">
            Título
            <input
              required
              maxLength={140}
              autoComplete="off"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={cn(fieldClass, "min-h-[58px] bg-club-bg text-xl font-bold")}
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
              className={cn(fieldClass, "bg-club-bg py-3 leading-snug")}
            />
            <p id={`${id}-care`} className="text-club-soft">
              Lo leen todas las familias. No pongas nada de salud ni nombres de gimnastas.
            </p>
          </div>
          <div className="border-t border-club-line pt-3">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold leading-snug">
              <input
                type="checkbox"
                checked={asks}
                onChange={(event) => setAsks(event.target.checked)}
                className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
              />
              Que contesten «Sí» o «No» por cada gimnasta
            </label>
            {asks ? (
              <>
                <p className="mb-3 mt-1">
                  Acaba el mensaje con la pregunta. Por ejemplo: <b className="font-semibold">«¿Viene al torneo?»</b>
                </p>
                <label className="grid max-w-[240px] gap-1.5 font-semibold">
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
              </>
            ) : null}
          </div>
        </div>
      </div>
      {target ? problem : null}
      <ClubButton type="submit" aria-disabled={busy || undefined} className="justify-self-start">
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
      const { people } = await clubRequest<{ people: number }>("/api/v1/owner/family-notices/remind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          locationId: notice.locationId,
          noticeId: notice.id,
        }),
      });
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
    { label: "Sin acceso al portal", who: unreachable },
  ].filter(({ who }) => who.length);

  const counts = [
    { label: "Sí", count: yes.length },
    { label: "No", count: no.length },
    ...(question?.open || waiting.length
      ? [{ label: question?.open ? "Sin contestar" : "No contestaron", count: waiting.length }]
      : []),
    ...(unreachable.length ? [{ label: "Sin acceso", count: unreachable.length }] : []),
  ];

  return (
    <li className="border-t border-club-line py-5 first:border-0">
      <div className="flex items-start gap-3">
        {notice.look ? <Dress look={notice.look} className="mt-0.5 w-9" /> : null}
        <div className="min-w-0">
          <h3 className="break-words text-lg font-semibold leading-snug">{notice.title}</h3>
          <p className="text-club-soft">
            {notice.to}, {notice.when}
          </p>
        </div>
      </div>
      <p className="mt-1.5 line-clamp-3 whitespace-pre-line break-words">{notice.body}</p>
      {question ? (
        <>
          <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
            {counts.map(({ label, count }) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-club-soft">{label}</dt>
                <dd className="font-club-display text-[28px] font-bold leading-none">{count}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-club-soft">
            De {question.gymnasts.length} {question.gymnasts.length === 1 ? "gimnasta" : "gimnastas"}.{" "}
            {question.open ? `Pueden contestar hasta el ${question.lastDay}.` : `Se cerró el ${question.lastDay}.`}
          </p>
          {question.open && unreachable.length ? (
            <p className="mt-1.5 font-semibold">
              {unreachable.length === 1
                ? "Hay una familia sin acceso al portal: díselo tú."
                : `De ${unreachable.length} gimnastas, nadie tiene acceso al portal: díselo tú.`}
            </p>
          ) : null}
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
          {question.remindTomorrow && waiting.length ? (
            <p className="text-club-soft">
              {question.remindedAt
                ? "Ya se lo has recordado. Podrás repetirlo mañana."
                : "Si alguna no contesta, mañana podrás recordárselo."}
            </p>
          ) : null}
          {question.canRemind && waiting.length ? (
            <ClubButton tone="soft" aria-disabled={busy || undefined} onClick={() => void remind()} className="mt-1">
              {busy ? "Enviando…" : "Recordárselo a quien no ha contestado"}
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
        <p role="alert" className="mt-2 rounded-2xl bg-club-fill px-4 py-3 font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </li>
  );
}
