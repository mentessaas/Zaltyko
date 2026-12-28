"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { DAYS_TO_PAY, type JoinCharged, type JoinQuestion, later } from "@/modules/extra-charges/domain/extra-charge";
import type { FamilyMatch } from "@/modules/families/application/family-adults";

import { ClubButton } from "../controls";
import { amountText, type Method, parseAmount, priceProblem, waysToPay } from "../fees/amounts";
import { fieldClass } from "../schedule/fields";
import { joinNames, longDay, money } from "./facts";
import { JOINING, readJoinQuestion } from "./join-question";
import { familyAnswers, familyMatch, familyMeans, familyQuestion } from "./same-family";

export interface JoinEnrolmentProps {
  organizationId: string;
  locationId: string | null;
  girl: { athleteId: string; givenName: string };
  question: JoinQuestion;
  /** She has just been added: what that did goes first. Without it, she was already in and this is only her enrolment. */
  joined?: { title: string; text: string };
  /** Nothing is left to lose if the window is closed. */
  onAnswered?: () => void;
  onAnother?: () => void;
  onClose: () => void;
}

type Step = "ask" | "same" | "done" | "paid" | "no" | "had";
type Field = "price" | "who" | "name" | "due";
const day = (iso: string) => longDay(`${iso}T12:00:00Z`);
const bad = "aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]";
const pick = "rounded-2xl bg-club-bg text-left font-semibold aria-pressed:shadow-[inset_0_0_0_3px_var(--club-ink)]";
/** On the grey of the question, what is written on is white. */
const field = cn(fieldClass, "bg-club-bg", bad);

/**
 * «¿Le cobras la matrícula?», when a girl joins or later from Cobros: the last price, who pays and one button. Nothing here charges
 * anybody: it writes down that she owes it, and then, if it was paid on the spot, that it is paid.
 */
