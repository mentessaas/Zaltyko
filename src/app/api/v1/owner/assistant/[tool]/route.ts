import { z } from "zod";

import { apiSuccess } from "@/lib/api-response";
import { runAssistant } from "@/modules/assistant/application/tools";
import { ASSISTANT_TOOLS } from "@/modules/assistant/domain/assistant";

import { admit, readBody, withAssistant } from "../assistant-request";

/** The model is given 45 seconds; the rest is for the second line of the record. */
export const maxDuration = 60;

const paramsSchema = z.object({ tool: z.enum(ASSISTANT_TOOLS) });

/** One use of the assistant. It answers with a proposal; saving or sending it is another request, to the route that already did it. */
// @auth-flexible route-guard-reason: withAssistant checks the flag, the same origin and the cookie session; runAssistant resolves the member with resolveOwnerScope (coaches only through coach_operations), checks the role of the tool, and repeats membership, role, site, acceptance and caps with the rows locked before anything is sent, and again before anything is shown. Limited per person and academy; closed when the counter is down.
export async function POST(request: Request, context: { params: Promise<{ tool: string }> }) {
  return withAssistant(request, async (caller) => {
    const { tool } = paramsSchema.parse(await context.params);
    const input = await readBody(request);
    return apiSuccess(await runAssistant({ ...caller, tool, input, admit: (scope) => admit(scope, caller.userId) }));
  });
}
