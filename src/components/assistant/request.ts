import { clubRequest } from "@/lib/club-ui/request";
import type { AssistantStatus, AssistantTool } from "@/modules/assistant/domain/assistant";

export interface Place {
  organizationId: string;
  /** Null: the whole club, said and not left out. */
  locationId: string | null;
}

const address = ({ organizationId, locationId }: Place) => new URLSearchParams({ organizationId, locationId: locationId ?? "todas" });
const json = { "content-type": "application/json" };

/** What the assistant proposes, or null when it has nothing good to say. It saves and sends nothing. */
export async function askAssistant<T>(tool: AssistantTool, place: Place, input: object): Promise<T | null> {
  const { proposal } = await clubRequest<{ proposal: T | null }>(`/api/v1/owner/assistant/${tool}?${address(place)}`, {
    method: "POST",
    headers: json,
    body: JSON.stringify(input),
  });
  return proposal;
}

export const switchAssistant = (place: Place, version: string | null) =>
  clubRequest<AssistantStatus>(`/api/v1/owner/assistant?${address(place)}`, {
    method: version ? "PUT" : "DELETE",
    ...(version ? { headers: json, body: JSON.stringify({ version }) } : {}),
  });