export function JoinEnrolment({ organizationId, locationId, girl, question: first, joined, onAnswered, onAnother, onClose }: JoinEnrolmentProps) {
  const id = useId();
  const [question, setQuestion] = useState(first);
  const { name, currency, today, payer, adults, families } = question;
  /** Whoever it can be: the adults of her own family or, without any, those of girls with her surnames. */
  const choices = [
    ...adults.map((one) => ({ id: one.guardianId, name: one.name, why: null })),
    ...families.map((one) => ({ id: one.familyId, name: one.payer, why: `Ya paga por ${joinNames(one.gymnasts)}, con los mismos apellidos` })),
  ];
  const [step, setStep] = useState<Step>("ask");
  const [price, setPrice] = useState(() => amountText(first.cents));
  /** One of the choices; «other» for somebody else; null while it is not said. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [adult, setAdult] = useState({ name: "", phone: "" });
  const [due, setDue] = useState(() => later(first.today, DAYS_TO_PAY));
  const [dating, setDating] = useState(false);
  const [wrong, setWrong] = useState<{ at: Field; say: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** Sent without an answer: nothing can be changed, and what follows is the same request again. */
  const [again, setAgain] = useState(false);
  const [match, setMatch] = useState<FamilyMatch | null>(null);
  const [charged, setCharged] = useState<JoinCharged | null>(null);
  const [way, setWay] = useState<Method | null>(null);
  const sending = useRef(false);
  const sent = useRef<{ body: string; key: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** When «Ahora no» was tapped: the second tap of a double one would press what appears under the finger. */
  const left = useRef(0);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.closest("dialog")?.scrollTo?.(0, 0);
  }, [step]);

  const cents = parseAmount(price, currency);
  const somebody = !payer && (!choices.length || chosen === "other");
  const held = busy || again;

  function problem(): { at: Field; say: string } | null {
    const no = priceProblem(price, cents, currency);
    if (no) return { at: "price", say: no };
    if (!payer && choices.length && !chosen) return { at: "who", say: "Toca quién la paga." };
    if (somebody && !adult.name.trim()) return { at: "name", say: "Escribe quién la paga." };
    if (somebody && !/\s/u.test(adult.name.trim())) return { at: "name", say: "Escribe también su apellido." };
    if (!due || due < today) return { at: "due", say: "Esa fecha ya ha pasado." };
    if (due > later(today, 366)) return { at: "due", say: "Esa fecha está muy lejos. Mira el año." };
    return null;
  }

  /** One request at a time; without an answer, the same one goes again with its key. */
  async function send<T>(url: string, body: unknown, name: string, done: (answer: T) => void, refused: (cause: ClubRequestError) => Promise<void> | void) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    sent.current ??= { body: JSON.stringify(body), key: commandKey(name) };
    try {
      const answer = await clubRequest<T>(url, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": sent.current.key }, body: sent.current.body });
      sent.current = null;
      setAgain(false);
      done(answer);
    } catch (cause) {
      const answered = cause instanceof ClubRequestError && cause.answered;
      setAgain(!answered);
      setError(errorText(cause));
      if (answered) {
        sent.current = null;
        await refused(cause);
      }
    }
    sending.current = false;
    setBusy(false);
  }

  const charge = (sameFamily?: string | null) =>
    send<JoinCharged>(
      JOINING,
      {
        organizationId, locationId, athleteId: girl.athleteId, name, cents, dueDate: due,
        payer: payer ? null : somebody ? { name: adult.name.trim(), phone: adult.phone.trim() || null, sameFamily } : adults.length ? { guardianId: chosen } : { familyId: chosen },
      },
      "club-join",
      (answer) => {
        setCharged(answer);
        setStep("done");
        onAnswered?.();
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      },
      async (cause) => {
        const found = familyMatch(cause.problem);
        setMatch(found);
        if (found) {
          setError("");
          return setStep("same");
        }
        setStep("ask");
        if (cause.problem?.kind !== "quote-stale") return;
        // Somebody else has changed something: what there is now, or nothing left to ask.
        const now = await readJoinQuestion({ organizationId, locationId, athleteId: girl.athleteId }).catch(() => question);
        if (now) {
          setQuestion(now);
          setChosen(null);
          return;
        }
        setError("");
        setStep("had");
        onAnswered?.();
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      }
    );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const no = again ? null : problem();
    setWrong(no);
    if (!no) return void charge();
    setError("");
    if (no.at === "due") setDating(true);
    requestAnimationFrame(() => {
      const at = form.current?.querySelector<HTMLElement>(`[data-field="${no.at}"]`);
      at?.focus({ preventScroll: true });
      at?.closest("[data-block]")?.scrollIntoView({ block: "center" });
    });
  }

  const pay = (paid: JoinCharged, method: Method) =>
    send(
      "/api/v1/owner/billing/manual-payments",
      { organizationId, chargeId: paid.chargeId, amountCents: paid.cents, method, receivedAt: new Date().toISOString(), expectedOutstandingCents: paid.cents },
      "club-payment",
      () => {
        setStep("paid");
        window.dispatchEvent(new Event(GYMNASTS_CHANGED));
      },
      () => undefined
    );

  const heading = (text: string) => (
    <h2 ref={title} tabIndex={-1} className="break-words text-[28px] font-bold leading-tight outline-none">
      {text}
    </h2>
  );
  const trouble = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
      {again ? " Al repetir no se apunta dos veces." : ""}
    </p>
  ) : null;
  const said = (at: Field) =>
    wrong?.at === at ? (
      <p id={`${id}-${at}`} role="alert" className="font-semibold text-club-due">
        {wrong.say}
      </p>
    ) : null;
  const about = (at: Field) => ({ "data-field": at, "aria-invalid": wrong?.at === at || undefined, "aria-describedby": wrong?.at === at ? `${id}-${at}` : undefined });
  const touch = (at: Field) => setWrong((now) => (now?.at === at ? null : now));
  const after = (main: boolean): ReactNode => (
    <p className="flex flex-wrap gap-2">
      {onAnother ? (
        <ClubButton tone={main ? "go" : "soft"} disabled={busy} onClick={onAnother}>
          Añadir a alguien más
        </ClubButton>
      ) : null}
      <ClubButton tone={onAnother ? "ghost" : "soft"} disabled={busy} onClick={onClose}>
        Cerrar
      </ClubButton>
    </p>
  );
  const end = (text: string, more: string) => (
    <div
      className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6"
      onClickCapture={(event) => {
        if (Date.now() - left.current < 350) event.stopPropagation();
      }}
    >
      {heading(text)}
      <p className="text-lg">{more}</p>
      {after(true)}
    </div>
  );

  if (step === "no") return end(`${girl.givenName} queda sin matrícula`, "Entrena igual. Si la cobras más adelante, la tienes en Cobros.");
  if (step === "had") return end("Ya no hay nada que apuntar", `Algo ha cambiado en la ficha de ${girl.givenName} mientras tanto. Míralo en Cobros.`);
  if (step === "paid" && charged)
    return end("Matrícula pagada", `${money(charged.cents, charged.currency)} de ${charged.payer} por ${girl.givenName}, ${waysToPay(charged.currency).find(({ value }) => value === way)?.said}.`);

  if (step === "done" && charged)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6">
        {heading("Matrícula apuntada")}
        <p className="text-lg">
          {charged.payer} debe {money(charged.cents, charged.currency)} por {girl.givenName}. Puede pagarlo hasta el {day(due)}.{charged.sees ? " Ya lo ve en su móvil." : ""}
        </p>
        <div className="grid gap-3 rounded-[20px] bg-club-fill p-4">
          <h3 id={`${id}-paid`} className="text-[21px] font-bold">
            ¿Te lo ha pagado ya?
          </h3>
          <div role="group" aria-labelledby={`${id}-paid`} className="grid grid-cols-2 gap-1.5">
            {waysToPay(charged.currency).map(({ value, label }) => (
              <button
                key={value}
                type="button"
                disabled={held}
                aria-pressed={way === value}
                onClick={() => setWay(value)}
                className="min-h-[50px] rounded-[14px] bg-club-bg px-2 py-1.5 font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                {label}
              </button>
            ))}
          </div>
          {way ? (
            <>
              {trouble}
              <ClubButton aria-disabled={busy} onClick={() => void pay(charged, way)}>
                {busy ? "Guardando…" : again ? "Volver a intentarlo" : `Guardar ${money(charged.cents, charged.currency)} ${waysToPay(charged.currency).find(({ value }) => value === way)!.said}`}
              </ClubButton>
              <p className="text-[15px] text-club-soft">Compruébalo antes: después no se puede corregir.</p>
            </>
          ) : null}
        </div>
        {after(false)}
      </div>
    );

  if (step === "same" && match)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6">
        {heading(familyQuestion(match))}
        <p>{familyMeans(match, girl.givenName)}</p>
        {trouble}
        <p className="flex flex-wrap gap-2">
          {familyAnswers(match).map(({ label, sameFamily }, at, all) => (
            <ClubButton key={label} tone={all.length === 2 && !at ? "go" : "soft"} disabled={again} aria-disabled={busy} onClick={() => void charge(sameFamily)}>
              {label}
            </ClubButton>
          ))}
          {again ? (
            <>
              <ClubButton aria-disabled={busy} onClick={() => void charge()}>
                Volver a intentarlo
              </ClubButton>
              <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
                Cerrar
              </ClubButton>
            </>
          ) : (
            <ClubButton tone="ghost" aria-disabled={busy} onClick={() => (busy ? undefined : setStep("ask"))}>
              Volver
            </ClubButton>
          )}
        </p>
      </div>
    );

  return (
    <form ref={form} onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4 p-6 [&_[data-block]_:is(input,button)]:scroll-mb-32">
      {joined ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          {heading(joined.title)}
          <p>{joined.text}</p>
        </div>
      ) : (
        heading(`La matrícula de ${girl.givenName}`)
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] bg-club-fill p-4">
        {joined ? <h3 className="text-[21px] font-bold">¿Le cobras la matrícula?</h3> : null}
        <div data-block className="grid gap-1.5">
          <label htmlFor={`${id}-cents`} className="break-words font-semibold">
            {name}
          </label>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <span className="relative block w-[132px]">
              <input
                id={`${id}-cents`}
                {...about("price")}
                inputMode="decimal"
                autoComplete="off"
                maxLength={12}
                value={price}
                readOnly={held}
                onChange={(event) => {
                  setPrice(event.target.value);
                  touch("price");
                }}
                className={cn(field, "pr-9 font-club-display text-[24px] font-bold")}
              />
              <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 font-semibold text-club-soft">
                {currency === "EUR" ? "€" : currency}
              </span>
            </span>
            <span className="text-[15px] text-club-soft">Lo de la última vez.</span>
          </div>
          {said("price")}
        </div>

        {payer ? (
          <p>
            La paga <b className="font-semibold">{payer}</b>.
          </p>
        ) : null}
        {!payer && choices.length ? (
          <div data-block className="grid gap-1.5">
            <p id={`${id}-who-label`} className="font-semibold">
              Quién la paga
            </p>
            <div role="group" aria-labelledby={`${id}-who-label`} className="grid gap-1.5">
              {choices.map((one, index) => (
                <button
                  key={one.id}
                  type="button"
                  {...(index ? {} : about("who"))}
                  aria-invalid={undefined}
                  disabled={held}
                  aria-pressed={chosen === one.id}
                  onClick={() => {
                    setChosen(one.id);
                    setWrong(null);
                  }}
                  className={cn(pick, "min-h-[50px] px-4 py-2.5")}
                >
                  <span className="block break-words">{one.name}</span>
                  {one.why ? <span className="block text-[15px] font-normal leading-snug text-club-soft">{one.why}</span> : null}
                </button>
              ))}
              <button
                type="button"
                disabled={held}
                aria-pressed={chosen === "other"}
                onClick={() => {
                  setChosen("other");
                  setWrong(null);
                  requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[data-field="name"]')?.focus());
                }}
                className={cn(pick, "min-h-[50px] px-4 py-2.5")}
              >
                Otra persona
              </button>
            </div>
            {said("who")}
            {families.some(({ familyId }) => familyId === chosen) ? (
              <p className="text-[15px] text-club-soft">
                Será la misma familia: sus cuotas irán juntas, y quien ya entra en Zaltyko por ella verá también a {girl.givenName}. Después no se pueden separar desde aquí.
              </p>
            ) : null}
          </div>
        ) : null}
        {somebody ? (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div data-block className="grid content-start gap-1.5">
              <label htmlFor={`${id}-adult`} className="font-semibold">
                {choices.length ? "Nombre y apellidos" : "Quién la paga"}
              </label>
              <input
                id={`${id}-adult`}
                {...about("name")}
                autoComplete="off"
                maxLength={200}
                placeholder={choices.length ? undefined : "Nombre y apellidos"}
                value={adult.name}
                readOnly={held}
                onChange={(event) => {
                  setAdult((now) => ({ ...now, name: event.target.value }));
                  touch("name");
                }}
                className={field}
              />
              {said("name")}
            </div>
            <label className="grid content-start gap-1.5 font-semibold">
              Teléfono (opcional)
              <input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={60}
                value={adult.phone}
                readOnly={held}
                onChange={(event) => setAdult((now) => ({ ...now, phone: event.target.value }))}
                className={field}
              />
            </label>
          </div>
        ) : null}

        {dating ? (
          <div data-block className="grid gap-1.5">
            <label htmlFor={`${id}-day`} className="font-semibold">
              Puede pagarla hasta el
            </label>
            <input
              id={`${id}-day`}
              {...about("due")}
              type="date"
              min={today}
              max={later(today, 366)}
              value={due}
              readOnly={held}
              onChange={(event) => {
                setDue(event.target.value);
                touch("due");
              }}
              className={field}
            />
            {said("due")}
          </div>
        ) : (
          <p className="-my-1.5 flex flex-wrap items-center gap-x-3 text-[15px]">
            Puede pagarla hasta el {day(due)}.
            <button
              type="button"
              disabled={held}
              onClick={() => {
                setDating(true);
                requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[data-field="due"]')?.focus());
              }}
              className="min-h-11 font-semibold underline underline-offset-4"
            >
              Cambiar el día
            </button>
          </p>
        )}
      </div>
      {/* What is asked may be longer than a phone; the two answers are always in sight. */}
      <div className="sticky bottom-0 -mx-6 -mb-6 grid gap-3 bg-club-bg px-6 pb-6 pt-3">
        {trouble}
        <p className="flex flex-wrap gap-2">
          <ClubButton type="submit" aria-disabled={busy}>
            {busy ? "Apuntando…" : again ? "Volver a intentarlo" : `Sí, apuntar${cents && !priceProblem(price, cents, currency) ? ` ${money(cents, currency)}` : ""}`}
          </ClubButton>
          <ClubButton
            tone="ghost"
            disabled={busy}
            onClick={() => {
              if (!joined || again) return onClose();
              left.current = Date.now();
              setStep("no");
              onAnswered?.();
            }}
          >
            {again ? "Cerrar" : "Ahora no"}
          </ClubButton>
        </p>
      </div>
    </form>
  );
}
