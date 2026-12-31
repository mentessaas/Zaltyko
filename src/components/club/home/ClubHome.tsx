"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";

import { useOwnerPlanPolicy } from "@/components/owner-dashboard/owner-plan-usage-store";
import type { JobQuestion } from "@/modules/coach-account/domain/coach-profile";
import { monthWord } from "@/modules/club-rules/domain/course";
import type { ClubRulesView } from "@/modules/club-rules/domain/rules";
import type { FamilyAccessSummary } from "@/modules/family-access/application/guardian-invitations";
import type { ClubHome as Home, ClubPart } from "@/modules/owner-dashboard/application/club-home";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { AcademyForm } from "./AcademyForm";
import { JobQuestions } from "./JobQuestions";
import { NewGroup } from "./NewGroup";
import { Families } from "./Families";
import { courseText, RulesForm } from "./RulesForm";
import { Team } from "./Team";
import { TrialRulesForm } from "./TrialRulesForm";
import { Wardrobe } from "./Wardrobe";

export interface ClubHomeProps {
  /** She may write the page of the club (ADR-0042). */
  page?: boolean;
  organizationId: string;
  name: string;
  role: string;
  home: Home;
  /** She came to invite somebody. */
  inviting?: boolean;
  /** Opened to create a group, from where one was missing. */
  newGroup?: boolean;
  /** Writing to the families from their own screen. */
  canWrite?: boolean;
  /** The levels of the gymnasts are on. */
  levels?: boolean;
  /** Coaches who ask whether their job here is true: only for who runs the club. */
  questions?: JobQuestion[];
  /** The groups that can have a season, and whether they have one. Null when it is not offered. */
  seasons?: ReadonlyMap<string, boolean> | null;
  /** Who of the families signs in. Null for who does not run it. */
  families?: (FamilyAccessSummary & { locationId: string }) | null;
  /** What the club has its own way. Null when it is not offered to her. */
  rules?: ClubRulesView | null;
  /** Families book their trials here. */
  trials?: boolean;
  /** She came to change how they are. */
  openTrials?: boolean;
}

const PARTS: Record<ClubPart, string> = {
  groups: "los grupos",
  team: "el equipo",
  plan: "el plan",
  academy: "los datos del club",
};

