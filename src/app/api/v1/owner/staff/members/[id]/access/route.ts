import { apiError, apiSuccess } from "@/lib/api-response";
import {
  invalidTeamInput,
  teamFeatureUnavailableResponse,
  teamNoStore,
  withTeamManager,
} from "@/app/api/v1/owner/staff/team-route-helpers";
import { hasSameOrigin } from "@/modules/saas-billing/application/owner-access";
import { previewMemberAccess, returnMemberAccess, takeMemberAccess } from "@/modules/staff/application/member-access";
import {
  teamIdempotencyKeySchema,
  teamInvitationIdSchema,
  teamMemberVersionSchema,
  teamOrganizationSchema,
} from "@/modules/staff/domain/team-access-contract";

type Context = { params: Promise<{ id: string }> };

const fromAnotherSite = () =>
  teamNoStore(apiError("INVALID_ORIGIN", "La solicitud debe proceder de la misma web.", 403));

/** What both changes ask for: whose access, the version that was seen and a key of its own. */
async function change(request: Request, context: Context, body: unknown, apply: typeof takeMemberAccess) {
  const input = teamOrganizationSchema.safeParse(body);
  const id = teamInvitationIdSchema.safeParse((await context.params).id);
  const key = teamIdempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
  const version = teamMemberVersionSchema.safeParse(request.headers.get("if-match"));
  if (!input.success || !id.success || !key.success || !version.success) return invalidTeamInput();
  return withTeamManager(request, input.data.organizationId, async (actor) =>
    apiSuccess(
      await apply({
        ...input.data,
        memberId: id.data,
        version: version.data,
        actor,
        idempotencyKey: key.data,
      })
    )
  );
}

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

// @auth-flexible route-guard-reason: withTeamManager authenticates with getCurrentUser and resolveOwnerScope, admitting only owner/admin with every site or a manager; the transaction repeats that authorization and narrows whom each one may look at (an administrator only for the owner, a manager's own coaches, nobody herself nor an owner). Read-only.
export async function GET(request: Request, context: Context) {
  const unavailable = teamFeatureUnavailableResponse();
  if (unavailable) return unavailable;
  const input = teamOrganizationSchema.safeParse(queryOf(request));
  const id = teamInvitationIdSchema.safeParse((await context.params).id);
  if (!input.success || !id.success) return invalidTeamInput();
  return withTeamManager(request, input.data.organizationId, async (actor) =>
    apiSuccess(await previewMemberAccess({ ...input.data, memberId: id.data, actor }))
  );
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; withTeamManager authenticates with getCurrentUser and resolveOwnerScope, admitting only owner/admin with every site or a manager; the transaction repeats that authorization after the command lock, narrows whom each one may act on (an administrator only for the owner, a manager's own coaches, nobody herself nor an owner) and checks the locked member and its version.
export async function DELETE(request: Request, context: Context) {
  const unavailable = teamFeatureUnavailableResponse();
  if (unavailable) return unavailable;
  if (!hasSameOrigin(request)) return fromAnotherSite();
  return change(request, context, queryOf(request), takeMemberAccess);
}

// @auth-flexible route-guard-reason: same-origin cookie mutation; withTeamManager authenticates with getCurrentUser and resolveOwnerScope, admitting only owner/admin with every site or a manager; the transaction repeats that authorization after the command lock, narrows whom each one may act on (an administrator only for the owner, a manager's own coaches, nobody herself nor an owner) and checks the locked member, its version, the plan and its seats.
export async function POST(request: Request, context: Context) {
  const unavailable = teamFeatureUnavailableResponse();
  if (unavailable) return unavailable;
  if (!hasSameOrigin(request)) return fromAnotherSite();
  return change(request, context, await request.json().catch(() => null), returnMemberAccess);
}
