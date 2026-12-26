import { isAssistantOn } from "../domain/assistant";
import { getAssistantStatus, isAssistantAvailable } from "./storage";

/** Every page of the club asks, so whether its tables are there is remembered for a moment. */
const TTL_MS = 30_000;
let known: { available: boolean; until: number } | null = null;

/**
 * Whether the assistant is offered to this person. The owner always sees it: she
 * is who turns it on. The rest of the management, once it is on. A coach has
 * nothing there that Hoy does not give her. It only decides what is shown: the
 * page and every use check again.
 */
export async function isAssistantOffered(
  member: Readonly<{ role: string }> | null | undefined,
  organizationId: string | null | undefined
): Promise<boolean> {
  if (!isAssistantOn() || !member || !organizationId || member.role === "coach") return false;
  if (!known || known.until <= Date.now()) known = { available: await isAssistantAvailable(), until: Date.now() + TTL_MS };
  if (!known.available) return false;
  if (member.role === "owner") return true;
  try {
    return (await getAssistantStatus(organizationId)).accepted;
  } catch {
    return false;
  }
}
