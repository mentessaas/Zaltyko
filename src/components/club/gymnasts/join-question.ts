import { clubRequest } from "@/lib/club-ui/request";
import type { JoinQuestion } from "@/modules/extra-charges/domain/extra-charge";

export const JOINING = "/api/v1/owner/extra-charges/joining";
/** It is a question, not a step: nobody waits longer than this for it. */
const PATIENCE = 5000;

/** What to ask about the enrolment of a gymnast, or null when there is nothing to ask. */
export async function readJoinQuestion({ organizationId, locationId, athleteId }: { organizationId: string; locationId?: string | null; athleteId: string }): Promise<JoinQuestion | null> {
  const query = new URLSearchParams({ organizationId, athleteId, ...(locationId ? { locationId } : {}) });
  const wait = new AbortController();
  const timer = setTimeout(() => wait.abort(), PATIENCE);
  try {
    return (await clubRequest<{ question: JoinQuestion | null }>(`${JOINING}?${query}`, { signal: wait.signal })).question;
  } finally {
    clearTimeout(timer);
  }
}
