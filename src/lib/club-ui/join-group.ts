import type { GroupClassProposal } from "@/modules/groups/application/group-class-enrollment-service";
import { MAX_GROUP_CLASS_CONFIRMATION } from "@/modules/groups/domain/group-class-enrollment";

import { clubRequest } from "./request";

/**
 * Puts everybody of a group in the list of one of its classes. The server says
 * who is missing, so asking again after a failure only brings the ones left.
 */
export async function joinGroupToClass({
  organizationId,
  groupId,
  classId,
  keyFor,
  joined = new Map(),
}: {
  organizationId: string;
  groupId: string;
  classId: string;
  /** The same request keeps its key however many times it is sent. */
  keyFor: (body: string) => string;
  /** Filled in with who has been asked to join, and whether she needs a fee. */
  joined?: Map<string, boolean>;
}): Promise<void> {
  const base = `/api/v1/owner/groups/${groupId}/class-enrollments`;
  const query = new URLSearchParams({ organizationId });
  for (let more = true; more;) {
    const proposal = await clubRequest<GroupClassProposal>(`${base}?${query}`);
    const pairs = proposal.enrollments.filter((item) => item.classTemplateId === classId);
    more = proposal.truncated && pairs.length > 0;
    for (const { athleteId, needsFee } of pairs) joined.set(athleteId, needsFee);
    for (let at = 0; at < pairs.length; at += MAX_GROUP_CLASS_CONFIRMATION) {
      const body = JSON.stringify({
        organizationId,
        enrollments: pairs
          .slice(at, at + MAX_GROUP_CLASS_CONFIRMATION)
          .map(({ athleteId, classTemplateId }) => ({ athleteId, classTemplateId })),
      });
      await clubRequest(base, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": keyFor(body) },
        body,
      });
    }
  }
}
