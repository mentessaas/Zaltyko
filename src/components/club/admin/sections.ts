import { isSuperAdminNavigationActive } from "@/lib/navigation/active";
import type { NavigationItem } from "@/lib/navigation/registry";

/** Where each screen of the super admin goes. Fifteen in a row are not a menu. */
const GROUPS: ReadonlyArray<{ title: string; keys: readonly string[] }> = [
  { title: "", keys: ["dashboard"] },
  { title: "Clubes", keys: ["academies", "public-academies", "directory", "usage", "founder-plans", "billing"] },
  { title: "Personas", keys: ["users", "contact-requests", "support"] },
  { title: "Contenido", keys: ["element-library", "content-notices", "competition"] },
  { title: "Zaltyko", keys: ["settings", "logs"] },
];

export interface AdminGroup {
  title: string;
  items: NavigationItem[];
}

/** The registry in groups. A screen nobody placed goes at the end: it is never lost. */
export function adminGroups(items: NavigationItem[]): AdminGroup[] {
  const placed = new Set(GROUPS.flatMap(({ keys }) => keys));
  return [
    ...GROUPS.map(({ title, keys }) => ({
      title,
      items: keys.flatMap((key) => items.find((item) => item.key === key) ?? []),
    })),
    { title: "Más", items: items.filter(({ key }) => !placed.has(key)) },
  ].filter((group) => group.items.length);
}

/** Where she is. "/academies/public" is inside "/academies" too: the longest one wins. */
export const currentItem = (items: NavigationItem[], pathname: string | null): NavigationItem | undefined =>
  items
    .filter(({ href }) => isSuperAdminNavigationActive(pathname, href))
    .sort((one, other) => other.href.length - one.href.length)[0];
