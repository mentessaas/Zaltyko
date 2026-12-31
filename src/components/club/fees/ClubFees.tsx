"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { clubHrefAt } from "@/modules/demo/demo-routes";
import type { FeeAthlete, MonthFees, PaidFamily, PaidFees } from "@/modules/owner-directory/application/club-fees";
import type { FamilyPendingFees, PendingFees } from "@/modules/owner-directory/application/pending-fees";
import type { ExtraThing } from "@/modules/extra-charges/application/extra-charges";
import type { JoinedWithout as Joined } from "@/modules/extra-charges/domain/extra-charge";
import type { ReminderSkipReason } from "@/modules/payment-reminders/domain/reminder-policy";

import { ClubIcon } from "../ClubIcon";
import { EmptyStage } from "../EmptyStage";
import { ClubNotice } from "../ClubNotice";
import { ClubButton, Segmented } from "../controls";
import { groupVars, Leotard } from "../Leotard";
import { joinNames, longDay, money, whatsappHref } from "../gymnasts/facts";
import { askedOf, monthName } from "./amounts";
import type { FeeFilters } from "./ClubFeesScreen";
import { isThing, ThingTiles, UndoThing } from "./ExtraThings";
import { JoinedWithout } from "./JoinedWithout";
import { PayForm } from "./PayForm";
import { RemindForm } from "./RemindForm";
import { WrittenPayments } from "./WrittenPayments";

export interface FeeReminder {
  can: boolean;
  why: ReminderSkipReason | null;
  last: string | null;
}

export interface FeeReminders {
  of: Record<string, FeeReminder>;
  /** A big club has more than were read: of the rest the message itself says whether it can be sent. */
  more: boolean;
}

export interface FeeGroup {
  groupId: string;
  name: string;
  look: LeotardLook;
}

export interface ClubFeesProps {
  organizationId: string;
  locationId: string | null;
  /** To choose from, when there are several. */
  sites: Array<{ id: string; name: string }>;
  allSites: boolean;
  filters: FeeFilters;
  pending: PendingFees;
  paid: PaidFees;
  month: MonthFees;
  groups: FeeGroup[];
  reminders: FeeReminders | null;
  /** Telephone of who pays, by family: to remind by WhatsApp. */
  phones?: Readonly<Record<string, string>>;
  clubName?: string;
  /** Each group can have its fee: there is a screen for it. */
  groupFees?: boolean;
  /** What has been charged besides the month; null where it is not offered. */
  /** Every group pays by the course and none of its instalments falls in this month: the month of the next one. */
  season?: { next: string | null };
  things?: ExtraThing[] | null;
  /** Who has come in lately without the enrolment. */
  joined?: Joined[];
  today: string;
  timezone: string;
  /** What was written by hand can be seen and taken back. Not in the demo. */
  canUndo?: boolean;
}

const sum = <T,>(items: readonly T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0);
/** Different currencies are never added together. */
const amounts = (items: ReadonlyArray<{ currency: string; cents: number }>) =>
  joinNames(items.map(({ cents, currency }) => money(cents, currency)));

function athletesOf(family: FamilyPendingFees): FeeAthlete[] {
  const found = new Map<string, FeeAthlete>();
  for (const { athleteId, athleteName, groupIds } of family.charges) {
    if (athleteId && !found.has(athleteId)) found.set(athleteId, { athleteId, name: athleteName ?? "", groupIds });
  }
  return [...found.values()];
}

/** «Cuota de enero: 112 €» and «Matrícula 2026-27: 40 €», when a family owes more than the month. */
function conceptsOf(family: FamilyPendingFees): string[] {
  if (!family.charges.some(({ name }) => name)) return [];
  const sums = new Map<string, number>();
  for (const { name, servicePeriodStart, outstandingCents } of family.charges) {
    const what = name ?? `Cuota de ${monthName(servicePeriodStart)}`;
    sums.set(what, (sums.get(what) ?? 0) + Number(outstandingCents));
  }
  return [...sums].map(([what, cents]) => (sums.size > 1 ? `${what}: ${money(cents, family.currency)}` : what));
}

