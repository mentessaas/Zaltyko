"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { EVENT_KINDS, type EventPoster } from "@/modules/club-events/domain/club-event";
import { COACH_KINDS, createCoachEventSchema, updateCoachEventSchema, type SeenBy } from "@/modules/club-events/domain/open-event";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { SeenByField } from "./OpenPieces";
import { EVENT_LOOKS } from "./words";

type Kind = (typeof COACH_KINDS)[number];
const price = (value: string) => {
  const plain = value.replace(/\s|€|\$/g, "").replace(",", ".");
  if (!plain) return null;
  return /^\d{1,6}(\.\d{1,2})?$/.test(plain) ? Math.round(Number(plain) * 100) || null : Number.NaN;
};
const whole = (value: string) => (value.trim() ? (/^\d{1,4}$/.test(value.trim()) ? Number(value) : Number.NaN) : null);

/** A course or a show of a coach by herself. No gymnasts: those go with a club. */
export function CoachEventForm({
  currency,
  today,
  event,
  onClose,
  onSaved,
}: {
  currency: string;
  today: string;
  event: { id: string; revision: number; poster: EventPoster; seenBy: SeenBy } | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const before = event?.poster;
  const request = useRef(crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<Kind>((before?.kind as Kind) ?? "course");
  const [seenBy, setSeenBy] = useState<SeenBy>(event?.seenBy ?? "link");
  const [value, setValue] = useState({
    title: before?.title ?? "",
    startsOn: before?.startsOn ?? "",
    endsOn: before?.endsOn ?? "",
    startsAt: before?.startsAt ?? "",
    place: before?.place ?? "",
    priceCents: before?.priceCents ? String(before.priceCents / 100).replace(".", ",") : "",
    places: before?.places ? String(before.places) : "",
    contact: before?.contact ?? "",
    details: before?.details ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ words: string; field?: string } | null>(null);
  const fail = (words: string, field?: string) => {
    setError({ words, field });
    setBusy(false);
    const wrong = field ? form.current?.elements.namedItem(field) : null;
    if (wrong instanceof HTMLElement) wrong.focus();
  };
  const field = (name: keyof typeof value, label: string, more: { hint?: string; type?: string; max?: number; min?: string; mode?: "decimal" | "numeric" } = {}) => (
    <Field
      name={name}
      label={label}
      hint={more.hint}
      wrong={error?.field === name}
      input={
        name === "details"
          ? (props) => <textarea {...props} rows={4} maxLength={1500} value={value.details} onChange={(e) => setValue({ ...value, details: e.target.value })} className={`${fieldClass} py-3`} />
          : (props) => (
              <input
                {...props}
                type={more.type ?? "text"}
                min={more.min}
                maxLength={more.max}
                inputMode={more.mode}
                value={value[name]}
                onChange={(e) =>
                  setValue(name === "startsOn" && (!value.endsOn || value.endsOn < e.target.value || value.endsOn === value.startsOn) ? { ...value, startsOn: e.target.value, endsOn: e.target.value } : { ...value, [name]: e.target.value })
                }
                className={fieldClass}
              />
            )
      }
    />
  );
  const save = async () => {
    if (busy) return;
    if (Number.isNaN(price(value.priceCents))) return fail("El precio va así: 12 o 12,50.", "priceCents");
    if (Number.isNaN(whole(value.places))) return fail("Aquí van solo números.", "places");
    const poster = { ...value, kind, seenBy, endsOn: value.endsOn || value.startsOn, startsAt: value.startsAt || null, priceCents: price(value.priceCents), places: whole(value.places), contact: value.contact || null, details: value.details || null };
    const read = event ? updateCoachEventSchema.safeParse({ ...poster, revision: event.revision }) : createCoachEventSchema.safeParse({ ...poster, clientRequestId: request.current });
    if (!read.success) {
      const said = read.error.issues.find(({ message }) => !/^(Invalid|Too |Unrecognized|Expected)/.test(message)) ?? read.error.issues[0]!;
      return fail(/^(Invalid|Too |Unrecognized|Expected)/.test(said.message) ? "Ese número no puede ser. Míralo." : said.message, String(said.path[0] ?? ""));
    }
    setBusy(true);
    setError(null);
    try {
      const done = await clubRequest<{ id?: string }>(event ? `/api/v1/events/open/${event.id}` : "/api/v1/events/open", {
        method: event ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(read.data),
      });
      onSaved(event?.id ?? done.id!);
    } catch (cause) {
      fail(errorText(cause));
    }
  };
  const heading = event ? "Cambiar el evento" : "Un evento nuevo";
  const look = EVENT_LOOKS[kind];
  return (
    <ClubDialog open keep label={heading} onClose={onClose} className="w-[min(680px,calc(100%-24px))]">
      <form ref={form} noValidate onChange={() => setError(null)} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div style={groupVars(look)} className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7">
          <Cloth look={look} />
          <h2 className="relative text-[28px] font-bold leading-tight">{heading}</h2>
          <ClubButton tone="onGroup" className="relative" onClick={onClose}>
            Cerrar
          </ClubButton>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 p-5 sm:p-7">
          <div role="group" aria-label="¿Qué es?" className="flex flex-wrap gap-1.5">
            {COACH_KINDS.map((one) => (
              <button key={one} type="button" aria-pressed={one === kind} onClick={() => setKind(one)} className="min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg">
                {EVENT_KINDS[one]}
              </button>
            ))}
          </div>
          <p className="text-club-soft">Aquí no se apuntan gimnastas. Las competiciones y los amistosos los crea un club.</p>
          {field("title", "Cómo se llama", { max: 120 })}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            {field("startsOn", "Día", { type: "date", min: event ? undefined : today })}
            {field("endsOn", "Último día", { type: "date", min: value.startsOn || undefined })}
            {field("startsAt", "Hora", { type: "time" })}
          </div>
          {field("place", "Dónde es", { max: 200, hint: "El sitio y la calle, para que lleguen." })}
          <SeenByField value={seenBy} onChange={setSeenBy} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {field("priceCents", `Precio (${currency === "EUR" ? "€" : currency})`, { max: 9, mode: "decimal", hint: "Vacío, sale «Gratis». Te lo pagan a ti, no por Zaltyko." })}
            {field("places", "Plazas", { max: 4, mode: "numeric" })}
          </div>
          {field("contact", "Con quién hablar", { max: 120, hint: "Un teléfono o un correo. Lo ve quien vea el evento." })}
          {field("details", "Más cosas que tengan que saber")}
        </div>
        <div className="sticky bottom-0 grid gap-2 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
          <p role="alert" className="font-semibold text-club-due empty:hidden">
            {error?.words}
          </p>
          <ClubButton type="submit" className="justify-self-start" disabled={busy}>
            {busy ? "Guardando…" : event ? "Guardar los cambios" : "Crear el evento"}
          </ClubButton>
        </div>
      </form>
    </ClubDialog>
  );
}

function Field({ name, label, hint, wrong, input }: { name: string; label: string; hint?: string; wrong: boolean; input: (props: { id: string; name: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {input({ id, name, "aria-invalid": wrong || undefined, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint ? (
        <p id={`${id}-hint`} className="text-[15px] leading-snug text-club-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
