"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { clubRequest, ClubRequestError, commandKey, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { GroupLeaveResult, GroupMovePreview, GroupMoveResult } from "@/modules/groups/domain/group-move";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { AthleteList } from "@/modules/owner-directory/application/list-athletes";

import { ClubButton } from "../controls";
import { monthName } from "../fees/amounts";
import { alreadyWaited, invoiceLoss } from "../fees/outlook";
import { feeText, joinNames, longDay } from "./facts";
import { GroupPicker } from "./GroupPicker";

interface MoveGroupProps {
  record: AthleteRecord;
  organizationId: string;
  groups: AthleteList["groups"];
  onChanged: () => void;
  /** While it is saved, she must not lose sight of how it ends. */
  onBusy: (busy: boolean) => void;
}

/** From one group to another, or out of one, all at once: she sees what happens and then says yes. */
export function MoveGroup({ record, organizationId, groups, onChanged, onBusy }: MoveGroupProps) {
  const policy = useOwnerPlanPolicy(organizationId);
  const id = useId();
  const mine = record.groups;
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [preview, setPreview] = useState<GroupMovePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const key = useRef("");
  const opener = useRef<HTMLButtonElement>(null);
  const summary = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const choice = useRef<HTMLParagraphElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const from = mine.length === 1 ? mine[0] : mine.find(({ groupId }) => groupId === leaving);
  const placesFor = (locationId: string) =>
    groups.filter(
      (group) => group.locationId === locationId && !record.groups.some(({ groupId }) => groupId === group.groupId)
    );
  // Who is not active in it yet, or is paused, can only leave it.
  const others = from?.status === "active" ? placesFor(from.locationId) : [];
  const offered = mine.length > 0 && !(policy.status === "ready" && policy.readOnly);
  // What opens is below the button, and a record is long: it is brought into view.
  useEffect(() => {
    if (preview) summary.current?.focus({ preventScroll: true });
    if (open) panel.current?.scrollIntoView({ block: "nearest" });
  }, [open, preview, leaving]);
  if (!offered && !said) return null;
  /** Back to choosing, with the focus where the choice is. */
  const chooseAgain = () => {
    setPreview(null);
    requestAnimationFrame(() => choice.current?.focus({ preventScroll: true }));
  };

  const nameOf = (groupId: string | null) => groups.find((group) => group.groupId === groupId)?.name ?? "su grupo nuevo";
  const { givenName, athleteId } = record.athlete;

  async function look(toGroupId: string | null) {
    if (busy || !from) return;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ organizationId, athleteId, ...(toGroupId ? { fromGroupId: from.groupId } : {}) });
      setPreview(await clubRequest<GroupMovePreview>(`/api/v1/owner/groups/${toGroupId ? `${toGroupId}/moves` : `${from.groupId}/leave`}?${query}`));
      key.current = commandKey("club-move");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function move({ toGroupId, fromGroupId, currentAmountCents }: GroupMovePreview) {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const [url, body] = toGroupId
        ? [`${toGroupId}/moves`, { organizationId, athleteId, fromGroupId }]
        : [`${fromGroupId}/leave`, { organizationId, athleteId }];
      const done = await clubRequest<GroupMoveResult | GroupLeaveResult>(`/api/v1/owner/groups/${url}`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current },
        body: JSON.stringify(body),
      });
      const group = nameOf(toGroupId);
      setSaid(
        "toGroupId" in done
          ? [
              `${givenName} ya está en ${group}.`,
              done.leftWithoutClass ? "Ese grupo todavía no tiene clases." : "",
              done.fee ? feeText(done.fee, group, done.feeFrom, currentAmountCents) : "",
            ]
              .filter(Boolean)
              .join(" ")
          : `${givenName} ya no está en ${from?.name}.`
      );
      setOpen(false);
      setPreview(null);
      setLeaving(null);
      window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      onChanged();
      requestAnimationFrame(() => answer.current?.focus({ preventScroll: true }));
    } catch (cause) {
      setError(errorText(cause));
      // Refused: something changed since she looked at it.
      if (cause instanceof ClubRequestError && cause.answered) chooseAgain();
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="mt-2.5 grid justify-items-start gap-2.5">
      <p
        ref={answer}
        role="status"
        tabIndex={-1}
        className="rounded-2xl bg-club-fill px-4 py-3 outline-none empty:hidden"
      >
        {said}
      </p>
      {offered ? (
        <ClubButton
          ref={opener}
          tone="soft"
          aria-expanded={open}
          disabled={busy}
          onClick={() => {
            setOpen(!open);
            setPreview(null);
            setLeaving(null);
            setError("");
            setSaid("");
          }}
        >
          Cambiar o dejar el grupo
        </ClubButton>
      ) : null}
      {open && offered && preview ? (
        <section
          ref={panel}
          aria-labelledby={id}
          className="grid w-full scroll-mb-4 scroll-mt-20 gap-3 rounded-[20px] bg-club-fill p-4"
        >
          <h4 id={id} ref={summary} tabIndex={-1} className="text-xl font-bold outline-none">
            {preview.toGroupId ? `De ${from?.name} a ${nameOf(preview.toGroupId)}` : `Deja ${from?.name}`}
          </h4>
          <MoveFacts
            preview={preview}
            group={nameOf(preview.toGroupId)}
            name={givenName}
            organizationId={organizationId}
            locationId={from?.locationId ?? ""}
          />
          {error ? <Alert>{error}</Alert> : null}
          <p className="flex flex-wrap gap-2">
            {preview.canMove ? (
              <ClubButton disabled={busy} onClick={() => void move(preview)}>
                {busy ? "Guardando…" : preview.toGroupId ? `Pasar a ${nameOf(preview.toGroupId)}` : "Sí, lo deja"}
              </ClubButton>
            ) : null}
            <ClubButton
              tone={preview.canMove ? "ghost" : "soft"}
              className={preview.canMove ? undefined : "bg-club-bg"}
              disabled={busy}
              onClick={() => {
                setError("");
                if (others.length) return chooseAgain();
                // Nothing else to choose: the answer was no.
                setPreview(null);
                setLeaving(null);
                setOpen(false);
                opener.current?.focus();
              }}
            >
              {others.length ? "Elegir otro grupo" : "No, sigue"}
            </ClubButton>
          </p>
        </section>
      ) : open && offered ? (
        <div ref={panel} className="grid w-full scroll-mb-4 scroll-mt-20 gap-2" aria-busy={busy}>
          {mine.length > 1 && !from ? (
            <>
              <p id={id} ref={choice} tabIndex={-1} className="font-semibold outline-none">
                ¿Qué grupo deja?
              </p>
              <GroupPicker
                groups={mine}
                value={null}
                onChange={setLeaving}
                labelledBy={id}
              />
            </>
          ) : (
            <>
              <p id={id} ref={choice} tabIndex={-1} className="font-semibold outline-none">
                {busy ? "Mirando…" : `Deja ${from?.name}.${others.length ? " ¿A cuál pasa?" : ""}`}
              </p>
              {others.length ? <GroupPicker groups={others} value={null} onChange={(groupId) => void look(groupId)} labelledBy={id} /> : null}
              <ClubButton tone="soft" className="justify-self-start" disabled={busy} onClick={() => void look(null)}>
                {others.length ? "A ninguno, solo lo deja" : "Ver qué pasa si lo deja"}
              </ClubButton>
            </>
          )}
          {error ? <Alert>{error}</Alert> : null}
        </div>
      ) : null}
    </div>
  );
}

