"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { clubRequest, commandKey, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import type { AthleteList, AthleteListItem } from "@/modules/owner-directory/application/list-athletes";

import { AttendanceDots } from "../attendance";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import type { ProgressTools } from "../progress/ProgressDialog";
import { AddAdult } from "./AddAdult";
import { EditAdult } from "./EditAdult";
import { EditGymnast } from "./EditGymnast";
import { joinedText, type Joined } from "./AddGymnast";
import { ageOf, joinNames, lastMarks, longDay, owedBy, scheduleText, whatsappHref } from "./facts";
import { GroupPicker } from "./GroupPicker";
import { LeaveClub } from "./LeaveClub";
import { FamilyAccess } from "./FamilyAccess";
import { MoveGroup } from "./MoveGroup";
import { PauseGymnast } from "./PauseGymnast";
import { SeparateFamily } from "./SeparateFamily";
import { JoinClass, OneClass } from "./SingleClass";

const HerGymnast = dynamic(() => import("../gymnast/HerGymnast").then((module) => module.HerGymnast));
const ProgressDialog = dynamic(() => import("../progress/ProgressDialog").then((module) => module.ProgressDialog));

export interface RecordScope {
  organizationId: string;
  /** Set when the person works one site at a time. */
  locationId: string | null;
  coach: boolean;
  /** May give a gymnast her first group: owner or admin with every site. */
  canPlace: boolean;
  /** Groups and classes go together: changing group also changes her lists. */
  canMove?: boolean;
  seesMoney?: boolean;
  /** Her data and those of her family can be changed here, with the country of the club to read a telephone. Not in the demo. */
  edit?: { country: string | null };
  /** Its name, for the messages that she sends. */
  club?: string;
  /** Time zone of each site, the open ones first: a group starts on the day it is there. */
  timezones: Record<string, string>;
  /** What can be written down about her. */
  tools?: ProgressTools;
}

interface GymnastRecordProps {
  scope: RecordScope;
  athleteId: string;
  /** What the list already knows, to paint at once. */
  known?: AthleteListItem;
  groups: AthleteList["groups"];
  /** "3 de 48", and who comes before and after in the list. */
  place?: { at: number; of: number; previous?: string; next?: string };
  onOpen: (athleteId: string) => void;
  onClose: () => void;
}

