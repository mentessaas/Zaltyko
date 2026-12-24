import { CoachLibraryScreen } from "@/components/club/coach/CoachLibraryScreen";
import { CoachShell } from "@/components/club/coach/CoachShell";

import { requireOpenCoach } from "../_lib/coach-user";
import { libraryFor } from "../_lib/library";

export const dynamic = "force-dynamic";

export default async function CoachLibraryPage() {
  const { user, account, club } = await requireOpenCoach("/entrenadora/biblioteca");
  const { library, animations } = await libraryFor(account.disciplines);
  return (
    <CoachShell active="library" email={user.email} club={club}>
      <CoachLibraryScreen disciplines={library} animations={animations} onlyRhythmic={account.disciplines.join() === "gr"} />
    </CoachShell>
  );
}
