import { after } from "next/server";

import { apiSuccess } from "@/lib/api-response";
import { acceptCanonicalTeamInvitation } from "@/modules/staff/application/canonical-team-access";
import { welcomeCoach } from "@/modules/staff/application/coach-welcome";
import { giveInvitedClasses } from "@/modules/staff/application/invited-groups";
import { announceTeamJoined } from "@/modules/user-notices/application/club-notices";
import { teamIdempotencyKeySchema, teamTokenBodySchema } from "@/modules/staff/domain/team-access-contract";
import { invalidTeamInput, teamFeatureUnavailableResponse, withTeamUser } from "@/app/api/v1/owner/staff/team-route-helpers";

/** Her classes are given after the answer, one by one. */
export const maxDuration = 60;

// @auth-flexible route-guard-reason: withTeamUser authenticates with getCurrentUser; acceptance checks the confirmed Auth email, organization, inviter Owner-all, token, scopes and existing membership inside the locked canonical transaction.
export async function POST(request: Request) {
  const unavailable = teamFeatureUnavailableResponse();
  if (unavailable) return unavailable;
  const input = teamTokenBodySchema.safeParse(await request.json().catch(() => null));
  const key = teamIdempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
  if (!input.success || !key.success) return invalidTeamInput();
  return withTeamUser(request, async userId => {
    const accepted = await acceptCanonicalTeamInvitation({ ...input.data, userId, idempotencyKey: key.data });
    await announceTeamJoined({ memberId: accepted.membership.id, userId });
    // She is in already: a class that has changed since does not make her wait nor leaves her outside.
    after(async () => {
      await giveInvitedClasses({ memberId: accepted.membership.id, staffProfileId: accepted.membership.staffProfileId });
      // After her classes: the email says that they are in Hoy.
      if (!accepted.replayed) await welcomeCoach(accepted.membership.id);
    });
    return apiSuccess(accepted);
  }, { invitationLink: true });
}
