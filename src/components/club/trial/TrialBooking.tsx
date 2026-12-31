"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { ClubSport } from "@/modules/club-rules/domain/rules";
import { suits, type Experience, type TrialOffer, type TrialOption } from "@/modules/trial-booking/domain/booking";

import { ClubButton } from "../controls";
import { Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { DayChips, Problem } from "./pieces";

type Step = "sport" | "who" | "day" | "data" | "sent";
type Want = { kind: "book"; groupId: string; sessionId: string } | { kind: "wait"; groupId: string } | { kind: "talk" };

const DOES: Readonly<Record<ClubSport, string>> = {
  gaf: "Salto, paralelas, barra y suelo",
  gam: "Seis aparatos: anillas, barra fija, suelo…",
  gr: "Aro, pelota, cinta y música",
};
const ASKS: Readonly<Record<ClubSport, [string, ReadonlyArray<[Experience, string]>]>> = {
  gaf: ["¿Ha hecho gimnasia antes?", [["none", "Nunca"], ["some", "Un poco"], ["competed", "Ha competido"]]],
  gam: ["¿Ha hecho gimnasia antes?", [["none", "Nunca"], ["some", "Un poco"], ["competed", "Ha competido"]]],
  gr: ["¿Ha competido en rítmica?", [["none", "No"], ["competed", "Sí"]]],
};
/** Why nobody who has competed books alone: each sport has its reason. OURS, for a coach of each to read. */
const WHY_TALK: Readonly<Record<ClubSport, string>> = {
  gaf: "Quien ya ha competido entra en un grupo por su nivel, y la entrenadora tiene que verlo antes.",
  gam: "Quien ya ha competido entra en un grupo por su nivel y su edad, y hay que verlo antes.",
  gr: "Quien ya ha competido puede ir en individual o en conjunto, y eso se decide hablando.",
};
const YEARS_BACK = 80;
const tile = "flex min-h-[72px] w-full items-center gap-3.5 rounded-[18px] bg-club-fill px-3.5 py-3 text-left hover:bg-club-fill-2";
const chip = "min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";

/** A family books a class to try, or its place in the line, without anybody of the club doing anything. */
export function TrialBooking({ linkToken, offer }: { linkToken: string; offer: TrialOffer }) {
  const router = useRouter();
  const sports = (["gaf", "gam", "gr"] as const).filter((sport) => offer.options.some((one) => one.sport === sport));
  // A club with one sport does not ask which.
  const only = sports.length === 1 ? sports[0]! : null;
  const [step, setStep] = useState<Step>(only ? "who" : "sport");
  const [sport, setSport] = useState<ClubSport | null>(only);
  const [born, setBorn] = useState("");
  const [experience, setExperience] = useState<Experience | null>(null);
  const [want, setWant] = useState<Want | null>(null);
  const [data, setData] = useState({ girl: "", who: "", mail: "", phone: "", ok: false, website: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const sent = useRef<{ about: string; id: string } | null>(null);

  const go = (next: Step) => {
    setError("");
    setStep(next);
    requestAnimationFrame(() => top.current?.focus());
  };
  const fits = born ? suits(offer.options, { sport, born: Number(born), experience: experience ?? "none", year: offer.year }) : [];
  const open = fits.filter(({ days }) => days.length);
  const line = fits.filter(({ full }) => full);
  const chosen = want && want.kind !== "talk" ? offer.options.find(({ id }) => id === want.groupId) : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !want) return;
    const about = { sport: chosen?.sport ?? sport, experience: experience ?? "none", want, athleteBirthYear: Number(born), athleteGivenName: data.girl.trim(), contactName: data.who.trim(), contactEmail: data.mail.trim(), contactPhone: data.phone.trim() || null };
    if (!about.athleteGivenName) return setError("Escribe cómo se llama quien va a probar.");
    if (about.contactName.length < 2) return setError("Escribe tu nombre.");
    if (!/^\S+@\S+\.\S+$/.test(about.contactEmail)) return setError("Escribe un correo al que te podamos escribir.");
    if (!data.ok) return setError("Hace falta tu permiso para que el club pueda contestarte.");
    // The same sent again is the same booking, not two.
    const key = JSON.stringify(about);
    if (sent.current?.about !== key) sent.current = { about: key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/public/trial-bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...about, linkToken, submissionId: sent.current.id, privacyConsent: true, website: data.website || null }),
      });
      setBusy(false);
      go("sent");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
      // Somebody took that day meanwhile: the days are read again.
      router.refresh();
    }
  }

  const back = (to: Step) => (
    <button type="button" onClick={() => go(to)} className="-mb-2 min-h-11 justify-self-start font-semibold underline underline-offset-4">
      Volver
    </button>
  );
  const title = (text: string) => (
    <h2 ref={top} tabIndex={-1} className="text-[26px] font-bold leading-tight outline-none">
      {text}
    </h2>
  );
  const talk = (label: string) => (
    <ClubButton onClick={() => { setWant({ kind: "talk" }); go("data"); }}>{label}</ClubButton>
  );

  if (step === "sport")
    return (
      <div className="grid gap-3">
        {title("¿Qué quiere probar?")}
        {sports.map((one) => (
          <button key={one} type="button" className={tile} onClick={() => { setSport(one); setExperience(null); setWant(null); go("who"); }}>
            <Leotard look={offer.options.find((option) => option.sport === one)!.look} className="w-10" />
            <span>
              <b className="block text-lg font-semibold leading-snug first-letter:uppercase">{offer.words[one]}</b>
              <span className="text-club-soft">{DOES[one]}</span>
            </span>
          </button>
        ))}
        <button type="button" className="min-h-11 justify-self-start font-semibold underline underline-offset-4" onClick={() => { setSport(null); setExperience("none"); setWant(null); go("who"); }}>
          Todavía no lo sé
        </button>
      </div>
    );

  if (step === "who")
    return (
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!born) return setError("Elige el año.");
          if (!experience) return setError("Dinos si ya ha hecho gimnasia.");
          setWant(null);
          go("day");
        }}
      >
        {only ? null : back("sport")}
        {title(sport ? "¿Quién va a probar?" : "Te enseñamos lo que va por su edad")}
        <label className="grid gap-1.5 font-semibold">
          ¿En qué año nació?
          <select value={born} onChange={(event) => setBorn(event.target.value)} className={fieldClass}>
            <option value="">Elige el año</option>
            {Array.from({ length: YEARS_BACK }, (_, back) => offer.year - 1 - back).map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
        </label>
        {sport ? (
          <div className="grid gap-1.5">
            <span id="trial-experience" className="font-semibold">{ASKS[sport][0]}</span>
            <div role="group" aria-labelledby="trial-experience" className="flex flex-wrap gap-1.5">
              {ASKS[sport][1].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={experience === value} className={chip} onClick={() => setExperience(value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Problem>{error}</Problem>
        <ClubButton type="submit">Ver días</ClubButton>
      </form>
    );

  if (step === "day") {
    if (open.length)
      return (
        <div className="grid gap-4">
          {back("who")}
          {title("Elige el día")}
          {open.every(({ days }) => days[0]!.away > 21) ? <p className="text-club-soft">Las próximas clases son dentro de unas semanas. Ya puedes guardar tu prueba.</p> : null}
          {open.map((option) => (
            <section key={option.id} aria-label={option.name} className="grid gap-3 rounded-[18px] bg-club-fill p-4">
              <GroupHead option={option} sport={sport ? null : offer.words[option.sport]} />
              <DayChips label={`Días de ${option.name}`} days={option.days} value={want?.kind === "book" ? want.sessionId : null} onPick={(sessionId) => { setError(""); setWant({ kind: "book", groupId: option.id, sessionId }); }} />
            </section>
          ))}
          <Problem>{error}</Problem>
          <ClubButton onClick={() => (want?.kind === "book" ? go("data") : setError("Elige un día."))}>Seguir</ClubButton>
        </div>
      );
    if (line.length)
      return (
        <div className="grid gap-3">
          {back("who")}
          {title("Ahora no queda sitio")}
          <p>Ponte en la lista y te escribimos en cuanto haya una plaza. Te la guardamos {offer.hold} horas para que lo pienses.</p>
          {line.map((option) => (
            <button key={option.id} type="button" className={tile} onClick={() => { setWant({ kind: "wait", groupId: option.id }); go("data"); }}>
              <span className="grid gap-2">
                <GroupHead option={option} sport={sport ? null : offer.words[option.sport]} />
                <span className="font-semibold underline underline-offset-4">Apuntarme a la lista</span>
              </span>
            </button>
          ))}
        </div>
      );
    return (
      <div className="grid gap-4">
        {back("who")}
        {title(fits.length ? "Estos días ya hay quien prueba" : experience === "competed" ? "Antes, hablamos" : "No tenemos grupo para esa edad")}
        <p>{fits.length ? "Déjanos tus datos y te buscamos otro día." : experience === "competed" && sport ? `${WHY_TALK[sport]} Déjanos tus datos y te escribimos.` : "Déjanos tus datos y te escribimos si abrimos uno."}</p>
        {talk("Dejar mis datos")}
      </div>
    );
  }

  if (step === "sent")
    return want?.kind === "talk" ? (
      <div className="grid gap-3">
        {title("Gracias, te escribimos")}
        <p>{offer.club} tiene tus datos y te escribe para quedar.</p>
      </div>
    ) : (
      <div className="grid gap-3">
        {title("Mira tu correo")}
        <p>
          Te hemos escrito a <b className="break-all font-semibold">{data.mail.trim()}</b>. Pulsa «Confirmar» y {want?.kind === "wait" ? "entras en la lista" : offer.auto ? "el sitio es tuyo" : "el club te dice si puede ser ese día"}.
        </p>
        <p className="text-club-soft">Si no llega en unos minutos, mira en el correo no deseado.</p>
        <button type="button" onClick={() => go("data")} className="min-h-11 justify-self-start font-semibold underline underline-offset-4">
          El correo está mal escrito
        </button>
      </div>
    );

  const text = (name: "girl" | "who" | "mail" | "phone", label: string, more: Record<string, string | number> = {}) => (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <input value={data[name]} onChange={(event) => setData({ ...data, [name]: event.target.value })} className={fieldClass} {...more} />
    </label>
  );
  const day = want?.kind === "book" ? chosen?.days.find(({ sessionId }) => sessionId === want.sessionId) : undefined;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {back("day")}
      {title(want?.kind === "book" ? "Ya casi está" : want?.kind === "wait" ? "¿Dónde te avisamos?" : "¿Cómo te escribimos?")}
      {chosen ? (
        <p>
          <b className="font-semibold">{chosen.name}</b>
          {day ? `, ${day.day} a las ${day.time}` : ""}
        </p>
      ) : null}
      {text("girl", "Cómo se llama quien va a probar", { maxLength: 60, autoComplete: "off" })}
      {text("who", "Tu nombre", { maxLength: 100, autoComplete: "name" })}
      {text("mail", "Tu correo", { type: "email", maxLength: 254, autoComplete: "email" })}
      {text("phone", "Tu teléfono, si quieres", { type: "tel", maxLength: 40, autoComplete: "tel" })}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <input tabIndex={-1} autoComplete="off" aria-label="No rellenes este campo" value={data.website} onChange={(event) => setData({ ...data, website: event.target.value })} />
      </div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" checked={data.ok} onChange={(event) => setData({ ...data, ok: event.target.checked })} className="mt-0.5 h-6 w-6 shrink-0 accent-club-ink" />
        <span>
          {offer.club} puede usar estos datos para contestarme y organizar la prueba. Zaltyko los guarda por cuenta del club.{" "}
          <Link href="/politica-privacidad" className="font-semibold underline underline-offset-4">Política de privacidad</Link>
        </span>
      </label>
      <Problem>{error}</Problem>
      <ClubButton type="submit" disabled={busy}>
        {busy ? "Un momento…" : want?.kind === "book" ? (offer.auto ? "Reservar la prueba" : "Pedir la prueba") : want?.kind === "wait" ? "Entrar en la lista" : "Enviar"}
      </ClubButton>
    </form>
  );
}

function GroupHead({ option, sport }: { option: TrialOption; sport: string | null }) {
  return (
    <span className="flex items-center gap-3">
      <Leotard look={option.look} className="w-10" />
      <span className="min-w-0">
        <b className="block break-words text-lg font-semibold leading-snug">{option.name}</b>
        <span className="block text-club-soft">
          {[sport, option.ages[0] === option.ages[1] ? `${option.ages[0]} años` : `De ${option.ages[0]} a ${option.ages[1]} años`, option.hours, option.place].flatMap((part) => (part ? [part.charAt(0).toUpperCase() + part.slice(1)] : [])).join(". ")}
        </span>
      </span>
    </span>
  );
}
