"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { FamilyAdult } from "@/modules/families/application/family-adults";

import { ClubIcon } from "../ClubIcon";
import { ClubButton, GroupChip } from "../controls";
import { EmptyStage } from "../EmptyStage";

export interface FamilyToAsk {
  familyId: string;
  /** The gymnasts. */
  who: string;
  adults: FamilyAdult[];
}

const URL = "/api/v1/owner/families/payers";
/** What the server takes at once. */
const AT_ONCE = 500;

/**
 * Who pays, for every family that has nobody written down. The list of a club brings one adult with each gymnast: that is who pays, and
 * it is asked once. `stage` when the month waits for it; otherwise it goes below the ones that are ready.
 */
export function WhoPays({ organizationId, period, families, stage }: { organizationId: string; period: string; families: FamilyToAsk[]; stage: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  /** Said, and not yet read again from the server. */
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState("");
  const asking = useRef(false);
  const left = families.filter(({ familyId }) => !done.has(familyId));
  const one = left.filter(({ adults }) => adults.length === 1);
  const several = left.filter(({ adults }) => adults.length > 1);
  if (!left.length) return null;

  async function say(payers: Array<{ familyId: string; guardianId: string }>) {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    setError("");
    try {
      for (let from = 0; from < payers.length; from += AT_ONCE) {
        const some = payers.slice(from, from + AT_ONCE);
        await clubRequest(URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId, period, payers: some }) });
        setDone((before) => new Set([...before, ...some.map(({ familyId }) => familyId)]));
      }
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    }
    asking.current = false;
    setBusy(false);
  }

  const alert = error ? (
    <p role="alert" className="mt-3 font-semibold text-club-due">
      {error}
    </p>
  ) : null;
  const all = one.length ? (
    <ClubButton tone={stage ? "go" : "soft"} aria-disabled={busy} onClick={() => void say(one.map(({ familyId, adults }) => ({ familyId, guardianId: adults[0]!.guardianId })))}>
      {busy ? "Guardando…" : one.length === 1 ? `Sí, paga ${one[0]!.adults[0]!.name}` : `Sí, en las ${one.length} familias`}
    </ClubButton>
  ) : null;
  const text = one.length ? (
    <p>
      {one.length === 1
        ? `En la ficha de ${one[0]!.who} hay un solo adulto. Si paga esa persona, dilo aquí.`
        : `En ${one.length} familias hay un solo adulto apuntado. Si es quien paga, dilo de una vez para todas.`}
    </p>
  ) : (
    <p>Toca a quien paga en cada familia.</p>
  );
  return (
    <section aria-label="Quién paga" className={stage ? undefined : "mt-8"}>
      {stage ? (
        <EmptyStage of="cobros" title="¿Quién paga?" actions={all}>
          {text}
          {alert}
        </EmptyStage>
      ) : (
        <>
          <h2 className="text-[24px] font-bold">¿Quién paga?</h2>
          <div className="mb-3 mt-1 text-club-soft">{text}</div>
          {all}
          {alert}
        </>
      )}
      {one.length > 1 ? (
        <details className="group mt-3 border-b border-club-line">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
            Ver quién paga en cada una
            <ClubIcon name="siguiente" className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <ul className="pb-3">
            {one.map(({ familyId, who, adults }) => (
              <li key={familyId} className="border-t border-club-line py-2.5">
                <b className="block font-semibold">{adults[0]!.name}</b>
                <span className="block text-[15px] text-club-soft">por {who}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {several.length ? (
        <ul className="mt-4">
          {several.map(({ familyId, who, adults }) => (
            <li key={familyId} className="border-t border-club-line py-3.5 first:border-0">
              <p className="mb-2 font-semibold">{who}</p>
              <div role="group" aria-label={`Quién paga por ${who}`} aria-busy={busy} className="flex flex-wrap gap-1.5">
                {adults.map(({ guardianId, name }) => (
                  <GroupChip key={guardianId} name={name} pressed={false} onClick={() => void say([{ familyId, guardianId }])} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
