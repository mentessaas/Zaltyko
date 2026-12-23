import { resolveLeotards } from "@/lib/club-ui/design";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";

/** Invented names, around the current time so that there is always a class on. */
const NAMES =
  "Abril Cano,Claudia Sanz,Noa Campos,Vera Molina,Lucía del Mar Ortiz,Lucía Prieto,Carla Reyes,Alma Vidal,Jimena Soto,Irene Lara,Martina Gil,Daniela Ríos,Emma Pardo,Valeria Cruz,Sara León,Olivia Marín,Leire Bravo,Aitana Rey".split(
    ","
  );

const GROUPS = [
  { id: "mini", name: "Mini" },
  { id: "base", name: "Base 3" },
  { id: "alevin", name: "Alevín B" },
  { id: "chicos", name: "Chicos", variant: "artistic_male" },
  { id: "absoluta", name: "Conjunto Absoluto" },
];

export function sampleDay(now: Date, twoAtOnce: boolean): ClubClass[] {
  const looks = resolveLeotards(GROUPS);
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const lesson = (
    id: string,
    group: number,
    from: number,
    length: number,
    place: string,
    coach: string,
    size: number,
    extra: Partial<ClubClass> = {}
  ): ClubClass => ({
    id,
    today: true,
    cancelled: false,
    name: GROUPS[group]!.name,
    look: looks.get(GROUPS[group]!.id)!,
    startsAt: at(from),
    endsAt: at(from + length),
    timezone: "Europe/Madrid",
    locationId: "00000000-0000-4000-8000-000000000002",
    place,
    coachNames: [coach],
    gymnasts: NAMES.slice(group, group + size).map((name, i) => ({
      id: `${id}-${i}`,
      athleteId: `gymnast-${group + i}`,
      name,
      trial: i === 4 && group === 1,
      mark: null,
      recordedAt: null,
    })),
    ...extra,
  });
  const saved = lesson("s1", 0, -95, 60, "Pista 2", "Ana", 9);
  saved.gymnasts = saved.gymnasts.map((gymnast, i) => ({
    ...gymnast,
    mark: i === 2 ? "absent" : i === 5 ? "excused" : i === 6 ? "late" : "present",
    recordedAt: at(-90),
  }));
  return [
    lesson("ayer", 2, -24 * 60 - 40, 90, "Pista 1", "Marta", 7, { today: false }),
    saved,
    lesson("s2", 1, -20, 60, "Pista 1", "Marta", 12),
    lesson("s3", 2, twoAtOnce ? 10 : 45, 90, "Pista 1", "Marta", 14),
    lesson("s4", 3, 50, 75, "Pista 2", "Iván", 6),
    lesson("s5", 4, 140, 60, "Pista 2", "Ana", 5, { cancelled: twoAtOnce }),
  ];
}
