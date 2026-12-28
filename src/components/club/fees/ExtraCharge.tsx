"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import type { ExtraOptions, PreparedExtra } from "@/modules/extra-charges/application/extra-charges";
import {
  cleanName,
  EXTRA_KINDS,
  type ExtraGymnast,
  type ExtraKind,
  KINDS,
  linesOf,
  MAX_CENTS,
  NAME_MAX,
  proposedName,
  sameThing,
  slices,
  wasHere,
} from "@/modules/extra-charges/domain/extra-charge";
import type { FamilyAdult } from "@/modules/families/application/family-adults";

import { ClubIcon } from "../ClubIcon";
import { EmptyStage } from "../EmptyStage";
import { ClubButton } from "../controls";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { amountText, parseAmount } from "./amounts";
import { WhoPays } from "./WhoPays";

export interface ExtraGroup {
  groupId: string;
  name: string;
  look: LeotardLook;
}

export interface ExtraChargeProps {
  organizationId: string;
  locationId: string | null;
  /** Not chosen yet: the first question. */
  kind: ExtraKind | null;
  options: ExtraOptions;
  groups: ExtraGroup[];
  /** The adults of each family where nobody is written down as who pays. Only for who sees every site. */
  adults?: Record<string, FamilyAdult[]>;
  today: string;
}

const API = "/api/v1/owner/extra-charges";
const later = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Back({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="mb-2">
      <Link href={href} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-club-soft hover:text-club-ink">
        <ClubIcon name="siguiente" className="rotate-90" />
        {children}
      </Link>
    </p>
  );
}