export function GymnastRecord({ scope, athleteId, known, groups, place, onOpen, onClose }: GymnastRecordProps) {
  const query = new URLSearchParams({ organizationId: scope.organizationId });
  if (scope.locationId) query.set("locationId", scope.locationId);
  const search = query.toString();
  const [read, setRead] = useState<{ id: string; record?: AthleteRecord; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** She is being moved: leaving now would hide how it ended. */
  const [moving, setMoving] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    clubRequest<AthleteRecord>(`/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/record?${search}`, {
      signal: controller.signal,
    })
      .then((record) => setRead({ id: athleteId, record }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setRead({ id: athleteId, error: errorText(cause) });
      });
    return () => controller.abort();
  }, [athleteId, search, attempt]);
  // Each gymnast is a new page for who listens to it.
  useEffect(() => title.current?.focus({ preventScroll: true }), [athleteId]);

  const again = useCallback(() => setAttempt((value) => value + 1), []);
  const record = read?.id === athleteId ? read.record : undefined;
  const error = read?.id === athleteId ? read.error : undefined;
  const group = record?.groups[0];
  const look =
    group?.look ?? groups.find(({ groupId }) => groupId === (group ?? known?.groups[0])?.groupId)?.look ?? null;
  const name = record?.athlete.name ?? known?.name ?? "";
  const names = (record?.groups ?? known?.groups ?? []).map((item) => item.name);
  const about = [
    ageOf(record?.athlete.dateOfBirth ?? known?.dateOfBirth),
    names.length ? names.join(", ") : record || known ? "Sin grupo" : null,
    record && !record.athlete.isActive ? "ficha archivada" : null,
    record?.groups.length && record.groups.every(({ status }) => status === "paused") ? "en pausa" : null,
  ].filter(Boolean);
  const cloth = look ? groupVars(look) : ({ "--group": "#26305e" } as React.CSSProperties);
  const onCloth = "text-club-paper [--club-focus-offset:3px] [--club-focus:#fff]";
  const round =
    "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#ffffff2e] hover:bg-[#ffffff4a] disabled:opacity-40";

  return (
    <>
      <header className="contents">
        {/* Closing her and going to the next one stay at hand while the record scrolls.
            At the top the cloth shows through; `data-scrolled` comes from the pane. */}
        <div
          style={cloth}
          className={cn(
            onCloth,
            "sticky top-0 z-10 flex h-[68px] items-center gap-2 px-4 [[data-scrolled]_&]:bg-group"
          )}
        >
          <button type="button" disabled={moving} onClick={onClose} aria-label="Cerrar la ficha" className={round}>
            <ClubIcon name="cerrar" />
          </button>
          <span className="flex-1 text-center">{place ? `${place.at} de ${place.of}` : ""}</span>
          {place ? (
            <>
              <button
                type="button"
                disabled={moving || !place.previous}
                onClick={() => onOpen(place.previous!)}
                aria-label="Gimnasta anterior"
                className={round}
              >
                <ClubIcon name="anterior" />
              </button>
              <button
                type="button"
                disabled={moving || !place.next}
                onClick={() => onOpen(place.next!)}
                aria-label="Gimnasta siguiente"
                className={round}
              >
                <ClubIcon name="siguiente" />
              </button>
            </>
          ) : null}
        </div>
        <div style={cloth} className={cn(onCloth, "relative -mt-[68px] overflow-clip bg-group px-4 pb-5 pt-[76px]")}>
          {look ? <Cloth look={look} /> : null}
          <div className="relative flex items-center gap-4">
            {look && record?.avatar ? (
              <HerGymnast look={record.avatar} leotard={look} name={name} className="h-[158px] w-[112px]">
                <Leotard look={look} name={name} className="w-[74px]" />
              </HerGymnast>
            ) : (
              <span className="shrink-0 rounded-[22px] bg-club-paper px-3 py-2.5 text-club-paper-ink">
                {look ? (
                  <Leotard look={look} name={name} className="w-[74px]" />
                ) : (
                  <ClubIcon name="gimnastas" className="h-[74px] w-[74px]" />
                )}
              </span>
            )}
            <div className="min-w-0">
              <h2 ref={title} tabIndex={-1} className="break-words text-[30px] font-bold outline-none">
                {name || (error ? "Ficha no disponible" : "Abriendo la ficha…")}
              </h2>
              <p className="mt-1">{about.join(", ")}</p>
            </div>
          </div>
        </div>
      </header>

      {error ? (
        <div role="alert" className="grid justify-items-start gap-3 p-5">
          <p>{error}</p>
          <ClubButton tone="soft" onClick={again}>
            Volver a intentarlo
          </ClubButton>
        </div>
      ) : !record ? (
        <p role="status" className="p-5 text-club-soft">
          Cargando el resto…
        </p>
      ) : (
        <Facts record={record} scope={scope} search={search} groups={groups} onChanged={again} onMoving={setMoving} />
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-club-line px-5 py-[18px] first:border-0">
      <h3 className="mb-2 text-[15px] font-semibold text-club-soft [font-family:inherit]">{title}</h3>
      {children}
    </section>
  );
}

function Facts({
  record,
  scope,
  search,
  groups,
  onChanged,
  onMoving,
}: {
  record: AthleteRecord;
  scope: RecordScope;
  search: string;
  groups: AthleteList["groups"];
  onChanged: () => void;
  onMoving: (moving: boolean) => void;
}) {
  const marks = lastMarks(record.attendance.recent);
  const came = marks.filter((mark) => mark === "present" || mark === "late").length;
  const group = record.groups[0];
  const site = scope.locationId ?? group?.locationId ?? Object.keys(scope.timezones)[0];
  const timezone = (site && scope.timezones[site]) || Object.values(scope.timezones)[0];
  const policy = useOwnerPlanPolicy(scope.organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const at = new URLSearchParams(search);
  if (site) at.set("locationId", site);
  const line = "flex flex-wrap items-center gap-x-3.5 gap-y-2";
  const { tools } = scope;
  const [writing, setWriting] = useState(false);
  const writer = useRef<HTMLButtonElement>(null);

  return (
    <div>
      {record.fees ? (
        <Section title="Cuotas">
          {record.fees.items.length === 0 ? (
            <p className="font-semibold">Nada pendiente</p>
          ) : (
            <div className={line}>
              <div className="grid min-w-[150px] flex-1 gap-2">
                {record.fees.items.map((fee) => {
                  const { hers, family } = owedBy(fee, record.athlete.athleteId);
                  return (
                    <div key={`${fee.familyId}:${fee.currency}`} className="grid gap-2">
                      {hers ? (
                        <p>
                          <b className={hers.overdue ? "text-club-due" : undefined}>
                            {hers.overdue ? "Debe" : "Pendiente"} {hers.amount}
                          </b>
                          <span className="block text-club-soft">
                            {hers.overdue ? "Desde el" : "Vence el"} {longDay(hers.since, timezone)}
                          </span>
                        </p>
                      ) : null}
                      {family ? (
                        <p>
                          <b className="font-semibold">
                            La familia {family.overdue ? "debe" : "tiene pendiente"} {hers ? "además " : ""}
                            {family.amount} {family.names.length ? `por ${joinNames(family.names)}` : "de otros gastos"}
                          </b>
                          <span className="block text-club-soft">
                            {family.overdue ? "Desde el" : "Vence el"} {longDay(family.since, timezone)}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <ClubButton asChild tone="soft">
                <Link href={`/owner/payments?${at}#familia-${record.fees.items[0]!.familyId}`}>Ir a Cobros</Link>
              </ClubButton>
            </div>
          )}
        </Section>
      ) : null}

      {record.family ? (
        <Section title="Familia">
          {record.family.flatMap(({ guardians }) => guardians).length === 0 ? (
            <p>Todavía no hay nadie apuntado.</p>
          ) : (
            <ul className="grid gap-3.5">
              {record.family.flatMap(({ familyId, guardians }) =>
                guardians.map((adult) => {
                  const whatsapp = adult.phone ? whatsappHref(adult.phone) : null;
                  return (
                    <li key={`${familyId}:${adult.guardianId}`} className="grid gap-2">
                      <p>
                        <b className="font-semibold">{adult.name}</b>
                        {adult.isPayer ? <span className="block text-club-soft">Paga las cuotas</span> : null}
                        {adult.phone || adult.email ? null : (
                          <span className="block text-club-soft">Sin teléfono ni correo</span>
                        )}
                        {adult.phone ? <span className="block text-club-soft">{adult.phone}</span> : null}
                        {adult.email ? <span className="block break-words text-club-soft">{adult.email}</span> : null}
                      </p>
                      {adult.phone ? (
                        <div className="flex flex-wrap gap-2">
                          <ClubButton asChild tone="soft">
                            <a href={`tel:${adult.phone.replace(/[^\d+]/g, "")}`} aria-label={`Llamar a ${adult.name}`}>
                              Llamar
                            </a>
                          </ClubButton>
                          {whatsapp ? (
                            <ClubButton asChild tone="soft">
                              <a
                                href={whatsapp}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Escribir a ${adult.name} por WhatsApp`}
                              >
                                WhatsApp
                              </a>
                            </ClubButton>
                          ) : null}
                        </div>
                      ) : null}
                      {scope.edit && adult.access && site ? (
                        <FamilyAccess organizationId={scope.organizationId} locationId={site} club={scope.club} timezone={timezone} adult={adult} access={adult.access} readOnly={readOnly} onBusy={onMoving} onChanged={onChanged} />
                      ) : null}
                      {scope.edit && scope.canPlace && record.athlete.isActive && site && !readOnly ? (
                        <EditAdult organizationId={scope.organizationId} locationId={site} adult={adult} country={scope.edit.country} onSaved={onChanged} />
                      ) : null}
                    </li>
                  );
                })
              )}
            </ul>
          )}
          {scope.canPlace && record.athlete.isActive ? (
            <AddAdult
              key={record.athlete.athleteId}
              organizationId={scope.organizationId}
              athleteId={record.athlete.athleteId}
              girl={record.athlete.givenName}
              first={!record.family.some(({ guardians }) => guardians.length)}
              onAdded={onChanged}
            />
          ) : null}
          {scope.edit && scope.canPlace && !readOnly
            ? record.family.map((family) => (
                <div key={record.family!.length > 1 ? family.familyId : record.athlete.athleteId} className="mt-2.5">
                  <SeparateFamily organizationId={scope.organizationId} athleteId={record.athlete.athleteId} girl={record.athlete.givenName} family={family} another={record.family!.length > 1} onBusy={onMoving} onDone={onChanged} />
                </div>
              ))
            : null}
        </Section>
      ) : null}

      <Section title="Últimas clases">
        <p className={line}>
          <AttendanceDots marks={marks} />
          {marks.length ? (
            <span aria-hidden="true">
              Ha venido a {came} de {marks.length}
            </span>
          ) : null}
        </p>
      </Section>

      <Section title="Entrena">
        {record.classes.length ? (
          <ul className="grid gap-1.5">
            {record.classes.map((item) => (
              <li key={item.enrollmentId}>
                <b className="font-semibold">{scheduleText(item.schedule) ?? item.name}</b>
                <span className="block text-club-soft">
                  {[
                    item.schedule.length ? item.name : "Todavía sin día ni hora",
                    item.status === "trial"
                      ? "de prueba"
                      : item.status === "paused"
                        ? "en pausa"
                        : item.status === "pending"
                          ? "sin activar"
                          : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
                {scope.coach || readOnly || !record.athlete.isActive ? null : (
                  <OneClass key={item.version} item={item} canLeave={record.classes.length > 1 || !record.groups.length} girl={record.athlete.givenName} organizationId={scope.organizationId} timezones={scope.timezones} onBusy={onMoving} onChanged={onChanged} />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No está en ninguna clase, así que no sale en las listas.</p>
        )}
        {scope.coach || !record.athlete.isActive ? null : (
          <>
            {scope.canMove ? (
              <MoveGroup
                record={record}
                organizationId={scope.organizationId}
                groups={groups}
                onChanged={onChanged}
                onBusy={onMoving}
              />
            ) : null}
            <JoinGroup record={record} scope={scope} groups={groups} onChanged={onChanged} />
            {readOnly ? null : <JoinClass key={`class:${record.athlete.athleteId}`} record={record} organizationId={scope.organizationId} timezones={scope.timezones} onBusy={onMoving} onChanged={onChanged} />}
            {scope.edit && !readOnly ? (
              <div className="mt-2.5">
                <PauseGymnast key={record.athlete.athleteId} organizationId={scope.organizationId} record={record} onBusy={onMoving} onChanged={onChanged} />
              </div>
            ) : null}
          </>
        )}
      </Section>

      {site && record.athlete.isActive && (tools?.notes || tools?.levels) ? (
        <Section title="Cómo va">
          <ClubButton ref={writer} tone="soft" onClick={() => setWriting(true)}>
            {tools.notes && tools.levels
              ? "Apuntar nota o elementos"
              : tools.notes
                ? "Apuntar una nota"
                : "Marcar lo que ha conseguido"}
          </ClubButton>
          <ProgressDialog
            target={
              writing
                ? {
                    athleteId: record.athlete.athleteId,
                    name: record.athlete.name,
                    look: group?.look ?? null,
                    organizationId: scope.organizationId,
                    locationId: site,
                  }
                : null
            }
            tools={tools}
            onClose={() => {
              setWriting(false);
              requestAnimationFrame(() => writer.current?.focus());
              onChanged();
            }}
          />
        </Section>
      ) : null}

      {record.levels?.length ? (
        <Section title="Niveles">
          <ul className="grid gap-2">
            {record.levels.map((track) => (
              <li key={track.templateId}>
                <b className="font-semibold">{track.currentLevel ?? "Sin nivel todavía"}</b>
                <span className="block text-club-soft">
                  {track.overallPercent} % de {track.name}
                  {track.readyToPass ? ". Puede pasar de nivel" : ""}
                </span>
              </li>
            ))}
          </ul>
          {site ? (
            <ClubButton asChild tone="soft" className="mt-2.5">
              <Link href={`/owner/skills/athletes/${record.athlete.athleteId}?${at}`}>Ver sus niveles</Link>
            </ClubButton>
          ) : null}
        </Section>
      ) : null}

      {scope.edit && !scope.coach && site && record.athlete.isActive && !readOnly ? (
        <Section title="Sus datos">
          <EditGymnast key={record.athlete.athleteId} organizationId={scope.organizationId} locationId={site} athlete={record.athlete} onSaved={onChanged} />
        </Section>
      ) : null}
      {scope.edit && scope.canPlace && site && !(readOnly && !record.athlete.isActive) ? (
        <div className="border-t border-club-line px-5 py-3">
          <LeaveClub key={record.athlete.athleteId} organizationId={scope.organizationId} locationId={Object.keys(scope.timezones)[0] ?? site} record={record} onBusy={onMoving} onChanged={onChanged} />
        </div>
      ) : null}
    </div>
  );
}

/** Puts her in one more group. */
function JoinGroup({
  record,
  scope,
  groups,
  onChanged,
}: {
  record: AthleteRecord;
  scope: RecordScope;
  groups: AthleteList["groups"];
  onChanged: () => void;
}) {
  const policy = useOwnerPlanPolicy(scope.organizationId);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const key = useRef<{ groupId: string; value: string } | null>(null);
  // The server only lets her join where she already trains. Her first group is another request, for fewer people.
  const trainsAt = new Set([...record.groups, ...record.classes].map(({ locationId }) => locationId));
  const isFirst = trainsAt.size === 0;
  const others = groups.filter(
    ({ groupId, locationId }) =>
      (isFirst ? scope.canPlace : trainsAt.has(locationId)) && !record.groups.some((mine) => mine.groupId === groupId)
  );
  const offered = others.length > 0 && !(policy.status === "ready" && policy.readOnly);
  if (!offered && !said) return null;

  async function join(groupId: string) {
    if (busy) return;
    const group = others.find((item) => item.groupId === groupId)!;
    if (key.current?.groupId !== groupId) key.current = { groupId, value: commandKey("club-join") };
    setBusy(true);
    setError("");
    try {
      const { athleteId } = record.athlete;
      const { organizationId } = scope;
      const startsOn = new Intl.DateTimeFormat("en-CA", { timeZone: scope.timezones[group.locationId] }).format(
        new Date()
      );
      const [url, body] = isFirst
        ? [
            `/api/v1/owner/athlete-intake/${encodeURIComponent(athleteId)}/assign`,
            { organizationId, groupId, startsOn },
          ]
        : [`/api/v1/owner/groups/${groupId}/memberships`, { organizationId, athleteId, startsOn, status: "active" }];
      const joined = await clubRequest<Joined>(url, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body: JSON.stringify(body),
      });
      key.current = null;
      setSaid(joinedText(record.athlete.givenName, group.name, joined, isFirst, Boolean(record.fees)));
      setOpen(false);
      window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      onChanged();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2.5 grid justify-items-start gap-2.5">
      <p role="status" className="rounded-2xl bg-club-fill px-4 py-3 empty:hidden">
        {said}
      </p>
      {offered ? (
        <ClubButton
          tone="soft"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            setSaid("");
          }}
        >
          {record.groups.length ? "Añadir a otro grupo" : "Poner en un grupo"}
        </ClubButton>
      ) : null}
      {open && offered ? (
        <div className="grid w-full gap-2" aria-busy={busy}>
          <p id={id} className="font-semibold">
            {busy ? "Guardando…" : "Toca el grupo"}
          </p>
          <GroupPicker groups={others} value={null} onChange={(groupId) => void join(groupId)} labelledBy={id} />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </div>
  );
}
