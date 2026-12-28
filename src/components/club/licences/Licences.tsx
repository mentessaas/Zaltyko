"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { cn } from "@/lib/utils";
import type { LicenceBook } from "@/modules/licences/application/licences";
import { familyMessages, isReady, type Licence, licenceNote, type LicenceState, licenceTotals } from "@/modules/licences/domain/licence";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { useSend } from "../use-send";
import { LicenceSheet } from "./LicenceSheet";
import { type LicenceGroup, PrepareLicences } from "./PrepareLicences";
import { TellFamilies } from "./TellFamilies";

export interface LicencesProps {
  organizationId: string;
  book: LicenceBook;
  groups: LicenceGroup[];
  canTell: boolean;
  /** The form is open: the whole year, or whoever comes in later. */
  preparing: boolean;
}

const API = "/api/v1/owner/licences";
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const TABS = [["missing", "Faltan"], ["requested", "Pedidas"], ["held", "La tienen"]] as const;

/** The register of federation licences: one thing to do now, and who is where. */
export function Licences(props: LicencesProps) {
  const { organizationId, book, groups, preparing } = props;
  const at = (more: Record<string, string> = {}) => `/owner/licencias?${new URLSearchParams({ organizationId, ano: String(book.year), ...more })}`;
  const policy = useOwnerPlanPolicy(organizationId);
  /** Its year is over: it is there to look at. */
  const ended = book.year < Number(book.today.slice(0, 4));
  const readOnly = ended || (policy.status === "ready" && policy.readOnly);
  if (preparing && !readOnly) return <PrepareLicences key={book.year} organizationId={organizationId} book={book} groups={groups} listHref={at()} />;
  if (!book.licences.length) {
    const had = Object.keys(book.start.who).length;
    const ending = book.start.from !== null && book.today.startsWith(String(book.start.from));
    return (
      <>
        <Years book={book} at={at} organizationId={organizationId} />
        <EmptyStage
          of="gimnastas"
          as="h1"
          title={book.start.from === null ? `¿Quién necesita licencia en ${book.year}?` : ending ? `${count(had, "licencia caduca", "licencias caducan")} el 31 de diciembre` : `Las licencias de ${book.start.from} han caducado`}
          actions={
            readOnly ? null : (
              <ClubButton asChild>
                <Link href={at({ preparar: "1" })}>Preparar las de {book.year}</Link>
              </ClubButton>
            )
          }
        >
          <p>
            {book.start.from === null
              ? "Aquí se ve a quién le falta, qué papel o qué pago la frena y cuánto va a la federación. Se piden, como siempre, en la web de tu federación."
              : `Las de ${book.year} empiezan con quien la tenía, con su tipo y el último precio.`}
          </p>
        </EmptyStage>
      </>
    );
  }
  return <Register {...props} at={at} readOnly={readOnly} ended={ended} />;
}

function Years({ book, at, organizationId }: { book: LicenceBook; at: () => string; organizationId: string }) {
  const years = [...new Set([book.year, ...book.years])].sort((one, other) => other - one);
  if (years.length < 2) return null;
  return (
    <nav aria-label="Año" className="mb-3.5 flex flex-wrap gap-1.5">
      {years.map((year) => (
        <Link
          key={year}
          href={year === book.year ? at() : `/owner/licencias?${new URLSearchParams({ organizationId, ano: String(year) })}`}
          aria-current={year === book.year ? "page" : undefined}
          className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
        >
          {year}
        </Link>
      ))}
    </nav>
  );
}

