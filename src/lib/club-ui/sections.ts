import type { OwnerWorkspaceCapabilities } from "@/components/owner-dashboard/owner-workspace-capabilities";

/**
 * The five sections of the club. Each one gathers the screens that used to be
 * entries of their own; the ones not rebuilt yet stay reachable as its links.
 * Grupos, Inscripciones and Clases repeat what the record, Horario and Club do: they are no longer here, and Club keeps a link to each for
 * what is only there (docs/producto/pantallas-antiguas.md).
 * This only decides what is shown: every page checks its own access.
 */
export type ClubSectionId = "hoy" | "gimnastas" | "horario" | "cobros" | "club";

interface Screen {
  path: string;
  label: string;
  /** Works for one site: keeps the site chosen. */
  site?: boolean;
  allowed: (can: OwnerWorkspaceCapabilities, on: { assistant: boolean; week: boolean; events: boolean; licences: boolean; camps: boolean }) => boolean;
}

const management = (can: OwnerWorkspaceCapabilities) => !can.coachOperationsOnly;

const SECTIONS: ReadonlyArray<{
  id: ClubSectionId;
  label: string;
  screens: readonly Screen[];
  also?: readonly string[];
}> = [
  {
    id: "hoy",
    label: "Hoy",
    screens: [
      { path: "/owner", label: "Hoy", site: true, allowed: management },
      { path: "/owner/attendance", label: "Hoy", site: true, allowed: (can) => can.coachOperationsOnly },
      // Of the whole club: it keeps no site.
      { path: "/owner/semana", label: "Tu semana", allowed: (can, on) => can.canManageOrganizationAthletes && on.week },
    ],
    also: ["/owner/attendance"],
  },
  {
    id: "gimnastas",
    label: "Gimnastas",
    screens: [
      { path: "/owner/athletes", label: "Gimnastas", site: true, allowed: () => true },
      { path: "/owner/requests", label: "Solicitudes", site: true, allowed: management },
      // Of the whole club: it keeps no site.
      { path: "/owner/licencias", label: "Licencias", allowed: (can, on) => can.canManageFinancials && on.licences },
      // What the federation publishes: for everybody.
      { path: "/owner/documentos", label: "Documentos", allowed: () => true },
    ],
    also: ["/owner/skills", "/owner/groups", "/owner/enrollments"],
  },
  {
    id: "horario",
    label: "Horario",
    screens: [
      { path: "/owner/calendar", label: "Semana", site: true, allowed: () => true },
      // Of the whole club: it keeps no site.
      { path: "/owner/eventos", label: "Eventos", allowed: (can, on) => management(can) && on.events },
      { path: "/owner/campus", label: "Campus", allowed: (can, on) => can.canManageFinancials && on.camps },
    ],
    also: ["/owner/eventos", "/owner/classes"],
  },
  {
    id: "cobros",
    label: "Cobros",
    screens: [
      { path: "/owner/payments", label: "Cobros", site: true, allowed: (can) => can.canManageFinancials },
      {
        path: "/owner/monthly-invoices",
        label: "Cuotas del mes",
        site: true,
        allowed: (can) => can.canManageFinancials,
      },
    ],
  },
  {
    id: "club",
    label: "Club",
    screens: [
      { path: "/owner/club", label: "Club", allowed: management },
      { path: "/owner/ayudante", label: "Ayudante", allowed: (can, on) => management(can) && on.assistant },
    ],
    also: [
      "/owner/subscription",
      "/owner/staff",
      "/owner/settings",
      "/owner/familias",
      "/owner/avisos",
      "/owner/insights",
      "/owner/health-score",
    ],
  },
];

export interface ClubSection {
  id: ClubSectionId;
  label: string;
  href: string;
  active: boolean;
  links: Array<{ label: string; href: string; active: boolean }>;
}

const isAt = (pathname: string, path: string) =>
  path === "/owner" ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);

export function clubSections(input: {
  capabilities: OwnerWorkspaceCapabilities | undefined;
  organizationId: string | null | undefined;
  locationId: string | null | undefined;
  pathname: string;
  /** The assistant is offered to this person (assistant/application/menu.ts). */
  assistant?: boolean;
  /** «Tu semana» is on (modules/business-week/config.ts). */
  week?: boolean;
  /** Events between clubs are on, for who sees every site (ADR-0038). */
  events?: boolean;
  /** The register of federation licences is on, for who sees every site (modules/licences/config.ts). */
  licences?: boolean;
  /** The camps are on, for who runs the whole club (modules/camps/config.ts). */
  camps?: boolean;
}): ClubSection[] {
  const { capabilities, organizationId, locationId, pathname, assistant = false, week = false, events = false, licences = false, camps = false } = input;
  // Without a checked academy and role there is nothing to offer.
  if (!capabilities || !organizationId) return [];
  return SECTIONS.flatMap((section) => {
    const links = section.screens
      .filter((screen) => screen.allowed(capabilities, { assistant, week, events, licences, camps }))
      .map((screen) => {
        const query = new URLSearchParams({ organizationId });
        if (screen.site && locationId) query.set("locationId", locationId);
        return { label: screen.label, href: `${screen.path}?${query}`, active: isAt(pathname, screen.path) };
      });
    if (!links[0]) return [];
    return {
      id: section.id,
      label: section.label,
      href: links[0].href,
      active: links.some((link) => link.active) || (section.also ?? []).some((path) => isAt(pathname, path)),
      links,
    };
  });
}
