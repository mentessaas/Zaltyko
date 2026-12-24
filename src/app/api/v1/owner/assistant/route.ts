import { z } from "zod";

import { apiSuccess } from "@/lib/api-response";
import { acceptAssistant, getAssistantStatus, withdrawAssistant } from "@/modules/assistant/application/storage";
import { resolveOwnerScope } from "@/modules/owner-dashboard/application/owner-scope";

import { admit, readBody, withAssistant, type AssistantCaller } from "./assistant-request";

const acceptSchema = z.object({ version: z.string().max(40) }).strict();

const management = ({ userId, organizationId }: AssistantCaller) => resolveOwnerScope({ userId, organizationId });

/** The owner turns the assistant on for her academy, with the text she has just read. */
// @auth-flexible route-guard-reason: withAssistant checks the flag, the same origin and the cookie session; resolveOwnerScope admits active management members of that academy and acceptAssistant only its owner. Limited per person and academy.
export async function PUT(request: Request) {
  return withAssistant(request, async (caller) => {
    const { version } = acceptSchema.parse(await readBody(request));
    const scope = await management(caller);
    await admit(scope, caller.userId);
    await acceptAssistant(scope, caller.userId, version);
    return apiSuccess(await getAssistantStatus(scope.organization.id));
  });
}

/** Turns it off for everybody in the academy, at once. */
// @auth-flexible route-guard-reason: withAssistant checks the flag, the same origin and the cookie session; resolveOwnerScope admits active management members of that academy and withdrawAssistant only owner or an admin with every site. Limited per person and academy.
export async function DELETE(request: Request) {
  return withAssistant(request, async (caller) => {
    const scope = await management(caller);
    await admit(scope, caller.userId);
    await withdrawAssistant(scope, caller.userId);
    return apiSuccess(await getAssistantStatus(scope.organization.id));
  });
}
