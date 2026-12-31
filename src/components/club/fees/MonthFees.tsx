"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, ClubRequestError, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { EmptyStage, StageHeader } from "../EmptyStage";
import { ClubButton } from "../controls";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { monthName } from "./amounts";
import { billKey, billsOf, sendBill, type SeasonBill, type SeasonGroup, SeasonHeld, SeasonRows } from "./SeasonRows";
import { type FamilyToAsk, WhoPays } from "./WhoPays";
import { lastDueDate, monthAway, monthKey, usualDueDate, type HeldFamily, type Month, type ReadyFamily } from "./month";

export interface MonthFeesProps {
  organizationId: string;
  locationId: string;
  /** To choose from, when there are several. */
  sites: Array<{ id: string; name: string }>;
  /** "2026-12". */
  period: string;
  today: string;
  month: Month;
  /** The leotard of each gymnast's group. */
  looks: Record<string, LeotardLook>;
  /** Each group can have its fee: there is a screen for it. */
  groupFees: boolean;
  /** The adults of each family without who pays. Absent for who cannot say it: she has only some of the sites. */
  adults?: Record<string, FamilyToAsk["adults"]>;
  /** The groups that pay their course in instalments, with what falls in this month. */
  season?: SeasonGroup[];
}

const ISSUE = "/api/v1/owner/billing/monthly-invoices/issue";
/** Seconds between tries when there is no answer or the server asks to wait: a minute is enough for both. */
const PAUSES = [2, 15, 45];
const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Who she leaves out stays out when she goes to put something right and comes back. Only ids, on this device. */
const outKey = (organizationId: string, locationId: string, period: string) =>
  `zaltyko:month-fees-out:${organizationId}:${locationId}:${period}`;
function readOut(key: string): string[] | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}
function keepOut(key: string, out: ReadonlySet<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...out]));
  } catch {
    // Without storage it lasts as long as the screen.
  }
}

/** The day it is for her, if the screen has been open since yesterday. */
const dayNow = (today: string) => {
  const here = new Intl.DateTimeFormat("en-CA").format(new Date());
  return here > today ? here : today;
};

const amountsOf = (bills: readonly SeasonBill[]) => bills.map(({ currency, cents, athleteIds }) => ({ currency, cents: cents * athleteIds.length }));

function totalsOf(families: ReadonlyArray<Pick<ReadyFamily, "currency" | "cents">>): string {
  const totals = new Map<string, number>();
  for (const { currency, cents } of families) totals.set(currency, (totals.get(currency) ?? 0) + cents);
  return joinNames([...totals].map(([currency, cents]) => money(cents, currency)));
}

