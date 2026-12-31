"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { shortNames } from "@/lib/club-ui/design";
import type { AttendanceMark, ClubClass } from "@/modules/owner-dashboard/application/club-day";

import { GroupPanel, RollCall } from "../attendance";
import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import type { ProgressTarget, ProgressTools } from "../progress/ProgressDialog";
import { cameIn, classDay, classState, clock, isFarAhead, missesList } from "./day";
import type { SaveNotice } from "./use-roll-calls";

const loadProgress = () => import("../progress/ProgressDialog").then((module) => module.ProgressDialog);
/** Apart from the list, which has to be there first. */
const ProgressDialog = dynamic(loadProgress);

const list = new Intl.ListFormat("es", { type: "conjunction" });

const NOT_SAVED = "No se ha podido guardar la lista. Comprueba la conexión y vuelve a pulsar «Guardar lista».";

function noticeText(notice: SaveNotice | undefined): string | null {
  switch (notice?.kind) {
    case "waiting":
      return notice.signedOut
        ? "Tu sesión ha caducado. La lista está guardada en este móvil: vuelve a entrar y se enviará sola."
        : "La lista está guardada en este móvil. Se enviará sola en cuanto haya conexión.";
    case "replaced":
      return "Otra persona cambió esta lista mientras tanto. Hemos dejado lo último que se apuntó.";
    case "noted":
      return "Apuntado. El resto de la lista se pasa cuando empiece la clase.";
    case "rejected":
      return `No se ha podido guardar ${notice.names.length > 3 ? "la lista" : `a ${list.format(notice.names)}`}. Vuelve a intentarlo; si sigue igual, recarga la página.`;
    case "error":
      return NOT_SAVED;
    default:
      return null;
  }
}

interface ClassPanelProps {
  organizationId: string;
  item: ClubClass;
  tools?: ProgressTools & { plan: boolean };
  now: Date;
  marks: Record<string, AttendanceMark | undefined>;
  /** Correcting a list that was already saved. */
  editing: boolean;
  saving: boolean;
  /** Something was tapped and is not saved. */
  changed: boolean;
  notice?: SaveNotice;
  next?: ClubClass;
  onMark: (gymnastId: string, mark: AttendanceMark) => void;
  onSave: () => void;
  onEdit: () => void;
  onCancel: () => void;
  onOpen: (item: ClubClass) => void;
}

/** The class being worked on: its list, or how it went. */
export function ClassPanel({
  organizationId,
  item,
  tools = { notes: false, levels: false, plan: false },
  now,
  marks,
  editing,
  saving,
  changed,
  notice,
  next,
  onMark,
  onSave,
  onEdit,
  onCancel,
  onOpen,
}: ClassPanelProps) {
  const [target, setTarget] = useState<ProgressTarget | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const policy = useOwnerPlanPolicy(organizationId);
  // A club over its plan always takes its lists; what goes around them waits (docs/producto/hoy-y-pasar-lista.md).
  const readOnly = policy.status === "ready" && policy.readOnly;
  const state = classState(item, now);
  const saved = state === "saved";
  const ahead = isFarAhead(item, now);
  const facts = [
    ...(item.today ? [] : [classDay(item, now)]),
    `${clock(item.startsAt, item.timezone)} a ${clock(item.endsAt, item.timezone)}`,
    item.place,
    ...(item.coachNames.length ? [`con ${list.format(item.coachNames)}`] : []),
  ];
  const text = noticeText(notice);
  const canNote = (tools.notes || tools.levels) && !ahead && !readOnly;
  // Fetched while there is signal: tapping somebody without it would break the screen.
  useEffect(() => {
    if (canNote) void loadProgress().catch(() => undefined);
  }, [canNote]);
  const live = !item.cancelled && Date.parse(item.startsAt) <= now.getTime() && Date.parse(item.endsAt) > now.getTime();
  const at = { organizationId, locationId: item.locationId, sessionId: item.id };
  const more = [
    ...(tools.plan
      ? [{ label: "Plan de la clase", href: `/owner/attendance/plan?${new URLSearchParams(at)}` }]
      : []),
    ...(tools.levels
      ? [{ label: "Niveles de todo el grupo", href: `/owner/skills/evaluate?${new URLSearchParams(at)}` }]
      : []),
  ];

  return (
    <>
      <GroupPanel look={item.look} name={item.name} facts={facts} live={live}>
        {item.visitors?.length && !item.cancelled ? (
          <p className="mb-3 text-lg font-semibold">
            {item.visitors.length === 1 ? "Viene a probar" : "Vienen a probar"}: {list.format(item.visitors)}. No {item.visitors.length === 1 ? "sale" : "salen"} en la lista.
          </p>
        ) : null}
        {item.cancelled ? (
          <p className="text-lg">Esta clase está cancelada. No hay lista que pasar.</p>
        ) : item.gymnasts.length === 0 ? (
          <p className="text-lg">Todavía no hay gimnastas en esta clase.</p>
        ) : saved && !editing ? (
          <Done
            now={now}
            item={item}
            notice={text}
            waiting={notice?.kind === "waiting"}
            next={next}
            onEdit={onEdit}
            onOpen={onOpen}
            // Before the class nobody has done anything yet; and what is written down needs signal.
            onNote={
              canNote && notice?.kind !== "waiting"
                ? (gymnast, button) => {
                    opener.current = button;
                    setTarget({
                      athleteId: gymnast.athleteId,
                      name: gymnast.name,
                      look: item.look,
                      organizationId,
                      locationId: item.locationId,
                      session: {
                        id: item.id,
                        enrollmentId: gymnast.id,
                        ...(item.today
                          ? {}
                          : {
                              date: new Intl.DateTimeFormat("en-CA", { timeZone: item.timezone }).format(
                                new Date(item.startsAt)
                              ),
                            }),
                      },
                    });
                  }
                : undefined
            }
          />
        ) : (
          <RollCall
            look={item.look}
            gymnasts={item.gymnasts}
            marks={marks}
            onMark={onMark}
            onSave={onSave}
            saving={saving}
            saved={saved}
            onCancel={editing ? onCancel : undefined}
            startsAt={ahead && !saved ? clock(item.startsAt, item.timezone) : undefined}
            // A notice the server refused is still to be sent, though nobody has tapped anything since.
            unchanged={ahead && !saved && !changed && notice?.kind !== "rejected"}
            notice={text}
          />
        )}
      </GroupPanel>
      {item.cancelled || item.gymnasts.length === 0 || !more.length ? null : (
        <p className="mt-1.5 flex flex-wrap gap-x-5 px-1 lg:justify-end">
          {more.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
            >
              {label}
            </Link>
          ))}
        </p>
      )}
      {target ? (
        <ProgressDialog
          target={target}
          tools={tools}
          onClose={() => {
            setTarget(null);
            requestAnimationFrame(() => opener.current?.focus());
          }}
        />
      ) : null}
    </>
  );
}

