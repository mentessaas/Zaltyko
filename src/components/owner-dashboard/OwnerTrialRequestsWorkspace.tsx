"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { trialRequestShareUrl, type TrialRequestStatus } from "@/modules/admissions/domain/trial-request";

import { clubLine, EXPERIENCE_WORDS, type ClubBooking } from "@/modules/trial-booking/domain/booking";
import { whatsappHref } from "@/components/club/gymnasts/facts";
import { familyAnswers, familyMatch, familyMeans, familyQuestion } from "@/components/club/gymnasts/same-family";
import type { FamilyMatch } from "@/modules/families/application/family-adults";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubNotice } from "@/components/club/ClubNotice";
import { ClubButton, Segmented } from "@/components/club/controls";
import { EmptyStage, StageHeader } from "@/components/club/EmptyStage";
import { fieldClass } from "@/components/club/schedule/fields";

const ENDPOINT = "/api/v1/owner/trial-requests";
const PAGE_SIZE = 25;
const RELATIONSHIPS = ["parent", "legal_guardian", "foster_guardian", "other"] as const;
type Relationship = (typeof RELATIONSHIPS)[number];
const relationshipLabels: Record<Relationship, string> = {
  parent: "Su madre o su padre",
  legal_guardian: "Quien tiene su tutela",
  foster_guardian: "Su familia de acogida",
  other: "Otra persona que responde por ella",
};

