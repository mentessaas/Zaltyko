"use client";

import { useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { CLUB_SPORTS, type ClubRulesView, type ClubSport } from "@/modules/club-rules/domain/rules";
import { AGE_MAX, BRING_MAX, DEFAULTS, HOLDS, MOST_MAX, trialGroup, trialSettings, type TrialRules } from "@/modules/club-rules/domain/trials";

import { ClubButton } from "../controls";
import { amountText, parseAmount } from "../fees/amounts";
import { fieldClass } from "../schedule/fields";

interface TrialRulesFormProps {
  organizationId: string;
  view: ClubRulesView;
  onClose: () => void;
  onSaved: (text: string) => void;
}
interface Draft { on: boolean; most: string; from: string; to: string }
const chip = "min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";
const short = `${fieldClass} max-w-[92px]`;
const whole = (value: string, most: number) => (/^\d{1,3}$/.test(value.trim()) && Number(value) <= most ? Number(value) : null);

/** How the club wants its trials. As the rest of its rules, only what is different from the proposal is kept. */
export function TrialRulesForm({ organizationId, view: { seen, rules, groups, currency, words }, onClose, onSaved }: TrialRulesFormProps) {
  const known = groups.map(({ known: sport, ...group }) => ({ ...group, sport: rules.sports[group.id] ?? sport }));
  const draftOf = (from: TrialRules | undefined): Record<string, Draft> =>
    Object.fromEntries(known.map((group) => {
      const now = trialGroup(group, from);
      return [group.id, { on: from?.groups?.[group.id]?.on ?? !group.competes, most: String(now.most), from: now.ages ? String(now.ages[0]) : "", to: now.ages ? String(now.ages[1]) : "" }];
    }));
  const first = trialSettings(rules.trials);
  const [each, setEach] = useState(() => draftOf(rules.trials));
  const [bring, setBring] = useState<Record<ClubSport, string>>(first.bring);
  const [price, setPrice] = useState(first.cents ? amountText(first.cents) : "");
  const [hold, setHold] = useState<number>(first.hold);
  const [auto, setAuto] = useState<boolean>(first.auto);
  const [remind, setRemind] = useState<boolean>(first.remind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (id: string, more: Partial<Draft>) => setEach({ ...each, [id]: { ...each[id]!, ...more } });

  /** What is different from the proposal, or the first thing that is wrong. */
  function read(): TrialRules | string {
    const proposal = draftOf(undefined);
    const mine: NonNullable<TrialRules["groups"]> = {};
    for (const { id, name, sport } of known) {
      const now = each[id]!;
      const was = proposal[id]!;
      const group: (typeof mine)[string] = {};
      if (now.on !== was.on) group.on = now.on;
      if (now.on && sport) {
        const most = whole(now.most, MOST_MAX);
        if (!most) return `En ${name}, di cuántas personas pueden probar a la vez, de 1 a ${MOST_MAX}.`;
        const [from, to] = [whole(now.from, AGE_MAX), whole(now.to, AGE_MAX)];
        // Without them it is not offered, and the rest can be saved all the same.
        const unsaid = !now.from.trim() && !now.to.trim();
        if (!unsaid && (from === null || to === null)) return `En ${name}, di de qué edad a qué edad.`;
        if (from !== null && to !== null && from > to) return `En ${name}, la primera edad es mayor que la segunda.`;
        if (now.most !== was.most) group.most = most;
        if (from !== null && to !== null && (now.from !== was.from || now.to !== was.to)) group.ages = [from, to];
      }
      if (Object.keys(group).length) mine[id] = group;
    }
    const cents = price.trim() ? parseAmount(price, currency) : 0;
    if (cents === null) return "Eso no es un precio. Déjalo vacío si la prueba es gratis.";
    const proposed = trialSettings(undefined);
    const texts = Object.fromEntries(CLUB_SPORTS.flatMap((sport) => (bring[sport].trim() === proposed.bring[sport] ? [] : [[sport, bring[sport].trim()]])));
    return {
      ...(Object.keys(mine).length ? { groups: mine } : {}), ...(Object.keys(texts).length ? { bring: texts } : {}), ...(cents ? { cents } : {}),
      ...(hold !== DEFAULTS.hold ? { hold: hold as 24 | 48 | 72 } : {}), ...(auto !== DEFAULTS.auto ? { auto } : {}), ...(remind !== DEFAULTS.remind ? { remind } : {}),
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const trials = read();
    if (typeof trials === "string") return setError(trials);
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/v1/owner/club-rules", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, seen, rules: { ...rules, trials } }),
      });
      onSaved("Guardado. Las familias ya ven tus pruebas así.");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }
  const back = () => {
    const proposed = trialSettings(undefined);
    setEach(draftOf(undefined));
    setBring(proposed.bring);
    setPrice("");
    setHold(proposed.hold);
    setAuto(proposed.auto);
    setRemind(proposed.remind);
    setError("");
  };

  const sports = CLUB_SPORTS.filter((sport) => known.some((group) => group.sport === sport));
  const lost = known.filter(({ sport }) => !sport);
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-7 p-4 sm:p-6">
      <div>
        <h2 className="text-[28px] font-bold">Las clases de prueba</h2>
        <p className="mt-1 text-club-soft">Las familias reservan solas con tu enlace. Esto lo propone Zaltyko: cambia lo que quieras.</p>
      </div>
      {sports.map((sport) => (
        <fieldset key={sport} className="grid gap-3">
          <legend className="mb-2 text-xl font-bold first-letter:uppercase">{words[sport]}</legend>
          {known.filter((group) => group.sport === sport).map(({ id, name, competes }) => {
            const now = each[id]!;
            return (
              <div key={id} className="grid gap-3 rounded-[18px] bg-club-fill p-4">
                <label className="flex min-h-11 items-center gap-3 font-semibold">
                  <input type="checkbox" checked={now.on} onChange={() => change(id, { on: !now.on })} className="h-6 w-6 shrink-0 accent-club-ink" />
                  <span className="min-w-0 break-words">{name}</span>
                </label>
                {now.on ? (
                  <div className="flex flex-wrap items-end gap-x-5 gap-y-3 [&_input]:bg-club-bg">
                    <div role="group" aria-label={`Edades de ${name}`} className="flex items-end gap-2">
                      <label className="grid gap-1 font-semibold">De
                        <input inputMode="numeric" value={now.from} onChange={(event) => change(id, { from: event.target.value })} className={short} />
                      </label>
                      <label className="grid gap-1 font-semibold">a
                        <input inputMode="numeric" value={now.to} onChange={(event) => change(id, { to: event.target.value })} className={short} />
                      </label>
                      <span className="pb-3">años</span>
                    </div>
                    <label className="grid gap-1 font-semibold">Pruebas a la vez
                      <input inputMode="numeric" value={now.most} onChange={(event) => change(id, { most: event.target.value })} className={short} aria-label={`Pruebas a la vez en ${name}`} />
                    </label>
                    {now.from.trim() || now.to.trim() ? null : <p className="w-full text-club-soft">Di las edades: sin ellas no se puede reservar aquí.</p>}
                  </div>
                ) : competes ? <p className="text-club-soft">Compite: quien llega nuevo habla antes contigo.</p> : null}
              </div>
            );
          })}
          <label className="grid gap-1.5 font-semibold">
            Qué tienen que traer
            <textarea rows={3} maxLength={BRING_MAX} value={bring[sport]} onChange={(event) => setBring({ ...bring, [sport]: event.target.value })} className={`${fieldClass} py-3`} />
          </label>
        </fieldset>
      ))}
      {lost.length ? <p className="rounded-[18px] bg-club-fill p-4">No se puede reservar en {lost.map(({ name }) => name).join(", ")}: falta decir si es {words.gaf}, {words.gam} o {words.gr}. Dilo en «Cómo trabaja tu club».</p> : null}
      <fieldset className="grid gap-4">
        <legend className="mb-2 text-xl font-bold">Para todas</legend>
        <label className="grid gap-1.5 font-semibold">
          Lo que cuesta la prueba ({currency})
          <input inputMode="decimal" placeholder="Gratis" value={price} onChange={(event) => setPrice(event.target.value)} className={`${fieldClass} max-w-[180px]`} />
        </label>
        <div className="grid gap-1.5">
          <span id="trial-hold" className="font-semibold">Una plaza ofrecida se guarda</span>
          <div role="group" aria-labelledby="trial-hold" className="flex flex-wrap gap-1.5">
            {HOLDS.map((hours) => (
              <button key={hours} type="button" aria-pressed={hold === hours} onClick={() => setHold(hours)} className={chip}>{hours} horas</button>
            ))}
          </div>
        </div>
        {([["Confirmar sin preguntarme", auto, setAuto], ["Recordárselo a la familia el día antes", remind, setRemind]] as const).map(([label, value, set]) => (
          <label key={label} className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" checked={value} onChange={() => set(!value)} className="h-6 w-6 shrink-0 accent-club-ink" />
            {label}
          </label>
        ))}
      </fieldset>
      {error ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</ClubButton>
        <ClubButton tone="soft" disabled={busy} onClick={back}>Volver a lo que propone Zaltyko</ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>Cancelar</ClubButton>
      </p>
    </form>
  );
}
