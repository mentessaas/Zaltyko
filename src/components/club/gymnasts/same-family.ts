import { z } from "zod";

import type { FamilyMatch } from "@/modules/families/application/family-adults";

const shape = z.object({ adult: z.string(), gymnasts: z.array(z.string()), payer: z.string().nullable() });

/** The club already has that adult: the server asks before putting two gymnasts in one family. */
export function familyMatch(problem: { kind: string; errors: unknown } | undefined): FamilyMatch | null {
  if (problem?.kind !== "family-match") return null;
  const read = shape.safeParse(problem.errors);
  return read.success ? read.data : null;
}

const names = (all: readonly string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(all);

export const familyQuestion = ({ adult, gymnasts }: FamilyMatch) =>
  `${adult} ya está en el club${gymnasts.length ? `, con ${names(gymnasts)}` : ""}. ¿Es la misma familia?`;

/** What sharing a family changes, before she says yes: nobody can take it back from a screen. */
export const familyMeans = ({ payer }: FamilyMatch, girl: string) =>
  `Si lo es, sus cuotas irán juntas${payer ? `, las paga ${payer}` : ""} y quien ya entra en Zaltyko por esa familia verá también a ${girl}. Después no se pueden separar desde aquí.`;

export const SAME_FAMILY = "Sí, es la misma familia";
export const OTHER_FAMILY = "No, es otra familia";
