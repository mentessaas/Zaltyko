"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import { nameKey } from "@/modules/athlete-import/domain/athlete-import-rows";
import { forgetListFee, readListFees, type ListFees } from "@/lib/club-ui/list-fees";
import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";
import type { MonthlyFeeMember, MonthlyFeePreview, MonthlyFeeResult } from "@/modules/groups/domain/group-monthly-fee";
import type { Course } from "@/modules/club-rules/domain/course";
import { totalOf, type SeasonFee } from "@/modules/season-fees/domain/season-fee";
import type { GroupFeeLine, GroupFees as Fees } from "@/modules/owner-directory/application/group-fees";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { EmptyStage, StageHeader } from "../EmptyStage";
import { ClubButton } from "../controls";
import { joinNames, money } from "../gymnasts/facts";
import { Leotard } from "../Leotard";
import { amountText, monthName, parseAmount } from "./amounts";
import { SisterDiscount, type SisterDiscountProps } from "./SisterDiscount";
import { BackToMonth, chip, daysSaid, NUMBERS, SeasonFeeForm } from "./SeasonFeeForm";

export interface GroupFeesProps {
  organizationId: string;
  locationId: string | null;
  fees: Fees;
  /** Several sites: two groups may have the same name. */
  siteNames: Record<string, string>;
  /** The course in instalments, where it is offered: what each group has said, by its id. */
  /** Less for the sisters, where it is offered and to who runs the whole club. */
  sisters?: Pick<SisterDiscountProps, "kept" | "homes" | "from" | "enrolment">;
  season?: { course: Course; today: string; kept: Record<string, { seen: string; fee: SeasonFee | null }> };
}

const action = ({ fee, needsReview }: Pick<GroupFeeLine, "fee" | "needsReview">) => (!fee ? "Poner cuota" : needsReview ? "Revisar" : "Cambiar");

