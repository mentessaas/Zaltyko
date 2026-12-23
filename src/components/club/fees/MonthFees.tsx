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
import { ClubButton } from "../controls";
import { joinNames, longDay, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { monthName } from "./amounts";
import { monthAway, monthKey, usualDueDate, type HeldFamily, type Month, type ReadyFamily } from "./month";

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
}

const ISSUE = "/api/v1/owner/billing/monthly-invoices/issue";
/** Seconds between tries when there is no answer or the server asks to wait: a minute is enough for both. */
const PAUSES = [2, 15, 45];
const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

function totalsOf(families: readonly ReadyFamily[]): string {
  const totals = new Map<string, number>();
  for (const { currency, cents } of families) totals.set(currency, (totals.get(currency) ?? 0) + cents);
  return joinNames([...totals].map(([currency, cents]) => money(cents, currency)));
}

/** The fees of a month for every family at once. Preparing charges nobody: it writes down what each one owes. */
export function MonthFees(props: MonthFeesProps) {
  const { organizationId, locationId, sites, period, today, month, looks, groupFees } = props;
  const router = useRouter();
  const id = useId();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [dueDate, setDueDate] = useState(() => usualDueDate(period, today));
  const [progress, setProgress] = useState<{ at: number; of: number; waiting: boolean } | null>(null);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const name = monthName(`${period}-01`);
  const chosen = month.ready.filter(({ familyId }) => !out.has(familyId));
  const at = new URLSearchParams({ organizationId, locationId });
  const to = (change: { period?: string; site?: string }) =>
    `/owner/monthly-invoices?${new URLSearchParams({ organizationId, locationId: change.site ?? locationId, servicePeriod: change.period ?? period })}`;

  /** One family. False when the server says no; it throws when there is no way to know. */
  async function prepareOne(family: ReadyFamily): Promise<boolean> {
    for (let tries = 0; ; tries += 1) {
      try {
        await clubRequest(ISSUE, {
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
        });
        return true;
      } catch (cause) {
        if (cause instanceof ClubRequestError && cause.answered) return false;
        const seconds = PAUSES[tries];
        if (seconds === undefined || !alive.current) throw cause;
        setProgress((now) => now && { ...now, waiting: true });
        await pause(seconds);
        setProgress((now) => now && { ...now, waiting: false });
      }
    }
  }

  async function prepare() {
    if (progress || !chosen.length) return;
    if (!dueDate) return setError("Elige hasta qué día se puede pagar.");
    setError("");
    setSaid("");
    const made: ReadyFamily[] = [];
    const refused: ReadyFamily[] = [];
    let stopped = "";
    for (const family of chosen) {
      if (!alive.current) return;
      setProgress({ at: made.length + refused.length, of: chosen.length, waiting: false });
      try {
        ((await prepareOne(family)) ? made : refused).push(family);
      } catch (cause) {
        stopped = `${errorText(cause)} Al volver a pulsar, sigue donde estaba: ninguna sale dos veces.`;
        break;
      }
    }
    if (!alive.current) return;
    setProgress(null);
    const problems = [
      stopped,
      refused.length
        ? `${refused.length === 1 ? "No ha salido la" : "No han salido las"} de ${joinNames(refused.map(girlsOf))}: algo ha cambiado. Repásala${refused.length === 1 ? "" : "s"} y vuelve a preparar.`
        : "",
    ].filter(Boolean);
    setError(problems.join(" "));
    if (made.length) {
      setSaid(
        `${made.length} ${made.length === 1 ? "cuota preparada" : "cuotas preparadas"}: ${totalsOf(made)}, hasta el ${longDay(dueDate)}.`
      );
      requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
    }
    router.refresh();
  }

  return (
    <>
      <h1 className="text-[31px] font-bold lg:text-[40px]">Cuotas de {name}</h1>
      <nav aria-label="Otro mes" className="mb-4 mt-1 flex flex-wrap gap-x-5">
        {[monthAway(period, -1), monthAway(period, 1)]
          .filter((other) => other <= monthAway(today.slice(0, 7), 1))
          .map((other) => (
            <Link
              key={other}
              href={to({ period: other })}
              className="inline-flex min-h-11 items-center font-semibold text-club-soft underline underline-offset-4 hover:text-club-ink"
            >
              {other < period ? "Ver" : "Adelantar"} {monthName(`${other}-01`)}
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

      {month.ready.length ? (
        <>
          <section aria-labelledby={`${id}-sum`} className="rounded-[24px] bg-club-fill p-5 lg:p-7">
            <h2 id={`${id}-sum`} className="text-[27px] font-bold lg:text-[34px]">
              {chosen.length ? totalsOf(chosen) : "Ninguna elegida"}
            </h2>
            <p className="mt-1 max-w-[60ch] text-club-soft">
              {chosen.length === 1 ? "1 familia" : `${chosen.length} familias`}. Prepararlas no cobra a nadie: deja
              apuntado lo que debe cada una. Una vez preparada, la cuota del mes ya no cambia.
            </p>
            {readOnly ? (
              <p className="mt-4 font-semibold">Con el plan actual puedes verlas, pero no prepararlas.</p>
            ) : (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="grid gap-1.5 font-semibold">
                  Se puede pagar hasta el
                  <input
                    type="date"
                    value={dueDate}
                    min={today}
                    disabled={progress !== null}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="min-h-12 rounded-[14px] border-0 bg-club-bg px-4 text-base font-normal"
                  />
                </label>
                <ClubButton
                  className="w-full sm:w-auto"
                  aria-disabled={progress !== null || !chosen.length}
                  onClick={() => void prepare()}
                >
                  {progress
                    ? `Preparando ${progress.at + 1} de ${progress.of}…`
                    : chosen.length === 1
                      ? "Preparar 1 cuota"
                      : `Preparar ${chosen.length} cuotas`}
                </ClubButton>
              </div>
            )}
            {progress ? (
              <>
                <progress
                  aria-label="Cuotas preparadas"
                  value={progress.at}
                  max={progress.of}
                  className="mt-4 h-2 w-full accent-[var(--club-go)]"
                />
                <p role="status" className="mt-1 text-[15px] text-club-soft">
                  {progress.waiting
                    ? "Sin respuesta. Esperamos un momento y seguimos solos."
                    : "No cierres esta pantalla."}
                </p>
              </>
            ) : null}
            {error ? (
              <p role="alert" className="mt-4 font-semibold text-club-due">
                {error}
              </p>
            ) : null}
          </section>
          <p className="mt-6 text-club-soft">
            {readOnly ? "Lo que pagaría cada familia." : "Si alguna no paga este mes, tócala y se queda fuera."}
          </p>
          <ul aria-label="Familias" className="mt-1">
            {month.ready.map((family) => (
              <FamilyRow
                key={family.familyId}
                family={family}
                looks={looks}
                out={out.has(family.familyId)}
                locked={readOnly || progress !== null}
                onToggle={() =>
                  setOut((now) => {
                    const next = new Set(now);
                    if (!next.delete(family.familyId)) next.add(family.familyId);
                    return next;
                  })
                }
              />
            ))}
          </ul>
        </>
      ) : (
        <div className="rounded-[24px] bg-club-fill p-5 lg:p-7">
          <h2 className="text-[24px] font-bold">
            {month.done.length
              ? `Las cuotas de ${name} están preparadas`
              : `Todavía no hay cuotas de ${name} que preparar`}
          </h2>
          <p className="mt-1.5 max-w-[60ch] text-club-soft">
            {month.done.length
              ? "En Cobros ves quién debe y apuntas quién ha pagado."
              : "Salen de lo que paga cada grupo y de quién está en sus clases."}
          </p>
          <p className="mt-4">
            <ClubButton asChild>
              <Link href={`/owner/payments?${at}${!month.done.length && groupFees ? "&vista=cuotas" : ""}`}>
                {month.done.length || !groupFees ? "Ir a Cobros" : "Poner cuánto paga cada grupo"}
              </Link>
            </ClubButton>
          </p>
          {error ? (
            <p role="alert" className="mt-4 font-semibold text-club-due">
              {error}
            </p>
          ) : null}
        </div>
      )}

      <Held {...props} at={at} detail={`${to({})}&vista=detalle`} />
      {month.done.length && month.ready.length ? (
        <Names title={`Ya preparadas (${month.done.length})`} names={month.done} />
      ) : null}
      {month.later.length ? (
        <Names
          title={`Empiezan a pagar en ${monthName(`${monthAway(period, 1)}-01`)} (${month.later.length})`}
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
            {out ? "Este mes no se prepara" : `Paga ${payerName}`}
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

const FIX: Record<HeldFamily["where"], string> = { fee: "Ponérsela", record: "Abrir su ficha", detail: "Revisarla" };

function Held({
  organizationId,
  month,
  groupFees,
  at,
  detail,
}: MonthFeesProps & { at: URLSearchParams; detail: string }) {
  const id = useId();
  if (!month.held.length) return null;
  const hrefOf = ({ where, athleteId }: HeldFamily) => {
    if (where === "fee" && groupFees) return `/owner/payments?${at}&vista=cuotas`;
    if (where === "record" && athleteId) return `/owner/athletes?${new URLSearchParams({ organizationId, athleteId })}`;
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
            <p className="min-w-0 max-w-[70ch] flex-1 basis-52">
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
      <p className="max-w-[70ch] pb-4 text-club-soft">{joinNames(names)}</p>
    </details>
  );
}
