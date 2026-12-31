"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import { less, parsePercent, percentsOf, percentText, TO_BEGIN, type SisterRule } from "@/modules/sister-discount/domain/sister-discount";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { joinNames, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";

export interface DiscountHome {
  familyId: string;
  payer: string | null;
  sisters: Array<{
    athleteId: string;
    name: string;
    group: string | null;
    look?: LeotardLook;
    /** Only to know which one is the dearest. */
    cents: number;
    /** What she pays: by the month, or her whole course. */
    pays: number;
    course: boolean;
  }>;
}
export interface SisterDiscountProps {
  organizationId: string;
  currency: string;
  kept: { seen: string | null; rule: SisterRule | null };
  homes: DiscountHome[];
  /** «enero»: the first fees it goes in. */
  from: string;
  /** Where the enrolment is charged with Zaltyko. */
  enrolment: boolean;
  readOnly: boolean;
  onSaved: (text: string) => void;
}

const chip = "min-h-11 rounded-[14px] bg-club-fill px-4 font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg";
const link = "inline-flex min-h-11 items-center font-semibold underline underline-offset-4";
const pct = (value: number) => `${percentText(value)}\u00a0%`;
export const inWords = (rule: SisterRule): string =>
  rule.who === "all" ? `Todas las hermanas: un ${pct(rule.second)} menos si son dos, y un ${pct(rule.third)} si son tres o más.` : `La segunda paga un ${pct(rule.second)} menos, y desde la tercera, un ${pct(rule.third)}.`;

/** What the club stops charging: each month, and in the whole courses. */
function lost(homes: readonly DiscountHome[], rule: SisterRule) {
  let [month, course] = [0, 0];
  for (const { familyId, sisters } of homes) {
    const percents = percentsOf(familyId, sisters, rule);
    for (const one of sisters) {
      const off = one.pays - less(one.pays, percents.get(one.athleteId));
      if (one.course) course += off;
      else month += off;
    }
  }
  return { month, course };
}
const lostSaid = (homes: readonly DiscountHome[], rule: SisterRule, currency: string) => {
  const { month, course } = lost(homes, rule);
  return joinNames([month || !course ? `${money(month, currency)} al mes` : "", course ? `${money(course, currency)} en el curso` : ""].filter(Boolean));
};

/** Less for the sisters: what it is, or a way to put it. */
export function SisterDiscount(props: SisterDiscountProps) {
  const { kept: { rule }, homes, currency, readOnly } = props;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const given = rule ? homes.filter(({ familyId }) => !rule.except.includes(familyId)).length : 0;
  if (readOnly && !rule) return null;
  return (
    <section aria-labelledby="sister-discount" className="mb-5 grid gap-2 rounded-[24px] bg-club-fill p-5 lg:p-7">
      <h2 id="sister-discount" className="text-[24px] font-bold">Descuento por hermanas</h2>
      <p className="max-w-[60ch]">
        {rule
          ? inWords(rule)
          : homes.length
            ? `Tienes ${homes.length} ${homes.length === 1 ? "familia" : "familias"} con hermanas. Ahora cada una paga su cuota entera.`
            : "Todavía no tienes familias con hermanas. Si lo pones, saldrá solo cuando entre la primera."}
      </p>
      {rule ? (
        <p className="max-w-[60ch] text-[15px] text-club-soft">
          {rule.enrolment ? "También en la matrícula. " : ""}
          {given ? `Es para ${given} ${given === 1 ? "familia" : "familias"}. Dejas de cobrar ${lostSaid(homes, rule, currency)}.` : "Ahora no hay ninguna familia a la que ponérselo."}
        </p>
      ) : null}
      {readOnly ? null : (
        <p className="mt-1">
          <ClubButton ref={button} tone={rule ? "soft" : "go"} className={rule ? "bg-club-bg" : undefined} onClick={() => setOpen(true)}>{rule ? "Cambiar el descuento" : "Poner un descuento"}</ClubButton>
        </p>
      )}
      <ClubDialog open={open} onClose={() => setOpen(false)} keep label="Descuento por hermanas" className="m-auto max-h-[calc(100dvh-24px)]">
        <DiscountForm {...props} onClose={() => setOpen(false)} onSaved={(text) => { setOpen(false); props.onSaved(text); }} />
      </ClubDialog>
    </section>
  );
}

