import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";

import { FILE_TYPES, type FileType } from "../domain/open-event";

/** The private bucket of 20261231200000_open_events_candidate.sql. The path has ids only: neither the event nor the file is named in it. */
export const EVENT_FILES_BUCKET = "event-files";
const LINK_SECONDS = 60;

export const eventFilePath = (eventId: string, fileId: string, type: FileType) => `${eventId}/${fileId}.${FILE_TYPES[type]}`;
const bucket = () => getSupabaseAdminClient().storage.from(EVENT_FILES_BUCKET);

export async function putEventFile(eventId: string, fileId: string, type: FileType, bytes: Uint8Array): Promise<void> {
  const { error } = await bucket().upload(eventFilePath(eventId, fileId, type), bytes, { contentType: type, cacheControl: "60", upsert: false });
  if (error) throw new Error("The document could not be kept.");
}

/** Always as a download: what somebody else wrote is never drawn in a page of ours. */
export async function eventFileLink(eventId: string, fileId: string, type: FileType, name: string): Promise<string> {
  const { data, error } = await bucket().createSignedUrl(eventFilePath(eventId, fileId, type), LINK_SECONDS, { download: `${name}.${FILE_TYPES[type]}` });
  if (error || !data?.signedUrl) throw new Error("The document could not be opened.");
  return data.signedUrl;
}

/** One that is not there counts as deleted. */
export async function removeEventFiles(paths: string[]): Promise<void> {
  const { error } = await bucket().remove(paths);
  if (error) throw new Error("The documents could not be deleted.");
}