/** The amount of each group, one by one. Nothing here charges anybody. */
export function GroupFees({ organizationId, locationId, fees, siteNames, sisters, season }: GroupFeesProps) {
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState("");
  /** What her list said, read once here: the server does not know it. */
  const [listed, setListed] = useState<ListFees>({});
  useEffect(() => setListed(readListFees(organizationId)), [organizationId]);
  const fromList = (group: GroupFeeLine) =>
    group.fee ? [] : [...new Set((listed[nameKey(group.name)] ?? []).flatMap((text) => parseAmount(text, fees.currency) || []))].sort((a, b) => a - b);
  const status = useRef<HTMLParagraphElement>(null);
  const query = new URLSearchParams({ organizationId, ...(locationId ? { locationId } : {}) });
  const several = Object.keys(siteNames).length > 1;

  return (
    <>
      <p className="mb-2">
        <Link
          href={`/owner/payments?${query}`}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-club-soft hover:text-club-ink"
        >
          <ClubIcon name="siguiente" className="rotate-90" />
          Cobros
        </Link>
      </p>
      <div className="mb-5 lg:mb-7">
        <StageHeader of="cobros" title="Cuánto paga cada grupo">
          <p className="mt-2 max-w-[44ch] text-lg leading-snug">
            {season ? "Al mes, o el curso entero a plazos." : "La cuota de cada gimnasta al mes."} Aquí no se cobra nada: eso es al preparar las cuotas del mes.
          </p>
        </StageHeader>
      </div>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>
      {sisters && fees.groups.length ? (
        <SisterDiscount
          key={sisters.kept.seen ?? "none"}
          {...sisters}
          organizationId={organizationId}
          currency={fees.currency}
          readOnly={readOnly}
          onSaved={(text) => {
            setSaid(text);
            router.refresh();
            requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
          }}
        />
      ) : null}
      {fees.groups.length ? (
        <ul>
          {fees.groups.map((group) => {
            const bySeason = season?.kept[group.groupId]?.fee ?? null;
            const does = bySeason ? "Cambiar" : action(group);
            const saved = (text: string) => {
              forgetListFee(organizationId, nameKey(group.name));
              setListed(readListFees(organizationId));
              setOpen(null);
              setSaid(text);
              router.refresh();
              requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
            };
            const cancelled = (unsure: boolean) => {
              setOpen(null);
              // The answer was lost: it may be saved.
              if (unsure) router.refresh();
              document.getElementById(`cuota-${group.groupId}`)?.focus();
            };
            return (
            <li key={group.groupId} className="border-t border-club-line py-3.5 first:border-0">
              <div className="flex items-center gap-x-3 sm:gap-x-4">
                <Leotard look={group.look} className="w-11 shrink-0" />
                <p className="min-w-0 flex-1">
                  <b className="block break-words text-[17px] font-semibold leading-snug">{group.name}</b>
                  <span className="block text-[15px] text-club-soft">
                    {[
                      `${group.gymnasts} ${group.gymnasts === 1 ? "gimnasta" : "gimnastas"}`,
                      several ? siteNames[group.locationId] : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  {!bySeason && fromList(group).length ? (
                    <span className="block text-[15px] text-club-soft">En tu lista: {joinNames(fromList(group).map((cents) => money(cents, fees.currency)))}</span>
                  ) : null}
                  {!bySeason && group.needsReview ? (
                    <span className="block text-[15px] font-semibold">
                      Quien entre ahora no tendrá cuota. Vuelve a guardarla.
                    </span>
                  ) : null}
                </p>
                {bySeason ? (
                  <p className="shrink-0 text-right">
                    <b className="block font-club-display text-[21px] font-bold leading-tight">{money(totalOf(bySeason), bySeason.currency)}</b>
                    <span className="block text-[15px] text-club-soft">en {NUMBERS[bySeason.instalments.length]} plazos</span>
                  </p>
                ) : group.fee ? (
                  <p className="shrink-0 text-right">
                    <b className="block font-club-display text-[21px] font-bold leading-tight">
                      {money(group.fee.amountCents, group.fee.currency)}
                    </b>
                    <span className="block text-[15px] text-club-soft">al mes</span>
                  </p>
                ) : readOnly || !group.hasClasses ? (
                  <p className="shrink-0 text-club-soft">Sin cuota</p>
                ) : null}
                {readOnly ? null : group.hasClasses || season ? (
                  <ClubButton
                    id={`cuota-${group.groupId}`}
                    tone="soft"
                    className="px-4 sm:min-w-[136px]"
                    disabled={saving}
                    aria-expanded={open === group.groupId}
                    aria-label={`${does}: ${group.name}`}
                    onClick={() => {
                      setSaid("");
                      setOpen(open === group.groupId ? null : group.groupId);
                    }}
                  >
                    {does}
                  </ClubButton>
                ) : null}
              </div>
              {bySeason ? <p className="mt-1 text-[15px] text-club-soft sm:pl-[60px]">{daysSaid(bySeason)}</p> : null}
              {group.hasClasses || readOnly || season ? null : (
                <p className="text-[15px] text-club-soft">
                  {group.fee ? "Para cambiarla" : "Para ponerle cuota"},{" "}
                  <Link
                    href={`/owner/calendar?${query}`}
                    aria-label={`crea antes su clase: ${group.name}`}
                    className="inline-flex min-h-11 items-center font-semibold text-club-ink underline underline-offset-4"
                  >
                    crea antes su clase
                  </Link>
                </p>
              )}
              {open === group.groupId && !readOnly ? (
                <HowItPays
                  organizationId={organizationId}
                  group={group}
                  proposed={fromList(group).length === 1 ? fromList(group)[0] : undefined}
                  currency={fees.currency}
                  season={season}
                  calendarHref={`/owner/calendar?${query}`}
                  onBusy={setSaving}
                  onCancel={cancelled}
                  onSaved={saved}
                />
              ) : null}
            </li>
            );
          })}
        </ul>
      ) : (
        <EmptyStage
          of="cobros"
          title="Todavía no hay grupos"
          actions={
            <ClubButton asChild>
              <Link href={`/owner/club?${query}`}>Crear el primero</Link>
            </ClubButton>
          }
        >
          <p>Cada grupo tiene su cuota. Al crear el primero la pones aquí.</p>
        </EmptyStage>
      )}
    </>
  );
}

/** By the month, as always, or its course in instalments where that is offered. */
function HowItPays({ season, calendarHref, ...form }: Omit<Parameters<typeof FeeForm>[0], "currency"> & Pick<GroupFeesProps, "season"> & { currency: string; calendarHref: string }) {
  const { group } = form;
  const kept = season?.kept[group.groupId];
  const [by, setBy] = useState<"month" | "season">(kept?.fee ? "season" : "month");
  const monthly = <FeeForm {...form} currency={group.fee?.currency ?? form.currency} />;
  if (!season) return monthly;
  return (
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] bg-club-fill p-4 lg:p-5">
      <div role="group" aria-label={`Cómo paga ${group.name}`} className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={by === "month"} className={chip} onClick={() => setBy("month")}>Al mes</button>
        <button type="button" aria-pressed={by === "season"} className={chip} onClick={() => setBy("season")}>El curso, a plazos</button>
      </div>
      {by === "season" ? (
        <SeasonFeeForm
          organizationId={form.organizationId}
          group={{ groupId: group.groupId, name: group.name, monthlyCents: group.fee?.currency === form.currency ? group.fee.amountCents : null }}
          kept={kept}
          course={season.course}
          today={season.today}
          currency={form.currency}
          onBusy={form.onBusy}
          onCancel={() => form.onCancel(false)}
          onSaved={form.onSaved}
        />
      ) : kept?.fee ? (
        <BackToMonth organizationId={form.organizationId} group={group} seen={kept.seen} onBusy={form.onBusy} onSaved={form.onSaved} />
      ) : group.hasClasses ? (
        <div className="-m-4 -mt-7 lg:-m-5 lg:-mt-8">{monthly}</div>
      ) : (
        <p className="text-club-soft">
          Para ponerle cuota al mes,{" "}
          <Link href={calendarHref} aria-label={`crea antes su clase: ${group.name}`} className="inline-flex min-h-11 items-center font-semibold text-club-ink underline underline-offset-4">
            crea antes su clase
          </Link>
        </p>
      )}
    </div>
  );
}

/** The first month that is invoiced with a fee that starts that day: only whole months are (ADR-0034). */
export function firstMonth(from: string): string {
  const [year, month, day] = from.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, day === 1 ? month - 1 : month, 1)).toISOString().slice(0, 10);
}

