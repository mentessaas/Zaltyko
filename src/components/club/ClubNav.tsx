"use client";

import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { useOwnerOperationalPolicy } from "@/components/owner-dashboard/OwnerOperationalPolicy";
import { OwnerSignOutButton } from "@/components/owner-dashboard/OwnerSignOutButton";
import type { OwnerWorkspaceCapabilities } from "@/components/owner-dashboard/owner-workspace-capabilities";
import { useOfflineStatus } from "@/hooks/useOfflineStatus";
import { useHydrated } from "@/lib/auth/use-hydrated";
import { clubSections } from "@/lib/club-ui/sections";
import { cn } from "@/lib/utils";

import { ClubIcon } from "./ClubIcon";
import { ClubSearch } from "./ClubSearch";
import { AddGymnast } from "./gymnasts/AddGymnast";

interface ClubNavProps {
  /** Already checked by the page. Without them only the account is offered. */
  capabilities?: OwnerWorkspaceCapabilities;
  organizationId?: string | null;
  organizationName?: string | null;
  locationId?: string | null;
  /** The site the search and the "+" work with; none for who sees the whole club. */
  directorySite?: string | null;
}

export function ClubNav({ capabilities, organizationId, organizationName, locationId, directorySite }: ClubNavProps) {
  const sections = clubSections({ capabilities, organizationId, locationId, pathname: usePathname() });
  const current = sections.find((section) => section.active);
  const home = sections[0]?.href ?? "/owner";
  const { isOnline } = useOfflineStatus();

  return (
    <>
      <a
        href="#owner-workspace-content"
        className="fixed left-4 top-3 z-50 -translate-y-24 rounded-[14px] bg-club-ink px-4 py-3 font-semibold text-club-bg focus:translate-y-0"
      >
        Saltar al contenido
      </a>
      <header
        // The strip that says there is no signal is fixed at the top.
        className={cn(
          !isOnline && "mt-9",
          "flex items-center gap-4 px-4 py-2.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-7 lg:py-3"
        )}
      >
        <Link
          href={home}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold"
        >
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          <span className="truncate">{organizationName?.trim() || "Zaltyko"}</span>
        </Link>
        {sections.length ? (
          <nav
            aria-label="Principal"
            className="fixed inset-x-2.5 bottom-[max(10px,env(safe-area-inset-bottom))] z-30 flex rounded-3xl bg-club-bg p-1.5 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030] lg:static lg:gap-1 lg:p-0 lg:shadow-none"
          >
            {sections.map((section) => (
              <Link
                key={section.id}
                href={section.href}
                aria-current={section.active ? "page" : undefined}
                className="grid min-h-[54px] flex-1 content-center justify-items-center gap-px rounded-[18px] px-0.5 text-sm font-semibold text-club-soft hover:text-club-ink aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg lg:min-h-[46px] lg:rounded-[14px] lg:px-[18px] lg:text-base"
              >
                <ClubIcon name={section.id} className="lg:hidden" />
                {section.label}
              </Link>
            ))}
          </nav>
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
              importHref={
                capabilities.canManageOrganizationAthletes
                  ? `/owner/athletes/import?${new URLSearchParams({ organizationId })}`
                  : null
              }
            />
          ) : null}
          <AccountMenu />
        </div>
      </header>
      {current && current.links.length > 1 ? (
        <nav aria-label={`Dentro de ${current.label}`} className="overflow-x-auto px-4 pb-3 lg:px-7">
          <ul className="flex w-max gap-1.5 lg:mx-auto">
            {current.links.map((link) => (
              <li key={link.href}>
                <Link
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

function AccountMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const hydrated = useHydrated();
  const { resolvedTheme, setTheme } = useTheme();
  const night = hydrated && resolvedTheme === "dark";

  useEffect(() => {
    const close = (event: Event) => {
      const box = menu.current;
      if (!box?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        box.open = false;
        box.querySelector("summary")?.focus();
      } else if (!box.contains(event.target as Node)) box.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  const row =
    "flex min-h-12 w-full items-center rounded-xl px-3.5 text-left font-semibold hover:bg-club-fill disabled:opacity-55";
  return (
    <details ref={menu} className="relative shrink-0">
      <summary
        aria-label="Tu cuenta"
        className="grid h-12 w-12 cursor-pointer list-none place-items-center rounded-full bg-club-fill hover:bg-club-fill-2 [&::-webkit-details-marker]:hidden"
      >
        <ClubIcon name="cuenta" />
      </summary>
      <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl bg-club-bg p-1.5 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030]">
        <button type="button" disabled={!hydrated} onClick={() => setTheme(night ? "light" : "dark")} className={row}>
          {night ? "Modo día" : "Modo noche"}
        </button>
        <OwnerSignOutButton className={row} />
      </div>
    </details>
  );
}

/** Only when the academy cannot write: the rest of the time there is nothing to say. */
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
      <b>Tu club está en solo lectura.</b> Puedes ver todo, pero no guardar cambios.{" "}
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
