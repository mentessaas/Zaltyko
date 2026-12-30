"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import {
  COACH_HOME,
  COACH_NAME_MAX,
  COACH_TERMS_VERSION,
  COACH_ZONE_MAX,
  type CoachAccount,
} from "@/modules/coach-account/domain/coach-account";
import { COUNTRY_OPTIONS } from "@/modules/organizations/domain/country-catalog";
import { countryFromClock } from "@/modules/organizations/domain/country-from-clock";
import { PLAN_DISCIPLINES, type PlanDiscipline } from "@/modules/session-plans/domain/session-plan";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { disciplineLook, disciplineWords } from "./words";

const field = "min-h-[54px] w-full min-w-0 rounded-[14px] bg-club-fill px-3.5 text-lg font-medium";

/** Three answers to begin, and the same ones to change them later. */
export function CoachAccountForm({ account, name = "" }: { account: CoachAccount | null; name?: string }) {
  const router = useRouter();
  const [displayName, setName] = useState(account?.displayName ?? name);
  const [disciplines, setDisciplines] = useState<PlanDiscipline[]>(account?.disciplines ?? []);
  const [countryCode, setCountry] = useState(account?.countryCode ?? "ES");
  const [zone, setZone] = useState(account?.zone ?? "");
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  // A new one begins with the country of her phone.
  const isNew = account === null;
  useEffect(() => {
    const here = isNew ? countryFromClock(Intl.DateTimeFormat().resolvedOptions().timeZone) : null;
    if (here) setCountry(here.code);
  }, [isNew]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setSaid("");
    try {
      if (!disciplines.length) throw new Error("none");
      await clubRequest("/api/v1/coach/account", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName,
          disciplines,
          countryCode,
          zone,
          expectedRevision: account?.revision ?? null,
          acceptedTerms: account ? null : COACH_TERMS_VERSION,
        }),
      });
      if (account) {
        setSaid("Guardado.");
        setSaving(false);
        router.refresh();
      } else {
        router.replace(COACH_HOME);
      }
    } catch (cause) {
      setError(disciplines.length ? errorText(cause) : "Elige al menos una disciplina.");
      setSaving(false);
      requestAnimationFrame(() => alert.current?.focus());
    }
  };

  return (
    <form onSubmit={save} className="grid gap-6">
      <label className="grid gap-1.5 font-semibold">
        Cómo te llamas
        <input
          required
          maxLength={COACH_NAME_MAX}
          autoComplete="name"
          value={displayName}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      <fieldset>
        <legend className="mb-2 font-semibold">Qué entrenas</legend>
        <div className="grid grid-cols-3 gap-2">
          {PLAN_DISCIPLINES.map((value) => (
            <label
              key={value}
              className="grid cursor-pointer content-start justify-items-center gap-2 rounded-2xl bg-club-fill px-0.5 py-3.5 [overflow-wrap:normal] text-center text-[15px] font-semibold leading-tight has-[:checked]:shadow-[inset_0_0_0_3px_var(--club-ink)] has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-club-go"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={disciplines.includes(value)}
                onChange={(event) =>
                  setDisciplines((all) => (event.target.checked ? [...all, value] : all.filter((one) => one !== value)))
                }
              />
              <Leotard look={disciplineLook[value]} className="w-12" />
              {disciplineWords[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          País
          <select value={countryCode} onChange={(event) => setCountry(event.target.value)} className={field}>
            {COUNTRY_OPTIONS.map(({ code, name: country }) => (
              <option key={code} value={code}>
                {country}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 font-semibold">
          Tu zona (si quieres)
          <input
            maxLength={COACH_ZONE_MAX}
            autoComplete="address-level2"
            value={zone}
            placeholder="Marbella"
            onChange={(event) => setZone(event.target.value)}
            className={field}
          />
        </label>
      </div>
      {account ? null : (
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            required
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          <span>
            Tengo 18 años o más y acepto los{" "}
            <Link href="/terminos" target="_blank" className="font-semibold underline underline-offset-4">
              términos
            </Link>{" "}
            y la{" "}
            <Link href="/politica-privacidad" target="_blank" className="font-semibold underline underline-offset-4">
              política de privacidad
            </Link>
            .
          </span>
        </label>
      )}
      <p ref={alert} tabIndex={-1} role="alert" className="font-semibold text-club-due outline-none empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <ClubButton type="submit" disabled={saving} className="min-h-14 px-6 text-lg">
          {saving ? "Un momento…" : account ? "Guardar" : "Empezar"}
        </ClubButton>
        <p role="status" className="font-semibold">
          {said}
        </p>
      </div>
    </form>
  );
}