function DiscountForm({ organizationId, currency, kept, homes, from, enrolment, onClose, onSaved }: SisterDiscountProps & { onClose: () => void }) {
  const id = useId();
  const start = kept.rule ?? TO_BEGIN;
  const [who, setWho] = useState(start.who);
  const [second, setSecond] = useState(percentText(start.second));
  const [third, setThird] = useState(percentText(start.third));
  const [also, setAlso] = useState(start.enrolment);
  const [except, setExcept] = useState<readonly string[]>(start.except);
  const [wrong, setWrong] = useState<"second" | "third" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [two, three] = [parsePercent(second), parsePercent(third)];
  const rule: SisterRule | null = two !== null && three !== null ? { who, second: two, third: three, enrolment: also, except: [...except] } : null;

  async function send(next: SisterRule | null, text: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/v1/owner/sister-discount", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId, seen: kept.seen, rule: next }) });
      onSaved(text);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!rule) {
      const at = two === null ? "second" : "third";
      setWrong(at);
      return document.getElementById(`${id}-${at}`)?.focus();
    }
    void send(rule, `Descuento guardado. Saldrá solo en las cuotas de ${from}.`);
  }
  const field = (at: "second" | "third", label: string, value: string, set: (text: string) => void) => (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <span className="relative block w-[130px]">
        <input
          id={`${id}-${at}`}
          inputMode="decimal"
          autoComplete="off"
          maxLength={5}
          value={value}
          readOnly={busy}
          aria-invalid={wrong === at || undefined}
          aria-describedby={wrong === at ? `${id}-wrong` : undefined}
          onChange={(event) => { set(event.target.value); setWrong(null); }}
          className="min-h-[50px] w-full rounded-[14px] bg-club-fill px-3.5 pr-9 text-right font-semibold aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]"
        />
        <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-club-soft">%</span>
      </span>
    </label>
  );
  const choose = <Value extends string | boolean>(label: string, options: ReadonlyArray<readonly [Value, string]>, now: Value, set: (value: Value) => void) => (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, text]) => (
          <button key={text} type="button" disabled={busy} aria-pressed={now === value} className={chip} onClick={() => set(value)}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-5 p-5 lg:p-7">
      <h2 className="text-[27px] font-bold">Descuento por hermanas</h2>
      {choose("Para quién", [["next", "Desde la segunda hermana"], ["all", "Para todas las hermanas"]] as const, who, setWho)}
      <div className="flex flex-wrap gap-x-7 gap-y-4">
        {field("second", who === "all" ? "Si son dos" : "La segunda", second, setSecond)}
        {field("third", who === "all" ? "Si son tres o más" : "Desde la tercera", third, setThird)}
      </div>
      {wrong ? <p id={`${id}-wrong`} role="alert" className="font-semibold text-club-due">Escribe un porcentaje entre 1 y 99, por ejemplo 10.</p> : null}
      {enrolment ? choose("¿También en la matrícula?", [[false, "No, solo en la cuota"], [true, "Sí"]] as const, also, setAlso) : null}
      <section aria-label="Así quedan tus familias" className="grid gap-1">
        <h3 className="text-xl font-bold">{homes.length ? "Así quedan tus familias" : "Todavía no hay hermanas"}</h3>
        <p className="text-[15px] text-club-soft">
          {who === "next" ? "La cuota más alta se paga entera, y el descuento va en las demás." : "El descuento va en la cuota de cada hermana."}
          {homes.length ? " Si con alguna familia tienes otro acuerdo, quítala." : " Son hermanas las que están en la misma familia en Zaltyko."}
        </p>
        <ul>
          {homes.map((home) => {
            const out = except.includes(home.familyId);
            const percents = percentsOf(home.familyId, home.sisters, rule);
            const name = home.payer ?? `Familia de ${home.sisters[0]!.name}`;
            return (
              <li key={home.familyId} className="grid gap-2 border-t border-club-line py-4 first:border-0">
                <b className="break-words font-semibold">{name}</b>
                <ul className="grid gap-2">
                  {[...home.sisters].sort((a, b) => b.cents - a.cents).map((one) => {
                    const off = percents.get(one.athleteId);
                    return (
                      <li key={one.athleteId} className="flex items-center gap-3">
                        {one.look ? <Leotard look={one.look} name={one.name} className="w-8 shrink-0" /> : null}
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold leading-snug">{one.name}</span>
                          <span className="block text-[15px] text-club-soft">{[one.group, one.course ? "el curso" : "", off ? `${pct(off)} por hermana` : ""].filter(Boolean).join(", ")}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          {off ? <s className="mr-1.5 text-[15px] text-club-soft"><span className="sr-only">Antes </span>{money(one.pays, currency)}</s> : null}
                          <b className="font-club-display text-[19px] font-bold">{money(less(one.pays, off), currency)}</b>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" disabled={busy} aria-pressed={out} aria-label={`${out ? "Volver a ponerle el descuento" : "No ponérselo a esta familia"}: ${name}`} className={`${link} justify-self-start`} onClick={() => setExcept(out ? except.filter((one) => one !== home.familyId) : [...except, home.familyId])}>
                  {out ? "Volver a ponerle el descuento" : "No ponérselo a esta familia"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <p role="status" className="rounded-2xl bg-club-fill px-4 py-3.5">
        {rule ? <>Dejas de cobrar <b className="font-semibold">{lostSaid(homes, rule, currency)}</b>.</> : "Escribe los porcentajes para ver cuánto es."} Empieza con las cuotas de {from}. Las que ya están preparadas no cambian.
      </p>
      {error ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</ClubButton>
        {kept.rule ? <ClubButton tone="soft" disabled={busy} onClick={() => void send(null, "Descuento quitado. Cada una paga su cuota entera.")}>Quitar el descuento</ClubButton> : null}
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>Cancelar</ClubButton>
      </p>
    </form>
  );
}
