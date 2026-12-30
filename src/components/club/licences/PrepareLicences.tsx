"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import { cleanName, DAYS_TO_PAY, later, MAX_CENTS, sameThing, slices } from "@/modules/extra-charges/domain/extra-charge";
import { maxCentsIn } from "@/modules/organizations/domain/currencies";
import type { LicenceBook, LicenceGymnast, PreparedLicences } from "@/modules/licences/application/licences";
import { KIND_MAX, LICENCES_AT_ONCE, MAX_KINDS } from "@/modules/licences/domain/licence";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { amountText, parseAmount } from "../fees/amounts";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";

export interface LicenceGroup {
  groupId: string;
  name: string;
  look: LeotardLook;
}

interface Kind {
  id: string;
  name: string;
  family: string;
  federation: string;
}

const API = "/api/v1/owner/licences";
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const written = (cents: number | null) => (cents === null ? "" : amountText(cents));
const chip = "min-h-11 rounded-[14px] bg-club-fill px-3.5 py-1.5 font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg";
const bad = "aria-[invalid]:shadow-[inset_0_0_0_2px_var(--club-due)]";
const link = "inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4";

/** Who needs one this year, of which kind and how much it is. It begins with whoever had one the year before. */
export function PrepareLicences({ organizationId, book, groups, listHref }: { organizationId: string; book: LicenceBook; groups: LicenceGroup[]; listHref: string }) {
  const id = useId();
  const router = useRouter();
  const { start, currency, today, year } = book;
  const adding = book.licences.length > 0;
  /** Written down in this visit, before the page says so. */
  const [saved, setSaved] = useState<{ athletes: ReadonlySet<string>; team: boolean }>({ athletes: new Set(), team: false });
  const taken = new Set([...book.licences.flatMap(({ athleteId }) => athleteId ?? []), ...saved.athletes]);
  const free = book.gymnasts.filter(({ athleteId }) => !taken.has(athleteId));
  const noClub = saved.team || book.licences.some(({ holder }) => holder === "club");
  const coaches = saved.team ? [] : book.coaches.filter(({ staffProfileId }) => !book.licences.some((one) => one.staffProfileId === staffProfileId));

  const [kinds, setKinds] = useState<Kind[]>(() => start.kinds.map((one, index) => ({ id: `k${index}`, name: one.name, family: written(one.familyCents), federation: written(one.federationCents) })));
  const next = useRef(start.kinds.length);
  const [naming, setNaming] = useState(start.from === null && !adding);
  /** The kind of each gymnast who needs one. */
  const [who, setWho] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(Object.entries(start.who).flatMap(([athleteId, name]) => (taken.has(athleteId) ? [] : [[athleteId, `k${Math.max(start.kinds.findIndex((one) => sameThing(one.name, name)), 0)}`]])))
  );
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [clubToo, setClub] = useState(start.club);
  const [chosenTeam, setTeam] = useState<ReadonlySet<string>>(() => new Set(start.coaches));
  const club = clubToo && !noClub;
  const team = new Set(coaches.flatMap(({ staffProfileId }) => (chosenTeam.has(staffProfileId) ? staffProfileId : [])));
  const [clubPrice, setClubPrice] = useState(written(start.clubCents));
  const [coachPrice, setCoachPrice] = useState(written(start.coachCents));
  const [wrong, setWrong] = useState<{ at: string; say: string } | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [again, setAgain] = useState(false);
  const [done, setDone] = useState<PreparedLicences | null>(null);
  const form = useRef<HTMLFormElement>(null);
  /** What is being sent. While it stands, trying again sends the same requests, and what is already written is not repeated. */
  const sent = useRef<Array<{ body: string; key: string; athletes: string[]; done: PreparedLicences | null }> | null>(null);
  /** What earlier requests of this visit wrote, for the count at the end. */
  const before = useRef<PreparedLicences>({ licences: 0, charged: 0 });
  const held = Boolean(progress) || again;

  const charged = new Set(book.charged);
  const kindOf = (one: LicenceGymnast) => kinds.find((kind) => kind.id === who[one.athleteId]);
  const going = free.filter((one) => kindOf(one));
  const used = kinds.filter((kind) => going.some((one) => kindOf(one) === kind));
  const priceOf = (text: string) => parseAmount(text, currency);
  const owes = going.filter((one) => one.payer && !charged.has(one.athleteId));
  const nobodyPays = going.filter((one) => !one.payer && !charged.has(one.athleteId) && priceOf(kindOf(one)!.family) !== 0);
  const already = going.filter((one) => charged.has(one.athleteId));
  const sum = (some: readonly LicenceGymnast[], what: "family" | "federation") => some.reduce((total, one) => total + (priceOf(kindOf(one)![what]) ?? 0), 0);
  const total = going.length + (club ? 1 : 0) + team.size;
  const toFederation = sum(going, "federation") + (club ? (priceOf(clubPrice) ?? 0) : 0) + team.size * (priceOf(coachPrice) ?? 0);
  const due = later(today, DAYS_TO_PAY);

  const setGroup = (some: readonly LicenceGymnast[], kind: string | null) =>
    setWho((now) => {
      const all = { ...now };
      for (const { athleteId } of some) if (kind) all[athleteId] = kind; else delete all[athleteId];
      return all;
    });
  const change = (kind: Kind, values: Partial<Kind>) => {
    setKinds((all) => all.map((one) => (one.id === kind.id ? { ...one, ...values } : one)));
    setWrong(null);
  };

  const priceProblem = (text: string) => {
    const cents = priceOf(text);
    return !text.trim() ? "Escribe cuánto es. Si no cuesta nada, pon 0." : cents === null ? "Eso no es un precio. Escríbelo así: 30 o 30,50." : cents > maxCentsIn(currency, MAX_CENTS) ? `Como mucho, ${money(maxCentsIn(currency, MAX_CENTS), currency)}.` : null;
  };
  function problem(): { at: string; say: string } | null {
    if (!total) return { at: "who", say: "Elige quién la necesita." };
    for (const kind of used) {
      if (!cleanName(kind.name)) return { at: `${kind.id}-name`, say: "Escribe cómo se llama." };
      if (kinds.some((one) => one !== kind && sameThing(one.name, kind.name))) return { at: `${kind.id}-name`, say: "Hay dos tipos que se llaman igual." };
      for (const what of ["family", "federation"] as const) {
        const say = priceProblem(kind[what]);
        if (say) return { at: `${kind.id}-${what}`, say };
      }
    }
    for (const [is, text, at] of [[club, clubPrice, "club"], [team.size > 0, coachPrice, "coach"]] as const) {
      const say = is ? priceProblem(text) : null;
      if (say) return { at, say };
    }
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (progress) return;
    const no = again ? null : problem();
    setWrong(no);
    setError("");
    if (no) {
      if (no.at.endsWith("-name")) setNaming(true);
      requestAnimationFrame(() => {
        const field = form.current?.querySelector<HTMLElement>(`[data-field="${no.at}"]`);
        field?.focus({ preventScroll: true });
        field?.closest("[data-block]")?.scrollIntoView({ block: "center" });
      });
      return;
    }
    if (!again) {
      const parts = going.length ? slices(going, LICENCES_AT_ONCE) : [[]];
      sent.current = parts.map((some, index) => ({
        key: commandKey("club-licences"),
        athletes: some.map(({ athleteId }) => athleteId),
        done: null,
        body: JSON.stringify({
          organizationId, year, chargeName: book.chargeName, dueDate: due,
          kinds: used.map((kind) => ({ name: cleanName(kind.name), familyCents: priceOf(kind.family), federationCents: priceOf(kind.federation) })),
          athletes: some.map((one) => ({ athleteId: one.athleteId, kind: cleanName(kindOf(one)!.name) })),
          clubCents: club && !index ? priceOf(clubPrice) : null,
          coaches: team.size && !index ? { federationCents: priceOf(coachPrice), staffProfileIds: [...team] } : null,
        }),
      }));
    }
    const parts = sent.current!;
    const all = () => parts.reduce((sum, part) => ({ licences: sum.licences + (part.done?.licences ?? 0), charged: sum.charged + (part.done?.charged ?? 0) }), before.current);
    setAgain(false);
    setProgress({ at: parts.filter((part) => part.done).length, of: parts.length });
    try {
      for (const [index, part] of parts.entries()) {
        part.done ??= await clubRequest<PreparedLicences>(API, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": part.key }, body: part.body });
        setProgress({ at: index + 1, of: parts.length });
      }
      setDone(all());
      window.scrollTo(0, 0);
    } catch (cause) {
      setError(errorText(cause));
      // The server said no: what it knows is not what is on the screen. Without an answer, the same is sent again.
      if (cause instanceof ClubRequestError && cause.answered) {
        const written = parts.filter((part) => part.done);
        before.current = all();
        if (written.length) setSaved((now) => ({ athletes: new Set([...now.athletes, ...written.flatMap((part) => part.athletes)]), team: true }));
        router.refresh();
      } else setAgain(true);
    }
    setProgress(null);
  }

  if (done)
    return (
      <EmptyStage
        of="gimnastas"
        as="h1"
        title={count(done.licences, "licencia preparada", "licencias preparadas")}
        actions={
          <ClubButton asChild>
            <Link href={listHref}>Ver las licencias</Link>
          </ClubButton>
        }
      >
        <p>
          {done.charged ? `No se ha cobrado a nadie: queda apuntado lo que ${done.charged === 1 ? "debe 1 familia" : "debe cada familia"}, y puede pagarlo hasta el ${longDay(`${due}T12:00:00Z`)}. ` : ""}
          Ahora toca pedirlas en la web de tu federación.
        </p>
      </EmptyStage>
    );

  const said = (at: string) =>
    wrong?.at === at ? (
      <p id={`${id}-${at}`} role="alert" className="font-semibold text-club-due">
        {wrong.say}
      </p>
    ) : null;
  const about = (at: string) => ({ "data-field": at, "aria-invalid": wrong?.at === at || undefined, "aria-describedby": wrong?.at === at ? `${id}-${at}` : undefined });
  const price = (at: string, label: string, value: string, set: (text: string) => void) => (
    <span className="relative block">
      <input
        {...about(at)}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        maxLength={12}
        value={value}
        readOnly={held}
        onChange={(event) => {
          set(event.target.value);
          setWrong(null);
        }}
        className={cn(fieldClass, bad, "pr-8 text-right font-semibold")}
      />
      <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-club-soft">
        {currency === "EUR" ? "€" : currency}
      </span>
    </span>
  );
  const row = "col-span-3 grid grid-cols-subgrid items-center";
  /** What is wrong with one of a row is said below it. */
  const below = (...all: string[]) => (all.includes(wrong?.at ?? "") ? <div className="col-span-3 -mt-1">{said(wrong!.at)}</div> : null);

  return (
    <>
      <p className="mb-2">
        <Link href={listHref} className="-ml-1 inline-flex min-h-11 items-center font-semibold text-club-soft hover:text-club-ink">
          Volver
        </Link>
      </p>
      <h1 className="text-[31px] font-bold lg:text-[40px]">{adding ? "Añadir licencias" : `Licencias ${year}`}</h1>
      <p className="mb-5 mt-1.5 max-w-[60ch] text-club-soft">
        {adding ? "Para quien empieza a necesitarla ahora." : start.from ? `Empieza con quien la tenía en ${start.from}. Cambia lo que haga falta.` : "Prepararlas no cobra a nadie ni pide nada a la federación."}
      </p>
      <form ref={form} onSubmit={submit} noValidate className="grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-7 [&_[data-block]_:is(input,button,select)]:scroll-mb-72">
        {naming ? (
          <section data-block className="grid gap-2.5">
            <h2 className="text-[24px] font-bold">Tipos de licencia</h2>
            <p className="text-club-soft">Con el nombre que les da tu federación.</p>
            {kinds.map((kind, index) => (
              <div key={kind.id} className="grid gap-1.5">
                <div className="flex gap-1.5">
                  <input
                    {...about(`${kind.id}-name`)}
                    aria-label={`Tipo ${index + 1}`}
                    maxLength={KIND_MAX}
                    autoComplete="off"
                    value={kind.name}
                    readOnly={held}
                    onChange={(event) => change(kind, { name: event.target.value })}
                    className={cn(fieldClass, bad, "max-w-[340px]")}
                  />
                  {kinds.length > 1 ? (
                    <ClubButton
                      tone="ghost"
                      disabled={held}
                      aria-label={`Quitar ${kind.name || `el tipo ${index + 1}`}`}
                      onClick={() => {
                        setKinds((all) => all.filter((one) => one.id !== kind.id));
                        setGroup(going.filter((one) => kindOf(one) === kind), null);
                      }}
                    >
                      Quitar
                    </ClubButton>
                  ) : null}
                </div>
                {said(`${kind.id}-name`)}
              </div>
            ))}
            {kinds.length < MAX_KINDS ? (
              <button type="button" disabled={held} onClick={() => setKinds((all) => [...all, { id: `k${next.current++}`, name: "", family: "", federation: "" }])} className={link}>
                Añadir otro tipo
              </button>
            ) : null}
          </section>
        ) : null}

        <section data-block aria-labelledby={`${id}-who`}>
          <h2 id={`${id}-who`} className="mb-2 text-[24px] font-bold">
            Quién la necesita
          </h2>
          {groups.map((group) => {
            const some = free.filter(({ groupIds }) => groupIds.includes(group.groupId));
            if (!some.length) return null;
            const chosen = new Set(some.map((one) => kindOf(one)?.id ?? ""));
            const all = chosen.size === 1 ? [...chosen][0]! : null;
            const mixed = all === null ? [...kinds.flatMap((kind) => { const n = some.filter((one) => kindOf(one) === kind).length; return n ? [`${n} ${kind.name}`] : []; }), ...(chosen.has("") ? [`${some.filter((one) => !kindOf(one)).length} no`] : [])] : [];
            const isOpen = open.has(group.groupId);
            return (
              <div key={group.groupId} className="grid gap-2.5 border-t border-club-line py-3.5 first-of-type:border-0">
                <div className="flex items-center gap-3">
                  <Leotard look={group.look} className="w-9 shrink-0" />
                  <p className="min-w-0">
                    <b className="block break-words font-semibold">{group.name}</b>
                    <span className="block text-[15px] text-club-soft">{mixed.length ? joinNames(mixed) : count(some.length, "gimnasta", "gimnastas")}</span>
                  </p>
                </div>
                <div role="group" aria-label={`Licencia de ${group.name}`} className="flex flex-wrap gap-1.5">
                  {[{ id: "", name: "No" }, ...kinds].map((kind, index) => (
                    <button
                      key={kind.id || "no"}
                      type="button"
                      {...(index ? {} : { "data-field": "who" })}
                      disabled={held}
                      aria-pressed={all === kind.id}
                      onClick={() => {
                        setGroup(some, kind.id || null);
                        setWrong(null);
                      }}
                      className={cn(chip, "max-w-full break-words")}
                    >
                      {kind.name || "Sin nombre"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen((now) => { const after = new Set(now); if (!after.delete(group.groupId)) after.add(group.groupId); return after; })}
                  className={cn(link, "-my-1.5 text-[15px]")}
                >
                  {isOpen ? "Cerrar" : "Elegir una a una"}
                </button>
                {isOpen ? (
                  <ul className="grid gap-1.5">
                    {some.map((one) => (
                      <li key={one.athleteId}>
                        <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <span className="min-w-0 break-words font-medium">{one.name}</span>
                          <select
                            value={kindOf(one)?.id ?? ""}
                            disabled={held}
                            onChange={(event) => {
                              setGroup([one], event.target.value || null);
                              setWrong(null);
                            }}
                            className={cn(fieldClass, "w-[190px] shrink-0")}
                          >
                            <option value="">No la necesita</option>
                            {kinds.map((kind) => (
                              <option key={kind.id} value={kind.id}>
                                {kind.name || "Sin nombre"}
                              </option>
                            ))}
                          </select>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
          {noClub ? null : (
            <div className="grid gap-2.5 border-t border-club-line py-3.5">
              <b className="font-semibold">El club</b>
              <div role="group" aria-label="Licencia del club" className="flex gap-1.5">
                {[false, true].map((yes) => (
                  <button key={String(yes)} type="button" disabled={held} aria-pressed={club === yes} onClick={() => { setClub(yes); setWrong(null); }} className={cn(chip, "min-w-[58px]")}>
                    {yes ? "Sí" : "No"}
                  </button>
                ))}
              </div>
            </div>
          )}
          {coaches.length ? (
            <div className="grid gap-2.5 border-t border-club-line py-3.5">
              <b className="font-semibold">Quien entrena</b>
              <div role="group" aria-label="Licencia de quien entrena" className="flex flex-wrap gap-1.5">
                {coaches.map(({ staffProfileId, name }) => (
                  <button
                    key={staffProfileId}
                    type="button"
                    disabled={held}
                    aria-pressed={team.has(staffProfileId)}
                    onClick={() => {
                      setTeam((now) => { const after = new Set(now); if (!after.delete(staffProfileId)) after.add(staffProfileId); return after; });
                      setWrong(null);
                    }}
                    className={cn(chip, "max-w-full break-words")}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {said("who")}
          {!naming ? (
            <button type="button" disabled={held} onClick={() => setNaming(true)} className={link}>
              Cambiar los tipos de licencia
            </button>
          ) : null}
        </section>

        {total ? (
          <section data-block className="grid gap-2.5">
            <h2 className="text-[24px] font-bold">Cuánto cuesta</h2>
            <p className="text-club-soft">{start.from || adding ? "Lo de la última vez. " : ""}Cada federación pone su precio y lo cambia cada año: compruébalo.</p>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(88px,120px)_minmax(88px,120px)] items-end gap-x-2.5 gap-y-2">
              {used.length ? (
                <>
                  <span />
                  <span aria-hidden="true" className="text-[15px] leading-snug text-club-soft">Cobras a la familia</span>
                </>
              ) : (
                <span className="col-span-2" />
              )}
              <span aria-hidden="true" className="text-[15px] leading-snug text-club-soft">Te cobra la federación</span>
              {used.map((kind) => (
                <div key={kind.id} className={cn(row, "gap-y-2")}>
                  <b className="break-words font-semibold">{kind.name || "Sin nombre"}</b>
                  {price(`${kind.id}-family`, `${kind.name}: cobras a la familia`, kind.family, (family) => change(kind, { family }))}
                  {price(`${kind.id}-federation`, `${kind.name}: te cobra la federación`, kind.federation, (federation) => change(kind, { federation }))}
                  {below(`${kind.id}-family`, `${kind.id}-federation`)}
                </div>
              ))}
              {club ? (
                <div className={cn(row, "gap-y-2")}>
                  <b className="col-span-2 font-semibold">El club</b>
                  {price("club", "El club: te cobra la federación", clubPrice, setClubPrice)}
                  {below("club")}
                </div>
              ) : null}
              {team.size ? (
                <div className={cn(row, "gap-y-2")}>
                  <b className="col-span-2 font-semibold">Cada persona que entrena</b>
                  {price("coach", "Cada persona que entrena: te cobra la federación", coachPrice, setCoachPrice)}
                  {below("coach")}
                </div>
              ) : null}
            </div>
            {already.length ? <p className="text-[15px] text-club-soft">{already.length === 1 ? "1 ya la tiene cobrada: no se le cobra" : `${already.length} ya la tienen cobrada: no se les cobra`} otra vez.</p> : null}
            {nobodyPays.length ? (
              <p className="text-[15px] text-club-soft">
                {joinNames(nobodyPays.slice(0, 6).map(({ name }) => name))}
                {nobodyPays.length > 6 ? ` y ${nobodyPays.length - 6} más` : ""}: falta decir quién paga. Se apunta su licencia, pero no lo que debe.
              </p>
            ) : null}
          </section>
        ) : null}

        <div data-bar className="bottom-[calc(var(--club-tabs-height,0px)+10px)] z-20 grid gap-2.5 rounded-[20px] bg-club-bg p-4 [@media(min-height:36rem)]:sticky shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2026] lg:bottom-4">
          <p className="flex flex-wrap items-baseline justify-between gap-x-4">
            De las familias <b className="font-club-display text-[21px] font-bold">{money(sum(owes, "family"), currency)}</b>
          </p>
          <p className="flex flex-wrap items-baseline justify-between gap-x-4">
            A la federación <b className="font-club-display text-[21px] font-bold">{money(toFederation, currency)}</b>
          </p>
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
              {again ? " Al repetir no se apunta dos veces." : ""}
            </p>
          ) : null}
          <ClubButton type="submit" aria-disabled={Boolean(progress)}>
            {progress ? (progress.of > 1 ? `Preparando ${Math.min(progress.at + 1, progress.of)} de ${progress.of}…` : "Preparando…") : again ? "Volver a intentarlo" : total ? `Preparar ${count(total, "licencia", "licencias")}` : "Preparar licencias"}
          </ClubButton>
        </div>
      </form>
    </>
  );
}
