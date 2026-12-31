"use client";

import { useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { ADVICE_IDS, ADVICE_NAMES } from "@/modules/business-week/domain/advice-ids";
import { MONTH_WORDS, monthWord, type Course } from "@/modules/club-rules/domain/course";
import { CLUB_SPORTS, type ClubRules, type ClubRulesView, type ClubSport } from "@/modules/club-rules/domain/rules";

import { ClubButton } from "../controls";
import { fieldClass, toggled } from "../schedule/fields";

interface RulesFormProps {
  organizationId: string;
  view: ClubRulesView;
  onClose: () => void;
  onSaved: (text: string) => void;
}

type Months = { [K in keyof Course]: number | null };
const NO_MONTHS: Months = { start: null, end: null, ask: null };
const same = (one: Months, other: Months | null) => Boolean(other && one.start === other.start && one.end === other.end && one.ask === other.ask);
const ASKED: ReadonlyArray<[keyof Course, string]> = [
  ["start", "Empieza en"],
  ["end", "Acaba en"],
  ["ask", "Preguntar quién sigue en"],
];

/** What Zaltyko proposes and the club can have otherwise. Only what is different is kept, so going back is leaving it as it was. */
export function RulesForm({ organizationId, view: { seen, rules, proposed, groups, words }, onClose, onSaved }: RulesFormProps) {
  const [months, setMonths] = useState<Months>(rules.course ?? proposed ?? NO_MONTHS);
  const [sports, setSports] = useState<Record<string, ClubSport | "">>(() => Object.fromEntries(groups.map(({ id, known }) => [id, rules.sports[id] ?? known ?? ""])));
  const [off, setOff] = useState(rules.off);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changed = !same(months, proposed) && (proposed !== null || months.start !== null || months.end !== null || months.ask !== null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const { start, end, ask } = months;
    if (changed && (!start || !end || !ask)) return setError("Di los tres meses del curso.");
    if (changed && start === end) return setError("El curso no puede empezar y acabar en el mismo mes.");
    const asked: ClubRules = {
      ...rules,
      course: changed && start && end && ask ? { start, end, ask } : null,
      off,
      sports: Object.fromEntries(groups.flatMap(({ id, known }) => { const sport = sports[id]; return sport && sport !== known ? [[id, sport]] : []; })),
    };
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/v1/owner/club-rules", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationId, seen, rules: asked }),
      });
      onSaved("Guardado. Zaltyko ya trabaja a vuestra manera.");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  const back = () => {
    setMonths(proposed ?? NO_MONTHS);
    setSports(Object.fromEntries(groups.map(({ id, known }) => [id, known ?? ""])));
    setOff([]);
    setError("");
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-7 p-4 sm:p-6">
      <h2 className="text-[28px] font-bold">Cómo trabaja tu club</h2>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-xl font-bold">El curso</legend>
        {proposed ? null : <p className="text-club-soft">No sabemos cuándo es el curso en tu país. Dínoslo y te avisamos a tiempo.</p>}
        {ASKED.map(([which, label]) => (
          <label key={which} className="grid gap-1.5 font-semibold">
            {label}
            <select value={months[which] ?? ""} onChange={({ target: { value } }) => setMonths({ ...months, [which]: value ? Number(value) : null })} className={fieldClass}>
              {proposed ? null : <option value="">Elige el mes</option>}
              {MONTH_WORDS.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      {groups.length ? (
        <fieldset className="grid gap-3">
          <legend className="mb-2 text-xl font-bold">La disciplina de cada grupo</legend>
          {groups.map(({ id, name, known }) => (
            <label key={id} className="grid gap-1.5 font-semibold">
              <span className="break-words">{name}</span>
              <select value={sports[id]} onChange={({ target: { value } }) => setSports({ ...sports, [id]: value as ClubSport | "" })} className={fieldClass}>
                {known ? null : <option value="">Sin decir</option>}
                {CLUB_SPORTS.map((sport) => (
                  <option key={sport} value={sport}>{words[sport]}</option>
                ))}
              </select>
            </label>
          ))}
        </fieldset>
      ) : null}
      <fieldset className="grid gap-1">
        <legend className="mb-2 text-xl font-bold">Los consejos que quieres en «Tu semana»</legend>
        {ADVICE_IDS.map((id) => (
          <label key={id} className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" checked={!off.includes(id)} onChange={() => setOff(toggled(off, id))} className="h-6 w-6 shrink-0 accent-club-ink" />
            {ADVICE_NAMES[id]}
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

/** «De septiembre a junio», or what is missing. */
export const courseText = ({ rules, proposed }: ClubRulesView): string => {
  const course = rules.course ?? proposed;
  return course ? `De ${monthWord(course.start)} a ${monthWord(course.end)}` : "Sin decir";
};