/** What to say to a family: what is late when something is, and otherwise all that it owes. */
export function reminderText(family: FamilyPendingFees, { clubName, timezone }: { clubName?: string; timezone: string }): string {
  const who = family.payerName?.trim().split(/\s+/)[0];
  const late = family.charges.some(({ overdue }) => overdue);
  const charges = late ? family.charges.filter(({ overdue }) => overdue) : family.charges;
  const what = [...new Set(charges.map(({ name, servicePeriodStart }) => (name ? `«${name}»` : `la cuota de ${monthName(servicePeriodStart)}`)))];
  const girls = joinNames([...new Map(charges.flatMap(({ athleteId, athleteName }) => (athleteId && athleteName ? [[athleteId, athleteName] as const] : []))).values()]);
  // The last moment of that day, at the site.
  const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: timezone }).format(new Date(charges.map(({ dueAt }) => dueAt).sort()[0]!));
  return [
    `Hola${who ? `, ${who}` : ""}.${clubName ? ` Te escribimos de ${clubName}.` : ""}`,
    `${late ? "Queda pendiente" : "Te recordamos"} ${joinNames(what)}${girls ? ` de ${girls}` : ""}: ${money(sum(charges, ({ outstandingCents }) => Number(outstandingCents)), family.currency)}.`,
    late ? `Se podía pagar hasta el ${day}.` : `Se puede pagar hasta el ${day}.`,
    "Si ya lo has pagado, no hagas caso de este mensaje. ¡Gracias!",
  ].join(" ");
}

/** What is missing to remind the family, which is put right in the record of the gymnast. */
function missing(charges: FamilyPendingFees["charges"], { of: reminders }: FeeReminders): string | null {
  const why = new Set(charges.map(({ chargeId }) => reminders[chargeId]?.why));
  if (why.has("no_email")) return "Falta su teléfono o su correo para recordarle";
  return why.has("no_payer") ? "Falta decir quién paga" : null;
}

/** Why the family cannot be reminded now, in one short line. */
function reminderNote(charges: FamilyPendingFees["charges"], { of: reminders }: FeeReminders, timezone: string): string | null {
  const states = charges.flatMap(({ chargeId }) => reminders[chargeId] ?? []);
  const last = states
    .flatMap(({ last: at }) => at ?? [])
    .sort()
    .at(-1);
  if (states.some(({ why }) => why === "recently_reminded") && last) return `Recordado el ${longDay(last, timezone)}`;
  if (states.some(({ why }) => why === "automatic_collection")) return "Se cobra sola";
  if (states.some(({ why }) => why === "in_progress")) return "Se está enviando";
  return null;
}

