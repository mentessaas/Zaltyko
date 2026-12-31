"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { FamilyAccessSummary, OwnerGuardianAccessRow } from "@/modules/family-access/application/guardian-invitations";
import { invitedWithEverybody } from "@/modules/family-access/domain/family-access-contract";

import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton, Segmented } from "../controls";
import { EmptyStage, StageHeader } from "../EmptyStage";
import { EditAdult } from "../gymnasts/EditAdult";
import { FamilyAccess } from "../gymnasts/FamilyAccess";
import { joinNames } from "../gymnasts/facts";
import { Families } from "../home/Families";

interface ClubFamiliesProps {
  organizationId: string;
  locationId: string;
  club: string;
  country: string | null;
  timezone?: string;
  guardians: OwnerGuardianAccessRow[];
  truncated: boolean;
  /** The invitations are switched off: what is left is taking the access away. */
  removeOnly?: boolean;
  /** Writing to them has a page of its own. */
  noticesHref: string | null;
  gymnastsHref: string;
  children?: ReactNode;
}

type Side = "out" | "in";

/** From this many on, looking for a name is faster than reading them all. */
const MANY = 8;
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const STATE: Record<OwnerGuardianAccessRow["status"], string> = {
  linked: "Ya entra",
  pending: "Con su enlace, sin entrar",
  expired: "Su enlace ha caducado",
  revoked: "Sin acceso",
  removed: "Sin acceso",
  not_invited: "Sin invitar",
};

function summaryOf(guardians: readonly OwnerGuardianAccessRow[]): FamilyAccessSummary {
  return {
    total: guardians.length,
    inside: guardians.filter(({ status }) => status === "linked").length,
    waiting: guardians.filter(({ status }) => status === "pending").length,
    toInvite: guardians.filter(({ email, status }) => email && invitedWithEverybody(status)).length,
    noEmail: guardians.filter(({ email, status }) => !email && invitedWithEverybody(status)).length,
  };
}

function headingOf({ total, inside }: FamilyAccessSummary): string {
  if (inside === total) return total === 1 ? "Tu única familia ya entra" : "Todas tus familias ya entran";
  if (!inside) return "Tus familias todavía no entran";
  return `${inside} de ${total} personas ya entran`;
}

