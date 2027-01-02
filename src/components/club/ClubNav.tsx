"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { useOwnerOperationalPolicy } from "@/components/owner-dashboard/OwnerOperationalPolicy";
import type { OwnerWorkspaceCapabilities } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { clubSections } from "@/lib/club-ui/sections";
import { cn } from "@/lib/utils";
import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";
import { clubRealPath } from "@/modules/demo/demo-routes";

import { AccountMenu } from "./AccountMenu";
import { ClubBell } from "./ClubBell";
import { ClubSearch } from "./ClubSearch";
import { ClubTabs } from "./ClubTabs";
import { AddGymnast } from "./gymnasts/AddGymnast";

const intoView = (tab: HTMLAnchorElement | null) => {
  const row = tab?.closest("nav");
  if (tab && row) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
};

interface ClubNavProps {
  /** Already checked by the page. Without them only the account is offered. */
  capabilities?: OwnerWorkspaceCapabilities;
  organizationId?: string | null;
  organizationName?: string | null;
  locationId?: string | null;
  /** The site the search and the "+" work with; none for who sees the whole club. */
  directorySite?: string | null;
  /** The assistant is offered to this person. */
  assistant?: boolean;
  /** «Tu semana» is on for this person. */
  week?: boolean;
  /** Events between clubs are on for this person. */
  events?: boolean;
  /** The register of federation licences is on for this person. */
  licences?: boolean;
  /** The camps are on for this person. */
  camps?: boolean;
  /** Whoever has an account follows events, also without seeing those of the club. */
  savedEvents?: boolean;
  /** The bell, when it is on. */
  notices?: boolean;
  /** Coaches may have a space of their own, without the club (ADR-0036). */
  coachSpace?: boolean;
  /** Where whoever is looking draws themself, when it is on. */
  avatar?: string;
  /** The public demo: nobody is signed in and only the five sections exist. */
  demo?: boolean;
}

export function ClubNav({
  capabilities,
  organizationId,
  organizationName,
  locationId,
  directorySite,
  assistant = false,
  week = false,
  events = false,
  licences = false,
  camps = false,
  savedEvents = false,
  notices = false,
  coachSpace = false,
  avatar,
  demo = false,
}: ClubNavProps) {
  const pathname = clubRealPath(usePathname());
  const sections = clubSections({ capabilities, organizationId, locationId, pathname, assistant, week, events, licences, camps });
  const current = sections.find((section) => section.active);
  const home = sections[0]?.href ?? "/owner";

  return (
    <>
      <header className="club-top flex items-center gap-4 px-4 py-2.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-7 lg:py-3">
        <a
          href="#owner-workspace-content"
          className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <Link
          href={home}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold"
        >
          {/* On a phone there is room for one of the two, and the name of her club says more. */}
          <ZaltykoMark
            title={null}
            className={cn("h-[34px] w-[34px] shrink-0 text-club-go", organizationName?.trim() && "max-sm:hidden")}
          />
          <span className="line-clamp-3 break-words text-[15px] leading-[1.12] sm:line-clamp-2 sm:text-[19px] sm:leading-tight">
            {organizationName?.trim() || "Zaltyko"}
          </span>
        </Link>
        {sections.length ? (
          <ClubTabs
            label="Principal"
            items={sections.map(({ id, href, label, active }) => ({ href, label, icon: id, active }))}
          />
        ) : null}
        <div className="flex shrink-0 items-center gap-2 lg:justify-self-end">
          {organizationId && capabilities ? (
            <ClubSearch
              organizationId={organizationId}
              locationId={directorySite}
              coach={capabilities.coachOperationsOnly}
            />
          ) : null}
          {organizationId && capabilities && !capabilities.coachOperationsOnly ? (
            <AddGymnast
              organizationId={organizationId}
              locationId={directorySite}
              seesMoney={capabilities.canManageFinancials}
              importHref={
                capabilities.canManageOrganizationAthletes
                  ? `/owner/athletes/import?${new URLSearchParams({ organizationId })}`
                  : null
              }
            />
          ) : null}
          {notices && capabilities && !demo ? <ClubBell coach={capabilities.coachOperationsOnly} /> : null}
          {demo ? null : (
            <AccountMenu
              help={capabilities?.coachOperationsOnly ? "entrenadora" : "direccion"}
              elsewhere={coachSpace ? { href: COACH_HOME, label: "Mi espacio de entrenadora" } : undefined}
              avatar={avatar}
              events={savedEvents}
            />
          )}
        </div>
      </header>
      {current && current.links.length > 1 && !demo ? (
        <nav aria-label={`Dentro de ${current.label}`} className="relative overflow-x-auto px-4 pb-3 lg:px-7">
          <ul className="flex w-max gap-1.5 lg:mx-auto">
            {current.links.map((link) => (
              <li key={link.href}>
                <Link
                  // On a phone the row is longer than the screen: where she is, is never cut.
                  ref={link.active ? intoView : undefined}
                  href={link.href}
                  aria-current={link.active ? "page" : undefined}
                  className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 text-[15px] font-semibold hover:bg-club-fill-2 aria-[current=page]:shadow-[inset_0_0_0_2px_var(--club-ink)]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {organizationId ? (
        <PlanNotice
          key={`${organizationId}:${locationId ?? ""}`}
          organizationId={organizationId}
          locationId={locationId}
          planHref={
            capabilities?.canManageSubscription
              ? `/owner/subscription?${new URLSearchParams({ organizationId })}#regularizar`
              : null
          }
        />
      ) : null}
    </>
  );
}

/** Only when the academy is over its plan: the rest of the time there is nothing to say. */
function PlanNotice({
  organizationId,
  locationId,
  planHref,
}: {
  organizationId: string;
  locationId?: string | null;
  planHref: string | null;
}) {
  const { policy } = useOwnerOperationalPolicy(organizationId, locationId);
  if (policy.status !== "ready" || !policy.readOnly) return null;
  return (
    <p role="status" className="mx-4 mb-3 rounded-2xl bg-club-fill px-4 py-3 lg:mx-7">
      <b>Tu club ha pasado el tope de su plan.</b> Puedes pasar lista y verlo todo, pero no guardar otros cambios.{" "}
      {planHref ? (
        <Link href={planHref} className="font-semibold underline underline-offset-4">
          Revisar el plan
        </Link>
      ) : (
        "Avisa a la dirección del club."
      )}
    </p>
  );
}