export function ClubFees(props: ClubFeesProps) {
  const { organizationId, locationId, sites, allSites, filters, pending, paid, month, groups, reminders, today } =
    props;
  const router = useRouter();
  const pathname = usePathname();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const [going, start] = useTransition();
  const [open, setOpen] = useState<{ key: string; what: "pay" | "remind" | "paid" } | null>(null);
  const [said, setSaid] = useState("");
  const [saving, setSaving] = useState(false);
  /** Asked for from her record: Next changes the address without the browser's own jump. */
  const [target, setTarget] = useState("");
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id.startsWith("familia-")) return;
    setTarget(id);
    document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, []);
  const status = useRef<HTMLParagraphElement>(null);
  // The «+» of the header is also here, and what it writes is owed.
  useEffect(() => {
    const again = () => router.refresh();
    window.addEventListener(GYMNASTS_CHANGED, again);
    return () => window.removeEventListener(GYMNASTS_CHANGED, again);
  }, [router]);

  const address = (change: Partial<FeeFilters> & { locationId?: string | null } = {}) => {
    const next = { ...filters, pages: 1, ...change };
    const query = new URLSearchParams({ organizationId });
    const site = change.locationId === undefined ? locationId : change.locationId;
    if (site) query.set("locationId", site);
    if (next.groupId) query.set("groupId", next.groupId);
    if (next.paid) query.set("ver", "pagadas");
    if (next.thing) query.set("cosa", next.thing === "month" ? "mes" : `${next.thing.kind}.${next.thing.name}`);
    if (next.pages > 1) query.set("paginas", String(next.pages));
    return query;
  };
  const go = (change: Partial<FeeFilters>) => {
    if (saving) return;
    setOpen(null);
    start(() => router.push(clubHrefAt(pathname, `/owner/payments?${address(change)}`), { scroll: false }));
  };
  const finish = (text: string) => {
    setOpen(null);
    setSaid(text);
    router.refresh();
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };

  const nameOf = monthName(month.month);
  const left = pending.totals.map(({ currency, outstandingCents }) => ({ currency, cents: Number(outstandingCents) }));
  const billed = month.totals.filter(({ billedCents }) => Number(billedCents) > 0);
  const ahead = month.ahead ? monthName(month.ahead) : null;
  const invoices = new URLSearchParams({ organizationId, ...(locationId ? { locationId } : {}) });
  const collected = billed.length ? nameOf : ahead;
  /** Everybody pays by the course and nothing falls in this month: there is nothing to prepare. */
  const quiet = props.season && !billed.length && !ahead ? (props.season.next ? `El próximo plazo del curso es en ${monthName(`${props.season.next}-01`)}.` : "Este curso no quedan más plazos.") : null;
  const title = left.length
    ? `Faltan ${amounts(left)} por cobrar`
    : collected
      ? `${collected.charAt(0).toUpperCase()}${collected.slice(1)} está cobrado`
      : quiet
        ? "Nadie debe nada"
        : `Todavía no hay cuotas de ${nameOf}`;
  const tiles = groups
    .map((group) => {
      const mine = month.groups.filter(({ groupId }) => groupId === group.groupId);
      const owed = mine
        .map(({ currency, outstandingCents }) => ({ currency, cents: Number(outstandingCents) }))
        .filter(({ cents }) => cents > 0);
      const charges = sum(mine, (item) => item.charges);
      return { ...group, owed, charges, done: charges ? sum(mine, (item) => item.paid) / charges : 0 };
    })
    .filter(({ charges, owed, groupId }) => charges || owed.length || groupId === filters.groupId)
    .sort((one, other) => sum(other.owed, ({ cents }) => cents) - sum(one.owed, ({ cents }) => cents));
  const things = props.things ?? [];
  const chosen = things.find((thing) => isThing(filters.thing ?? null, thing)) ?? null;
  /** What is still owed of the months: everything but the things. */
  const ofMonths = left.flatMap(({ currency, cents }) => {
    const rest = cents - sum(things.filter((thing) => thing.currency === currency), ({ outstandingCents }) => outstandingCents);
    return rest > 0 ? [{ currency, cents: rest }] : [];
  });
  const list: Array<FamilyPendingFees | PaidFamily> = filters.paid ? paid.items : pending.items;
  const total = filters.paid ? paid.total : pending.total;

  return (
    <>
      <div className="mb-3.5 lg:mb-[22px]">
        <h1 className="text-[31px] font-bold lg:text-[40px]">{title}</h1>
        {billed.length ? (
          <p className="mt-1.5 text-club-soft">
            De las cuotas de {nameOf},{" "}
            {joinNames(
              billed.map(
                (item) =>
                  `${money(Number(item.collectedCents), item.currency)} cobrados de ${money(Number(item.billedCents), item.currency)}`
              )
            )}
          </p>
        ) : ahead ? (
          <p className="mt-1.5 text-club-soft">Ya están preparadas las cuotas de {ahead}.</p>
        ) : quiet ? (
          <p className="mt-1.5 text-club-soft">{quiet}</p>
        ) : left.length ? (
          <p className="mt-1.5 text-club-soft">Todavía no hay cuotas de {nameOf}</p>
        ) : null}
      </div>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>

      {sites.length ? (
        <nav aria-label="Sede" className="mb-3.5 flex flex-wrap gap-1.5">
          {[...(allSites ? [{ id: null, name: "Todas las sedes" }] : []), ...sites].map((site) => (
            <Link
              key={site.id ?? "all"}
              href={`/owner/payments?${address({ locationId: site.id, groupId: undefined })}`}
              aria-current={site.id === locationId ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
            >
              {site.name}
            </Link>
          ))}
        </nav>
      ) : null}

      {quiet ? null : !billed.length && !left.length && !ahead && !readOnly && !filters.paid ? (
        <EmptyStage
          of="cobros"
          title="Prepáralas de una vez"
          className="mb-5"
          actions={
            <ClubButton asChild>
              <Link href={`/owner/monthly-invoices?${invoices}`}>Preparar las cuotas de {nameOf}</Link>
            </ClubButton>
          }
        >
          <p>Salen de lo que paga cada grupo y de quién está en sus clases. Aquí verás quién debe y desde cuándo.</p>
        </EmptyStage>
      ) : !billed.length && !ahead && !readOnly ? (
        <p className="mb-5">
          <ClubButton asChild tone={left.length ? "soft" : "go"}>
            <Link href={`/owner/monthly-invoices?${invoices}`}>Preparar las cuotas de {nameOf}</Link>
          </ClubButton>
        </p>
      ) : null}

      {props.things && !readOnly ? (
        <p className="mb-4">
          <ClubButton asChild tone={left.length || billed.length || ahead || quiet ? "go" : "soft"} className="max-sm:w-full">
            <Link href={`/owner/payments?${invoices}&vista=cobrar`}>Cobrar otra cosa</Link>
          </ClubButton>
        </p>
      ) : null}
      {props.joined && !readOnly ? (
        <JoinedWithout
          organizationId={organizationId}
          locationId={locationId}
          girls={props.joined}
          groups={groups}
          allHref={`/owner/payments?${invoices}&vista=cobrar&que=enrolment`}
          hidden={Boolean(filters.thing || filters.paid || filters.groupId)}
          onChanged={() => router.refresh()}
        />
      ) : null}
      {things.length ? <ThingTiles things={things} month={ofMonths.length ? amounts(ofMonths) : billed.length ? "Cobradas" : null} filter={filters.thing ?? null} onFilter={(thing) => go({ thing })} /> : null}
      {/* Beside its tile: with a whole club in the list, at the end nobody would find it. */}
      {chosen && chosen.paidFamilies < chosen.families && !readOnly && !filters.paid ? (
        <UndoThing
          key={`${chosen.kind}:${chosen.name}`}
          organizationId={organizationId}
          locationId={locationId}
          thing={chosen}
          onDone={(text) => {
            finish(text);
            go({ thing: null });
          }}
        />
      ) : null}

      {tiles.length > 1 || filters.groupId ? (
        <div
          role="group"
          aria-label="Filtrar por grupo"
          className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] lg:overflow-visible lg:px-0"
        >
          {tiles.map((group) => (
            <button
              key={group.groupId}
              type="button"
              aria-pressed={group.groupId === filters.groupId}
              onClick={() => go({ groupId: group.groupId === filters.groupId ? undefined : group.groupId })}
              style={groupVars(group.look)}
              className="relative flex min-h-[68px] shrink-0 items-center gap-3 overflow-clip rounded-2xl bg-club-fill px-3 pb-3.5 pt-2.5 text-left hover:bg-club-fill-2 club-mark aria-pressed:shadow-[inset_0_0_0_3px_var(--mark)]"
            >
              <Leotard look={group.look} className="w-9" />
              <span className="min-w-0">
                <b className="block truncate font-semibold">{group.name}</b>
                <span className="block text-[15px] text-club-soft">
                  {group.owed.length ? `Faltan ${amounts(group.owed)}` : "Completo"}
                </span>
              </span>
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-club-fill-2">
                <span className="block h-full bg-[var(--mark)]" style={{ width: `${group.done * 100}%` }} />
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {left.length || billed.length || ahead ? (
        <>
          <Segmented<"owe" | "paid">
            label="Mostrar"
            options={[
              { value: "owe", label: `Deben (${pending.total})` },
              { value: "paid", label: `Pagadas (${paid.total})` },
            ]}
            value={filters.paid ? "paid" : "owe"}
            onChange={(value) => go({ paid: value === "paid" })}
          />
          <ul aria-busy={going} className={cn("mt-2 transition-opacity", going && "opacity-55")}>
            {list.map((family) => {
              const key = `${family.familyId}:${family.currency}`;
              const owes = "charges" in family ? family : null;
              const children = owes ? athletesOf(owes) : (family as PaidFamily).athletes;
              const what = open?.key === key ? open.what : null;
              const name = family.payerName ?? "Sin pagador";
              const when = owes ? since(owes, props.timezone) : paidOn(family as PaidFamily, props.timezone);
              const remind =
                owes && reminders
                  ? owes.charges.filter(
                      ({ chargeId, overdue }) => reminders.of[chargeId]?.can ?? (reminders.more && overdue)
                    )
                  : [];
              // Who pays with an automatic charge is not asked for it, nor who may be: it has to be known.
              const byHand = Boolean(owes && reminders && owes.charges.every(({ chargeId }) => reminders.of[chargeId] && !["automatic_collection", "in_progress"].includes(reminders.of[chargeId]!.why ?? "")));
              const phone = owes && byHand ? props.phones?.[owes.familyId] : undefined;
              const whatsapp = owes && phone ? whatsappHref(phone, reminderText(owes, props)) : null;
              const lacks = owes && reminders && !remind.length && !whatsapp ? missing(owes.charges, reminders) : null;
              const note = owes && reminders && !remind.length ? reminderNote(owes.charges, reminders, props.timezone) : null;
              return (
                <li
                  key={key}
                  id={`familia-${family.familyId}`}
                  className={cn(
                    "border-t border-club-line py-3.5 first:border-0",
                    target === `familia-${family.familyId}` &&
                      "-mx-3 rounded-2xl border-0 px-3 shadow-[inset_0_0_0_2px_var(--club-line)]"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 lg:gap-x-4">
                    <span className="flex w-14 shrink-0">
                      {children.slice(0, 3).map((child, index) => {
                        const group = groups.find(({ groupId }) => child.groupIds.includes(groupId));
                        return group ? (
                          <Leotard
                            key={child.athleteId}
                            look={group.look}
                            name={child.name}
                            className={cn(index && "-ml-7")}
                          />
                        ) : (
                          <span
                            key={child.athleteId}
                            className="grid h-10 w-10 place-items-center rounded-full bg-club-fill text-club-soft"
                          >
                            <ClubIcon name="gimnastas" />
                          </span>
                        );
                      })}
                    </span>
                    <p className="min-w-0 flex-1">
                      <b className="block break-words text-[17px] font-semibold leading-snug">{name}</b>
                      <span className="block break-words text-[15px] text-club-soft">
                        {children.length ? joinNames(children.map((child) => child.name)) : "Otros gastos"}
                      </span>
                      {owes && !chosen
                        ? conceptsOf(owes).map((what) => (
                            <span key={what} className="block break-words text-[15px]">
                              {what}
                            </span>
                          ))
                        : null}
                      <span className="block text-[15px] text-club-soft lg:hidden">{when}</span>
                      {note ? <span className="block text-[15px] text-club-soft">{note}</span> : null}
                      {props.canUndo && owes ? (
                        <button
                          type="button"
                          disabled={saving}
                          aria-expanded={what === "paid"}
                          aria-label={`Ver los pagos de ${name}`}
                          onClick={() => setOpen(what === "paid" ? null : { key, what: "paid" })}
                          className="-my-2 mr-4 inline-flex min-h-11 items-center text-[15px] text-club-soft underline underline-offset-4 hover:text-club-ink"
                        >
                          Ver pagos
                        </button>
                      ) : null}
                      {lacks && children[0] ? (
                        <Link
                          href={`/owner/athletes?${new URLSearchParams({ organizationId, athleteId: children[0].athleteId })}`}
                          className="-my-2 inline-flex min-h-11 items-center text-[15px] text-club-soft underline underline-offset-4 hover:text-club-ink"
                        >
                          {lacks}
                        </Link>
                      ) : null}
                    </p>
                    <p className="shrink-0 self-start text-right lg:self-auto">
                      <b
                        className={cn(
                          "block font-club-display text-[21px] font-bold",
                          owes && Number(owes.overdueCents) > 0 && "text-club-due"
                        )}
                      >
                        {money(owes ? askedOf(owes) : Number((family as PaidFamily).paidCents), family.currency)}
                      </b>
                      <span className="hidden text-[15px] text-club-soft lg:block">{when}</span>
                    </p>
                    {props.canUndo && !owes ? (
                      <div className="flex w-full justify-end lg:w-[252px]">
                        <ClubButton
                          tone="ghost"
                          disabled={saving}
                          aria-expanded={what === "paid"}
                          aria-label={`Ver los pagos de ${name}`}
                          onClick={() => setOpen(what === "paid" ? null : { key, what: "paid" })}
                        >
                          Ver pagos
                        </ClubButton>
                      </div>
                    ) : null}
                    {owes && !readOnly ? (
                      <div className="flex w-full justify-end gap-1 lg:w-[252px]">
                        {remind.length || whatsapp ? (
                          <ClubButton
                            tone="ghost"
                            className="lg:flex-none"
                            disabled={saving}
                            aria-expanded={what === "remind"}
                            aria-label={`Recordar a ${name}`}
                            onClick={() => setOpen(what === "remind" ? null : { key, what: "remind" })}
                          >
                            Recordar
                          </ClubButton>
                        ) : null}
                        <ClubButton
                          tone="soft"
                          className="lg:flex-none"
                          disabled={saving}
                          aria-expanded={what === "pay"}
                          aria-label={`Ya ha pagado ${name}`}
                          onClick={() => setOpen(what === "pay" ? null : { key, what: "pay" })}
                        >
                          Ya ha pagado
                        </ClubButton>
                      </div>
                    ) : null}
                  </div>
                  {owes && what === "pay" ? (
                    <PayForm
                      organizationId={organizationId}
                      family={owes}
                      today={today}
                      timezone={props.timezone}
                      onCancel={() => {
                        setOpen(null);
                        router.refresh();
                      }}
                      onStale={() => router.refresh()}
                      onBusy={setSaving}
                      onPaid={(cents, rest) => {
                        finish(
                          `Pago de ${name} guardado: ${money(cents, owes.currency)}.${rest > 0 ? ` Quedan ${money(rest, owes.currency)}.` : ""}`
                        );
                      }}
                    />
                  ) : null}
                  {what === "paid" ? (
                    <WrittenPayments
                      organizationId={organizationId}
                      timezone={props.timezone}
                      locationId={locationId}
                      familyId={family.familyId}
                      readOnly={readOnly}
                      onBusy={setSaving}
                      onClose={() => {
                        setOpen(null);
                        router.refresh();
                      }}
                      onUndone={finish}
                    />
                  ) : null}
                  {owes && what === "remind" ? (
                    <RemindForm
                      organizationId={organizationId}
                      locationId={locationId}
                      chargeIds={remind.map(({ chargeId }) => chargeId)}
                      name={name}
                      whatsapp={whatsapp ? { href: whatsapp, text: reminderText(owes, props) } : null}
                      settingsHref={`/owner/payments?${address()}&vista=detalle`}
                      onCancel={() => setOpen(null)}
                      onSent={(who) => finish(`Recordatorio enviado a ${who}.`)}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {list.length === 0 ? (
            <p className="py-5 text-club-soft">
              {filters.paid
                ? filters.groupId
                  ? "En este grupo todavía no ha terminado de pagar nadie."
                  : "Todavía no ha terminado de pagar nadie."
                : filters.groupId
                  ? "En este grupo nadie debe nada."
                  : "Nadie debe nada."}
            </p>
          ) : null}
          {list.length < total ? (
            <ClubButton
              tone="soft"
              className="mt-4 w-full"
              aria-disabled={going}
              onClick={() => (going ? undefined : go({ pages: filters.pages + 1 }))}
            >
              {going ? "Cargando…" : `Ver más (quedan ${total - list.length})`}
            </ClubButton>
          ) : null}
        </>
      ) : null}

      <p className="mt-6 flex flex-wrap gap-x-6">
        {billed.length || ahead ? (
          <Link
            href={`/owner/monthly-invoices?${invoices}`}
            className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
          >
            Preparar más cuotas
          </Link>
        ) : null}
        {props.groupFees ? (
          <Link
            href={`/owner/payments?${invoices}&vista=cuotas`}
            className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
          >
            Cuánto paga cada grupo
          </Link>
        ) : null}
        <Link
          href={`/owner/payments?${address()}&vista=detalle`}
          className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
        >
          Avisos automáticos y más opciones
        </Link>
      </p>
    </>
  );
}

function since(family: FamilyPendingFees, timezone: string): string {
  const overdue = Number(family.overdueCents);
  const later = Number(family.outstandingCents) - overdue;
  const paid = Number(family.paidCents);
  return [
    overdue > 0 ? `Desde el ${longDay(family.oldestDueAt, timezone)}` : `Vence el ${longDay(family.oldestDueAt, timezone)}`,
    overdue > 0 && later > 0 ? `y ${money(later, family.currency)} más por vencer` : "",
    paid > 0 ? `ya ha pagado ${money(paid, family.currency)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

const paidOn = (family: PaidFamily, timezone: string) => (family.lastPaidAt ? `Pagada el ${longDay(family.lastPaidAt, timezone)}` : "Pagada");
