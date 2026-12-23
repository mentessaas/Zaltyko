"use client";

import Link from "next/link";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { shortNames } from "@/lib/club-ui/design";
import type { AttendanceMark, ClubClass } from "@/modules/owner-dashboard/application/club-day";

import { GroupPanel, RollCall } from "../attendance";
import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { cameIn, classDay, classState, clock, isFarAhead, missesList } from "./day";
import type { SaveNotice } from "./use-roll-calls";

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
  const policy = useOwnerPlanPolicy(organizationId);
  // Only when it is known for sure; otherwise the server decides when saving.
  const locked = policy.status === "ready" && policy.readOnly;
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
  const live = !item.cancelled && Date.parse(item.startsAt) <= now.getTime() && Date.parse(item.endsAt) > now.getTime();
  const details = new URLSearchParams({
    organizationId,
    locationId: item.locationId,
    sessionId: item.id,
    vista: "detalle",
  });

  return (
    <>
      <GroupPanel look={item.look} name={item.name} facts={facts} live={live}>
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
            onEdit={locked ? undefined : onEdit}
            onOpen={onOpen}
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
            locked={locked}
            onCancel={editing ? onCancel : undefined}
            startsAt={ahead && !saved ? clock(item.startsAt, item.timezone) : undefined}
            unchanged={ahead && !saved && !changed}
            notice={text}
          />
        )}
      </GroupPanel>
      {item.cancelled || item.gymnasts.length === 0 ? null : (
        <p className="mt-1.5 px-1 lg:text-right">
          <Link
            href={`/owner/attendance?${details}`}
            className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
          >
            Notas, niveles y plan de {item.name}
          </Link>
        </p>
      )}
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
}: {
  now: Date;
  item: ClubClass;
  notice: string | null;
  waiting: boolean;
  next?: ClubClass;
  onEdit?: () => void;
  onOpen: (item: ClubClass) => void;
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
    </div>
  );
}
