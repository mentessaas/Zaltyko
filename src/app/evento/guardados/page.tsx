import { SavedEvents } from "@/components/club/events/SavedEvents";
import { listSaved } from "@/modules/club-events/application/follow";

import { SAVED_METADATA, savedPage } from "./saved-page";

export const dynamic = "force-dynamic";
export const metadata = SAVED_METADATA;

export default function SavedEventsPage() {
  return savedPage("", async (userId) => <SavedEvents events={await listSaved(userId)} />);
}
