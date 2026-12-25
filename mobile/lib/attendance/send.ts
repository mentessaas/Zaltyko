import { ApiError, apiPost } from '@/lib/api/client';
import { forgetClub } from '@/lib/api/kept';
import { queryClient } from '@/lib/api/queries';

import { type ConfirmedMark, flushQueue, type FlushSummary, recordMark, type SendBatch } from './queue';
import { markStore } from './store';
import { type AttendanceStatus, queueKey, type SyncOutcome } from './types';

/** The same batch that the web sends: who comes is an enrollment, and each mark has the hour it was made. */
export const sendBatch: SendBatch = async ({ academyId, sessionId, entries }) => {
  try {
    const { results } = await apiPost<{
      results: { enrollmentId: string; outcome: SyncOutcome; recordedAt: string }[];
    }>('owner/attendance/sync', {
      organizationId: academyId,
      sentAt: new Date().toISOString(),
      entries: entries.map(({ athleteId, opId, status, markedAt, seenRecordedAt }) => ({
        opId,
        sessionId,
        enrollmentId: athleteId,
        status,
        markedAt,
        seenRecordedAt,
      })),
    });
    return {
      kind: 'ok',
      results: results.map(({ enrollmentId, outcome, recordedAt }) => ({
        athleteId: enrollmentId,
        outcome,
        recordedAt,
      })),
    };
  } catch (error) {
    if (!(error instanceof ApiError)) return { kind: 'retry' };
    if (error.problem === 'signed-out') return { kind: 'unauthorized' };
    return error.problem === 'refused'
      ? { kind: 'rejected', status: error.status, code: error.code }
      : { kind: 'retry' };
  }
};

type Listener = (summary?: FlushSummary) => void;
const listeners = new Set<Listener>();
/** Something changed in what waits on the phone. */
export function onMarksChanged(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const tell = (summary?: FlushSummary) => listeners.forEach((listener) => listener(summary));

async function flush(userId: string): Promise<FlushSummary> {
  const summary = await flushQueue(markStore, sendBatch, { userId });
  for (const id of summary.lostClubs) {
    await forgetClub(userId, id).catch(() => undefined);
    // Its day, if it is on screen, gets the same no, and with it the club leaves the app.
    void queryClient.invalidateQueries({ queryKey: ['today', userId, id] });
  }
  return summary;
}

export async function sendWaiting(userId: string): Promise<FlushSummary> {
  const summary = await flush(userId);
  tell(summary);
  return summary;
}

export interface ListEntry {
  enrollmentId: string;
  status: AttendanceStatus;
  /** When it was decided: the server keeps the latest of two people's marks. */
  markedAt: Date;
  seenRecordedAt: string | null;
}
export type SaveListResult =
  /** Everything is on the server. `replaced`: somebody else's later mark stayed. */
  | { kind: 'saved'; confirmed: ConfirmedMark[]; replaced: string[] }
  /** On this phone, waiting for signal or for the person to sign in again. */
  | { kind: 'waiting'; confirmed: ConfirmedMark[]; signedOut: boolean }
  /** The server said no to these for good. */
  | { kind: 'rejected'; confirmed: ConfirmedMark[]; enrollmentIds: string[] };

/** Saves a whole list. It is on the phone before it is sent: a cut in the middle loses nothing. */
export async function saveList(input: {
  userId: string;
  organizationId: string;
  sessionId: string;
  entries: readonly ListEntry[];
}): Promise<SaveListResult> {
  const { userId, organizationId, sessionId, entries } = input;
  for (const entry of entries) {
    await recordMark(markStore, {
      source: 'owner',
      userId,
      academyId: organizationId,
      sessionId,
      athleteId: entry.enrollmentId,
      status: entry.status,
      now: entry.markedAt,
      seenRecordedAt: entry.seenRecordedAt,
    });
  }
  const mine = async () =>
    (
      await Promise.all(entries.map((entry) => markStore.getQueued(queueKey(sessionId, entry.enrollmentId, userId))))
    ).flatMap((mark) => mark ?? []);

  const confirmed: ConfirmedMark[] = [];
  const replaced: string[] = [];
  let signedOut = false;
  // Twice at most: the first one may join a send that had already started without these marks.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const summary = await flush(userId);
    confirmed.push(...summary.confirmed.filter((mark) => mark.sessionId === sessionId));
    replaced.push(
      ...summary.supersededMarks.filter((mark) => mark.sessionId === sessionId).map((mark) => mark.athleteId)
    );
    signedOut = summary.stoppedBecause === 'unauthorized';
    if (summary.stoppedBecause || !(await mine()).some((mark) => mark.state === 'pending')) break;
  }
  const left = await mine();
  tell();
  const rejected = left.filter((mark) => mark.state === 'failed').map((mark) => mark.athleteId);
  if (rejected.length) return { kind: 'rejected', confirmed, enrollmentIds: rejected };
  return left.length ? { kind: 'waiting', confirmed, signedOut } : { kind: 'saved', confirmed, replaced };
}
