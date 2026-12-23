"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { clubRequest, commandKey, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { JoinFee } from "@/modules/groups/domain/join-fee";
import type { AthleteList } from "@/modules/owner-directory/application/list-athletes";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { feeText } from "./facts";
import { GroupPicker } from "./GroupPicker";

export interface Joined {
  athleteId: string;
  /** Lists she is in from now on. Missing while joining a group does not enroll. */
  enrollments?: unknown[];
  /** The fee of those classes. */
  fee?: JoinFee | null;
}

/** What joining a group did, without promising a list she is not in. The fee is only for who sees money. */
export function joinedText(name: string, group: string, joined: Joined, isNew: boolean, money = false): string {
  if (!joined.enrollments)
    return `${name} ya está en ${group}. Para que salga en la lista, falta apuntar su clase en Inscripciones.`;
  if (joined.enrollments.length === 0) {
    // Somebody who already trained may have been in those classes before.
    return `${name} ya está en ${group}. ${isNew ? "Ese grupo todavía no tiene clases." : "No ha hecho falta añadir más clases."}`;
  }
  const fee = money && joined.fee ? ` ${feeText(joined.fee, group)}` : "";
  return `${name} ya está en ${group} y sale en sus listas.${fee}`;
}

interface AddGymnastProps {
  organizationId: string;
  locationId?: string | null;
  /** Brings a whole list instead. Only for who may import. */
  importHref: string | null;
  /** The fee she gets, or that it is missing, is said too. */
  seesMoney?: boolean;
  /** With its words, inside an empty screen. */
  inWords?: boolean;
}

/** The "+" of the header: a name, a group, and she is in. */
export function AddGymnast({ organizationId, locationId, importHref, seesMoney, inWords = false }: AddGymnastProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {inWords ? (
        <ClubButton onClick={() => setOpen(true)}>Añadir gimnasta</ClubButton>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Añadir gimnasta"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-go text-club-go-ink transition-transform duration-100 active:scale-[0.96]"
        >
          <ClubIcon name="mas" />
        </button>
      )}
      <ClubDialog
        open={open}
        onClose={() => setOpen(false)}
        label="Añadir gimnasta"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        <AddForm
          organizationId={organizationId}
          locationId={locationId}
          importHref={importHref}
          seesMoney={seesMoney}
          onClose={() => setOpen(false)}
        />
      </ClubDialog>
    </>
  );
}