type Location = { id: string; name: string };
type RequestItem = {
  id: string;
  locationId: string;
  locationName: string;
  status: TrialRequestStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  athleteGivenName: string;
  athleteBirthYear: number | null;
  message: string | null;
  createdAt: string;
  anonymized: boolean;
  revision: number;
  convertedAthleteId: string | null;
  waitlistEntryId: string | null;
  booking?: ClubBooking;
};
type AdmissionLink = { id: string; locationId: string | null; token: string; enabled: boolean };
type RequestPage = {
  available: boolean;
  items: RequestItem[];
  total: number;
  page: number;
  hasMore: boolean;
  counts: { new: number; contacted: number; closed: number };
  links: AdmissionLink[];
  canManage: boolean;
};
type LoadState = { kind: "loading" } | { kind: "ready"; data: RequestPage } | { kind: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

async function problemDetail(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  return typeof body?.detail === "string" && body.detail.trim() ? body.detail : fallback;
}

/** What became of it. A new one says nothing: it is what the title counts. */
const STATE: Record<Exclude<TrialRequestStatus, "new">, string> = {
  contacted: "Ya has hablado con su familia",
  converted: "Ya tiene su ficha",
  waitlisted: "Espera plaza",
  declined: "No viene",
};

export function OwnerTrialRequestsWorkspace({
  organizationId,
  organizationName,
  locations,
  initialLocationId,
  books = false,
  ready = true,
}: {
  organizationId: string;
  organizationName: string;
  locations: Location[];
  initialLocationId: string | null;
  /** With the link families choose the day by themselves. */
  books?: boolean;
  /** Some group can be booked: it says its sport, its ages and wants new people. */
  ready?: boolean;
}) {
  const [locationId, setLocationId] = useState<string | null>(initialLocationId);
  const [view, setView] = useState<"open" | "closed">("open");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [origin, setOrigin] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyRef = useRef<string | null>(null);
  /** Whose data are about to be erased: it cannot be undone. */
  const [erasing, setErasing] = useState<RequestItem | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  /** The club already has whoever wrote: what was going to be sent waits for her answer. */
  const [match, setMatch] = useState<{ id: string; found: FamilyMatch; body: Record<string, unknown> } | null>(null);
  const [actionError, setActionError] = useState<{ id: string; message: string } | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);

  const load = useCallback(async () => {
    setState((current) => (current.kind === "ready" ? current : { kind: "loading" }));
    const params = new URLSearchParams({
      organizationId,
      view,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (locationId) params.set("locationId", locationId);
    try {
      const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) {
        setState({ kind: "error", message: await problemDetail(response, "No se pudieron cargar las solicitudes.") });
        return;
      }
      const body = (await response.json()) as { data: RequestPage };
      setState({ kind: "ready", data: body.data });
    } catch {
      setState({ kind: "error", message: "No se pudieron cargar las solicitudes. Revisa la conexión." });
    }
  }, [organizationId, view, page, locationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Enlace copiado.");
    } catch {
      setNotice("No se ha podido copiar. Tócalo y cópialo a mano.");
    }
  }

  /** Un único envío a la vez: un doble clic no repite la operación. */
  async function post(busyKey: string, url: string, body: Record<string, unknown>): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = busyKey;
    setBusyId(busyKey);
    setActionError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ organizationId, ...body }),
      });
      if (!response.ok) {
        const problem = (await response
          .clone()
          .json()
          .catch(() => null)) as { type?: unknown; errors?: unknown } | null;
        const found = familyMatch({
          kind: String(problem?.type ?? "")
            .split("/")
            .pop()!,
          errors: problem?.errors,
        });
        if (found) {
          setMatch({ id: busyKey, found, body });
          return false;
        }
        setActionError({ id: busyKey, message: await problemDetail(response, "No se pudo guardar el cambio.") });
        if (response.status === 409) await load();
        return false;
      }
      await load();
      return true;
    } catch {
      setActionError({ id: busyKey, message: "No se pudo guardar el cambio. Revisa la conexión." });
      return false;
    } finally {
      busyRef.current = null;
      setBusyId(null);
    }
  }

  async function mutate(item: RequestItem, path: "status" | "convert" | "anonymize" | "booking", body: Record<string, unknown>) {
    if (busyId) return false;
    return post(item.id, `${ENDPOINT}/${item.id}/${path}`, { expectedRevision: item.revision, ...body });
  }

  async function manageLink(linkLocationId: string | null, action: "enable" | "disable" | "regenerate") {
    if (busyId) return;
    const ok = await post(`link:${linkLocationId ?? "all"}`, `${ENDPOINT}/links`, { locationId: linkLocationId, action });
    if (ok) {
      setNotice(
        action === "disable"
          ? "Enlace apagado: ya no recibe solicitudes."
          : action === "regenerate"
            ? "Ya tienes otro enlace. El de antes no funciona."
            : "Enlace activado."
      );
    }
  }

  async function onConvert(event: FormEvent<HTMLFormElement>, item: RequestItem) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await convert(item, {
      familyName: String(form.get("familyName") ?? "").trim(),
      contactName: String(form.get("contactName") ?? "").trim() || undefined,
      relationship: String(form.get("relationship") ?? "parent"),
      destination: "enrollment",
      classTemplateId: null,
    });
  }

  async function convert(item: RequestItem, body: Record<string, unknown>) {
    setMatch(null);
    if (await mutate(item, "convert", body)) {
      setConvertingId(null);
      setNotice(`${item.athleteGivenName} ya tiene ficha, con ${item.contactName}. Falta ponerla en un grupo: ábrela en «Cerradas».`);
    }
  }

  const data = state.kind === "ready" ? state.data : null;
  const linkSlots: Array<{ locationId: string | null; label: string }> = [
    { locationId: null, label: locations.length > 1 ? "Para todo el club: la familia elige la sede" : (locations[0]?.name ?? organizationName) },
    ...(locations.length > 1 ? locations.map((location) => ({ locationId: location.id, label: `Solo ${location.name}` })) : []),
  ].filter((slot) => !locationId || slot.locationId === null || slot.locationId === locationId);
  const linkOf = (slot: string | null) => data?.links.find((candidate) => candidate.locationId === slot) ?? null;
  const urlOf = (slot: string | null) => {
    const link = linkOf(slot);
    return link?.enabled && origin ? trialRequestShareUrl(origin, link.token) : null;
  };
  const main = urlOf(null);
  const waiting = data ? data.counts.new + data.counts.contacted : 0;
  const busy = busyId !== null;
  const converting = data?.items.find(({ id }) => id === convertingId) ?? null;
  const share = (slot: string | null, tone: "go" | "soft") => {
    const url = urlOf(slot);
    const of = slot ? `: ${locations.find(({ id }) => id === slot)?.name ?? ""}` : "";
    if (url) {
      return (
        <ClubButton tone={tone} aria-label={`Copiar el enlace${of}`} onClick={() => void copy(url)}>
          Copiar el enlace
        </ClubButton>
      );
    }
    return data?.canManage ? (
      <ClubButton tone={tone} aria-label={`Activar el enlace${of}`} disabled={busy} onClick={() => void manageLink(slot, "enable")}>
        Activar el enlace
      </ClubButton>
    ) : null;
  };
  const problemOf = (key: string) =>
    actionError?.id === key ? (
      <p role="alert" className="font-semibold text-club-due">
        {actionError.message}
      </p>
    ) : null;
  const how = books && !ready
    ? "Con tu enlace las familias te piden una clase de prueba. Para que la reserven solas, di de qué es cada grupo y sus edades."
    : books
    ? "Con tu enlace las familias reservan solas su clase de prueba, o esperan plaza si el grupo está lleno."
    : "Con tu enlace las familias te piden una clase de prueba, y llegan aquí.";

  // With nobody waiting, the button on top is the one that turns it on: it is not said twice.
  const onTop = !main && !waiting;
  const used = linkSlots.filter(({ locationId: site }) => (site === null ? !onTop || linkOf(null) : linkOf(site)));
  const unused = data?.canManage ? linkSlots.filter(({ locationId: site }) => site !== null && !linkOf(site)) : [];
  const linkRow = (slot: (typeof linkSlots)[number]) => {
    const link = linkOf(slot.locationId);
    const url = urlOf(slot.locationId);
    const key = `link:${slot.locationId ?? "all"}`;
    return (
      <li key={key} className="grid gap-2 border-t border-club-line py-4 first:border-0">
        <p className="font-semibold">
          {slot.label}
          {url ? null : <span className="font-normal text-club-soft">. {link ? "Apagado: ahora no recibe solicitudes" : "Sin activar"}</span>}
        </p>
        {url ? <input readOnly value={url} aria-label={`Enlace: ${slot.label}`} onFocus={(event) => event.target.select()} className={fieldClass} /> : null}
        <p className="flex flex-wrap gap-1.5">
          {share(slot.locationId, "soft")}
          {data?.canManage && url ? (
            <ClubButton
              tone="ghost"
              className="font-medium text-club-soft"
              disabled={busy}
              aria-label={`Apagar el enlace: ${slot.label}`}
              onClick={() => void manageLink(slot.locationId, "disable")}
            >
              Apagarlo
            </ClubButton>
          ) : null}
          {data?.canManage && link ? (
            <ClubButton
              tone="ghost"
              className="font-medium text-club-soft"
              disabled={busy}
              aria-label={`Hacer otro enlace: ${slot.label}`}
              onClick={() => void manageLink(slot.locationId, "regenerate")}
            >
              Hacer otro
            </ClubButton>
          ) : null}
        </p>
        {problemOf(key)}
      </li>
    );
  };

  return (
    <>
      <ClubNotice onClose={() => setNotice(null)}>{notice}</ClubNotice>
      {!data ? (
        <>
          <StageHeader of="gimnastas" title="Quién quiere probar" />
          <div className="mt-5 grid justify-items-start gap-3">
            {state.kind === "error" ? (
              <>
                <p role="alert" className="font-semibold text-club-due">
                  {state.message}
                </p>
                <ClubButton tone="soft" onClick={() => void load()}>
                  Volver a intentarlo
                </ClubButton>
              </>
            ) : (
              <p role="status" className="text-club-soft">
                Un momento…
              </p>
            )}
          </div>
        </>
      ) : !data.available ? (
        <EmptyStage of="gimnastas" as="h1" title="Aquí pedirán su prueba">
          <p role="status">Todavía no se puede usar: estamos preparando el enlace para las familias. Mientras tanto, apunta tú a quien te escriba.</p>
        </EmptyStage>
      ) : waiting ? (
        <StageHeader
          of="gimnastas"
          title={
            books
              ? `${waiting === 1 ? "Una familia quiere" : `${waiting} familias quieren`} probar`
              : data.counts.new
                ? `${data.counts.new === 1 ? "Una familia espera" : `${data.counts.new} familias esperan`} tu respuesta`
                : `${waiting === 1 ? "Una familia" : `${waiting} familias`} con la prueba a medias`
          }
        >
          <p className="mt-2 max-w-[44ch] text-lg leading-snug">Contéstales. Cuando se queden, creas su ficha sin volver a escribir nada.</p>
        </StageHeader>
      ) : (
        <EmptyStage of="gimnastas" as="h1" title={main ? "Nadie espera respuesta" : "Que pidan su prueba solas"} actions={share(null, "go")}>
          <p>{main ? "Pon tu enlace en la web, en redes o en un mensaje." : how}</p>
          {!main && !data.canManage ? <p className="mt-2">Lo activa la dirección o la administración.</p> : null}
        </EmptyStage>
      )}

      {data?.available ? (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Segmented<"open" | "closed">
              label="Qué solicitudes ver"
              options={[
                { value: "open", label: `Sin cerrar ${waiting}` },
                { value: "closed", label: `Cerradas ${data.counts.closed}` },
              ]}
              value={view}
              disabled={busy}
              onChange={(next) => {
                setView(next);
                setNotice(null);
                setPage(1);
              }}
            />
            {locations.length > 1 ? (
              <select
                aria-label="Sede"
                className={`${fieldClass} max-w-72`}
                value={locationId ?? ""}
                onChange={(event) => {
                  setLocationId(event.target.value || null);
                  setPage(1);
                }}
              >
                <option value="">Todas mis sedes</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {data.items.length === 0 ? (
            view === "closed" ? (
              <p className="py-6 text-club-soft">Todavía no hay ninguna cerrada.</p>
            ) : null
          ) : (
            <ul className="mt-3 grid gap-3">
              {data.items.map((item) => {
                const first = item.contactName.split(" ")[0];
                const whatsapp = item.contactPhone
                  ? whatsappHref(
                      item.contactPhone,
                      `Hola, ${first}. Soy de ${organizationName}. Nos pediste una clase de prueba para ${item.athleteGivenName}. ¿Qué día te viene bien?`
                    )
                  : null;
                const open = item.status === "new" || item.status === "contacted";
                return (
                  <li key={item.id} className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[26px] border border-club-line p-5 sm:p-6">
                    <div>
                      <h2 className="break-words text-2xl font-bold">{item.anonymized ? "Datos borrados" : item.athleteGivenName}</h2>
                      <p className="text-club-soft">
                        {[
                          item.athleteBirthYear ? `Nació en ${item.athleteBirthYear}` : "",
                          locations.length > 1 ? item.locationName : "",
                          `lo pidió el ${dateFormatter.format(new Date(item.createdAt))}`,
                        ]
                          .filter(Boolean)
                          .join(", ")
                          .replace(/^./, (letter) => letter.toUpperCase())}
                        {item.status === "new" ? null : `. ${STATE[item.status]}`}
                      </p>
                    </div>
                    {item.booking && !item.anonymized && item.status !== "converted" ? (
                      <Booked
                        name={item.athleteGivenName}
                        booking={item.booking}
                        busy={busy}
                        onYes={() => void mutate(item, "booking", { version: item.booking!.version })}
                      />
                    ) : null}
                    {item.anonymized ? null : (
                      <>
                        <p className="break-words">
                          Escribe <b className="font-semibold">{item.contactName}</b>
                        </p>
                        {item.message ? <p className="whitespace-pre-line break-words rounded-2xl bg-club-fill px-4 py-3">{item.message}</p> : null}
                        <p className="flex flex-wrap gap-1.5">
                          {whatsapp ? (
                            <ClubButton asChild tone="soft">
                              <a href={whatsapp} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${item.contactName}`}>
                                WhatsApp
                              </a>
                            </ClubButton>
                          ) : null}
                          {item.contactPhone ? (
                            <ClubButton asChild tone="soft">
                              <a href={`tel:${item.contactPhone.replace(/[^+0-9]/g, "")}`} aria-label={`Llamar a ${item.contactName}, ${item.contactPhone}`}>
                                {item.contactPhone}
                              </a>
                            </ClubButton>
                          ) : null}
                          <ClubButton asChild tone="soft" className="min-w-0 shrink break-all">
                            <a href={`mailto:${item.contactEmail}`} aria-label={`Escribir a ${item.contactName}, ${item.contactEmail}`}>
                              {item.contactEmail}
                            </a>
                          </ClubButton>
                        </p>
                      </>
                    )}
                    {convertingId === item.id ? null : problemOf(item.id)}
                    <p className="flex flex-wrap gap-1.5 border-t border-club-line pt-3 empty:hidden">
                      {open && data.canManage ? (
                        <ClubButton
                          tone={item.status === "contacted" ? "go" : "soft"}
                          disabled={busy}
                          aria-label={`Crear la ficha de ${item.athleteGivenName}`}
                          onClick={() => setConvertingId(item.id)}
                        >
                          Se queda: crear su ficha
                        </ClubButton>
                      ) : null}
                      {item.status === "new" ? (
                        <ClubButton
                          tone="soft"
                          disabled={busy}
                          aria-label={`Ya he hablado con ${item.contactName}`}
                          onClick={() => void mutate(item, "status", { status: "contacted" })}
                        >
                          Ya he hablado
                        </ClubButton>
                      ) : null}
                      {open ? (
                        <ClubButton
                          tone="ghost"
                          className="font-medium text-club-soft"
                          disabled={busy}
                          aria-label={`${item.athleteGivenName} no viene`}
                          onClick={() => void mutate(item, "status", { status: "declined" })}
                        >
                          No viene
                        </ClubButton>
                      ) : null}
                      {item.status === "declined" && !item.anonymized ? (
                        <>
                          <ClubButton
                            tone="soft"
                            disabled={busy}
                            aria-label={`Volver a abrir la de ${item.athleteGivenName}`}
                            onClick={() => void mutate(item, "status", { status: "contacted" })}
                          >
                            Volver a abrirla
                          </ClubButton>
                          {data.canManage ? (
                            <ClubButton
                              tone="ghost"
                              className="font-medium text-club-soft"
                              disabled={busy}
                              aria-label={`Borrar los datos de ${item.athleteGivenName}`}
                              onClick={() => setErasing(item)}
                            >
                              Borrar sus datos
                            </ClubButton>
                          ) : null}
                        </>
                      ) : null}
                      {item.status === "converted" && data.canManage ? (
                        <ClubButton asChild tone="soft">
                          <Link
                            href={`/owner/athletes?${new URLSearchParams({ organizationId, ...(item.convertedAthleteId ? { athleteId: item.convertedAthleteId } : {}) })}`}
                          >
                            Ponerla en un grupo
                          </Link>
                        </ClubButton>
                      ) : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {data.items.length && !data.canManage && view === "open" ? (
            <p className="mt-3 text-club-soft">Crear la ficha es cosa de la dirección o la administración con todas las sedes.</p>
          ) : null}
          {data.page > 1 || data.hasMore ? (
            <nav aria-label="Más solicitudes" className="mt-4 flex gap-2">
              <ClubButton tone="soft" disabled={data.page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Anteriores
              </ClubButton>
              <ClubButton tone="soft" disabled={!data.hasMore} onClick={() => setPage((current) => current + 1)}>
                Siguientes
              </ClubButton>
            </nav>
          ) : null}

          {used.length || unused.length || books ? (
            <section aria-labelledby="trial-share-title" className="mt-10">
              <h2 id="trial-share-title" className="mb-1 text-2xl font-bold">
                Tu enlace para las familias
              </h2>
              <p className="max-w-[60ch] text-club-soft">
                {how}
                {books ? "" : " No les llega ningún correo ni se abre ninguna cuenta."}
              </p>
              {books && data.canManage ? (
                <ClubButton asChild tone="ghost" className="px-0">
                  <Link href={`/owner/club?${new URLSearchParams({ organizationId, abrir: "pruebas" })}`} className="underline">
                    Cambiar grupos, precio y qué traer
                  </Link>
                </ClubButton>
              ) : null}
              <ul className="mt-2">{used.map(linkRow)}</ul>
              {unused.length ? (
                <details className="mt-1">
                  <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Un enlace para cada sede</summary>
                  <ul>{unused.map(linkRow)}</ul>
                </details>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}

      <ClubDialog
        open={converting !== null && data?.canManage === true}
        onClose={() => {
          if (busy) return;
          setConvertingId(null);
          setMatch(null);
        }}
        label={converting ? `La ficha de ${converting.athleteGivenName}` : "Su ficha"}
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {converting ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
            <h2 className="break-words text-[28px] font-bold">La ficha de {converting.athleteGivenName}</h2>
            {match?.id === converting.id ? (
              <>
                <p role="alert" className="font-semibold">
                  {familyQuestion(match.found)}
                </p>
                <p>{familyMeans(match.found, converting.athleteGivenName)}</p>
                {problemOf(converting.id)}
                <p className="flex flex-wrap gap-2">
                  {familyAnswers(match.found).map(({ label, sameFamily }, at, all) => (
                    <ClubButton
                      key={label}
                      tone={all.length === 2 && !at ? "go" : "soft"}
                      disabled={busy}
                      onClick={() => void convert(converting, { ...match.body, sameFamily })}
                    >
                      {label}
                    </ClubButton>
                  ))}
                  <ClubButton tone="ghost" disabled={busy} onClick={() => setMatch(null)}>
                    Volver
                  </ClubButton>
                </p>
              </>
            ) : null}
            {/* Kept while the question is asked: going back finds what she wrote. */}
            <form
              onSubmit={(event) => void onConvert(event, converting)}
              className={match?.id === converting.id ? "hidden" : "grid gap-4"}
              aria-label={`La ficha de ${converting.athleteGivenName}`}
            >
              <label className="grid gap-1.5 font-semibold">
                Apellidos de {converting.athleteGivenName}
                <input autoFocus name="familyName" required maxLength={100} autoComplete="off" className={fieldClass} disabled={busy} />
              </label>
              <label className="grid gap-1.5 font-semibold">
                Quién responde por ella, con su apellido
                <input
                  name="contactName"
                  required
                  minLength={2}
                  maxLength={200}
                  autoComplete="off"
                  defaultValue={converting.contactName}
                  className={fieldClass}
                  disabled={busy}
                />
              </label>
              <label className="grid gap-1.5 font-semibold">
                Qué es de ella
                <select name="relationship" defaultValue="parent" className={fieldClass} disabled={busy}>
                  {RELATIONSHIPS.map((relationship) => (
                    <option key={relationship} value={relationship}>
                      {relationshipLabels[relationship]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-club-soft">Después la pones en un grupo. No se cobra nada.</p>
              {problemOf(converting.id)}
              <p className="flex flex-wrap gap-2">
                <ClubButton type="submit" disabled={busy}>
                  {busyId === converting.id ? "Guardando…" : "Crear su ficha"}
                </ClubButton>
                <ClubButton tone="ghost" disabled={busy} onClick={() => setConvertingId(null)}>
                  Cancelar
                </ClubButton>
              </p>
            </form>
          </div>
        ) : null}
      </ClubDialog>
      <ClubDialog
        open={erasing !== null}
        onClose={() => (busy ? undefined : setErasing(null))}
        label="Borrar sus datos"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {erasing ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
            <h2 className="break-words text-[28px] font-bold">¿Borrar los datos de {erasing.athleteGivenName}?</h2>
            <p>Se borran su nombre, quién escribió, el correo, el teléfono y lo que contó. No se puede deshacer.</p>
            {problemOf(erasing.id)}
            <p className="flex flex-wrap gap-2">
              <ClubButton
                tone="danger"
                disabled={busy}
                onClick={async () => {
                  if (await mutate(erasing, "anonymize", {})) setErasing(null);
                }}
              >
                {busy ? "Borrando…" : "Sí, borrarlos"}
              </ClubButton>
              <ClubButton tone="ghost" disabled={busy} onClick={() => setErasing(null)}>
                Cancelar
              </ClubButton>
            </p>
          </div>
        ) : null}
      </ClubDialog>
    </>
  );
}

/** What the family has booked by itself, and what is left for her, if anything. */
function Booked({ name, booking, busy, onYes }: { name: string; booking: ClubBooking; busy: boolean; onYes: () => void }) {
  const { text, todo } = clubLine(name, booking);
  return (
    <div className="grid justify-items-start gap-1 rounded-2xl bg-club-fill px-4 py-3">
      <p className="break-words font-semibold">{text}</p>
      <p className="text-club-soft">
        {EXPERIENCE_WORDS[booking.experience]}.{todo ? ` ${todo}` : ""}
      </p>
      {booking.state === "asked" && !booking.over ? (
        <ClubButton className="mt-1" disabled={busy} onClick={onYes}>
          Sí, que venga
        </ClubButton>
      ) : null}
    </div>
  );
}