/** The fees of a month for every family at once. Preparing charges nobody: it writes down what each one owes. */
export function MonthFees(props: MonthFeesProps) {
  const { organizationId, locationId, sites, period, today, month, looks, groupFees, adults, season = [] } = props;
  const router = useRouter();
  const id = useId();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  // A month that is over may have been collected outside: there she chooses who still owes it.
  const past = period < today.slice(0, 7);
  const everybody = month.ready.map(({ familyId }) => familyId);
  const [out, setOut] = useState<ReadonlySet<string>>(() => new Set(past ? everybody : []));
  /** Just prepared: they leave the list before the page comes back. */
  const [made, setMade] = useState<ReadonlySet<string>>(new Set());
  const [dueDate, setDueDate] = useState(() => usualDueDate(period, today));
  const [progress, setProgress] = useState<{ at: number; of: number; waiting: boolean } | null>(null);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const kept = outKey(organizationId, locationId, period);
  useEffect(() => {
    const before = readOut(kept);
    if (before) setOut(new Set(before));
  }, [kept]);
  const leaveOut = (next: ReadonlySet<string>) => {
    setOut(next);
    keepOut(kept, next);
  };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const name = monthName(`${period}-01`);
  /** Groups left out, and who pays the whole course at once. */
  const [seasonOut, setSeasonOut] = useState<ReadonlySet<string>>(new Set());
  const [once, setOnce] = useState<ReadonlySet<string>>(new Set());
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const flip = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const unsent = billsOf(season, once).filter((bill) => !sent.has(billKey(bill)));
  const seasonGroups = season.filter(({ groupId }) => unsent.some((bill) => bill.groupId === groupId));
  const bills = unsent.filter(({ groupId }) => !seasonOut.has(groupId));
  const ready = month.ready.filter(({ familyId }) => !made.has(familyId));
  const chosen = ready.filter(({ familyId }) => !out.has(familyId));
  const warned = chosen.filter(({ notes }) => notes.length).length;
  const toAsk = readOnly
    ? []
    : month.held.flatMap(({ key, who, payer }): FamilyToAsk[] =>
        payer && adults?.[key]?.length ? [{ familyId: key, who, adults: adults[key] }] : []
      );
  // Whoever has only an instalment is not in the fees of the month: she is asked here as well.
  if (!readOnly)
    for (const { name: girl, familyId } of season.flatMap(({ held }) => held)) {
      if (!familyId || !adults?.[familyId]?.length) continue;
      const there = toAsk.find((family) => family.familyId === familyId);
      if (!there) toAsk.push({ familyId, who: girl, adults: adults[familyId] });
      else if (!there.who.includes(girl)) there.who = joinNames([there.who, girl]);
    }
  const last = lastDueDate(period, today);
  const plazos = bills.reduce((sum, { athleteIds }) => sum + athleteIds.length, 0);
  const toPrepare = chosen.length + plazos;
  const prepared = month.done.length + made.size + sent.size > 0;
  /** Only groups that pay by the course, and nothing of theirs is left to prepare in this month. */
  const quiet = !prepared && season.length > 0 && !month.held.length && !month.later.length && !season.some(({ held }) => held.length);
  const falls = season.some((group) => group.falls);
  const after = season.flatMap(({ next }) => next ?? []).sort()[0];
  const nextMonth = monthAway(period, 1);
  const nextName = monthName(`${nextMonth}-01`);
  /** A club that starts at the end of a month: nobody pays this one and there is nothing to put right, so the next one is what is due. */
  const starts = month.later.length && !month.held.length && nextMonth <= monthAway(today.slice(0, 7), 1) ? nextName : null;
  const at = new URLSearchParams({ organizationId, locationId });
  const to = (change: { period?: string; site?: string }) =>
    `/owner/monthly-invoices?${new URLSearchParams({ organizationId, locationId: change.site ?? locationId, servicePeriod: change.period ?? period })}`;

  /** One request: null when it is done, or why the server says no. It throws when there is no way to know. */
  async function insist(ask: () => Promise<unknown>): Promise<string | null> {
    for (let tries = 0; ; tries += 1) {
      try {
        await ask();
        return null;
      } catch (cause) {
        const said = cause instanceof ClubRequestError ? cause : null;
        // Its own word for this, "cotización", says nothing to her.
        if (said?.answered)
          return /cotización/i.test(said.message) ? "Algo ha cambiado: repásala y vuelve a preparar." : said.message;
        const seconds = PAUSES[tries];
        if (seconds === undefined || said?.signedOut || !alive.current) throw cause;
        setProgress((now) => now && { ...now, waiting: true });
        await pause(seconds);
        setProgress((now) => now && { ...now, waiting: false });
      }
    }
  }
  const prepareOne = (family: ReadyFamily) =>
    insist(() =>
      clubRequest(ISSUE, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": monthKey(period, family, dueDate) },
        body: JSON.stringify({
          organizationId,
          locationId,
          familyId: family.familyId,
          familyPayerId: family.payerId,
          servicePeriod: period,
          dueDate,
          quoteHash: family.hash,
        }),
      })
    );

  async function prepare() {
    if (progress || !(chosen.length + bills.length)) return;
    const from = dayNow(today);
    if (chosen.length && (!dueDate || dueDate < from || dueDate > last))
      return setError(`Elige hasta qué día se puede pagar, entre hoy y el ${longDay(last)}.`);
    setError("");
    setSaid("");
    const done: ReadyFamily[] = [];
    const refused = new Map<string, string[]>();
    const refuse = (why: string, who: string) => refused.set(why, [...(refused.get(why) ?? []), who]);
    const of = chosen.length + bills.length;
    let count = 0;
    let stopped = "";
    for (const family of chosen) {
      if (!alive.current) return;
      setProgress({ at: count++, of, waiting: false });
      try {
        const why = await prepareOne(family);
        if (why) refuse(why, girlsOf(family));
        else done.push(family);
      } catch (cause) {
        stopped = `Se ha parado en la de ${girlsOf(family)}. ${errorText(cause)} Al volver a pulsar, sigue donde estaba: ninguna sale dos veces.`;
        break;
      }
    }
    const went: SeasonBill[] = [];
    for (const bill of stopped ? [] : bills) {
      if (!alive.current) return;
      setProgress({ at: count++, of, waiting: false });
      try {
        const why = await insist(() => sendBill(organizationId, locationId, period, bill));
        if (why) refuse(why, bill.what);
        else went.push(bill);
      } catch (cause) {
        stopped = `Se ha parado en ${bill.what}. ${errorText(cause)} Al volver a pulsar, sigue donde estaba: ninguna sale dos veces.`;
        break;
      }
    }
    if (!alive.current) return;
    setProgress(null);
    setSent((before) => new Set([...before, ...went.map(billKey)]));
    setMade((before) => new Set([...before, ...done.map(({ familyId }) => familyId)]));
    setError(
      [
        stopped,
        ...[...refused].map(
          ([why, who]) =>
            `${who.length === 1 ? "No ha salido la" : "No han salido las"} de ${joinNames(who)}. ${why}`
        ),
      ]
        .filter(Boolean)
        .join(" ")
    );
    if (done.length + went.length) {
      const instalments = went.reduce((sum, { athleteIds }) => sum + athleteIds.length, 0);
      setSaid(
        [
          done.length ? `${done.length} ${done.length === 1 ? "cuota preparada" : "cuotas preparadas"}: ${totalsOf(done)}, hasta el ${longDay(dueDate)}.` : "",
          instalments ? `${instalments} ${instalments === 1 ? "plazo del curso preparado" : "plazos del curso preparados"}: ${totalsOf(amountsOf(went))}.` : "",
        ]
          .filter(Boolean)
          .join(" ")
      );
      requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
    }
    router.refresh();
  }

  return (
    <>
      {ready.length + seasonGroups.length ? (
        <StageHeader of="cobros" title={`Cuotas de ${name}`}>
          <p className="mt-2 max-w-[34ch] text-lg leading-snug">Míralas, y prepáralas todas con un botón.</p>
        </StageHeader>
      ) : (
        <h1 className="text-[31px] font-bold lg:text-[40px]">Cuotas de {name}</h1>
      )}
      <nav aria-label="Otro mes" className="mb-4 mt-2 flex flex-wrap gap-x-5">
        {[monthAway(period, -1), monthAway(period, 1)]
          .filter((other) => other <= monthAway(today.slice(0, 7), 1))
          .map((other) => (
            <Link
              key={other}
              href={to({ period: other })}
              className="inline-flex min-h-11 items-center font-semibold text-club-soft underline underline-offset-4 hover:text-club-ink"
            >
              {other > today.slice(0, 7) ? "Adelantar" : "Ver"} {monthName(`${other}-01`)}
            </Link>
          ))}
      </nav>
      {sites.length ? (
        <nav aria-label="Sede" className="mb-5 flex flex-wrap gap-1.5">
          {sites.map((site) => (
            <Link
              key={site.id}
              href={to({ site: site.id })}
              aria-current={site.id === locationId ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
            >
              {site.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>

      {ready.length + seasonGroups.length ? (
        <>
          <section aria-labelledby={`${id}-sum`} className="rounded-[24px] bg-club-fill p-5 lg:p-7">
            <h2 id={`${id}-sum`} className="text-[27px] font-bold lg:text-[34px]">
              {chosen.length + bills.length ? totalsOf([...chosen, ...amountsOf(bills)]) : "Ninguna elegida"}
            </h2>
            <p className="mt-1 max-w-[60ch] text-club-soft">
              {[
                ready.length ? (chosen.length === 1 ? "1 familia" : `${chosen.length} familias`) : "",
                bills.length ? `${plazos} ${plazos === 1 ? "plazo" : "plazos"} del curso` : "",
              ]
                .filter(Boolean)
                .join(" y ")}
              . Prepararlas no cobra a nadie: deja
              apuntado lo que debe cada una. Una vez preparada, la cuota del mes ya no cambia.
              {warned ? ` ${warned === 1 ? "Una lleva" : `${warned} llevan`} un aviso: míralo abajo antes.` : ""}
            </p>
            {readOnly ? (
              <p className="mt-4 font-semibold">Con el plan actual puedes verlas, pero no prepararlas.</p>
            ) : (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                {ready.length ? (
                <label className="grid gap-1.5 font-semibold">
                  Se puede pagar hasta el
                  <input
                    type="date"
                    value={dueDate}
                    min={today}
                    max={last}
                    disabled={progress !== null}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="min-h-12 rounded-[14px] border-0 bg-club-bg px-4 text-base font-normal"
                  />
                </label>
                ) : null}
                <ClubButton
                  className="w-full sm:w-auto"
                  aria-disabled={progress !== null || !toPrepare}
                  onClick={() => void prepare()}
                >
                  {progress
                    ? `Preparando ${progress.at + 1} de ${progress.of}…`
                    : !toPrepare
                      ? "Preparar"
                      : toPrepare === 1
                        ? "Preparar 1 cuota"
                        : `Preparar ${toPrepare} cuotas`}
                </ClubButton>
              </div>
            )}
            {progress ? (
              <progress
                aria-label="Cuotas preparadas"
                value={progress.at}
                max={progress.of}
                className="mt-4 h-2 w-full appearance-none overflow-hidden rounded-full bg-white [&::-moz-progress-bar]:bg-[var(--club-go)] [&::-webkit-progress-bar]:bg-white [&::-webkit-progress-value]:bg-[var(--club-go)]"
              />
            ) : null}
            <p role="status" className="text-[15px] text-club-soft">
              {!progress
                ? ""
                : progress.waiting
                  ? "Esperamos un momento y seguimos solos."
                  : "No cierres esta pantalla."}
            </p>
            {error ? (
              <p role="alert" className="mt-4 font-semibold text-club-due">
                {error}
              </p>
            ) : null}
          </section>
          <SeasonRows
            groups={seasonGroups}
            out={seasonOut}
            once={once}
            locked={readOnly || progress !== null}
            onToggle={(groupId) => setSeasonOut(flip(seasonOut, groupId))}
            onOnce={(athleteId) => setOnce(flip(once, athleteId))}
          />
          {ready.length ? (
          <>
          <p className="mt-6 text-club-soft">
            {readOnly
              ? "Lo que pagaría cada familia."
              : past
                ? "Ese mes ya pasó. Toca a quien todavía te deba su cuota."
                : "Si alguna no paga este mes, tócala y se queda fuera."}
          </p>
          {past && !readOnly && !progress && ready.some(({ familyId }) => out.has(familyId)) ? (
            <p>
              <button
                type="button"
                onClick={() => leaveOut(new Set())}
                className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Elegirlas todas
              </button>
            </p>
          ) : null}
          <ul aria-label="Familias" className="mt-1">
            {ready.map((family) => (
              <FamilyRow
                key={family.familyId}
                family={family}
                looks={looks}
                out={out.has(family.familyId)}
                locked={readOnly || progress !== null}
                onToggle={() => {
                  const next = new Set(out);
                  if (!next.delete(family.familyId)) next.add(family.familyId);
                  leaveOut(next);
                }}
              />
            ))}
          </ul>
          </>
          ) : null}
        </>
      ) : toAsk.length && !prepared ? (
        <WhoPays organizationId={organizationId} period={period} families={toAsk} stage />
      ) : (
        <EmptyStage
          of="cobros"
          title={
            quiet
              ? falls ? `Las cuotas de ${name} están preparadas` : `En ${name} no toca ningún plazo`
              : !prepared
              ? starts
                ? `Las cuotas empiezan en ${starts}`
                : `Todavía no hay cuotas de ${name} que preparar`
              : month.held.length
                ? `Las demás cuotas de ${name} ya están preparadas`
                : `Las cuotas de ${name} están preparadas`
          }
          actions={
            <ClubButton asChild>
              {starts && !prepared ? (
                <Link href={to({ period: nextMonth })}>Ir a las cuotas de {starts}</Link>
              ) : (
                <Link href={`/owner/payments?${at}${!prepared && !quiet && groupFees ? "&vista=cuotas" : ""}`}>
                  {prepared || quiet || !groupFees ? "Ir a Cobros" : "Poner cuánto paga cada grupo"}
                </Link>
              )}
            </ClubButton>
          }
        >
          <p>
            {quiet
              ? after ? `El siguiente plazo del curso es en ${monthName(`${after}-01`)}.` : "Este curso no quedan más plazos."
              : prepared
              ? "En Cobros ves quién debe y apuntas quién ha pagado."
              : starts
                ? `En ${name} no paga nadie. Si a alguna gimnasta le falta su cuota, lo verás en ${starts}.`
                : "Salen de lo que paga cada grupo y de quién está en sus clases."}
          </p>
          {error ? (
            <p role="alert" className="mt-4 font-semibold">
              {error}
            </p>
          ) : null}
        </EmptyStage>
      )}

      {toAsk.length && (ready.length || prepared) ? (
        <WhoPays organizationId={organizationId} period={period} families={toAsk} stage={false} />
      ) : null}
      <SeasonHeld groups={season} asked={new Set(toAsk.map(({ familyId }) => familyId))} href={`/owner/athletes?${new URLSearchParams({ organizationId })}`} />
      <Held
        {...props}
        month={{ ...month, held: month.held.filter(({ key }) => !toAsk.some(({ familyId }) => familyId === key)) }}
        at={at}
        detail={`${to({})}&vista=detalle`}
      />
      {month.done.length && ready.length ? (
        <Names
          title={`Ya preparadas: ${month.done.length} ${month.done.length === 1 ? "familia" : "familias"}`}
          names={month.done}
        />
      ) : null}
      {month.later.length ? (
        <Names
          title={`Empiezan a pagar en ${nextName} (${month.later.length})`}
          names={month.later}
        />
      ) : null}
    </>
  );
}

const girlsOf = ({ girls }: ReadyFamily) => joinNames([...new Set(girls.map(({ name }) => name))]);

function FamilyRow({
  family,
  looks,
  out,
  locked,
  onToggle,
}: {
  family: ReadyFamily;
  looks: Record<string, LeotardLook>;
  out: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const { girls, payerName, cents, currency, notes } = family;
  return (
    <li className="border-t border-club-line first:border-0">
      <button
        type="button"
        aria-pressed={!out}
        aria-disabled={locked}
        onClick={() => (locked ? undefined : onToggle())}
        className="-mx-3 flex min-h-[72px] w-[calc(100%+24px)] items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-club-fill aria-disabled:hover:bg-transparent"
      >
        <span className="flex w-14 shrink-0">
          {girls.slice(0, 3).map(({ athleteId, name }, index) =>
            looks[athleteId] ? (
              <Leotard
                key={athleteId}
                look={looks[athleteId]}
                name={name}
                empty={out}
                className={cn(index && "-ml-7")}
              />
            ) : (
              <span
                key={athleteId}
                className="grid h-10 w-10 place-items-center rounded-full bg-club-fill text-club-soft"
              >
                <ClubIcon name="gimnastas" />
              </span>
            )
          )}
        </span>
        <span className="min-w-0 flex-1">
          <b
            className={cn(
              "block break-words text-[17px] font-semibold leading-snug",
              out && "text-club-soft line-through"
            )}
          >
            {girlsOf(family)}
          </b>
          <span className="block break-words text-[15px] text-club-soft">
            {out ? "No se prepara" : `Paga ${payerName}${family.lessCents ? `. ${money(family.lessCents, currency)} menos por hermanas` : ""}`}
          </span>
        </span>
        <b className={cn("shrink-0 font-club-display text-[21px] font-bold", out && "text-club-soft line-through")}>
          {money(cents, currency)}
        </b>
      </button>
      {notes.map((note) => (
        <p key={note} className="pb-3 pl-[68px] text-[15px] font-semibold">
          {note}
        </p>
      ))}
    </li>
  );
}

const FIX: Record<HeldFamily["where"], string> = { fee: "Ponérsela", detail: "Arreglarlo" };

function Held({ organizationId, month, groupFees, adults, at, detail }: MonthFeesProps & { at: URLSearchParams; detail: string }) {
  const id = useId();
  if (!month.held.length) return null;
  const hrefOf = ({ where }: HeldFamily) => {
    if (where === "fee" && groupFees) return `/owner/payments?${at}&vista=cuotas`;
    return detail;
  };
  // The fee of a group is put once for all of them: one line, however many they are.
  const fee = groupFees ? month.held.filter(({ where }) => where === "fee") : [];
  const lines =
    fee.length > 1
      ? [
          {
            key: "fee",
            who: `${fee.length} familias sin cuota`,
            what: `Falta la de ${joinNames(fee.map(({ who }) => who))}.`,
            href: hrefOf(fee[0]!),
            fix: "Poner cuánto paga cada grupo",
          },
          ...month.held.filter(({ where }) => where !== "fee").map(line),
        ]
      : month.held.map(line);
  function line(family: HeldFamily) {
    // Nobody to choose from: her mother or her father goes in her record.
    if (family.payer && family.athleteId && adults?.[family.key])
      return {
        key: family.key,
        who: family.who,
        what: "Falta su madre, su padre o quien pague",
        href: `/owner/athletes?${new URLSearchParams({ organizationId, athleteId: family.athleteId })}`,
        fix: "Abrir su ficha",
      };
    return { key: family.key, who: family.who, what: family.what, href: hrefOf(family), fix: FIX[family.where] };
  }
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="text-[24px] font-bold">
        {month.held.length === 1 ? "A una le falta algo" : `A ${month.held.length} les falta algo`}
      </h2>
      <p className="mt-1 text-club-soft">No frenan a las demás. Cuando esté, vuelves y preparas solo las que queden.</p>
      <ul className="mt-2">
        {lines.map(({ key, who, what, href, fix }) => (
          <li
            key={key}
            className="flex min-h-[68px] flex-wrap items-center justify-between gap-x-4 border-t border-club-line py-2 first:border-0"
          >
            <p className="min-w-0 max-w-[56ch] flex-1 basis-52">
              <b className="block break-words text-[17px] font-semibold leading-snug">{who}</b>
              <span className="block text-[15px] text-club-soft">{what}</span>
            </p>
            <Link
              href={href}
              aria-label={`${fix}: ${who}`}
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              {fix}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Names({ title, names }: { title: string; names: string[] }) {
  return (
    <details className="group mt-6 border-t border-club-line">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ClubIcon name="siguiente" className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <p className="max-w-[56ch] pb-4 text-club-soft">{joinNames(names)}</p>
    </details>
  );
}
