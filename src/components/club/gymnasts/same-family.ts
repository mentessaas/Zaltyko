import { z } from "zod";

import type { FamilyMatch } from "@/modules/families/application/family-adults";

const shape = z.object({
  adult: z.string(),
  families: z.array(z.object({ familyId: z.string(), gymnasts: z.array(z.string()), payer: z.string().nullable() })).min(1),
});

/** The club already has that adult: the server asks before putting two gymnasts in one family. */
export function familyMatch(problem: { kind: string; errors: unknown } | undefined): FamilyMatch | null {
  if (problem?.kind !== "family-match") return null;
  const read = shape.safeParse(problem.errors);
  return read.success ? read.data : null;
}

const names = (all: readonly string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(all);

export function familyQuestion({ adult, families }: FamilyMatch): string {
  const [one] = families;
  if (families.length > 1) return `${adult} ya está en ${families.length} familias del club. ¿Con cuál va?`;
  return `${adult} ya está en el club${one!.gymnasts.length ? `, con ${names(one!.gymnasts)}` : ""}. ¿Es la misma familia?`;
}

/** What sharing a family changes, before she says yes: nobody can take it back from a screen. */
export function familyMeans({ families }: FamilyMatch, girl: string): string {
  const payer = families.length === 1 ? families[0]!.payer : null;
  return `${families.length === 1 ? "Si lo es" : "Si va con una"}, sus cuotas irán juntas${payer ? `, las paga ${payer}` : ""} y quien ya entra en Zaltyko por esa familia verá también a ${girl}. Después no se pueden separar desde aquí.`;
}

/** Each family by who is in it, and the one that is none of them. */
export const familyAnswers = ({ families }: FamilyMatch): Array<{ label: string; sameFamily: string | null }> => [
  ...families.map(({ familyId, gymnasts, payer }) => ({
    label: families.length === 1 ? "Sí, es la misma familia" : gymnasts.length ? `Con ${names(gymnasts)}` : `La de ${payer ?? "antes"}, sin gimnastas ahora`,
    sameFamily: familyId,
  })),
  { label: families.length === 1 ? "No, es otra familia" : "Con ninguna: es otra familia", sameFamily: null },
];
