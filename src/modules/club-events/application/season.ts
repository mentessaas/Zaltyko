import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getGroupSeason, listMacrosOf, saveGroupSeason } from "@/modules/group-season/application/season-service";
import { competes, seasonAnswersSchema } from "@/modules/group-season/domain/answers";
import { eventIn, sameDay, sportOfWho, withEvent, type MacroAnswers } from "@/modules/group-season/domain/macro/answers";
import type { OperationalActor } from "@/modules/shared/application/actor";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import type { EventKind, EventPoster } from "../domain/club-event";
import { areEventSavesAvailable } from "./follow";
import { areClubEventsAvailable, areOpenEventsAvailable, isReadable, notFound, readEvent } from "./shared";

/**
 * An event in the macrocycle of a group (ADR-0041): who coaches puts it there with a press, and moves it when the organiser changes the day. The
 * plan keeps a name, a day and which event it is; it never reads the event again on its own.
 */

/** What goes in a macrocycle is something where they are looked at. */
export const goesInSeason = ({ kind }: { kind: EventKind }) => kind === "competition" || kind === "friendly";
/** And of their sport, when it says which one. */
const suits = ({ who }: MacroAnswers, discipline: EventPoster["discipline"]) => discipline === null || discipline === sportOfWho(who);

export interface SeasonChoice {
  organizationId: string;
  club: string;
  locationId: string;
  groupId: string;
  group: string;
  main: { name: string; date: string };
  /** Where this plan has the event, if it does, and on which day. */
  has: { main: boolean; date: string } | null;
  /** Another competition that it already has that day: putting this one there takes its place. */
  same: string | null;
}

/** Null when there are no macrocycles to offer. Those that are over do not count. */
export async function seasonChoices(
  userId: string,
  event: { id: string; kind: EventKind; discipline: EventPoster["discipline"]; startsOn: string },
  organizationId: string | null = null
): Promise<SeasonChoice[] | null> {
  if (!goesInSeason(event)) return null;
  const found = await listMacrosOf(userId, organizationId);
  if (!found) return null;
  return found
    .filter(({ answers }) => suits(answers, event.discipline) && (answers.to >= event.startsOn || eventIn(answers, event.id)))
    .map(({ answers, ...group }) => ({ ...group, main: { name: answers.name, date: answers.main }, has: eventIn(answers, event.id), same: sameDay(answers, { id: event.id, date: event.startsOn }) }));
}

export async function putInSeason(input: {
  actor: OperationalActor;
  organizationId: string;
  locationId: string;
  groupId: string;
  eventId: string;
  main: boolean;
}): Promise<void> {
  const { actor, organizationId, locationId, groupId } = input;
  if (!(await areClubEventsAvailable())) throw notFound();
  // One that she follows, one where her club goes, or one of her club.
  const saves = await areEventSavesAvailable();
  const event = await readEvent(
    db,
    sql`e.id=${input.eventId}::uuid and (e.organization_id=${organizationId}::uuid
      or exists (select 1 from zaltyko.club_event_clubs c where c.event_id=e.id and c.organization_id=${organizationId}::uuid)
      or ${saves ? sql`(${isReadable(sql`e`, await areOpenEventsAvailable())} and exists (select 1 from zaltyko.club_event_saves s where s.event_id=e.id and s.user_id=${actor.userId}::uuid and s.cut_at is null))` : sql`false`})`
  );
  if (!event || event.status === "cancelled" || event.over || !goesInSeason(event)) throw notFound();
  const { saved, today } = await getGroupSeason({ actor, groupId, query: { organizationId, locationId } });
  if (!saved?.answers || !competes(saved.answers)) {
    throw new OperationalError("INVALID_STATE_TRANSITION", "Este grupo todavía no tiene macrociclo. Prepáralo primero.", 409);
  }
  if (!suits(saved.answers, event.discipline)) throw notFound();
  const read = seasonAnswersSchema.safeParse(withEvent(saved.answers, { id: event.id, name: event.title, date: event.starts_on }, input.main, today));
  if (!read.success) throw new OperationalError("INVALID_RELATION", read.error.issues[0]!.message, 422);
  await saveGroupSeason({ actor, groupId, command: { organizationId, locationId, expectedRevision: saved.revision, answers: read.data } });
}