function Register({ organizationId, book, groups, canTell, at, readOnly, ended }: LicencesProps & { at: (more?: Record<string, string>) => string; readOnly: boolean; ended: boolean }) {
  const router = useRouter();
  const { currency, year, today } = book;
  // What has just been changed is seen at once; what the server says next takes its place.
  const [seen, setSeen] = useState(book);
  const [lines, setLines] = useState(book.licences);
  if (seen !== book) {
    setSeen(book);
    setLines(book.licences);
  }
  const [tab, setTab] = useState<LicenceState>(() => (ended ? undefined : (["missing", "requested"] as const).find((state) => lines.some((one) => one.state === state))) ?? "held");
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "asked">("list");
  const [telling, setTelling] = useState(false);
  const [said, setSaid] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    // Not when the page opens: only when she comes and goes inside it.
    if (moved.current) {
      title.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    moved.current = true;
  }, [view]);
  const { busy, again, error, send } = useSend();

  const change = (ids: readonly string[], values: Partial<Licence> | null, text = "") => {
    setLines((all) => (values ? all.map((one) => (ids.includes(one.id) ? { ...one, ...values } : one)) : all.filter((one) => !ids.includes(one.id))));
    if (text) setSaid(text);
    router.refresh();
  };
  const inState = (state: LicenceState) => lines.filter((one) => one.state === state);
  const groupOf = (one: Licence) => groups.find(({ groupId }) => one.groupIds.includes(groupId));
  const ready = lines.filter(isReady);
  const messages = familyMessages(year, lines);
  const toldToday = (message: { licenceIds: string[] }) => message.licenceIds.every((id) => lines.find((one) => one.id === id)?.toldOn === today);
  const toTell = messages.filter((message) => !toldToday(message));
  const sent = inState("requested");
  const missing = inState("missing").length;
  const totals = licenceTotals(lines);
  const some = inState(tab);
  const open = lines.find(({ id }) => id === openId) ?? null;

  if (view === "asked")
    return (
      <Asked
        organizationId={organizationId}
        lines={inState("missing")}
        currency={currency}
        face={(one) => <Face one={one} group={groupOf(one)} />}
        title={title}
        onBack={() => setView("list")}
        onStale={(text) => {
          setView("list");
          setSaid(text);
          router.refresh();
        }}
        onAsked={(ids, cents) => {
          change(ids, { state: "requested", lacks: [] }, `${count(ids.length, "licencia pedida", "licencias pedidas")}: ${money(cents, currency)} a la federación.`);
          setTab("requested");
          setView("list");
        }}
      />
    );

  const card = (heading: string, text: string | null, action: React.ReactNode) => (
    <section aria-label="Lo siguiente" className="mb-6 grid max-w-[760px] justify-items-start gap-3 rounded-[22px] bg-club-fill p-5">
      <h2 className="text-balance text-[24px] font-bold leading-tight">{heading}</h2>
      {text ? <p>{text}</p> : null}
      {action}
    </section>
  );
  const next = readOnly
    ? null
    : ready.length
      ? card(
          ready.length === 1 ? "Una está lista para pedir" : `${ready.length} están listas para pedir`,
          `Se ${ready.length === 1 ? "pide" : "piden"} en la web de tu federación. Te cobrará ${money(ready.reduce((sum, one) => sum + one.federationCents, 0), currency)}.`,
          <ClubButton onClick={() => setView("asked")}>{ready.length === 1 ? "Ya la he pedido" : "Ya las he pedido"}</ClubButton>
        )
      : toTell.length
        ? card(
            toTell.length === 1 ? "A una familia le falta algún papel" : `A ${toTell.length} familias les falta algún papel`,
            null,
            <ClubButton onClick={() => setTelling(true)}>{toTell.length === 1 ? "Avisar a la familia" : `Avisar a las ${toTell.length} familias`}</ClubButton>
          )
        : sent.length
          ? card(
              sent.length === 1 ? "¿Ha llegado ya la que pediste?" : `¿Han llegado ya las ${sent.length} que pediste?`,
              error || null,
              <ClubButton
                aria-disabled={busy}
                onClick={() =>
                  void send(
                    { url: API, method: "PATCH", body: { organizationId, ids: sent.map(({ id }) => id), change: { from: "requested", to: "held" } }, name: "club-licence" },
                    () => {
                      change(sent.map(({ id }) => id), { state: "held" }, count(sent.length, "licencia más en regla.", "licencias más en regla."));
                      setTab("held");
                    },
                    () => router.refresh()
                  )
                }
              >
                {busy ? "Guardando…" : again ? "Volver a intentarlo" : sent.length === 1 ? "Sí, ya la tenemos" : "Sí, ya las tenemos"}
              </ClubButton>
            )
          : null;

  return (
    <>
      <Years book={book} at={at} organizationId={organizationId} />
      <h1 ref={title} tabIndex={-1} className="text-[31px] font-bold outline-none lg:text-[40px]">
        {ended ? `Licencias ${year}` : missing ? (missing === 1 ? "Falta 1 licencia" : `Faltan ${missing} licencias`) : sent.length ? "Están todas pedidas" : "Todas la tienen"}
      </h1>
      <p className="mb-5 mt-1.5 text-club-soft">{ended ? "Ese año ya ha terminado." : `Licencias ${year}`}</p>
      <ClubNotice onClose={() => setSaid("")}>{said}</ClubNotice>
      {next}

      <div role="group" aria-label="Ver" className="flex max-w-[760px] gap-1 rounded-2xl bg-club-fill p-1">
        {TABS.map(([state, label]) => (
          <button key={state} type="button" aria-pressed={tab === state} onClick={() => setTab(state)} className="min-h-[46px] flex-auto rounded-xl px-1.5 py-1 font-semibold leading-tight aria-pressed:bg-club-ink aria-pressed:text-club-bg">
            {label} ({inState(state).length})
          </button>
        ))}
      </div>
      {some.length ? (
        <ul className="mt-2 max-w-[760px]">
          {some.map((one) => {
            const can = isReady(one);
            return (
              <li key={one.id} className="border-t border-club-line first:border-0">
                <button type="button" onClick={() => setOpenId(one.id)} className="flex min-h-[72px] w-full items-center gap-3.5 py-2.5 text-left">
                  <Face one={one} group={groupOf(one)} />
                  <span className="min-w-0 flex-1">
                    <b className="block break-words font-semibold leading-snug">{one.name}</b>
                    <span className="block break-words text-[15px] text-club-soft">{one.holder === "club" ? "Licencia de club" : one.holder === "coach" ? "Del equipo" : [groupOf(one)?.name, one.kind].filter(Boolean).join(", ")}</span>
                    <span className={cn("block break-words text-[15px]", one.state === "missing" && !can ? "text-club-due" : "text-club-soft", can && "font-semibold text-club-ink")}>
                      {licenceNote(one, ended)}
                      {one.lacks.length && one.toldOn === today ? ". Avisada hoy" : ""}
                    </span>
                  </span>
                  <ClubIcon name="siguiente" className="shrink-0 -rotate-90" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-5 text-club-soft">{tab === "missing" ? "No falta ninguna." : tab === "requested" ? "No hay ninguna pedida sin llegar." : "Todavía no la tiene nadie."}</p>
      )}

      <dl className="mt-6 grid max-w-[760px] gap-2 sm:grid-cols-2">
        {([["Cobrado a las familias", totals.collectedCents, totals.familyCents], ["Pedido a la federación", totals.requestedCents, totals.federationCents]] as const).map(([label, part, whole]) => (
          <div key={label} className="rounded-[18px] bg-club-fill px-4 py-3.5">
            <dt>{label}</dt>
            <dd>
              <b className="block font-club-display text-[23px] font-bold leading-tight">{money(part, currency)}</b>
              <span className="text-[15px] text-club-soft">de {money(whole, currency)}</span>
            </dd>
          </div>
        ))}
      </dl>
      {readOnly ? null : (
        <p className="mt-5">
          <Link href={at({ preparar: "1" })} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
            Añadir más licencias
          </Link>
        </p>
      )}

      <ClubDialog open={open !== null} onClose={() => setOpenId(null)} label={open ? `Licencia de ${open.name}` : "Licencia"} className="m-auto max-h-[calc(100dvh-24px)]">
        {open ? (
          <LicenceSheet
            key={open.id}
            organizationId={organizationId}
            one={open}
            currency={currency}
            group={groupOf(open)}
            readOnly={readOnly}
            onClose={() => setOpenId(null)}
            onChanged={(values, text, close) => {
              change([open.id], values, text);
              if (close) setOpenId(null);
            }}
            onStale={(text) => {
              setOpenId(null);
              setSaid(text);
              router.refresh();
            }}
          />
        ) : null}
      </ClubDialog>
      <ClubDialog open={telling} onClose={() => setTelling(false)} label="Avisar a las familias" className="m-auto max-h-[calc(100dvh-24px)]">
        {telling ? (
          <TellFamilies
            organizationId={organizationId}
            book={book}
            messages={messages}
            canTell={canTell}
            toldToday={toldToday}
            onClose={() => setTelling(false)}
            onTold={(ids, text) => {
              setLines((all) => all.map((one) => (ids.includes(one.id) ? { ...one, toldOn: today } : one)));
              if (!text) return;
              setSaid(text);
              // Those who have to be told by hand are still there.
              if (toTell.every(({ licenceIds }) => licenceIds.every((id) => ids.includes(id)))) setTelling(false);
              router.refresh();
            }}
          />
        ) : null}
      </ClubDialog>
    </>
  );
}

function Face({ one, group }: { one: Licence; group?: LicenceGroup }) {
  return group ? (
    <Leotard look={group.look} name={one.name} className="w-9 shrink-0" />
  ) : (
    <span aria-hidden="true" className="grid h-10 w-9 shrink-0 place-items-center rounded-xl bg-club-ink font-club-display font-bold text-club-bg">
      {one.holder === "club" ? "C" : one.givenName.charAt(0).toLocaleUpperCase("es")}
    </span>
  );
}

/** «¿Cuáles has pedido?»: those that were ready are marked, and another one can go too: some clubs pay it in advance. */
function Asked({
  organizationId,
  lines,
  currency,
  face,
  title,
  onBack,
  onAsked,
  onStale,
}: {
  organizationId: string;
  lines: Licence[];
  currency: string;
  face: (one: Licence) => React.ReactNode;
  title: React.RefObject<HTMLHeadingElement>;
  onBack: () => void;
  onAsked: (ids: string[], cents: number) => void;
  onStale: (say: string) => void;
}) {
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set(lines.filter(isReady).map(({ id }) => id)));
  const { busy, again, held, error, send } = useSend();
  // As they were when she came: marking one does not move it.
  const [first] = useState(() => new Set(lines.filter(isReady).map(({ id }) => id)));
  const going = lines.filter(({ id }) => marked.has(id));
  const cents = going.reduce((sum, one) => sum + one.federationCents, 0);
  const row = (one: Licence) => (
    <li key={one.id} className="border-t border-club-line first:border-0">
      <label className="flex min-h-[68px] cursor-pointer items-center gap-3.5 py-2.5">
        {face(one)}
        <span className="min-w-0 flex-1">
          <b className="block break-words font-semibold leading-snug">{one.name}</b>
          <span className={cn("block break-words text-[15px]", isReady(one) ? "text-club-soft" : "text-club-due")}>{isReady(one) ? money(one.federationCents, currency) : licenceNote(one)}</span>
        </span>
        <input
          type="checkbox"
          checked={marked.has(one.id)}
          disabled={held}
          onChange={() =>
            setMarked((now) => {
              const after = new Set(now);
              if (!after.delete(one.id)) after.add(one.id);
              return after;
            })
          }
          className="h-7 w-7 shrink-0 accent-[var(--club-go)]"
        />
      </label>
    </li>
  );
  const rest = lines.filter(({ id }) => !first.has(id));
  return (
    <>
      <p className="mb-2">
        <button type="button" disabled={busy} onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center font-semibold text-club-soft hover:text-club-ink">
          Volver
        </button>
      </p>
      <h1 ref={title} tabIndex={-1} className="mb-3 text-[31px] font-bold outline-none lg:text-[40px]">
        ¿Cuáles has pedido?
      </h1>
      <form
        className="grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!going.length) return;
          void send(
            { url: API, method: "PATCH", body: { organizationId, ids: going.map(({ id }) => id), change: { from: "missing", to: "requested" } }, name: "club-licence" },
            () => onAsked(going.map(({ id }) => id), cents),
            (cause) => (cause.problem?.kind === "quote-stale" ? onStale(cause.message) : undefined)
          );
        }}
      >
        <ul>{lines.filter(({ id }) => first.has(id)).map(row)}</ul>
        {rest.length ? (
          <section>
            <h2 className="mb-1 text-[21px] font-bold">A {rest.length === 1 ? "esta le" : "estas les"} falta algo</h2>
            <ul>{rest.map(row)}</ul>
          </section>
        ) : null}
        <div className="bottom-[calc(var(--club-tabs-height,0px)+10px)] z-20 grid gap-2.5 rounded-[20px] bg-club-bg p-4 shadow-[0_0_0_1px_var(--club-line),0_8px_30px_#0b0d2026] [@media(min-height:36rem)]:sticky">
          <p className="flex flex-wrap items-baseline justify-between gap-x-4">
            {count(going.length, "licencia", "licencias")} <b className="font-club-display text-[21px] font-bold">{money(cents, currency)}</b>
          </p>
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
            </p>
          ) : null}
          <ClubButton type="submit" aria-disabled={busy || !going.length}>
            {busy ? "Guardando…" : again ? "Volver a intentarlo" : going.length ? `Apuntar ${count(going.length, "pedida", "pedidas")}` : "Marca alguna"}
          </ClubButton>
        </div>
      </form>
    </>
  );
}
