import { z } from "zod";

import { listPendingFees } from "@/modules/owner-directory/application/pending-fees";

import { directoryPageShape, directoryScopeShape, handleDirectoryRead } from "../../directory-request";

const querySchema = z
  .object({ ...directoryScopeShape, ...directoryPageShape, groupId: z.guid().optional() })
  .strict();

// @auth-flexible route-guard-reason: handleDirectoryRead requires a session and resolves the management scope with resolveOwnerScope, which denies coaches; the service admits only owner and admin and limits charges to the sites of the scope.
export async function GET(request: Request) {
  return handleDirectoryRead(request, { query: querySchema, surface: "management", read: listPendingFees });
}