/** «Cobrar otra cosa»: what it is, how much and to whom. Nothing here charges anybody: it writes down what each family owes. */
export function ExtraCharge(props: ExtraChargeProps) {
  const { organizationId, locationId, kind } = props;
  const at = new URLSearchParams({ organizationId, ...(locationId ? { locationId } : {}) });
  if (kind) return <ExtraForm key={kind} {...props} kind={kind} at={at} />;
  return (
    <>
      <Back href={`/owner/payments?${at}`}>Cobros</Back>
      <h1 className="mb-4 text-[31px] font-bold lg:text-[40px]">¿Qué quieres cobrar?</h1>
      <ul className="grid gap-2 lg:grid-cols-2">
        {EXTRA_KINDS.map((one) => (
          <li key={one}>
            <Link
              href={`/owner/payments?${at}&vista=cobrar&que=${one}`}
              className="flex min-h-[72px] items-center justify-between gap-4 rounded-[18px] bg-club-fill px-[18px] py-3 hover:bg-club-fill-2"
            >
              <span>
                <b className="block text-lg font-semibold leading-snug">{KINDS[one].label}</b>
                <span className="text-club-soft">{KINDS[one].hint}</span>
              </span>
              <ClubIcon name="siguiente" className="shrink-0 -rotate-90" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const NOTHING: PreparedExtra = { gymnasts: 0, families: 0, totalCents: 0 };
const plus = (all: PreparedExtra, { done: one }: { done: PreparedExtra | null }): PreparedExtra =>
  one ? { gymnasts: all.gymnasts + one.gymnasts, families: all.families + one.families, totalCents: all.totalCents + one.totalCents } : all;

type Field = "name" | "price" | "returning" | "federation" | "groups" | "due";

function ExtraForm({ organizationId, locationId, kind, options, groups, adults, today, at }: ExtraChargeProps & { kind: ExtraKind; at: URLSearchParams }) {
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const words = KINDS[kind];
  const { currency } = options;
  const last = options.last[kind];
  const [name, setName] = useState(() => proposedName(kind, today));
  const [naming, setNaming] = useState(Boolean(words.ask));
  const [price, setPrice] = useState(last ? amountText(last.cents) : "");
  const [returning, setReturning] = useState<string | null>(null);
  const [federation, setFederation] = useState(last?.federationCents != null ? amountText(last.federationCents) : "");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(kind === "enrolment" ? groups.map(({ groupId }) => groupId) : []));
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [picking, setPicking] = useState(false);
  const [due, setDue] = useState(() => later(today, 15));
  const [wrong, setWrong] = useState<{ at: Field; say: string } | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [done, setDone] = useState<PreparedExtra | null>(null);
  /** Something was sent and there was no answer: until there is one nothing can be changed, and what follows is the same request again. */
  const [again, setAgain] = useState(false);
  /** Already written in this visit, whatever came after. */
  const [written, setWritten] = useState<PreparedExtra | null>(null);
  const held = Boolean(progress) || again;
  const form = useRef<HTMLFormElement>(null);
  /** What earlier requests of this visit wrote, for the count at the end. */
  const before = useRef<PreparedExtra>(NOTHING);
  /** What is being sent. While it stands, trying again sends the same requests, and what is already written is not repeated. */
  const sent = useRef<{ about: string; parts: Array<{ body: string; key: string; done: PreparedExtra | null }> } | null>(null);

  const has = new Set(options.has.filter((one) => one.kind === kind && sameThing(one.name, name)).flatMap(({ athleteIds }) => athleteIds));
  const inGroups = options.gymnasts.filter(({ groupIds }) => groupIds.some((id) => chosen.has(id)));
  const missing = inGroups.filter(({ athleteId }) => !has.has(athleteId));
  const nobodyPays = missing.filter(({ familyPayerId }) => !familyPayerId);
  const can = missing.filter(({ familyPayerId }) => familyPayerId);
  const going = can.filter(({ athleteId }) => !out.has(athleteId));
  const cents = parseAmount(price, currency);
  const less = returning === null ? null : parseAmount(returning, currency);
  const toFederation = kind === "licence" && federation.trim() ? parseAmount(federation, currency) : null;
  const priced = cents !== null && cents > 0 && (returning === null || (less !== null && less > 0));
  const total = (some: readonly ExtraGymnast[]) => linesOf(some, { cents: cents ?? 0, returningCents: less }, today).reduce((sum, line) => sum + line.cents, 0);
  const families = new Set(going.map(({ familyId }) => familyId)).size;
  const old = going.filter(({ since }) => wasHere(since, today)).length;
  const lookOf = ({ groupIds }: ExtraGymnast) => groups.find(({ groupId }) => groupIds.includes(groupId))?.look;
  const cobros = `/owner/payments?${at}`;

  const amountProblem = (text: string, value: number | null) =>
    !text.trim() ? "Escribe cuánto es." : value === null || value <= 0 ? "Eso no es un precio. Escríbelo así: 30 o 30,50." : value > MAX_CENTS ? `Como mucho, ${money(MAX_CENTS, currency)}.` : null;

  function problem(): { at: Field; say: string } | null {
    if (!cleanName(name)) return { at: "name", say: kind === "competition" ? "Escribe cuál es." : "Escribe qué vas a cobrar." };
    const first = amountProblem(price, cents);
    if (first) return { at: "price", say: first };
    const second = returning === null ? null : amountProblem(returning, less);
    if (second) return { at: "returning", say: second };
    if (kind === "licence" && federation.trim() && (toFederation === null || toFederation > MAX_CENTS)) return { at: "federation", say: "Eso no es un precio. Escríbelo así: 50 o 50,50." };
    if (!chosen.size) return { at: "groups", say: "Toca los grupos que lo pagan." };
    if (!going.length)
      return { at: "groups", say: !inGroups.length ? "No hay nadie en esos grupos." : !missing.length ? `Todas ${words.already}.` : can.length ? "Has quitado a todas." : "Falta decir quién paga." };
    if (!due || due < today) return { at: "due", say: "Esa fecha ya ha pasado." };
    if (due > later(today, 366)) return { at: "due", say: "Esa fecha está muy lejos. Mira el año." };
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (progress) return;
    // Without an answer yet, the same goes again, whatever has changed on the page meanwhile.
    const waiting = again ? sent.current : null;
    const no = waiting ? null : problem();
    setWrong(no);
    setError("");
    if (no) {
      if (no.at === "name") setNaming(true);
      requestAnimationFrame(() => {
        const field = form.current?.querySelector<HTMLElement>(`[data-field="${no.at}"]`);
        field?.focus({ preventScroll: true });
        field?.closest("[data-block]")?.scrollIntoView({ block: "center" });
      });
      return;
    }
    const about = JSON.stringify([cleanName(name), cents, less, toFederation, due, going.map(({ athleteId }) => athleteId)]);
    if (!waiting && sent.current?.about !== about) {
      sent.current = {
        about,
        parts: slices(going).map((some) => ({
          key: commandKey("club-extra"),
          done: null,
          body: JSON.stringify({
            organizationId, locationId, kind, name: cleanName(name), cents, returningCents: less, federationCents: toFederation, dueDate: due,
            athleteIds: some.map(({ athleteId }) => athleteId), expectedCents: total(some),
          }),
        })),
      };
    }
    const { parts } = sent.current!;
    setAgain(false);
    setProgress({ at: parts.filter((part) => part.done).length, of: parts.length });
    const all = () => parts.reduce(plus, before.current);
    try {
      for (const [index, part] of parts.entries()) {
        part.done ??= await clubRequest<PreparedExtra>(API, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": part.key }, body: part.body });
        setProgress({ at: index + 1, of: parts.length });
      }
      setDone(all());
      window.scrollTo(0, 0);
    } catch (cause) {
      const saved = all();
      setWritten(saved.gymnasts ? saved : null);
      setError(errorText(cause));
      // The server said no: what it knows is not what is on the screen. Without an answer, the same is sent again.
      if (cause instanceof ClubRequestError && cause.answered) {
        before.current = saved;
        sent.current = null;
        router.refresh();
      } else setAgain(true);
    }
    setProgress(null);
  }

  if (done)
    return (
      <EmptyStage
        of="cobros"
        as="h1"
        title={`${done.gymnasts} ${done.gymnasts === 1 ? `${words.one} ${words.done}` : `${words.many} ${words.doneMany}`}`}
        actions={
          <>
            <ClubButton asChild>
              <Link href={cobros}>Ir a Cobros</Link>
            </ClubButton>
            <ClubButton asChild tone="ghost">
              <Link href={`${cobros}&vista=cobrar`}>Cobrar otra cosa</Link>
            </ClubButton>
          </>
        }
      >
        <p>
          {cleanName(name)}: {money(done.totalCents, currency)} de {count(done.families, "familia", "familias")}, hasta el {longDay(`${due}T12:00:00Z`)}. No se ha cobrado a nadie: queda
          apuntado lo que debe cada una. Las familias que entran en Zaltyko lo ven en su móvil.
        </p>
      </EmptyStage>
    );

  const said = (field: Field) =>
    wrong?.at === field ? (
      <p id={`extra-${field}`} role="alert" className="font-semibold text-club-due">
        {wrong.say}
      </p>
    ) : null;
  const touch = (field: Field) => setWrong((now) => (now?.at === field ? null : now));
  const amount = (field: "price" | "returning" | "federation", label: string, value: string, set: (text: string) => void) => (
    <div data-block className="grid content-end gap-1.5">
      <label className="grid gap-1.5 font-semibold">
        {label}
        <span className="relative block">
          <input
            data-field={field}
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            value={value}
            readOnly={held}
            aria-invalid={wrong?.at === field || undefined}
            aria-describedby={wrong?.at === field ? `extra-${field}` : undefined}
            onChange={(event) => {
              set(event.target.value);
              touch(field);
            }}
            className={cn(fieldClass, "pr-14 font-club-display text-[24px] font-bold aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]")}
          />
          <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 font-semibold text-club-soft">
            {currency === "EUR" ? "€" : currency}
          </span>
        </span>
      </label>
      {said(field)}
    </div>
  );
  const text = "inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4";

  return (
    <>
      <Back href={`${cobros}&vista=cobrar`}>Qué cobras</Back>
      <h1 className="break-words text-[31px] font-bold lg:text-[40px]">{words.ask ? words.label : cleanName(name) || words.label}</h1>
      <p className="mb-4 mt-1.5 max-w-[60ch] text-club-soft">Prepararlo no cobra a nadie: deja apuntado lo que debe cada familia.</p>

      {/* With the keyboard, whatever has the focus stops above the bar that stays at the bottom. */}
      <form ref={form} onSubmit={submit} noValidate className="grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-6 [&_[data-block]_:is(input,button,a)]:scroll-mb-64">
        {naming ? (
          <div data-block className="grid gap-1.5">
            <label className="grid gap-1.5 font-semibold">
              {words.ask ?? "Cómo se llama"}
              <input
                data-field="name"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                placeholder={words.example}
                readOnly={held || Boolean(written)}
                aria-invalid={wrong?.at === "name" || undefined}
                aria-describedby={wrong?.at === "name" ? "extra-name" : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  touch("name");
                }}
                className={cn(fieldClass, "aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]")}
              />
            </label>
            {said("name")}
          </div>
        ) : held || written ? null : (
          <button type="button" onClick={() => setNaming(true)} className={cn(text, "-my-3")}>
            Cambiar el nombre
          </button>
        )}

        {kind === "licence" ? (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-3 sm:max-w-[460px]">
              {amount("price", "Cobras a cada una", price, setPrice)}
              {amount("federation", "Te cobra la federación", federation, setFederation)}
            </div>
            <p className="text-[15px] text-club-soft">{last ? "Lo de la última vez. " : ""}Cada federación pone su precio y lo cambia cada año: compruébalo.</p>
          </div>
        ) : returning === null ? (
          <div className="grid gap-2">
            <div className="max-w-[220px]">{amount("price", "Cuánto paga cada una", price, setPrice)}</div>
            {last ? <p className="text-[15px] text-club-soft">Lo de la última vez.</p> : null}
            {kind === "enrolment" && old && !again ? (
              <button type="button" disabled={held} onClick={() => setReturning(price)} className={text}>
                Otro precio a quien ya estaba
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-3 sm:max-w-[460px]">
              {amount("price", "Quien entra nueva", price, setPrice)}
              {amount("returning", "Quien ya estaba", returning, setReturning)}
            </div>
            <p className="text-[15px] text-club-soft">
              {count(old, "gimnasta ya estaba", "gimnastas ya estaban")} en el club antes de este curso.{" "}
              <button type="button" disabled={held} onClick={() => setReturning(null)} className="font-semibold underline underline-offset-4">
                Que paguen todas igual
              </button>
            </p>
          </div>
        )}

        <div data-block className="grid gap-2.5">
          <p id="extra-who" className="font-semibold">
            A quién
          </p>
          <div role="group" aria-labelledby="extra-who" className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))]">
            {groups.map((group, index) => (
              <button
                key={group.groupId}
                type="button"
                {...(index ? {} : { "data-field": "groups" })}
                aria-pressed={chosen.has(group.groupId)}
                disabled={held}
                onClick={() => {
                  setChosen((now) => new Set(now.has(group.groupId) ? [...now].filter((id) => id !== group.groupId) : [...now, group.groupId]));
                  touch("groups");
                }}
                className="group flex min-h-[64px] items-center gap-2 rounded-2xl bg-club-fill px-2.5 py-2 text-left hover:bg-club-fill-2 aria-pressed:shadow-[inset_0_0_0_3px_var(--club-ink)]"
              >
                <Leotard look={group.look} className="w-8 shrink-0 opacity-45 group-aria-pressed:opacity-100" />
                <span className="min-w-0">
                  <b lang="es" className="block hyphens-auto break-words font-semibold leading-tight">{group.name}</b>
                  <span className="block text-[15px] text-club-soft">
                    {count(options.gymnasts.filter(({ groupIds }) => groupIds.includes(group.groupId)).length, "gimnasta", "gimnastas")}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {said("groups")}
          {inGroups.length && !missing.length && !wrong ? <p className="font-semibold">Todas {words.already}.</p> : null}
          {inGroups.length > missing.length && missing.length ? (
            <p className="text-[15px] text-club-soft">
              {inGroups.length - missing.length === 1 ? "Una" : inGroups.length - missing.length} ya {words.already.startsWith("lo") ? "lo" : "la"} {inGroups.length - missing.length === 1 ? "tiene" : "tienen"}: no se
              cobra otra vez.
            </p>
          ) : null}
          {nobodyPays.length ? (
            <p>
              <b className="font-semibold">{nobodyPays.length > 3 ? count(nobodyPays.length, "gimnasta", "gimnastas") : joinNames(nobodyPays.map(({ name: who }) => who))}</b> {nobodyPays.length === 1 ? "se queda" : "se quedan"} fuera:{" "}
              <a href="#quien-paga" className="font-semibold underline underline-offset-4">
                {nobodyPays.every(({ twoFamilies }) => twoFamilies) ? (nobodyPays.length === 1 ? "está en dos familias" : "están en dos familias") : "falta decir quién paga"}
              </a>
              .
            </p>
          ) : null}
          {can.length && !(again && !picking) ? (
            picking ? (
              <>
                <p className="text-club-soft">Toca a quien no lo paga.</p>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(78px,1fr))] gap-1.5">
                  {can.map((one) => {
                    const look = lookOf(one);
                    return (
                      <li key={one.athleteId}>
                        <button
                          type="button"
                          aria-pressed={!out.has(one.athleteId)}
                          disabled={held}
                          onClick={() => {
                            setOut((now) => new Set(now.has(one.athleteId) ? [...now].filter((id) => id !== one.athleteId) : [...now, one.athleteId]));
                            touch("groups");
                          }}
                          className="group grid h-full min-h-[96px] w-full content-start justify-items-center gap-1 rounded-2xl bg-club-fill px-1 py-2 text-center text-[15px] leading-tight hover:bg-club-fill-2 aria-[pressed=false]:bg-transparent aria-[pressed=false]:text-club-soft aria-[pressed=false]:line-through aria-[pressed=false]:shadow-[inset_0_0_0_2px_var(--club-line)]"
                        >
                          {look ? <Leotard look={look} className="w-9 group-aria-[pressed=false]:opacity-30" /> : null}
                          <span lang="es" className="w-full hyphens-auto break-words">{one.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <button type="button" onClick={() => setPicking(true)} className={text}>
                Quitar a alguna
              </button>
            )
          ) : null}
        </div>

        <div data-block className="grid gap-1.5">
          <label className="grid max-w-[220px] gap-1.5 font-semibold">
            Se puede pagar hasta el
            <input
              data-field="due"
              type="date"
              min={today}
              max={later(today, 366)}
              value={due}
              readOnly={held}
              aria-invalid={wrong?.at === "due" || undefined}
              aria-describedby={wrong?.at === "due" ? "extra-due" : undefined}
              onChange={(event) => {
                setDue(event.target.value);
                touch("due");
              }}
              className={cn(fieldClass, "aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]")}
            />
          </label>
          {said("due")}
        </div>

        {/* Above the menu of a phone. With large letters or a phone on its side it would cover the form: then it goes at the end. */}
        <div data-bar className="bottom-[calc(var(--club-tabs-height,0px)+10px)] z-20 grid gap-2.5 rounded-[20px] bg-club-bg p-4 [@media(min-height:36rem)]:sticky shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2026] lg:bottom-4">
          <p className="flex items-baseline justify-between gap-3">
            <span>{going.length ? `${count(going.length, "gimnasta", "gimnastas")}, ${count(families, "familia", "familias")}` : inGroups.length && !missing.length ? "Nadie más" : "Todavía nadie"}</span>
            <b className="font-club-display text-[26px] font-bold leading-none">{going.length && priced ? money(total(going), currency) : ""}</b>
          </p>
          {toFederation !== null && going.length ? <p className="text-[15px] text-club-soft">A la federación le pagas {money(toFederation * going.length, currency)}.</p> : null}
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
              {written ? ` Ya hay ${written.gymnasts === 1 ? `1 ${words.done}` : `${written.gymnasts} ${words.doneMany}`}: no se repiten.` : ""}
            </p>
          ) : null}
          <ClubButton type="submit" aria-disabled={Boolean(progress) || readOnly} disabled={readOnly} className="w-full">
            {progress
              ? progress.of > 1
                ? `Preparando ${progress.at} de ${progress.of}…`
                : "Preparando…"
              : again
                ? "Volver a intentarlo"
                : `Preparar ${going.length ? count(going.length, words.one, words.many) : words.many}`}
          </ClubButton>
        </div>
      </form>

      {nobodyPays.length ? <NobodyPays organizationId={organizationId} gymnasts={nobodyPays} adults={adults} period={today.slice(0, 7)} at={at} /> : null}
    </>
  );
}

/** Whoever is left out because nobody is written down as who pays: it is said here, or in her record when there is no adult. */
function NobodyPays({ organizationId, gymnasts, adults, period, at }: { organizationId: string; gymnasts: ExtraGymnast[]; adults?: Record<string, FamilyAdult[]>; period: string; at: URLSearchParams }) {
  const families = new Map<string, ExtraGymnast[]>();
  for (const one of gymnasts) if (one.familyId && adults?.[one.familyId]?.length) families.set(one.familyId, [...(families.get(one.familyId) ?? []), one]);
  const ask = [...families].map(([familyId, girls]) => ({ familyId, who: joinNames(girls.map(({ name }) => name)), adults: adults![familyId]! }));
  const alone = gymnasts.filter(({ familyId, twoFamilies }) => !twoFamilies && (!familyId || !families.has(familyId)));
  const two = gymnasts.filter(({ twoFamilies }) => twoFamilies);
  return (
    <div id="quien-paga" className="max-w-[760px] scroll-mt-4">
      {ask.length ? <WhoPays organizationId={organizationId} period={period} families={ask} stage={false} /> : null}
      {alone.length ? (
        <section aria-label="Falta quién paga" className="mt-8">
          <h2 className="text-[24px] font-bold">Se {alone.length === 1 ? "queda" : "quedan"} fuera</h2>
          <p className="mt-1 text-club-soft">Falta decir quién paga. Se pone en su ficha.</p>
          <ul>
            {alone.map(({ athleteId, name }) => (
              <li key={athleteId} className="border-t border-club-line first:border-0">
                <Link href={`/owner/athletes?${at}&athleteId=${athleteId}`} className="flex min-h-12 items-center font-semibold underline-offset-4 hover:underline">
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {two.length ? (
        <section aria-label="En dos familias" className="mt-8">
          <h2 className="text-[24px] font-bold">En dos familias</h2>
          <p className="mt-1 text-club-soft">
            {joinNames(two.map(({ name }) => name))} {two.length === 1 ? "está" : "están"} en dos familias a la vez. Zaltyko no elige a cuál cobrárselo: se {two.length === 1 ? "queda" : "quedan"} fuera.
          </p>
        </section>
      ) : null}
    </div>
  );
}
