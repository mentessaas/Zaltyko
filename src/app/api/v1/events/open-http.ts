import type { NextResponse } from "next/server";
import type { z } from "zod";

import { withEventFollower } from "@/app/api/v1/owner/club-events-http";
import { invalidInput } from "@/app/api/v1/owner/session-plan-http";

/** What a person does by herself in an open event: her session, the same origin and valid data. The service says whether she may. */
export const withPerson = <Schema extends z.ZodType>(request: Request, schema: Schema, work: (userId: string, input: z.output<Schema>) => Promise<NextResponse>) =>
  withEventFollower(request, async (userId) => {
    const body = schema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      const said = body.error.issues.map(({ message }) => message).find((message) => !/^(Invalid|Too |Unrecognized|Expected)/.test(message));
      return invalidInput(said ?? "Revisa lo que has escrito.", "invalid-open-event", body.error.issues.map(({ path, message }) => ({ path: path.join("."), message })));
    }
    return work(userId, body.data as z.output<Schema>);
  });
