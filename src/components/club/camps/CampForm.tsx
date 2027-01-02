"use client";

import { useState, type FormEvent } from "react";

import { amountText, parseAmount } from "../fees/amounts";
import { money } from "@/modules/business-week/domain/words";
import type { CampInput } from "@/modules/camps/domain/camp";
import { breaksEven, campDays, decideFor, shiftDay, type CampProposal } from "@/modules/camps/domain/proposal";
import type { ClubSport } from "@/modules/club-rules/domain/rules";
import { daysBetween, plus } from "@/modules/group-season/domain/dates";
import { fullDay } from "@/modules/group-season/domain/words-of-days";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { shortHour } from "./pieces";

interface CampFormProps {
  sport: ClubSport;
  proposal: CampProposal;
  /** What there is already, when it is changed. */
  camp?: CampInput;
  currency: string;
  today: string;
  busy: boolean;
  /** What the server says. */
  error: string;
  /** «Publicarlo», or «Guardar». */
  label: string;
  onSave: (camp: CampInput) => void;
  onCancel: () => void;
}

const count = (text: string) => (/^\d{1,3}$/u.test(text.trim()) ? Number(text) : null);

/** The whole camp in one form, already written: she reads it and changes what she wants. */
export function CampForm({ sport, proposal, camp, currency, today, busy, error: refused, label, onSave, onCancel }: CampFormProps) {
  const from = (one: CampInput | undefined) => {
    const startsOn = one?.startsOn ?? proposal.startsOn ?? "";
    return {
      name: one?.name ?? proposal.name, place: one?.place ?? "", startsOn, endsOn: one?.endsOn ?? proposal.endsOn ?? (startsOn && plus(startsOn, 4)), opensAt: one?.opensAt ?? proposal.opensAt, closesAt: one?.closesAt ?? proposal.closesAt,
      decideOn: one?.decideOn ?? decideFor(startsOn, today), price: priceText(one ? one.priceCents : proposal.priceCents), cost: priceText(one?.costCents ?? null), places: String(one?.places ?? proposal.places), minimum: String(one?.minimum ?? proposal.minimum),
      ageFrom: String(one?.ageFrom ?? proposal.ages[0]), ageTo: String(one?.ageTo ?? proposal.ages[1]), bring: one ? (one.bring ?? "") : proposal.bring, outsiders: one?.outsiders ?? true, showsPlan: one?.showsPlan ?? true,
      day: one?.day ?? proposal.day, week: one?.week ?? proposal.week,
    };
  };
  const priceText = (cents: number | null) => (cents === null ? "" : cents === 0 ? "0" : amountText(cents));
  const [data, setData] = useState(() => from(camp));
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const change = (more: Partial<typeof data>) => setData({ ...data, ...more });
  const cents = (text: string) => (text.trim() === "0" ? 0 : parseAmount(text, currency));
  const price = cents(data.price);
  const cost = data.cost.trim() ? cents(data.cost) : null;
  const minimum = count(data.minimum);
  const even = price === null ? null : breaksEven(cost, price);
  const days = campDays(data.startsOn, data.endsOn);

  function read(): CampInput | string {
    if (data.name.trim().length < 3) return "Ponle un nombre.";
    if (!data.startsOn || !data.endsOn) return "Di qué días es.";
    if (data.endsOn < data.startsOn) return "Acaba antes de empezar.";
    if (data.closesAt <= data.opensAt) return "Revisa las horas: acaba antes de empezar.";
    if (!data.decideOn || data.decideOn > data.startsOn) return "El día de decidir va antes de que empiece.";
    if (price === null) return "Pon el precio, o 0 si es gratis.";
    if (data.cost.trim() && cost === null) return "Eso no es un importe. Deja vacío lo que te cuesta si no lo sabes.";
    const [places, ageFrom, ageTo] = [count(data.places), count(data.ageFrom), count(data.ageTo)];
    if (!places || !minimum) return "Di cuántas plazas hay y cuál es el mínimo.";
    if (minimum > places) return "El mínimo no puede pasar de las plazas.";
    if (!ageFrom || !ageTo || ageTo < ageFrom) return "Di de qué edad a qué edad.";
    const { price: _price, cost: _cost, ...rest } = data;
    return {
      ...rest, sport, name: data.name.trim(), place: data.place.trim() || null, bring: data.bring.trim() || null, priceCents: price, costCents: cost, places, minimum, ageFrom, ageTo,
      day: data.day.filter(({ what }) => what.trim()), week: days.map((_, index) => data.week[index]?.trim() ?? ""),
    };
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const now = read();
    setError(typeof now === "string" ? now : "");
    if (typeof now !== "string") onSave(now);
  }

  const label_ = "grid gap-1.5 font-semibold";
  const field = (name: "name" | "place" | "price" | "cost" | "places" | "minimum" | "ageFrom" | "ageTo", text: string, more: Record<string, string | number> = {}) => (
    <label className={label_}>
      {text}
      <input value={data[name]} onChange={(event) => change({ [name]: event.target.value })} className={fieldClass} autoComplete="off" {...more} />
    </label>
  );
  const pair = "grid gap-4 sm:grid-cols-2";
  /** Short ones: two in a row also on a phone. */
  const two = "grid grid-cols-2 items-end gap-3";
  const box = "grid gap-4 rounded-[18px] border-2 border-club-line p-4";
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className={pair}>
        {field("name", "Cómo se llama", { maxLength: 60 })}
        {field("place", "Dónde, si hace falta decirlo", { maxLength: 120 })}
      </div>
      <div className={two}>
        <label className={label_}>Empieza<input type="date" min={plus(today, 1)} value={data.startsOn} onChange={(event) => change({ startsOn: event.target.value, endsOn: event.target.value && plus(event.target.value, data.startsOn && data.endsOn >= data.startsOn ? daysBetween(data.startsOn, data.endsOn) : 4), decideOn: decideFor(event.target.value, today) })} className={fieldClass} /></label>
        <label className={label_}>Acaba<input type="date" min={data.startsOn} value={data.endsOn} onChange={(event) => change({ endsOn: event.target.value })} className={fieldClass} /></label>
        <label className={label_}>Cada día, desde las<input type="time" value={data.opensAt} onChange={(event) => change(event.target.value ? { opensAt: event.target.value, day: shiftDay(data.day, data.opensAt, event.target.value) } : {})} className={fieldClass} /></label>
        <label className={label_}>Hasta las<input type="time" value={data.closesAt} onChange={(event) => change(event.target.value ? { closesAt: event.target.value } : {})} className={fieldClass} /></label>
      </div>

      <fieldset className={box}>
        <legend className="px-1 text-xl font-bold">El dinero</legend>
        <div className={two}>
          {field("price", `Paga cada familia (${currency})`, { inputMode: "decimal" })}
          {field("cost", `Te cuesta a ti (${currency})`, { inputMode: "decimal", placeholder: "Si lo sabes" })}
          {field("minimum", "Mínimo para que salga", { inputMode: "numeric", maxLength: 3 })}
          {field("places", "Plazas", { inputMode: "numeric", maxLength: 3 })}
        </div>
        <p role="status" className={even !== null && minimum && minimum < even ? "font-semibold text-club-due" : "text-club-soft"}>
          {even === null
            ? "Pon lo que te cuestan las entrenadoras, la sala y el material, y te decimos desde cuántas no pierdes. Las familias no lo ven."
            : minimum && minimum < even ? `Con ${minimum} pierdes ${money(cost! - minimum * price!, currency)}. No pierdes desde ${even}.` : `No pierdes desde ${even}.`}
        </p>
        {camp ? null : <p className="text-club-soft">{proposal.why}</p>}
      </fieldset>

      <div className={two}>
        {field("ageFrom", "Desde los años que cumple", { inputMode: "numeric", maxLength: 2 })}
        {field("ageTo", "Hasta los años que cumple", { inputMode: "numeric", maxLength: 2 })}
      </div>
      <div className={pair}>
        <label className={label_}>El día de decidir si sale<input type="date" max={data.startsOn} value={data.decideOn} onChange={(event) => change({ decideOn: event.target.value })} className={fieldClass} /></label>
      </div>
      <label className={label_}>Qué tienen que traer<textarea value={data.bring} maxLength={400} rows={3} onChange={(event) => change({ bring: event.target.value })} className={`${fieldClass} py-3`} /></label>

      <section aria-labelledby="camp-plan" className={box}>
        <h3 id="camp-plan" className="text-xl font-bold">El plan</h3>
        {editing ? (
          <>
            {data.day.map((one, index) => (
              <div key={index} className="grid grid-cols-[112px_minmax(0,1fr)] gap-2">
                <input type="time" aria-label={`Hora ${index + 1}`} value={one.at} onChange={(event) => change({ day: data.day.map((was, at) => (at === index && event.target.value ? { ...was, at: event.target.value } : was)) })} className={fieldClass} />
                <input aria-label={`Qué se hace a las ${shortHour(one.at)}`} value={one.what} maxLength={120} onChange={(event) => change({ day: data.day.map((was, at) => (at === index ? { ...was, what: event.target.value } : was)) })} className={fieldClass} />
              </div>
            ))}
            {data.day.length < 20 ? <ClubButton tone="ghost" className="justify-self-start" onClick={() => change({ day: [...data.day, { at: data.day.at(-1)?.at ?? data.opensAt, what: "" }] })}>Añadir una hora</ClubButton> : null}
            {days.map((day, index) => (
              <label key={day} className={label_}><span className="first-letter:uppercase">{fullDay(day)}</span><input value={data.week[index] ?? ""} maxLength={160} onChange={(event) => { const week = days.map((_, at) => data.week[at] ?? ""); week[index] = event.target.value; change({ week }); }} className={fieldClass} /></label>
            ))}
            <p className="text-club-soft">Lo que dejes vacío no sale.</p>
          </>
        ) : (
          <>
            <ul className="grid gap-2">{data.day.map(({ at, what }, index) => <li key={index} className="grid grid-cols-[104px_minmax(0,1fr)] gap-2.5"><b className="font-semibold">{shortHour(at)}</b>{what}</li>)}</ul>
            {days.some((_, index) => data.week[index]) ? <ul className="grid gap-2 border-t border-club-line pt-3">{days.map((day, index) => data.week[index] ? <li key={day} className="grid grid-cols-[104px_minmax(0,1fr)] gap-2.5"><b className="font-semibold first-letter:uppercase">{fullDay(day).split(" de ")[0]}</b>{data.week[index]}</li> : null)}</ul> : null}
            <ClubButton tone="soft" className="justify-self-start" onClick={() => setEditing(true)}>Cambiar el plan</ClubButton>
          </>
        )}
      </section>

      <div>
        {([["outsiders", "Puede venir quien no es del club"], ["showsPlan", "Las familias ven el plan"]] as const).map(([name, text]) => (
          <label key={name} className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" checked={data[name]} onChange={() => change({ [name]: !data[name] })} className="h-6 w-6 shrink-0 accent-club-ink" />{text}</label>
        ))}
      </div>
      {error || refused ? <p role="alert" className="font-semibold text-club-due">{error || refused}</p> : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>{busy ? "Un momento…" : label}</ClubButton>
        <ClubButton tone="soft" disabled={busy} onClick={() => { setData({ ...from(undefined), startsOn: data.startsOn, endsOn: data.endsOn, decideOn: data.decideOn, price: proposal.priceCents === null ? data.price : priceText(proposal.priceCents), cost: data.cost }); setError(""); }}>Volver a lo que propone Zaltyko</ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onCancel}>Cancelar</ClubButton>
      </p>
    </form>
  );
}
