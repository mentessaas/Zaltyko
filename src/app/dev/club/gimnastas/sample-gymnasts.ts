import { resolveLeotards } from "@/lib/club-ui/design";
import type { AthleteList, AthleteListItem } from "@/modules/owner-directory/application/list-athletes";

/** Invented people. */
const NAMES =
  "Abril Cano,Aitana Rey,Alma Vidal,Carla Reyes,Celia Roca,Claudia Sanz,Daniela Ríos,Elsa Rubio,Emma Pardo,Greta Pons,Hugo Marín,Irene Lara,Jimena Soto,Julia Pastor,Leire Bravo,Lucía del Mar Ortiz,Lucía Prieto,Martina Gil,Noa Campos,Nora Gallego,Olivia Marín,Sara León,Valeria Cruz,Vera Molina".split(
    ","
  );
const ADULTS = "Carmen Cano,Rosa Rey,Pilar Vidal y Juan Vidal,Marta Reyes,Ana Roca,Luis Sanz".split(",");
const GROUPS = [
  { id: "mini", name: "Mini" },
  { id: "base", name: "Base 3" },
  { id: "alevin", name: "Alevín B" },
  { id: "chicos", name: "Chicos", variant: "artistic_male" },
  { id: "absoluta", name: "Conjunto Absoluto" },
];
const none = { color: null, cut: null };

export function sampleGymnasts(now: Date, coach: boolean): AthleteList {
  const looks = resolveLeotards(GROUPS);
  const items = NAMES.map((name, i): AthleteListItem => {
    const group = i === 9 ? null : GROUPS[name.startsWith("Hugo") ? 3 : [1, 2, 0, 1, 4, 2][i % 6]!]!;
    return {
      athleteId: `g${i}`,
      name,
      givenName: name.split(" ")[0]!,
      familyName: name.split(" ").slice(1).join(" "),
      isActive: true,
      groups: group ? [{ groupId: group.id, name: group.name, locationId: "l", status: "active", leotard: none }] : [],
      classCount: group && i !== 13 ? 1 : 0,
      recentAttendance:
        i % 7 === 6
          ? []
          : Array.from({ length: 8 }, (_, k) => ({
              startsAt: new Date(now.getTime() - (k + 1) * 3 * 86_400_000).toISOString(),
              status:
                (i + k * 3) % 11 === 0
                  ? ("absent" as const)
                  : (i * k) % 13 === 5
                    ? ("late" as const)
                    : ("present" as const),
            })),
      ...(coach
        ? {}
        : {
            dateOfBirth: `${2012 + (i % 7)}-0${1 + (i % 9)}-15`,
            adults: i % 8 === 7 ? null : ADULTS[i % ADULTS.length]!,
            overdue: i % 9 === 2 ? [{ currency: "EUR", cents: 4500 }] : null,
          }),
    };
  });
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 100,
    withoutGroup: coach ? 0 : 1,
    groups: GROUPS.map((group) => ({
      groupId: group.id,
      name: group.name,
      locationId: "l",
      memberCount: items.filter((item) => item.groups[0]?.groupId === group.id).length,
      leotard: none,
      look: looks.get(group.id)!,
    })),
  };
}
