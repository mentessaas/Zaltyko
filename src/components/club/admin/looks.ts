import { type Leotard, resolveLeotards } from "@/lib/club-ui/design";
import type { DeskClub } from "@/modules/admin-desk/domain/desk";

/** Here each club wears a leotard, as each group does in its club. From the oldest: a new one does not undress the others. */
export function clubLooks(clubs: readonly DeskClub[]): ReadonlyMap<string, Leotard> {
  return resolveLeotards([...clubs].sort((one, other) => one.createdAt.getTime() - other.createdAt.getTime()).map(({ id }) => ({ id })));
}

export const clubPath = (id: string) => `/super-admin/clubes/${id}`;
