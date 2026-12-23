/**
 * Saves the whole list of one class of /owner. Every mark goes through the same
 * queue as the ones made with no signal, so a cut in the middle loses nothing:
 * what is not confirmed stays on the phone and leaves by itself.
 */
import { flushQueue, recordMark, type ConfirmedMark } from "./queue";
import { getOfflineStore, notifyOfflineAttendanceChanged, resolveUserId, sendBatch } from "./runtime";
import { createMemoryStore, type OfflineStore } from "./store";
import { queueKey, type AttendanceStatus } from "./types";

export interface ListEntry {
  enrollmentId: string;
  status: AttendanceStatus;
  /** When it was decided: the server keeps the latest of two people's marks. */
  markedAt: Date;
  /** `recordedAt` on screen, null when there was no mark. */
  seenRecordedAt: string | null;
}

export type SaveListResult =
  /** Everything is on the server. `replaced`: somebody else's later mark stayed. */
  | { kind: "saved"; confirmed: ConfirmedMark[]; replaced: string[] }
  /** On this phone, waiting for signal or for the person to sign in again. */
  | { kind: "waiting"; confirmed: ConfirmedMark[]; signedOut: boolean }
  /** The server said no to these for good. */
  | { kind: "rejected"; confirmed: ConfirmedMark[]; enrollmentIds: string[] }
  /** Nothing was kept anywhere. */
  | { kind: "error" };

export async function saveAttendanceList(input: {
  organizationId: string;
  sessionId: string;
  entries: readonly ListEntry[];
}): Promise<SaveListResult> {
  const userId = await resolveUserId();
  if (!userId) return { kind: "error" };

  const queue = async (store: OfflineStore) => {
    for (const entry of input.entries) {
      await recordMark(store, {
        source: "owner",
        userId,
        academyId: input.organizationId,
        sessionId: input.sessionId,
        athleteId: entry.enrollmentId,
        status: entry.status,
        now: entry.markedAt,
        seenRecordedAt: entry.seenRecordedAt,
      });
    }
    return store;
  };

  let store: OfflineStore;
  let kept = true;
  try {
    store = await queue(getOfflineStore());
  } catch {
    // The browser gives no storage (some private windows): send it straight away.
    kept = false;
    store = await queue(createMemoryStore());
  }

  const mine = async () => {
    const found = await Promise.all(
      input.entries.map((entry) => store.getQueued(queueKey(input.sessionId, entry.enrollmentId, userId)))
    );
    return found.flatMap((mark) => mark ?? []);
  };

  const confirmed: ConfirmedMark[] = [];
  const replaced: string[] = [];
  let signedOut = false;
  // Twice at most: the first one may join a send that had already started
  // without these marks.
  for (let attempt = 0; attempt < 2 && navigator.onLine !== false; attempt += 1) {
    const summary = await flushQueue(store, sendBatch, { userId });
    confirmed.push(...summary.confirmed.filter((mark) => mark.sessionId === input.sessionId));
    replaced.push(
      ...summary.supersededMarks.filter((mark) => mark.sessionId === input.sessionId).map((mark) => mark.athleteId)
    );
    if (kept) notifyOfflineAttendanceChanged({ flush: summary });
    signedOut = summary.stoppedBecause === "unauthorized";
    if (summary.stoppedBecause || !(await mine()).some((mark) => mark.state === "pending")) break;
  }

  const left = await mine();
  const rejected = left.filter((mark) => mark.state === "failed").map((mark) => mark.athleteId);
  if (rejected.length) return { kind: "rejected", confirmed, enrollmentIds: rejected };
  if (left.length === 0) return { kind: "saved", confirmed, replaced };
  if (!kept) return { kind: "error" };
  notifyOfflineAttendanceChanged();
  return { kind: "waiting", confirmed, signedOut };
}