export function ClubHome({ organizationId, name, role, home, inviting = false, newGroup = false, canWrite = false, levels = false, questions = [], seasons = null, families = null, rules = null, trials = false, openTrials = false, page = false }: ClubHomeProps) {
  const router = useRouter();
  const policy = useOwnerPlanPolicy(organizationId);
  const readOnly = policy.status === "ready" && policy.readOnly;
  const [open, setOpen] = useState<"group" | "academy" | "rules" | "trials" | null>(newGroup && !readOnly && home.programs.length && home.sites.length ? "group" : openTrials && trials && rules && !readOnly ? "trials" : null);
  const [group, setGroup] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  const query = new URLSearchParams({ organizationId });
  const { groups, team, plan, academy, missing } = home;

  // Also after a request that failed: it may have been saved all the same.
  const refresh = () => startRefresh(() => router.refresh());
  const saved = (text: string) => {
    setOpen(null);
    setSaid(text);
    refresh();
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };
  const ask = (dialog: "group" | "academy" | "rules" | "trials") => {
    setSaid("");
    setOpen(dialog);
  };
  const active = academy?.locations.filter(({ isActive }) => isActive) ?? [];
  const jumps = [
    ...(page ? [{ href: `/owner/club/ficha?${query}`, label: "La ficha del club" }] : []),
    ...(canWrite ? [{ href: `/owner/avisos?${query}`, label: "Escribir a las familias" }] : []),
    ...(role === "owner" && !team ? [{ href: `/owner/staff?${query}`, label: "Quién no tiene cuenta" }] : []),
    ...(role === "owner" ? [{ href: `/owner/settings?${query}`, label: "Sedes, logo y cobro automático" }] : []),
    ...(role === "coach" ? [] : [{ href: `/owner/familias?${query}`, label: "Acceso y avisos de las familias" }]),
    // Its own door: from here nothing else leads to the levels of the whole club.
    ...(levels ? [{ href: `/owner/skills?${query}`, label: "Niveles de tus gimnastas" }] : []),
    ...(role === "owner"
      ? [
          {
            href: `/owner/subscription?${query}#owner-academy-data-export-title`,
            label: "Descargar los datos del club",
          },
        ]
      : []),
  ];

  return (
    <>
      <h1 className="mb-6 break-words text-[31px] font-bold lg:text-[40px]">{name}</h1>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>

      <JobQuestions organizationId={organizationId} questions={questions} onSaved={saved} onFailed={refresh} />

      {missing.length ? (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="font-semibold text-club-due">
            Ahora mismo no podemos enseñarte {joinNames(missing.map((part) => PARTS[part]))}.
          </p>
          <ClubButton tone="soft" disabled={refreshing} onClick={refresh}>
            {refreshing ? "Un momento…" : "Volver a intentarlo"}
          </ClubButton>
        </div>
      ) : null}

      {missing.includes("groups") ? null : (
        <Wardrobe
          organizationId={organizationId}
          groups={groups}
          canDress={home.canDress && !readOnly}
          open={group}
          onOpen={setGroup}
          seasonOf={
            seasons
              ? ({ groupId, locationId }) =>
                  seasons.has(groupId)
                    ? { href: `/owner/attendance/temporada?${new URLSearchParams({ organizationId, locationId, groupId })}`, ready: seasons.get(groupId)! }
                    : null
              : undefined
          }
          refreshing={refreshing}
          onAdd={readOnly || !home.programs.length || !home.sites.length ? undefined : () => ask("group")}
          onSaved={saved}
          onFailed={refresh}
        />
      )}

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {team ? (
          <Team
            organizationId={organizationId}
            team={team}
            groups={groups}
            readOnly={readOnly}
            startInviting={inviting}
            recordsHref={role === "owner" ? `/owner/staff?${query}` : null}
            onAsk={() => setSaid("")}
            onSaved={saved}
            onFailed={refresh}
          />
        ) : null}
        <div className="grid content-start gap-10">
          {families?.total && families.locationId ? (
            <Families organizationId={organizationId} locationId={families.locationId} families={families} readOnly={readOnly} onSaved={saved} onFailed={refresh} />
          ) : null}
          {plan ? (
            <Part title="Tu plan">
              <p className="mb-3">
                <b className="font-semibold">Plan {plan.name}</b>
                <span className="block text-club-soft">
                  {plan.limit === null
                    ? `${plan.gymnasts} ${plan.gymnasts === 1 ? "gimnasta" : "gimnastas"}, sin tope`
                    : `${plan.gymnasts} de ${plan.limit} gimnastas`}
                </span>
              </p>
              <ClubButton asChild tone="soft">
                <Link href={`/owner/subscription?${query}`}>Ver el plan y las facturas</Link>
              </ClubButton>
            </Part>
          ) : null}
          {academy ? (
            <Part title="Datos del club">
              <dl className="mb-3 grid gap-2">
                <Fact name="Nombre">{academy.organization.name}</Fact>
                <Fact name="Nombre legal">{academy.organization.legalName ?? "Sin poner"}</Fact>
                <Fact name={active.length === 1 ? "Sede" : "Sedes"}>{active.map((site) => site.name).join(", ")}</Fact>
              </dl>
              <ClubButton tone="soft" onClick={() => ask("academy")}>
                Cambiar los datos
              </ClubButton>
            </Part>
          ) : null}
          {rules ? (
            <Part title="Cómo trabaja tu club">
              <dl className="mb-3 grid gap-2">
                <Fact name="El curso">{courseText(rules)}</Fact>
                {rules.rules.course ?? rules.proposed ? <Fact name="Preguntamos quién sigue en">{monthWord((rules.rules.course ?? rules.proposed)!.ask)}</Fact> : null}
              </dl>
              {readOnly ? null : (
                <p className="flex flex-wrap gap-2">
                  <ClubButton tone="soft" onClick={() => ask("rules")}>
                    Cambiarlo a tu manera
                  </ClubButton>
                  {trials ? (
                    <ClubButton tone="soft" onClick={() => ask("trials")}>
                      Las clases de prueba
                    </ClubButton>
                  ) : null}
                </p>
              )}
            </Part>
          ) : null}
          {jumps.length ? (
            <Part title="Ajustes">
              <ul>
                {jumps.map(({ href, label }) => (
                  <li key={href} className="border-t border-club-line first:border-0">
                    <Link
                      href={href}
                      className="flex min-h-12 items-center justify-between gap-3 font-semibold underline-offset-4 hover:underline"
                    >
                      {label}
                      <ClubIcon name="siguiente" className="-rotate-90 text-club-soft" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
        </div>
      </div>

      <ClubDialog
        open={open === "group"}
        onClose={() => setOpen(null)}
        label="Crear un grupo"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        <NewGroup
          organizationId={organizationId}
          programs={home.programs}
          sites={home.sites}
          onClose={() => setOpen(null)}
          onCreated={(text, groupId) => {
            setGroup(groupId);
            saved(home.canDress ? `${text} Ponle su maillot.` : text);
          }}
        />
      </ClubDialog>
      <ClubDialog
        open={open === "academy"}
        onClose={() => setOpen(null)}
        label="Cambiar los datos del club"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {academy ? (
          <AcademyForm
            organizationId={organizationId}
            academy={academy.organization}
            onClose={() => setOpen(null)}
            onSaved={saved}
          />
        ) : null}
      </ClubDialog>
      <ClubDialog
        open={open === "rules"}
        onClose={() => setOpen(null)}
        label="Cómo trabaja tu club"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {rules ? <RulesForm organizationId={organizationId} view={rules} onClose={() => setOpen(null)} onSaved={saved} /> : null}
      </ClubDialog>
      <ClubDialog
        open={open === "trials"}
        onClose={() => setOpen(null)}
        label="Las clases de prueba"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {rules ? <TrialRulesForm organizationId={organizationId} view={rules} onClose={() => setOpen(null)} onSaved={saved} /> : null}
      </ClubDialog>
    </>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[15px] text-club-soft">{name}</dt>
      <dd className="break-words font-semibold">{children}</dd>
    </div>
  );
}
