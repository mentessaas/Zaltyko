import { MyEvents } from "@/components/club/events/MyEvents";
import { SavedEvents } from "@/components/club/events/SavedEvents";
import { listSaved } from "@/modules/club-events/application/follow";
import { coachWho, listMine, listShown } from "@/modules/club-events/application/open";
import { areOpenEventsAvailable } from "@/modules/club-events/application/shared";
import { todayIn } from "@/modules/scheduling/domain/calendar";

import { SAVED_METADATA, savedPage } from "./saved-page";

export const dynamic = "force-dynamic";
export const metadata = SAVED_METADATA;

export default function SavedEventsPage() {
  return savedPage("", async (userId) => {
    const saved = await listSaved(userId);
    if (!(await areOpenEventsAvailable())) return <SavedEvents events={saved} />;
    const [mine, shown, coach] = await Promise.all([listMine(userId), listShown(userId), coachWho(userId)]);
    return <MyEvents {...mine} saved={saved} shown={shown} coach={coach && { currency: coach.currency }} today={todayIn(coach?.timeZone ?? "Europe/Madrid")} />;
  });
}
