import { describeConflict, type ScheduleConflict } from "@/modules/schedule-conflicts/domain/schedule-conflicts";
import { localDateOf } from "@/modules/scheduling/domain/calendar";

import { fullDay } from "./week";

function say(clash: ScheduleConflict): string {
  const { first, second } = clash;
  const day = fullDay(localDateOf(first.startsAt, first.timezone)).toLowerCase();
  if (clash.kind === "coach_overlap") {
    return `${clash.subjectName} tiene dos clases a la vez el ${day}: ${first.className} y ${second.className}.`;
  }
  if (clash.kind === "coach_travel") {
    return `${clash.subjectName} no llega de una sede a otra el ${day}: ${first.className} y ${second.className}.`;
  }
  return describeConflict(clash);
}

/** Somebody named in two classes at once. It is saved all the same: it only tells. */
export function clashText(warnings: ScheduleConflict[] | null | undefined): string {
  const [first, ...rest] = warnings ?? [];
  if (!first) return "";
  return ` Ojo: ${say(first)}${rest.length ? ` Y otras ${rest.length} ${rest.length === 1 ? "vez" : "veces"}.` : ""}`;
}
