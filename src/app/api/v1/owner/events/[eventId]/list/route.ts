import { NextResponse } from "next/server";
import { z } from "zod";

import { eventId, withEventWriter } from "@/app/api/v1/owner/club-events-http";
import { noStore } from "@/app/api/v1/owner/session-plan-http";
import { downloadList } from "@/modules/club-events/application/organiser";

const schema = z.object({ organizationId: z.guid() }).strict();

// @auth-flexible route-guard-reason: withEventWriter admits only the owner or admin of the club that organises; ten an hour, never stored, and the audit log says who took it before there is a file.
export const POST = (request: Request, { params }: { params: Promise<{ eventId: string }> }) =>
  withEventWriter(
    request,
    schema,
    async (actor) =>
      noStore(
        new NextResponse(await downloadList(actor, eventId((await params).eventId)), {
          headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="lista-del-evento.csv"' },
        })
      ),
    { limit: 10, window: 60 * 60, of: "club-event-list" }
  );
