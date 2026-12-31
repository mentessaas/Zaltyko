import { z } from "zod";

import { withPerson } from "@/app/api/v1/events/open-http";
import { eventId, withEventFollower } from "@/app/api/v1/owner/club-events-http";
import { invalidInput, noStore } from "@/app/api/v1/owner/session-plan-http";
import { apiCreated, apiSuccess } from "@/lib/api-response";
import { containsKnownMalware } from "@/lib/uploads/file-security";
import { addFile, removeFile } from "@/modules/club-events/application/open";
import { FILE_MAX_BYTES, fileName, fileTypeOf } from "@/modules/club-events/domain/open-event";

type Context = { params: Promise<{ eventId: string }> };
/** The file and the few words that go with it. */
const BODY_MAX = FILE_MAX_BYTES + 20_000;
const wrong = (words: string) => invalidInput(words, "invalid-event-file", []);

// @auth-flexible route-guard-reason: withEventFollower asks for a session and the same origin; the service only adds a document to an event that this person organises, as a coach or running its club, and answers 404 for any other (ADR-0042).
export const POST = (request: Request, { params }: Context) =>
  withEventFollower(request, async (userId) => {
    if (Number(request.headers.get("content-length") ?? 0) > BODY_MAX) return wrong("Pesa demasiado. Como mucho, 5 MB.");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || !file.size) return wrong("Elige un documento.");
    if (file.size > FILE_MAX_BYTES) return wrong("Pesa demasiado. Como mucho, 5 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    // What it is, by what is inside: its name and what the browser says are of whoever sends it.
    const type = fileTypeOf(bytes);
    if (!type || containsKnownMalware(bytes)) return wrong("Solo valen documentos PDF y música MP3.");
    const id = await addFile(userId, eventId((await params).eventId), { name: fileName(file.name), type, bytes, onlyGoing: form?.get("onlyGoing") === "true" });
    return noStore(apiCreated({ id }));
  });

// @auth-flexible route-guard-reason: same guard and same service as POST.
export const DELETE = (request: Request, { params }: Context) =>
  withPerson(request, z.object({ fileId: z.guid() }).strict(), async (userId, { fileId }) => {
    await removeFile(userId, eventId((await params).eventId), fileId);
    return noStore(apiSuccess({ saved: true }));
  });