function AddForm({
  organizationId,
  locationId,
  importHref,
  seesMoney,
  onClose,
}: AddGymnastProps & { onClose: () => void }) {
  const id = useId();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const scope = new URLSearchParams({ organizationId });
  if (locationId) scope.set("locationId", locationId);
  const query = scope.toString();
  const [groups, setGroups] = useState<AthleteList["groups"] | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [names, setNames] = useState({ givenName: "", familyName: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [groupsError, setGroupsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  /** Somebody with the same name: asked once before creating another. */
  const [twin, setTwin] = useState<{ text: string; athleteId: string; archived: boolean } | null>(null);
  const [done, setDone] = useState<{ text: string; athleteId: string } | null>(null);
  const key = useRef<{ body: string; value: string } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    clubRequest<AthleteList>(`/api/v1/owner/athletes?${query}&pageSize=1`, { signal: controller.signal })
      .then((list) => {
        setGroups(list.groups);
        if (list.groups.length === 1) setGroupId(list.groups[0]!.groupId);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setGroupsError(errorText(cause));
      });
    return () => controller.abort();
  }, [query, attempt]);
  useEffect(() => {
    if (done) result.current?.focus();
  }, [done]);

  const change = (values: Partial<typeof names>) => {
    setNames((all) => ({ ...all, ...values }));
    setTwin(null);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const group = groups?.find((item) => item.groupId === groupId);
    if (busy || !group) {
      if (!group) setError("Elige su grupo.");
      return;
    }
    const givenName = names.givenName.trim();
    const familyName = names.familyName.trim();
    const name = `${givenName} ${familyName}`;
    setBusy(true);
    setError("");
    try {
      if (!twin) {
        // Also the archived ones: a girl who comes back keeps her record.
        const known = await Promise.all(
          ["active", "archived"].map((status) =>
            clubRequest<AthleteList>(
              `/api/v1/owner/athletes?${query}&${new URLSearchParams({ q: name, status, pageSize: "100" })}`
            )
          )
        );
        const same = (text: string) => text.localeCompare(name, "es", { sensitivity: "base" }) === 0;
        const match = known
          .flatMap((list) => list.items)
          .find((item) => same(item.name) || same(`${item.givenName} ${item.familyName}`));
        if (match) {
          const group = match.groups[0]?.name;
          const where = !match.isActive ? ", archivada" : group ? ` en ${group}` : ", sin grupo";
          setTwin({
            text: `Ya hay una ficha de ${match.givenName} ${match.familyName}${where}.`,
            athleteId: match.athleteId,
            archived: !match.isActive,
          });
          return;
        }
      }
      const body = JSON.stringify({ organizationId, newAthlete: { givenName, familyName } });
      const wanted = `${groupId}:${body}`;
      if (key.current?.body !== wanted) key.current = { body: wanted, value: commandKey("club-gymnast") };
      const joined = await clubRequest<Joined>(`/api/v1/owner/groups/${group.groupId}/memberships`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body,
      });
      key.current = null;
      setDone({ text: joinedText(givenName, group.name, joined, true, seesMoney), athleteId: joined.athleteId });
      window.dispatchEvent(new Event(GYMNASTS_CHANGED));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="grid gap-4 p-6">
        <h2 ref={result} tabIndex={-1} className="text-[28px] font-bold outline-none">
          Ficha creada
        </h2>
        <p className="text-lg">{done.text}</p>
        <p className="flex flex-wrap gap-2">
          <ClubButton
            onClick={() => {
              setDone(null);
              setTwin(null);
              setNames({ givenName: "", familyName: "" });
              requestAnimationFrame(() => first.current?.focus());
            }}
          >
            Añadir a alguien más
          </ClubButton>
          <ClubButton asChild tone="soft">
            <Link href={`/owner/athletes?${query}&athleteId=${done.athleteId}`} onClick={onClose}>
              Ver su ficha
            </Link>
          </ClubButton>
          <ClubButton tone="ghost" onClick={onClose}>
            Cerrar
          </ClubButton>
        </p>
      </div>
    );
  }

  if (readOnly) {
    // Said before typing anything, not after.
    return (
      <div className="grid justify-items-start gap-4 p-6">
        <h2 className="text-[28px] font-bold">Ahora no se puede añadir</h2>
        <p className="text-lg">
          Tu club está en solo lectura porque supera los límites de su plan. Los datos se conservan.
        </p>
        <ClubButton tone="soft" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>
    );
  }

  const field = "min-h-[50px] w-full rounded-[14px] bg-club-fill px-3.5";
  return (
    <form onSubmit={submit} className="grid gap-4 p-6">
      <h2 className="text-[28px] font-bold">Añadir gimnasta</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          Nombre
          <input
            ref={first}
            autoFocus
            required
            maxLength={100}
            autoComplete="off"
            value={names.givenName}
            onChange={(event) => change({ givenName: event.target.value })}
            className={field}
          />
        </label>
        <label className="grid gap-1.5 font-semibold">
          Apellidos
          <input
            required
            maxLength={100}
            autoComplete="off"
            value={names.familyName}
            onChange={(event) => change({ familyName: event.target.value })}
            className={field}
          />
        </label>
      </div>
      <div className="grid gap-1.5">
        <span id={`${id}-group`} className="font-semibold">
          Su grupo
        </span>
        {groups === null ? (
          groupsError ? (
            <div role="alert" className="grid justify-items-start gap-2">
              <p>{groupsError}</p>
              <ClubButton
                tone="soft"
                onClick={() => {
                  setGroupsError("");
                  setAttempt((value) => value + 1);
                }}
              >
                Volver a intentarlo
              </ClubButton>
            </div>
          ) : (
            <p role="status" className="text-club-soft">
              Cargando los grupos…
            </p>
          )
        ) : groups.length ? (
          <GroupPicker groups={groups} value={groupId} onChange={setGroupId} labelledBy={`${id}-group`} />
        ) : (
          <p className="text-club-soft">
            Todavía no hay grupos.{" "}
            <Link
              href={`/owner/groups?${query}`}
              onClick={onClose}
              className="font-semibold text-club-ink underline underline-offset-4"
            >
              Crear el primero
            </Link>
          </p>
        )}
      </div>
      {importHref ? (
        <p className="text-club-soft">
          ¿Tienes la lista en Excel?{" "}
          <Link
            href={importHref}
            onClick={onClose}
            className="font-semibold text-club-ink underline underline-offset-4"
          >
            Tráela entera
          </Link>
        </p>
      ) : null}
      {/* With many groups the form scrolls; what is asked and the buttons do not. */}
      <div className="sticky bottom-0 -mx-6 -mb-6 grid gap-3 bg-club-bg px-6 pb-6 pt-3">
        {twin ? (
          <p role="alert" className="rounded-2xl bg-club-fill px-4 py-3">
            {twin.text} ¿Es la misma persona?
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="font-semibold text-club-due">
            {error}
          </p>
        ) : null}
        <p className="flex flex-wrap gap-2">
          {twin ? (
            <>
              <ClubButton asChild>
                <Link
                  href={`/owner/athletes?${query}${twin.archived ? "&status=archived" : ""}&athleteId=${twin.athleteId}`}
                  onClick={onClose}
                >
                  Sí, ver su ficha
                </Link>
              </ClubButton>
              <ClubButton type="submit" tone="soft" disabled={busy}>
                {busy ? "Añadiendo…" : "No, añadir"}
              </ClubButton>
            </>
          ) : (
            <ClubButton type="submit" disabled={busy || !groups?.length}>
              {busy ? "Añadiendo…" : "Añadir al grupo"}
            </ClubButton>
          )}
          <ClubButton tone="ghost" onClick={onClose}>
            Cancelar
          </ClubButton>
        </p>
      </div>
    </form>
  );
}
