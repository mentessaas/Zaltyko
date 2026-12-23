import { z } from "zod";

import { getAthleteRecord } from "@/modules/owner-directory/application/athlete-record";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { directoryScopeShape, handleDirectoryRead } from "../../../directory-request";

const querySchema = z.object(directoryScopeShape).strict();

// @auth-flexible route-guard-reason: handleDirectoryRead requires a session and resolves the active membership, role and sites with resolveOwnerScope before reading; a gymnast outside them answers 404, a coach never receives family, birth date or money, and money needs owner or admin.
export async function GET(request: Request, context: { params: Promise<{ athleteId: string }> }) {
  const athleteId = z.guid().safeParse((await context.params).athleteId);
  return handleDirectoryRead(request, {
    query: querySchema,
    surface: "coach_operations",
    read: async (scope, _query, userId) => {
      if (!athleteId.success) throw new OperationalError("NOT_FOUND", "Gimnasta no encontrada", 404);
      return getAthleteRecord(scope, { athleteId: athleteId.data, userId });
    },
  });
}