/** Who of the families signs in to see her gymnast, one by one. */
export function ClubFamilies({
  organizationId,
  locationId,
  club,
  country,
  timezone,
  guardians,
  truncated,
  removeOnly = false,
  noticesHref,
  gymnastsHref,
  children,
}: ClubFamiliesProps) {
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = removeOnly || (policy.status === "ready" && policy.readOnly);
  const summary = useMemo(() => summaryOf(guardians), [guardians]);
  const [side, setSide] = useState<Side>(removeOnly || summary.inside === summary.total ? "in" : "out");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  /** Something of the open one is half done: she cannot be closed meanwhile. */
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);

  const writing = noticesHref ? (
    <ClubButton asChild tone="ghost" className="max-sm:px-0">
      <Link href={noticesHref} className="underline">
        Escribir a las familias
      </Link>
    </ClubButton>
  ) : null;

  if (!guardians.length) {
    return (
      <>
        <EmptyStage
          of="familia"
          as="h1"
          title={removeOnly ? "Ninguna familia entra ahora" : "Aquí estarán tus familias"}
          actions={
            removeOnly ? null : (
              <ClubButton asChild>
                <Link href={gymnastsHref}>Ir a tus gimnastas</Link>
              </ClubButton>
            )
          }
        >
          {removeOnly ? null : <p>Añade a la madre o al padre en la ficha de su gimnasta, y desde aquí les das acceso.</p>}
        </EmptyStage>
        {children}
      </>
    );
  }

  const wanted = plain(query.trim());
  const shown = guardians.filter(
    (adult) =>
      (adult.status === "linked") === (side === "in") &&
      (!wanted || [adult.name, adult.email ?? "", ...adult.athletes].some((text) => plain(text).includes(wanted)))
  );

  return (
    <>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>
      <StageHeader of="familia" title={headingOf(summary)}>
        <p className="mt-2 max-w-[44ch] text-lg leading-snug">
          {removeOnly ? "Las invitaciones están apagadas. Aquí solo puedes quitar el acceso." : "Cada una ve solo a su gimnasta: su horario, su asistencia y tus avisos."}
        </p>
        {writing ? <div className="mt-3">{writing}</div> : null}
      </StageHeader>

      {summary.toInvite && !readOnly ? (
        <div className="mt-5">
          <Families
            bare
            organizationId={organizationId}
            locationId={locationId}
            families={summary}
            readOnly={readOnly}
            onSaved={(text) => {
              setSaid(text);
              router.refresh();
              requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
            }}
            onFailed={() => router.refresh()}
          />
        </div>
      ) : null}

      <div className="mb-2 mt-6 flex flex-wrap items-center gap-3">
        {removeOnly || summary.inside === 0 || summary.inside === summary.total ? null : (
          <Segmented<Side>
            label="Qué familias ver"
            options={[
              { value: "out", label: `Faltan ${summary.total - summary.inside}` },
              { value: "in", label: `Ya entran ${summary.inside}` },
            ]}
            value={side}
            disabled={busy}
            onChange={(next) => {
              setSide(next);
              setOpen(null);
            }}
          />
        )}
        {guardians.length > MANY ? (
          <label className="flex min-w-[220px] flex-1 items-center gap-2.5 rounded-2xl bg-club-fill px-4 text-club-soft focus-within:outline focus-within:outline-[3px] focus-within:outline-club-go">
            <ClubIcon name="buscar" />
            <span className="sr-only">Buscar una familia o su gimnasta</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              maxLength={80}
              placeholder="Familia o gimnasta"
              className="min-h-12 min-w-0 flex-1 bg-transparent text-club-ink outline-none [--club-focus:transparent] placeholder:text-club-soft"
            />
          </label>
        ) : null}
      </div>

      {shown.length ? (
        <ul>
          {shown.map((adult) => {
            const isOpen = open === adult.guardianId;
            const id = `family-${adult.guardianId}`;
            const girls = joinNames(adult.athletes);
            return (
              <li key={adult.guardianId} className="border-t border-club-line first:border-0">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={id}
                  disabled={busy}
                  onClick={() => setOpen(isOpen ? null : adult.guardianId)}
                  className="flex min-h-[72px] w-full items-center gap-4 py-2.5 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <b className="block break-words text-[17px] font-semibold leading-snug">{adult.name}</b>
                    <span className="block break-words text-[15px] text-club-soft">{girls ? `Familia de ${girls}` : "Sin gimnasta ahora"}</span>
                    <span className="block text-[15px] text-club-soft sm:hidden">{adult.email || adult.status === "linked" ? STATE[adult.status] : "Falta su correo"}</span>
                  </span>
                  <span className="hidden shrink-0 text-[15px] text-club-soft sm:block">
                    {adult.email || adult.status === "linked" ? STATE[adult.status] : "Falta su correo"}
                  </span>
                  <ClubIcon name="siguiente" className={isOpen ? "shrink-0 rotate-180 text-club-soft" : "shrink-0 text-club-soft"} />
                </button>
                {isOpen ? (
                  <div id={id} className="grid gap-2 pb-5">
                    {adult.email ? <p className="break-all">{adult.email}</p> : null}
                    <FamilyAccess
                      organizationId={organizationId}
                      locationId={locationId}
                      club={club}
                      timezone={timezone}
                      adult={{ guardianId: adult.guardianId, name: adult.name, email: adult.email, phone: null, isPayer: adult.pays }}
                      access={adult.access}
                      readOnly={readOnly}
                      onBusy={setBusy}
                      onChanged={() => router.refresh()}
                    />
                    {!adult.email && !readOnly ? (
                      adult.contactLocationId ? (
                        <EditAdult
                          organizationId={organizationId}
                          locationId={adult.contactLocationId}
                          adult={{ guardianId: adult.guardianId, name: adult.name }}
                          country={country}
                          onSaved={() => router.refresh()}
                        />
                      ) : (
                        <p className="text-club-soft">Para ponerle el correo, su gimnasta tiene que estar en un grupo o en una clase.</p>
                      )
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-6 text-club-soft">{wanted ? "No hay nadie con ese nombre en esta lista." : side === "in" ? "Todavía no entra nadie." : "No falta nadie."}</p>
      )}
      {truncated ? <p className="mt-3 text-club-soft">Salen las mil primeras personas.</p> : null}
      {children}
    </>
  );
}
