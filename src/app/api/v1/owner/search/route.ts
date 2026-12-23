import { z } from "zod";

import { searchDirectory } from "@/modules/owner-directory/application/search";

import { directoryScopeShape, handleDirectoryRead } from "../directory-request";

const querySchema = z.object({ ...directoryScopeShape, q: z.string().trim().min(2).max(80) }).strict();

// @auth-flexible route-guard-reason: handleDirectoryRead requires a session and resolves the active membership, role and sites with resolveOwnerScope before searching; a coach searches gymnasts, groups and classes of one site of their scope, never tutors or invoices.
export async function GET(request: Request) {
  return handleDirectoryRead(request, {
    query: querySchema,
    surface: "coach_operations",
    read: async (scope, query) => ({ items: await searchDirectory(scope, query.q) }),
  });
}
