import Link from "next/link";

import {
  FamilyAutomaticPaymentCard,
  type FamilyAutomaticPaymentCards,
} from "@/components/family-portal/FamilyAutomaticPaymentCard";
import { FamilyConfirmPaymentButton } from "@/components/family-portal/FamilyConfirmPaymentButton";
import { familyReceiptPath } from "@/modules/family-collection/domain/family-receipt";
import type { FeeOwners } from "@/modules/family-portal/application/family-home";
import type { FamilyAcademyFees, FamilyFee } from "@/modules/family-portal/application/family-portal-reads";
import {
  familyAutomaticFeeText,
  familyCardCollectionMode,
  type FamilyAutomaticCollectionModes,
  type FamilyAutomaticFeeStatuses,
} from "@/modules/family-portal/domain/family-portal-presentation";

import { monthName } from "../fees/amounts";
import type { FamilyDiscount } from "@/modules/sister-discount/application/family-sister-discount";
import { percentText } from "@/modules/sister-discount/domain/sister-discount";
import type { FamilyInstalments } from "@/modules/season-fees/application/family-instalments";

import { EmptyStage, StageHeader } from "../EmptyStage";
import { joinNames, money } from "../gymnasts/facts";
import { dayOf, feeName, firstName, isLate, shortDay, totals } from "./words";

interface FamilyFeesProps {
  academies: FamilyAcademyFees[];
  owners: FeeOwners;
  automaticPayments: FamilyAutomaticPaymentCards;
  automaticCollection: FamilyAutomaticFeeStatuses;
  automaticCollectionModes: FamilyAutomaticCollectionModes;
  sepaCollectsAutomatically: boolean;
  receiptLinks: Record<string, string>;
  /** Of the course and still to come, by academy. */
  coming?: Record<string, FamilyInstalments[]>;
  /** Who pays less for being a sister, by academy. */
  discounts?: Record<string, FamilyDiscount[]>;
  now: Date;
}

/** What is left to pay, first. What each account sees is decided by the read. */
export function FamilyFees(props: FamilyFeesProps) {
  const { academies, automaticPayments } = props;
  const owed = totals(academies.flatMap(({ fees }) => fees));
  const any = academies.some(({ fees }) => fees.length);
  const automatic = academies.some(({ organizationId }) => automaticPayments[organizationId]?.length);
  const title = owed.length
    ? `Quedan ${owed.map(({ currency, cents }) => money(cents, currency)).join(" y ")} por pagar`
    : any
      ? "Está todo pagado"
      : academies.length
        ? "Todavía no hay cuotas"
        : "Las cuotas";
  const detail = automatic
    ? "Se pagan en el club o, si quieres, con el pago automático de aquí abajo."
    : academies.length
      ? "Se pagan en el club, no desde aquí."
      : "Solo las ve quien las paga. Si eres tú, dilo en el club para que te las enseñen.";
  return (
    <>
      <div className="mb-8 mt-4 lg:mb-10">
        {any || automatic ? (
          <StageHeader of="cobros" title={title}>
            <p className="mt-2 max-w-[34ch] text-lg leading-snug">{detail}</p>
          </StageHeader>
        ) : (
          <EmptyStage of="cobros" as="h1" title={title}>
            <p>{detail}</p>
          </EmptyStage>
        )}
      </div>
      <div className="grid max-w-[760px] gap-12">
        {academies.map((academy) => (
          <Academy key={academy.organizationId} {...props} academy={academy} />
        ))}
      </div>
    </>
  );
}