function Done({
  now,
  item,
  notice,
  waiting,
  next,
  onEdit,
  onOpen,
  onNote,
}: {
  now: Date;
  item: ClubClass;
  notice: string | null;
  waiting: boolean;
  next?: ClubClass;
  onEdit?: () => void;
  onOpen: (item: ClubClass) => void;
  /** Something to write down about one of them. */
  onNote?: (gymnast: ClubClass["gymnasts"][number], button: HTMLElement) => void;
}) {
  const names = shortNames(item.gymnasts);
  // Nothing to press yet for a class that is still far away.
  const later = next ? isFarAhead(next, now) : false;
  const total = item.gymnasts.length;
  const came = cameIn(item);
  const who = (mark: AttendanceMark) =>
    item.gymnasts.filter((gymnast) => gymnast.mark === mark).map(({ id }) => names.get(id)!);
  const [absent, excused, late] = [who("absent"), who("excused"), who("late")];
  const sentences = [
    isFarAhead(item, now)
      ? `${came === 1 ? "Viene" : "Vienen"} ${came} de ${total}.`
      : came === total
        ? `Pleno: ${total} de ${total}.`
        : `${came === 1 ? "Ha" : "Han"} venido ${came} de ${total}.`,
    absent.length ? `${absent.length === 1 ? "Falta" : "Faltan"} ${list.format(absent)}.` : "",
    excused.length ? `${excused.length === 1 ? "Avisó" : "Avisaron"} ${list.format(excused)}.` : "",
    late.length ? `${late.length === 1 ? "Llegó" : "Llegaron"} tarde ${list.format(late)}.` : "",
  ];
  return (
    <div className="grid gap-4">
      {onNote ? null : (
        <div aria-hidden="true" className="flex flex-wrap gap-1.5 rounded-[18px] bg-club-bg p-3 lg:gap-2 lg:p-4">
          {item.gymnasts.map((gymnast) => (
            <Leotard
              key={gymnast.id}
              look={item.look}
              name={gymnast.name}
              empty={gymnast.mark === "absent" || gymnast.mark === "excused"}
              className="w-9 lg:w-11"
            />
          ))}
        </div>
      )}
      <div className="px-1">
        <h3 className="text-[28px] font-bold lg:text-4xl">
          {waiting ? "Lista guardada en este móvil" : "Lista guardada"}
        </h3>
        <p className="mt-2 text-lg leading-snug">{sentences.filter(Boolean).join(" ")}</p>
        <p className="mt-1 text-lg leading-snug">
          {!next
            ? "No queda ninguna lista por pasar."
            : missesList(next, now)
              ? `Falta la lista de ${next.name}.`
              : `${later ? "Después," : "Ahora toca"} ${next.name}, a las ${clock(next.startsAt, next.timezone)}.`}
        </p>
        {notice ? (
          <p role="status" className="mt-3 rounded-2xl bg-club-bg px-4 py-3 font-medium text-club-ink">
            {notice}
          </p>
        ) : null}
        <p className="mt-4 flex flex-wrap gap-2">
          {next && !later ? (
            <ClubButton tone="onGroup" onClick={() => onOpen(next)}>
              Pasar {next.name}
            </ClubButton>
          ) : null}
          {onEdit ? (
            <ClubButton tone="ghost" onClick={onEdit}>
              Corregir
            </ClubButton>
          ) : null}
        </p>
      </div>
      {onNote ? (
        <section aria-label="Apuntar algo" className="rounded-[18px] bg-club-bg p-3 text-club-ink lg:p-4">
          <p className="px-1 pb-2.5 font-semibold">¿Algo que apuntar? Toca a la gimnasta.</p>
          <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
            {item.gymnasts.map((gymnast) => (
              <li key={gymnast.id} className="min-w-0">
                <button
                  type="button"
                  aria-label={`Apuntar algo de ${gymnast.name}`}
                  onClick={(event) => onNote(gymnast, event.currentTarget)}
                  className="grid h-full min-h-[76px] w-full content-start justify-items-center gap-1 rounded-[14px] px-1 pb-1.5 pt-2 text-center transition-transform duration-100 [--club-focus:var(--club-ink)] hover:bg-club-fill active:scale-[0.96]"
                >
                  <Leotard
                    look={item.look}
                    name={gymnast.name}
                    empty={gymnast.mark === "absent" || gymnast.mark === "excused"}
                    className="w-9 lg:w-10"
                  />
                  <span className="max-w-full hyphens-auto break-words text-sm font-medium leading-tight">
                    {names.get(gymnast.id)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
