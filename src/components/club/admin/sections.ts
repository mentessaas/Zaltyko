import { isSuperAdminNavigationActive } from "@/lib/navigation/active";
import type { NavigationItem } from "@/lib/navigation/registry";

import type { IconName } from "../ClubIcon";

/** The three screens she opens, and the door to the rest. Under the thumb on a phone, as in a club. */
export const ADMIN_TABS = [
  { href: "/super-admin/dashboard", label: "Hoy", icon: "hoy" },
  { href: "/super-admin/clubes", label: "Clubes", icon: "club" },
  { href: "/super-admin/solicitudes", label: "Mensajes", icon: "avisos" },
  { href: "/super-admin/mas", label: "Más", icon: "mas" },
] as const satisfies ReadonlyArray<{ href: string; label: string; icon: IconName }>;

/** Already on the new look. The others were written in white on dark, and keep their night until they are redrawn. */
const REDRAWN = ["/super-admin/dashboard", "/super-admin/clubes", "/super-admin/solicitudes", "/super-admin/mas", "/super-admin/eventos"];
export const isRedrawn = (pathname: string | null) => REDRAWN.some((path) => pathname === path || pathname?.startsWith(`${path}/`));

/** Which tab she is under: what is in none of the first three hangs from «Más». */
export const currentTab = (pathname: string | null): string =>
  ADMIN_TABS.slice(0, 3).find(({ href }) => isSuperAdminNavigationActive(pathname, href))?.href ?? "/super-admin/mas";

/** What is behind «Más». `about` says what it is for, or why it is not to be trusted. */
const GROUPS: ReadonlyArray<{ title: string; about?: string; keys: readonly string[] }> = [
  { title: "Personas", keys: ["users", "directory"] },
  { title: "Contenido", keys: ["public-pages", "element-library", "content-notices", "competition"] },
  { title: "Cómo va Zaltyko", keys: ["usage", "logs", "settings"] },
  {
    title: "De antes",
    about: "Leen el sistema antiguo: los clubes de ahora no salen aquí, y sus números no son los de hoy.",
    keys: ["academies", "public-academies", "billing", "support"],
  },
];

export interface AdminGroup {
  title: string;
  about?: string;
  items: NavigationItem[];
}

/** The registry in groups. A screen nobody placed goes at the end: it is never lost. */
export function adminGroups(items: NavigationItem[]): AdminGroup[] {
  const placed = new Set(GROUPS.flatMap(({ keys }) => keys));
  return [
    ...GROUPS.map(({ title, about, keys }) => ({
      title,
      about,
      items: keys.flatMap((key) => items.find((item) => item.key === key) ?? []),
    })),
    { title: "Lo demás", items: items.filter(({ key }) => !placed.has(key)) },
  ].filter((group) => group.items.length);
}