const Alert = ({ children }: { children: string }) => (
  <p role="alert" className="font-semibold text-club-due">
    {children}
  </p>
);

function MoveFacts({
  preview,
  group,
  name,
  organizationId,
  locationId,
}: {
  preview: GroupMovePreview;
  group: string;
  name: string;
  organizationId: string;
  locationId: string;
}) {
  const { toGroupId, leaves, keeps, joins, movesOn, fee, feeFrom, canMove, groupFull, leftWithoutClass } = preview;
  if (!canMove) {
    const full = joins.filter((item) => item.full).map((item) => item.name);
    return (
      <p>
        {groupFull || !full.length
          ? `No queda sitio en ${group}.`
          : `No queda sitio en ${full.length === 1 ? "la clase" : "las clases"} ${joinNames(full)}.`}
      </p>
    );
  }
  const before = toGroupId ? "cambiarla de grupo" : "que lo deje";
  const later = joins.filter(({ startsOn }) => startsOn > movesOn);
  return (
    <ul className="grid gap-1.5">
      {leaves.length ? (
        <li>Desde hoy ya no está en la lista de {joinNames(leaves.map((item) => item.name))}.</li>
      ) : null}
      {keeps.length ? <li>Sigue en la lista de {joinNames(keeps.map((item) => item.name))}.</li> : null}
      {joins.length > later.length ? (
        <li>
          Desde hoy está en la lista de{" "}
          {joinNames(joins.filter(({ startsOn }) => startsOn <= movesOn).map((item) => item.name))}.
        </li>
      ) : null}
      {later.map((item) => (
        <li key={item.classTemplateId}>
          Estará en la lista de {item.name} desde el {longDay(item.startsOn)}.
        </li>
      ))}
      {leftWithoutClass ? (
        <li className="font-semibold">
          {toGroupId ? `${group} todavía no tiene clases: ` : ""}
          {name} no estará en ninguna lista{fee !== undefined ? " ni tendrá cuota" : ""}.
        </li>
      ) : null}
      {fee ? <li className="font-semibold">{feeText(fee, group, feeFrom, preview.currentAmountCents)}</li> : null}
      {(preview.invoices ?? []).map((one) => {
        const name = monthName(`${one.month}-01`);
        const loss = invoiceLoss(one);
        const isNow = one.month === movesOn.slice(0, 7);
        if (loss)
          return (
            <li key={one.month}>
              <b className="block font-semibold text-club-due">
                {loss === "lost" ? `Se queda sin cuota de ${name}` : `Su cuota de ${name} se queda parada`}
              </b>
              {isNow
                ? alreadyWaited(one)
                  ? `Ya estaba parada: revísala antes de ${before}.`
                  : `Prepárala antes de ${before} y no se pierde.`
                : loss === "stuck"
                  ? "No saldrá, ni la de su familia, hasta que revises su cuota."
                  : ""}
              {isNow ? (
                <ClubButton asChild tone="soft" className="mt-2 flex w-fit bg-club-bg">
                  <Link
                    href={`/owner/monthly-invoices?${new URLSearchParams({ organizationId, locationId, servicePeriod: one.month })}`}
                  >
                    Preparar las cuotas de {name}
                  </Link>
                </ClubButton>
              ) : null}
            </li>
          );
        if (!isNow) return null;
        if (one.after.state === "issued") return <li key={one.month}>La de {name} ya está preparada y no cambia.</li>;
        return one.after.state === "goes_out" && one.after.amountCents === one.before.amountCents ? (
          <li key={one.month}>La de {name} sale como siempre.</li>
        ) : null;
      })}
    </ul>
  );
}