/** What happens to each one, the same thing said once. */
export function feeEffects({
  members,
  amountCents,
  currency,
}: MonthlyFeePreview): Array<{ what: string; count: number; who: string }> {
  const now = money(amountCents, currency);
  const before = (cents: number | null) => (cents === null ? "" : money(cents, currency));
  const say = (member: MonthlyFeeMember): [what: string, name: string] => {
    const name = member.athleteName;
    if (member.change === "starts") return [`${now} desde ${monthName(firstMonth(member.from))}`, name];
    // Typed wrong and no invoice has gone out with it: put right at once.
    if (member.change === "corrected")
      return [
        `Corregida: ${now} desde ${monthName(firstMonth(member.from))}, y no ${before(member.currentAmountCents)}`,
        name,
      ];
    if (member.change === "changes") {
      const { alreadySet, from } = member;
      const since = `De ${before(alreadySet?.amountCents ?? member.currentAmountCents)} a ${now} desde ${monthName(firstMonth(from))}`;
      // An earlier change that has not started yet comes first.
      return [alreadySet ? `${since}, porque ${monthName(alreadySet.from)} ya estaba cambiado` : since, name];
    }
    if (member.reason === "same_fee") return [`Sin cambios: ya pagan ${now}`, name];
    const own = before(member.currentAmountCents);
    // With a fee already, and out of the classes of the group: it has to be changed in her own record.
    if (member.reason === "not_in_classes")
      return own
        ? ["No cambia: no están en sus clases y siguen con la suya", `${name} (${own})`]
        : ["Sin cuota todavía: no están en ninguna clase", name];
    return ["No cambia: ya tienen otra cuota", own ? `${name} (${own})` : name];
  };
  const found = new Map<string, string[]>();
  for (const [what, name] of members.map(say)) found.set(what, [...(found.get(what) ?? []), name]);
  const held = members.filter(({ classesWithoutFee }) => classesWithoutFee > 0).map(({ athleteName }) => athleteName);
  if (held.length) found.set("Su cuota no saldrá todavía: tienen otra clase sin cuota", held);
  return [...found].map(([what, names]) => ({ what, count: names.length, who: joinNames(names) }));
}

