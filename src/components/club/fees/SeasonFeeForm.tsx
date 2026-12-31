"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import type { Course } from "@/modules/club-rules/domain/course";
import { asMonths, HOW_MANY, monthsOf, proposedDays, seasonFeeSchema, split, totalOf, type SeasonFee } from "@/modules/season-fees/domain/season-fee";

import { ClubButton } from "../controls";
import { longDay, money } from "../gymnasts/facts";
import { amountText, parseAmount, priceProblem } from "./amounts";

export const NUMBERS = ["", "", "dos", "tres", "cuatro"] as const;
const ORDER = ["Primer", "Segundo", "Tercer", "Cuarto"] as const;
export const chip = "min-h-11 rounded-[14px] bg-club-bg px-4 font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg disabled:opacity-60";
const box = "min-h-[50px] w-full rounded-[14px] bg-club-bg px-3.5 font-semibold";

export interface SeasonFeeFormProps {
  organizationId: string;
  group: { groupId: string; name: string; monthlyCents: number | null };
  /** What it pays now by the course, and the line it was read from. */
  kept: { seen: string; fee: SeasonFee | null } | undefined;
  course: Course;
  today: string;
  currency: string;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: (text: string) => void;
}

/** The course of a group in two, three or four instalments. Everything in it is changed by the club, and saving charges nobody. */
export function SeasonFeeForm({ organizationId, group, kept, course, today, currency, onBusy, onCancel, onSaved }: SeasonFeeFormProps) {
  const id = useId();
  const fee = kept?.fee ?? null;
  const span = fee ?? monthsOf(today, course);
  const [total, setTotal] = useState(fee ? amountText(totalOf(fee)) : "");
  const [many, setMany] = useState(fee?.instalments.length ?? 3);
  const [days, setDays] = useState<string[]>(() => fee?.instalments.map(({ dueOn }) => dueOn) ?? proposedDays(today, course, 3));
  const [once, setOnce] = useState(fee?.onceCents ? amountText(fee.onceCents) : "");
  const [joining, setJoining] = useState<SeasonFee["joining"]>(fee?.joining ?? "left");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ at: "total" | "days" | "once" | "send"; text: string } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    first.current?.form?.scrollIntoView({ block: "nearest" });
  }, []);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);

  const cents = parseAmount(total, currency);
  const parts = cents ? (fee && cents === totalOf(fee) && many === fee.instalments.length ? fee.instalments.map((one) => one.cents) : split(cents, many)) : null;
  const said = (at: NonNullable<typeof problem>["at"]) =>
    problem?.at === at ? (
      <p id={`${id}-${at}`} role="alert" className="font-semibold text-club-due">
        {problem.text}
      </p>
    ) : null;
  const wrong = (at: NonNullable<typeof problem>["at"]) => (problem?.at === at ? { "aria-invalid": true, "aria-describedby": `${id}-${at}` } : {});

  async function send(next: SeasonFee | null, text: string) {
    setBusy(true);
    setProblem(null);
    try {
      await clubRequest(`/api/v1/owner/groups/${group.groupId}/season-fee`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, seen: kept?.seen ?? null, fee: next }),
      });
      onSaved(text);
    } catch (cause) {
      setProblem({ at: "send", text: errorText(cause) });
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const price = priceProblem(total, cents, currency);
    if (price || !parts) return setProblem({ at: "total", text: total.trim() ? (price ?? "") : "Escribe cuánto cuesta el curso entero." });
    if (parts.some((part) => part <= 0)) return setProblem({ at: "total", text: "Es muy poco para repartirlo en plazos." });
    const onceCents = once.trim() ? parseAmount(once, currency) : null;
    const wrongOnce = once.trim() ? priceProblem(once, onceCents, currency) : null;
    if (wrongOnce) return setProblem({ at: "once", text: wrongOnce });
    const next = { season: span.season, from: span.from, to: span.to, currency, instalments: days.map((dueOn, at) => ({ dueOn, cents: parts[at]! })), onceCents, joining };
    if (days.some((day) => !day)) return setProblem({ at: "days", text: "Pon el día de cada plazo." });
    if (days.some((day, at) => at > 0 && day <= days[at - 1]!)) return setProblem({ at: "days", text: "Cada plazo tiene que ir después del anterior." });
    if (!seasonFeeSchema.safeParse(next).success) return setProblem({ at: "days", text: `Los plazos tienen que caer dentro del curso ${span.season}.` });
    void send(next, `${group.name}: ${money(cents!, currency)} el curso, en ${NUMBERS[many]} plazos.`);
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`El curso de ${group.name}, a plazos`} className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <label className="grid max-w-[260px] gap-1.5 font-semibold">
        El curso entero
        <span className="relative block">
          <input ref={first} inputMode="decimal" autoComplete="off" value={total} readOnly={busy} {...wrong("total")} onChange={(event) => { setTotal(event.target.value); setProblem(null); }} className={cn(box, "pr-14")} />
          <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-club-soft">{currency === "EUR" ? "€" : currency}</span>
        </span>
        {group.monthlyCents ? (
          <span className="font-normal text-club-soft">
            Con {money(group.monthlyCents, currency)} al mes, el curso son {money(asMonths(group.monthlyCents, course), currency)}.
          </span>
        ) : null}
      </label>
      {said("total")}
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-semibold">En cuántos plazos</legend>
        <div className="flex gap-2">
          {HOW_MANY.map((one) => (
            <button key={one} type="button" disabled={busy} aria-pressed={many === one} className={chip} onClick={() => { setMany(one); setDays(fee?.instalments.length === one ? fee.instalments.map(({ dueOn }) => dueOn) : proposedDays(today, course, one)); setProblem(null); }}>
              {one}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3">
        {days.map((day, at) => (
          <label key={at} className="grid gap-1.5 font-semibold">
            {ORDER[at]} plazo
            <span className="flex items-center gap-3">
              <input type="date" value={day} readOnly={busy} {...wrong("days")} onChange={(event) => { setDays(days.map((one, index) => (index === at ? event.target.value : one))); setProblem(null); }} className={cn(box, "min-w-0 max-w-[260px] flex-1 font-normal")} />
              <b className="shrink-0 font-club-display text-[19px] font-bold">{parts ? money(parts[at]!, currency) : ""}</b>
            </span>
          </label>
        ))}
      </div>
      {said("days")}
      <label className="grid max-w-[260px] gap-1.5 font-semibold">
        Si lo pagan de una vez
        <input inputMode="decimal" autoComplete="off" value={once} readOnly={busy} placeholder={cents ? amountText(cents) : ""} {...wrong("once")} onChange={(event) => { setOnce(event.target.value); setProblem(null); }} className={box} />
        <span className="font-normal text-club-soft">Déjalo vacío si cuesta lo mismo.</span>
      </label>
      {said("once")}
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-semibold">Quien entre a mitad de curso paga</legend>
        <div className="flex flex-wrap gap-2">
          {([["left", "Solo los plazos que queden"], ["all", "El curso entero"]] as const).map(([value, label]) => (
            <button key={value} type="button" disabled={busy} aria-pressed={joining === value} className={chip} onClick={() => setJoining(value)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="max-w-[56ch] text-club-soft">
        Cada plazo sale con las cuotas de su mes, y ese grupo no paga cuota mensual. Quien se vaya deja de pagar los que no hayan salido. Ahora no se cobra nada
        {fee ? ", y lo que ya está apuntado no cambia" : ""}.
      </p>
      {said("send")}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar los plazos"}</ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onCancel}>Cancelar</ClubButton>
      </p>
    </form>
  );
}

/** «Plazos: 15 de octubre, 20 de enero y 15 de abril.» */
export const daysSaid = (fee: SeasonFee): string => {
  const days = fee.instalments.map(({ dueOn }) => longDay(dueOn));
  return `Plazos: ${days.slice(0, -1).join(", ")} y ${days.at(-1)}.`;
};

/** Back to a fee of the month: what is written down of the course stays. */
export function BackToMonth({ organizationId, group, seen, onBusy, onSaved }: { organizationId: string; group: { groupId: string; name: string }; seen: string; onBusy: (busy: boolean) => void; onSaved: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function back() {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await clubRequest(`/api/v1/owner/groups/${group.groupId}/season-fee`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId, seen, fee: null }) });
      onSaved(`${group.name} vuelve a pagar por meses.`);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <div className="grid gap-3">
      <p className="max-w-[56ch]">Ahora paga el curso a plazos. Si vuelve a pagar por meses, no salen más plazos. Los que ya están apuntados se quedan: si alguno sobra, quítalo en Cobros.</p>
      {error ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
      <p><ClubButton disabled={busy} onClick={() => void back()}>{busy ? "Guardando…" : "Volver a pagar por meses"}</ClubButton></p>
    </div>
  );
}