function Academy({ academy, ...props }: FamilyFeesProps & { academy: FamilyAcademyFees }) {
  const { organizationId, organizationName, timezone, fees } = academy;
  const named = props.academies.length > 1;
  // The oldest one first: it is the one to pay before the others.
  const open = fees.filter(({ pendingCents }) => pendingCents > 0).reverse();
  const paid = fees.filter(({ pendingCents }) => pendingCents <= 0);
  const list = (items: FamilyFee[]) => (
    <ul>
      {items.map((fee) => (
        <Fee key={fee.invoiceId} {...props} fee={fee} academy={academy} />
      ))}
    </ul>
  );
  return (
    <section aria-label={named ? organizationName : "Cuotas"}>
      {named ? <h2 className="mb-2 break-words text-2xl font-bold">{organizationName}</h2> : null}
      {named && !fees.length ? <p className="text-club-soft">Todavía no hay ninguna.</p> : null}
      {props.discounts?.[organizationId]?.length ? (
        <p className="mb-3 rounded-2xl bg-club-fill px-4 py-3.5">
          <b className="font-semibold">Descuento por hermanas:</b>{" "}
          {joinNames(props.discounts[organizationId]!.map(({ name, percentOff }) => `${firstName(name)} paga un ${percentText(percentOff)}\u00a0% menos`))}
          {props.discounts[organizationId]![0]!.from ? ` desde ${monthName(`${props.discounts[organizationId]![0]!.from}-01`)}.` : ". Ya está quitado de su cuota."}
        </p>
      ) : null}
      {open.length ? list(open) : null}
      {paid.length ? (
        <details open={!open.length} className="mt-2">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
            Las que ya están pagadas ({paid.length})
          </summary>
          {list(paid)}
        </details>
      ) : null}
      {(props.coming?.[organizationId] ?? []).map((girl) => (
        <Coming key={`${girl.athleteId}:${girl.season}`} girl={girl} now={props.now} />
      ))}
      {(props.automaticPayments[organizationId] ?? []).map((card) => (
        <div key={card.familyId} className="mt-6">
          <FamilyAutomaticPaymentCard
            organizationId={organizationId}
            familyId={card.familyId}
            timezone={timezone}
            state={card.state}
            automaticCollection={familyCardCollectionMode(
              props.automaticCollectionModes,
              organizationId,
              card.familyId
            )}
            sepaCollectsAutomatically={props.sepaCollectsAutomatically}
          />
        </div>
      ))}
    </section>
  );
}

/** Said beforehand, so that nobody is surprised in March. It is not owed yet and it is in no total. */
function Coming({ girl: { athleteId, name, season, currency, coming }, now }: { girl: FamilyInstalments; now: Date }) {
  const id = `plazos-${athleteId}-${season}`;
  return (
    <section aria-labelledby={id} className="mt-8">
      <h3 id={id} className="text-2xl font-bold">
        {coming.length === 1 ? "El próximo plazo" : "Los próximos plazos"} de {firstName(name)}
      </h3>
      <p className="text-club-soft">Del curso {season}. Todavía no hay que {coming.length === 1 ? "pagarlo" : "pagarlos"}.</p>
      <ul className="mt-1">
        {coming.map(({ at, of, dueOn, cents }) => (
          <li key={at} className="flex items-start justify-between gap-4 border-t border-club-line py-3.5 first:border-0">
            <p className="min-w-0">
              <b className="block text-lg font-semibold leading-snug">El {shortDay(dueOn, now)}</b>
              <span className="text-club-soft">
                Plazo {at + 1} de {of}
              </span>
            </p>
            <b className="shrink-0 font-club-display text-2xl font-bold tabular-nums text-club-soft">{money(cents, currency)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Fee({
  fee,
  academy: { organizationId, timezone },
  owners,
  automaticCollection,
  receiptLinks,
  now,
}: FamilyFeesProps & { fee: FamilyFee; academy: FamilyAcademyFees }) {
  const automatic = automaticCollection[fee.invoiceId];
  const receipt = receiptLinks[fee.invoiceId];
  const open = fee.pendingCents > 0;
  const late = isLate(fee, timezone, now);
  const due = shortDay(dayOf(fee.dueAt, timezone), now);
  const whose = owners[fee.invoiceId] ?? [];
  const name = `${feeName(fee, now)}${whose.length ? ` de ${joinNames(whose.map(firstName))}` : ""}`;
  return (
    <li className="border-t border-club-line py-3.5 first:border-0">
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0">
          <b className="block break-words text-lg font-semibold leading-snug">{name}</b>
          <span className={late ? "font-semibold text-club-due" : "text-club-soft"}>
            {!open ? "Pagada" : late ? `Venció el ${due}` : `Hasta el ${due}`}
            {open && fee.paidCents > 0
              ? `. Ya hay pagados ${money(fee.paidCents, fee.currency)} de ${money(fee.totalCents, fee.currency)}`
              : ""}
            {fee.refundedCents > 0 ? `. Te han devuelto ${money(fee.refundedCents, fee.currency)}` : ""}
          </span>
        </p>
        <b className="shrink-0 font-club-display text-2xl font-bold tabular-nums">
          {money(open ? fee.pendingCents : fee.totalCents, fee.currency)}
        </b>
      </div>
      {automatic?.kind === "action_required" ? (
        <FamilyConfirmPaymentButton
          organizationId={organizationId}
          invoiceId={fee.invoiceId}
          deadline={automatic.deadline}
        />
      ) : automatic ? (
        <p className={automatic.kind === "not_collected" ? "mt-1 font-semibold text-club-due" : "mt-1 text-club-soft"}>
          {familyAutomaticFeeText(automatic)}
        </p>
      ) : null}
      {receipt ? (
        <Link
          href={familyReceiptPath(receipt)}
          aria-label={`Ver el justificante de ${name}`}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Ver el justificante
        </Link>
      ) : null}
    </li>
  );
}