function FeeForm({
  organizationId,
  group,
  proposed,
  currency,
  onBusy,
  onCancel,
  onSaved,
}: {
  organizationId: string;
  group: GroupFeeLine;
  /** The only amount her list had for it. */
  proposed?: number;
  currency: string;
  onBusy: (busy: boolean) => void;
  onCancel: (unsure: boolean) => void;
  onSaved: (text: string) => void;
}) {
  const id = useId();
  const url = `/api/v1/owner/groups/${group.groupId}/monthly-fee`;
  const [text, setText] = useState(group.fee ? amountText(group.fee.amountCents) : proposed ? amountText(proposed) : "");
  const [preview, setPreview] = useState<MonthlyFeePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unsure, setUnsure] = useState(false);
  const key = useRef("");
  const amount = useRef<HTMLInputElement>(null);
  const effects = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    amount.current?.focus({ preventScroll: true });
    amount.current?.select();
    amount.current?.form?.scrollIntoView({ block: "nearest" });
  }, []);
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const cents = parseAmount(text, currency);
    if (!cents) return setError(text.trim() ? "Eso no es un precio. Escríbelo así: 55 o 55,50." : "Escribe cuánto paga al mes cada gimnasta.");
    setBusy(true);
    setError("");
    try {
      if (!preview) {
        // First who it changes for, and only then it can be saved.
        const query = new URLSearchParams({ organizationId, amountCents: String(cents) });
        setPreview(await clubRequest<MonthlyFeePreview>(`${url}?${query}`));
        key.current = commandKey("club-group-fee");
        requestAnimationFrame(() => {
          effects.current?.focus({ preventScroll: true });
          amount.current?.form?.scrollIntoView({ block: "nearest" });
        });
        return;
      }
      const done = await clubRequest<MonthlyFeeResult>(url, {
        method: "PUT",
        headers: { "content-type": "application/json", "idempotency-key": key.current },
        body: JSON.stringify({ organizationId, amountCents: preview.amountCents }),
      });
      const changed = done.members.filter(({ change }) => change !== "none").length;
      onSaved(
        `${group.name}: ${money(done.amountCents, done.currency)} al mes. ${
          changed ? `Cambia para ${changed} ${changed === 1 ? "gimnasta" : "gimnastas"}.` : "Es para quien entre."
        }`
      );
    } catch (cause) {
      setError(errorText(cause));
      // Refused: what she saw is no longer true, so she looks at it again.
      const answered = cause instanceof ClubRequestError && cause.answered;
      if (preview) setUnsure(!answered);
      if (preview && answered) setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  const lines = preview ? feeEffects(preview) : [];
  return (
    <form
      onSubmit={submit}
      aria-label={`Cuota de ${group.name}`}
      className="mt-3 grid scroll-mb-[calc(var(--club-tabs-height,0px)+12px)] scroll-mt-3 grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] bg-club-fill p-4 lg:p-5"
    >
      <label className="grid max-w-[220px] gap-1.5 font-semibold">
        Cada mes
        <span className="relative block">
          <input
            ref={amount}
            inputMode="decimal"
            autoComplete="off"
            value={text}
            readOnly={busy}
            aria-describedby={error ? `${id}-error` : undefined}
            aria-invalid={error && !preview ? true : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setPreview(null);
              setError("");
            }}
            className="min-h-[50px] w-full rounded-[14px] bg-club-bg px-3.5 pr-14 font-semibold"
          />
          <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-club-soft">
            {currency === "EUR" ? "€" : currency}
          </span>
        </span>
      </label>
      {preview ? (
        <div className="grid gap-3">
          <h2 ref={effects} tabIndex={-1} className="text-xl font-bold outline-none">
            {lines.length ? "Esto es lo que pasa" : "Todavía no hay nadie en el grupo"}
          </h2>
          {lines.length ? (
            <ul className="grid gap-2.5">
              {lines.map(({ what, count, who }) => (
                <li key={what}>
                  <b className="font-semibold">{what}</b>{" "}
                  <span className="whitespace-nowrap">
                    ({count} {count === 1 ? "gimnasta" : "gimnastas"})
                  </span>
                  <span className="block break-words text-club-soft">{who}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Quien entre pagará {money(preview.amountCents, preview.currency)} al mes.</p>
          )}
          <p>No se cobra nada todavía.</p>
        </div>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy
            ? preview
              ? "Guardando…"
              : "Mirando…"
            : preview
              ? `Guardar ${money(preview.amountCents, preview.currency)} al mes`
              : "Ver a quién le cambia"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={() => onCancel(unsure)}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}
