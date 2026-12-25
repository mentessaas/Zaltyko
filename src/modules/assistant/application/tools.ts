import { z } from "zod";

import { getAthleteProgress } from "@/modules/athlete-progress/application/athlete-progress-service";
import { resolveOwnerScope, type OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import {
  isAssistantOn,
  isAssistantNamesOn,
  isToolOpen,
  mayUseTool,
  type AssistantOutcome,
  type AssistantRefusal,
  type AssistantTool,
  type ModelRequest,
} from "../domain/assistant";
import { listInputSchema, listRequest, photoRequest, prepareList, tidyList, type ListOutput } from "../domain/list";
import { knownPeople, mask, maskName, maskPhrase, mentionsHealth } from "../domain/minimise";
import { isPlainJpeg, photoInputSchema } from "../domain/photo";
import { questionInputSchema, questionRequest, questionsFor, type QuestionId, type QuestionOutput } from "../domain/questions";
import {
  CLUB_MARK,
  NAME_MARK,
  noticeInputSchema,
  noticeRequest,
  progressNoteInputSchema,
  progressNoteRequest,
  readNotice,
  readProgressNote,
  type NoticeOutput,
  type ProgressNoteOutput,
} from "../domain/writing";
import { answerQuestion } from "./answers";
import { askModel, worstCost } from "./model";
import { peopleOf } from "./people";
import { finishUse, recordButton, recordRefusal, reserveUse } from "./storage";

/**
 * The closed list of what the assistant can do (ADR-0035). Every tool gets the
 * scope the server resolved for this session and none has an argument for the
 * academy. None writes, sends, charges or deletes: each returns a proposal, and
 * the person confirms it in the screen that already did it.
 */

type Context = { scope: OwnerScope; userId: string; locationId: string | null; now: Date };

type Prepared<Output, Proposal> = {
  /** Null when no model is needed to answer. */
  request: ModelRequest<Output> | null;
  /** Null when what came back cannot be proposed. */
  finish: (output: Output | null, context: Context) => Promise<Proposal | null> | Proposal | null;
};

type Tool = {
  surface: "management" | "coach_operations";
  prepare: (context: Context, input: unknown) => Promise<Prepared<never, unknown>> | Prepared<never, unknown>;
};

/** Keeps each tool's own types inside and lets the list hold them all. */
function tool<Input, Output, Proposal>(definition: {
  surface: Tool["surface"];
  input: z.ZodType<Input>;
  prepare: (context: Context, input: Input) => Promise<Prepared<Output, Proposal>> | Prepared<Output, Proposal>;
}): Tool {
  return {
    surface: definition.surface,
    prepare: (context, input) =>
      definition.prepare(context, definition.input.parse(input)) as unknown as ReturnType<Tool["prepare"]>,
  };
}

/** Refused before anything is reserved or sent, and written down with its reason. */
class Refused extends Error {
  constructor(readonly reason: AssistantRefusal, readonly say: OperationalError) {
    super(reason);
  }
}

const UNAVAILABLE = new OperationalError("FEATURE_NOT_AVAILABLE", "El ayudante todavía no está disponible.", 503);

const healthIn = (what: string) =>
  new Refused(
    "health_data",
    new OperationalError("INVALID_RELATION", `${what} No se ha enviado nada.`, 422, { reason: "health_data" })
  );

export const TOOLS: Readonly<Record<AssistantTool, Tool>> = {
  list: tool({
    surface: "management",
    input: listInputSchema,
    prepare: (_context, { text }) => {
      const source = prepareList(text);
      // Everything spoke of health: there is nothing to send, and she sees why.
      if (!source.text.trim()) return { request: null, finish: () => tidyList({ rows: [] }, source) };
      return {
        request: listRequest(source),
        finish: (output: ListOutput | null) => (output ? tidyList(output, source) : null),
      };
    },
  }),

  photo: tool({
    surface: "management",
    input: photoInputSchema,
    prepare: (_context, { photo }) => {
      if (!isPlainJpeg(Buffer.from(photo, "base64"))) {
        throw new OperationalError("IMPORT_FILE_INVALID", "Esa foto no se puede leer. Vuelve a elegirla en esta pantalla.", 422);
      }
      return {
        request: photoRequest(photo),
        finish: (output: ListOutput | null) => (output ? tidyList(output, null) : null),
      };
    },
  }),

  notice: tool({
    surface: "management",
    input: noticeInputSchema,
    prepare: async ({ scope }, { brief }) => {
      if (mentionsHealth(brief)) throw healthIn("Quita lo que habla de salud. Si es para todas las familias, añádelo tú al final.");
      // The day and the place of an event come back in the draft: here they are marks, as a birth date and a home would be.
      // So is everybody the club has written down: a notice never needs to say who is in it.
      const people = knownPeople(await peopleOf(scope.organization.id));
      const masked = mask(brief, { dates: true, addresses: true, people });
      const source = { ...masked, text: maskPhrase(masked.text, scope.organization.name, CLUB_MARK) };
      return {
        request: noticeRequest(source),
        finish: (output: NoticeOutput | null) => (output ? readNotice(output, source, scope.organization.name) : null),
      };
    },
  }),

  question: tool({
    surface: "coach_operations",
    input: questionInputSchema,
    prepare: ({ scope }, input) => {
      const allowed = questionsFor(scope.member.role);
      /** What this person may ask is looked at again: the shape of an answer is not a permission. */
      const answer = async (id: string | undefined, context: Context) => {
        if (id === "none") return { id: "none" as const };
        return (allowed as string[]).includes(id ?? "") ? answerQuestion(id as QuestionId, context.scope, context.now) : null;
      };
      if ("id" in input) return { request: null, finish: (_output: QuestionOutput | null, context) => answer(input.id, context) };
      // In her words it can carry a name, and the buttons already ask the same.
      if (!isAssistantNamesOn()) throw UNAVAILABLE;
      if (mentionsHealth(input.text)) throw healthIn("Quita lo que habla de salud: para contestar no hace falta.");
      return {
        request: questionRequest(input.text, allowed),
        finish: (output: QuestionOutput | null, context: Context) => answer(output?.id, context),
      };
    },
  }),

  progress_note: tool({
    surface: "coach_operations",
    input: progressNoteInputSchema,
    prepare: async ({ scope, userId, locationId }, { athleteId, brief }) => {
      // The same reading as the screen where the note is saved: it says who she is, and that this person may see her.
      const { athlete, canWrite } = await getAthleteProgress({
        actor: { userId, memberId: scope.member.id },
        athleteId,
        query: { organizationId: scope.organization.id, locationId, objectiveStatus: null },
      });
      if (!canWrite) {
        throw new OperationalError("INVALID_STATE_TRANSITION", "La gimnasta está archivada: sus notas son de solo lectura.", 409);
      }
      const source = mask(brief, { dates: true, addresses: true });
      // Nothing that is stored goes with it: neither her objectives nor what others wrote about her.
      const sent = maskPhrase(maskName(source.text, athlete.name, NAME_MARK), scope.organization.name, CLUB_MARK);
      if (mentionsHealth(sent)) throw healthIn("Quita lo que habla de salud, de su peso o de una lesión: eso no va en esta nota.");
      return {
        request: progressNoteRequest(sent),
        finish: (output: ProgressNoteOutput | null) => (output ? readProgressNote(output, { sent, restore: (said) => source.restore(said).replaceAll(CLUB_MARK, scope.organization.name) }, athlete.name.split(" ")[0]!) : null),
      };
    },
  }),
};

export type AssistantResult = { outcome: "proposed"; proposal: unknown } | { outcome: "nothing"; proposal: null };

const REFUSED: Readonly<Record<Exclude<AssistantRefusal, "health_data">, OperationalError>> = {
  role: new OperationalError("FORBIDDEN", "Tu puesto en la academia no puede usar esto.", 403),
  not_accepted: new OperationalError("FEATURE_NOT_AVAILABLE", "La propiedad de la academia todavía no ha encendido el ayudante.", 409),
  suspended: new OperationalError("FEATURE_NOT_AVAILABLE", "El ayudante está parado para tu academia. Escríbenos a hola@zaltyko.com.", 409),
  academy_cap: new OperationalError("FEATURE_NOT_AVAILABLE", "Tu academia ya ha usado el ayudante todo lo que entra este mes. El día 1 vuelve a empezar.", 409),
  budget: new OperationalError("FEATURE_NOT_AVAILABLE", "El ayudante descansa hasta el mes que viene. Lo demás funciona igual.", 409),
  academy_closed: new OperationalError("INVALID_STATE_TRANSITION", "La academia no admite cambios ahora mismo.", 409),
  access_changed: new OperationalError("FORBIDDEN", "Tu acceso a la academia ha cambiado. Vuelve a entrar.", 403),
};

const sameAccess = (before: OwnerScope, after: OwnerScope) =>
  before.organization.id === after.organization.id &&
  before.member.id === after.member.id &&
  before.member.role === after.member.role &&
  before.selectedLocationId === after.selectedLocationId;

/**
 * One use, from the session to the proposal. `organizationId` and `locationId`
 * come from the address of the screen and are only believed after
 * `resolveOwnerScope` finds this person there.
 */
export async function runAssistant(command: {
  tool: AssistantTool;
  userId: string;
  organizationId: string;
  locationId: string | null;
  input: unknown;
  /** Between knowing who asks and doing anything: the limit per person. */
  admit?: (scope: OwnerScope) => Promise<void>;
  now?: Date;
}): Promise<AssistantResult> {
  const { userId, organizationId, locationId } = command;
  const name = command.tool;
  if (!isAssistantOn() || !isToolOpen(name)) throw UNAVAILABLE;
  const definition = TOOLS[name];
  const now = command.now ?? new Date();
  const whoAsks = () =>
    resolveOwnerScope({ userId, organizationId, locationId: locationId ?? undefined, surface: definition.surface });

  const scope = await whoAsks();
  await command.admit?.(scope);
  if (!mayUseTool(name, scope.member)) {
    await recordRefusal(scope, userId, name, "role");
    throw REFUSED.role;
  }
  if (!locationId && definition.surface === "coach_operations" && (name === "progress_note" || !scope.canViewOrganizationAggregate)) {
    // Otherwise the first of her sites would be chosen for her, in silence.
    throw new OperationalError("INVALID_RELATION", "Elige la sede.", 400);
  }

  const context: Context = { scope, userId, locationId, now };
  let prepared: Prepared<never, unknown>;
  try {
    prepared = await definition.prepare(context, command.input);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    await recordRefusal(scope, userId, name, error.reason);
    throw error.say;
  }

  const { request } = prepared;
  if (!request) {
    const proposal = await prepared.finish(null as never, context);
    if (proposal === null) {
      await recordRefusal(scope, userId, name, "role");
      throw REFUSED.role;
    }
    // Written, and allowed, before it is shown.
    const reason = await recordButton(scope, userId, name);
    if (reason) throw REFUSED[reason as keyof typeof REFUSED];
    return { outcome: "proposed", proposal };
  }

  const reserved = await reserveUse({ scope, userId, tool: name, worstMicros: worstCost(request) });
  if (!reserved.ok) throw REFUSED[reserved.reason as keyof typeof REFUSED];

  const answer = await askModel(request);
  let outcome: AssistantOutcome = "model_failed";
  let proposal: unknown = null;
  try {
    if (answer && !answer.refused) {
      // Who she was a few seconds ago is not enough to read or to show anything.
      const current = await whoAsks();
      if (!sameAccess(scope, current)) outcome = "withdrawn";
      else {
        proposal = await prepared.finish(answer.output as never, { ...context, scope: current });
        outcome = proposal !== null ? "proposed" : answer.output === null ? "nothing" : "rejected_output";
      }
    }
  } catch (error) {
    await finishUse(reserved.reservation, "withdrawn", answer?.spent ?? null);
    throw error;
  }
  const { stillAccepted } = await finishUse(reserved.reservation, outcome, answer?.spent ?? null);
  if (!stillAccepted) throw REFUSED.not_accepted;
  if (outcome === "withdrawn") throw REFUSED.access_changed;
  if (outcome === "model_failed") {
    throw new OperationalError("FEATURE_NOT_AVAILABLE", "El ayudante no contesta ahora. Puedes seguir a mano.", 503);
  }
  return proposal === null ? { outcome: "nothing", proposal: null } : { outcome: "proposed", proposal };
}
