"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { PublicCamp } from "@/modules/camps/domain/camp";
import { madeIf } from "@/modules/camps/domain/proposal";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { Problem } from "../trial/pieces";
import { PlanLines, shortHour } from "./pieces";

/** What there is each day, and what to bring. The same before signing up and after. */
export function CampFacts({ camp }: { camp: PublicCamp }) {
  return (
    <>
      {camp.week.length || camp.day.length ? (
        <details className="rounded-[18px] bg-club-fill">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">Qué hacen cada día<span className="underline underline-offset-4">Ver</span></summary>
          <div className="grid gap-4 px-4 pb-4">
            <PlanLines lines={camp.week.map(({ day, what }) => ({ when: day, what }))} />
            {camp.day.length ? <PlanLines className="border-t border-club-line pt-4" lines={camp.day.map(({ at, what }) => ({ when: shortHour(at), what }))} /> : null}
          </div>
        </details>
      ) : null}
      {camp.bring ? <div><h2 className="mb-1 text-xl font-bold">Qué traer</h2><p>{camp.bring}</p></div> : null}
    </>
  );
}

/** A family signs somebody up. It counts when it presses in the email. */
export function CampPage({ camp }: { camp: PublicCamp }) {
  const router = useRouter();
  const [step, setStep] = useState<"see" | "data" | "sent">("see");
  const [data, setData] = useState({ girl: "", born: "", who: "", mail: "", phone: "", ok: false, website: "" });
  const [ours, setOurs] = useState<boolean | null>(camp.outsiders ? null : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  const sent = useRef<{ about: string; id: string } | null>(null);
  const go = (next: typeof step) => {
    setError("");
    setStep(next);
    requestAnimationFrame(() => top.current?.focus());
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const about = { campToken: camp.token, athleteGivenName: data.girl.trim(), athleteBirthYear: Number(data.born), ours: ours ?? false, contactName: data.who.trim(), contactEmail: data.mail.trim(), contactPhone: data.phone.trim() || null };
    if (!about.athleteGivenName) return setError("Escribe cómo se llama quien viene.");
    if (!data.born) return setError("Elige el año en que nació.");
    if (ours === null) return setError("Dinos si entrena en el club.");
    if (about.contactName.length < 2) return setError("Escribe tu nombre.");
    if (!/^\S+@\S+\.\S+$/.test(about.contactEmail)) return setError("Escribe un correo al que te podamos escribir.");
    if (!data.ok) return setError("Hace falta tu permiso para poder apuntar.");
    // The same sent again is the same place, not two.
    const key = JSON.stringify(about);
    if (sent.current?.about !== key) sent.current = { about: key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/public/camps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...about, submissionId: sent.current.id, privacyConsent: true, website: data.website || null }) });
      setBusy(false);
      go("sent");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
      router.refresh();
    }
  }
  const heading = (text: string) => <h2 ref={top} tabIndex={-1} className="text-[26px] font-bold leading-tight outline-none">{text}</h2>;
  const text = (name: "girl" | "who" | "mail" | "phone", label: string, more: Record<string, string | number> = {}) => (
    <label className="grid gap-1.5 font-semibold">{label}<input value={data[name]} onChange={(event) => setData({ ...data, [name]: event.target.value })} className={fieldClass} {...more} /></label>
  );

  if (step === "sent")
    return (
      <div className="grid gap-3">
        {heading("Mira tu correo")}
        <p>Te hemos escrito a <b className="inline-block max-w-full font-semibold [overflow-wrap:anywhere]">{data.mail.trim()}</b>. Pulsa «Confirmar» y {camp.full ? "entras en la lista de espera" : `la plaza es de ${data.girl.trim()}`}.</p>
        <p className="text-club-soft">Si no llega en unos minutos, mira en el correo no deseado.</p>
        <button type="button" onClick={() => go("data")} className="min-h-11 justify-self-start font-semibold underline underline-offset-4">El correo está mal escrito</button>
        <button type="button" onClick={() => { setData({ ...data, girl: "", born: "" }); go("data"); }} className="min-h-11 justify-self-start font-semibold underline underline-offset-4">Apuntar a alguien más</button>
      </div>
    );
  if (step === "see")
    return (
      <div className="grid gap-5">
        <p>De {camp.ages[0]} a {camp.ages[1]} años. {camp.outsiders ? "No hace falta ser del club." : "Solo para gimnastas del club."}</p>
        <CampFacts camp={camp} />
        {camp.closed ? <p className="font-semibold">Ya no se puede apuntar a nadie.</p> : (
          <>
            {camp.status === "open" ? <p className="text-club-soft">{madeIf(camp.minimum)} Lo sabrás el {camp.decide}{camp.price ? ", y no pagas hasta entonces" : ""}.</p> : <p className="text-club-soft">Se hace seguro.</p>}
            {camp.full ? <p>Ahora no queda sitio. Si se va alguien, la plaza es de quien va primero en la lista.</p> : null}
            <ClubButton onClick={() => go("data")}>{camp.full ? "Entrar en la lista de espera" : "Apuntarse"}</ClubButton>
          </>
        )}
      </div>
    );
  return (
    <form onSubmit={submit} noValidate className="grid gap-4" aria-busy={busy}>
      <button type="button" onClick={() => go("see")} className="-mb-2 min-h-11 justify-self-start font-semibold underline underline-offset-4">Volver</button>
      {heading("Ya casi está")}
      {text("girl", "Cómo se llama quien viene", { maxLength: 60, autoComplete: "off" })}
      <label className="grid gap-1.5 font-semibold">¿En qué año nació?
        <select value={data.born} onChange={(event) => setData({ ...data, born: event.target.value })} className={fieldClass}>
          <option value="">Elige el año</option>
          {Array.from({ length: camp.ages[1] - camp.ages[0] + 1 }, (_, index) => camp.year - camp.ages[0] - index).map((year) => <option key={year}>{year}</option>)}
        </select>
      </label>
      {camp.outsiders ? (
        <div role="group" aria-label={`¿Entrena en ${camp.club}?`} className="grid gap-1.5">
          <span aria-hidden="true" className="font-semibold">¿Entrena en {camp.club}?</span>
          <span className="flex gap-1.5">{([[true, "Sí"], [false, "No"]] as const).map(([value, label]) => <button key={label} type="button" aria-pressed={ours === value} onClick={() => setOurs(value)} className="min-h-12 rounded-[14px] bg-club-fill px-5 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg">{label}</button>)}</span>
        </div>
      ) : null}
      {text("who", "Tu nombre", { maxLength: 100, autoComplete: "name" })}
      {text("mail", "Tu correo", { type: "email", maxLength: 254, autoComplete: "email" })}
      {text("phone", "Tu teléfono, si quieres", { type: "tel", maxLength: 40, autoComplete: "tel" })}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <input tabIndex={-1} autoComplete="off" aria-label="No rellenes este campo" value={data.website} onChange={(event) => setData({ ...data, website: event.target.value })} />
      </div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" checked={data.ok} onChange={(event) => setData({ ...data, ok: event.target.checked })} className="mt-0.5 h-6 w-6 shrink-0 accent-club-ink" />
        <span>{camp.club} puede usar estos datos para organizar el campus. Zaltyko los guarda por cuenta del club y los borra 30 días después de que acabe. <Link href="/politica-privacidad" className="font-semibold underline underline-offset-4">Política de privacidad</Link></span>
      </label>
      <p className="text-club-soft">Si tiene una alergia o toma algo, díselo al club en persona. Aquí no lo escribas.</p>
      <Problem>{error}</Problem>
      <ClubButton type="submit" disabled={busy}>{busy ? "Un momento…" : camp.full ? "Entrar en la lista de espera" : "Apuntarse"}</ClubButton>
    </form>
  );
}
