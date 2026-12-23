import { z } from "zod";

import { listAthletes } from "@/modules/owner-directory/application/list-athletes";

import { directoryPageShape, directoryScopeShape, handleDirectoryRead } from "../directory-request";

const querySchema = z
  .object({
    ...directoryScopeShape,
    ...directoryPageShape,
    q: z.string().trim().max(80).optional(),
    groupId: z.union([z.guid(), z.literal("none")]).optional(),
    status: z.enum(["active", "archived"]).default("active"),
  })
  .strict();

// @auth-flexible route-guard-reason: handleDirectoryRead requires a session and resolves the active membership, role and sites with resolveOwnerScope before reading; a coach enters only for one site of their scope and gets active gymnasts with an open group or class there, without birth dates.
export async function GET(request: Request) {
  return handleDirectoryRead(request, { query: querySchema, surface: "coach_operations", read: listAthletes });
}
