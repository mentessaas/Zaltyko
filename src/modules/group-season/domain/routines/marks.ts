import type { Macro, Track } from "../macro/macro";
import { SKILL } from "../macro/programme";
import { EL, type Free } from "./elements";
import type { Line } from "./start";
import { SURE } from "./today";

/** The skill of the season that is the same as an element of a routine. The rest are found by the number that she chose there. */
const SKILL_OF: Record<Free, Readonly<Record<string, string>>> = {
  UB: {
    "1.101": "kippe",
    "1.104": "kippe-bs",
    "p-45": "imp-45",
    "2.101": "imp-vert",
    "2.201": "imp-vert",
    "p-pisar": "cambio-bi",
    "x-pisar": "cambio-bi",
    "c-5.108": "ub-plantas",
    "c-5.105": "ub-plantas",
    "2.105": "vuelta-apoyo",
    "p-quinta": "quinta",
    "p-stalder": "quinta",
    "p-pisada": "quinta",
    "p-molino": "molino-pierna",
    "3.201": "molino",
  },
  BB: {},
  FX: { "p-540": "fx-giro540", "3.105b": "fx-flic-ad", "5.101": "fx-mortal" },
};
/** Said once for both: what she marks in one place is marked in the other. */
export function trackOf({ tracks }: Macro, app: Free, id: string): Track | undefined {
  const skill = SKILL_OF[app][id];
  const { fig } = EL[app][id]!;
  const chosen = (track: Track) => Boolean(fig) && id === fig && track.fig === fig && Boolean(SKILL[track.id]!.pick);
  return tracks.find((track) => track.app === app && (skill ? track.id === skill : chosen(track)));
}
/** Whole marks, as the season shows them. */
export const markOfTrack = ({ mark }: Track, week: number) => Math.floor(mark[Math.min(week, mark.length - 1)]! + 0.001);
/** How she does the element of a line. What nobody has said is taken for ready. */
export function markOfLine(plan: Macro, app: Free, line: Line, week: number): number {
  const track = trackOf(plan, app, line.id);
  return track ? markOfTrack(track, week) : (line.mark ?? SURE);
}
