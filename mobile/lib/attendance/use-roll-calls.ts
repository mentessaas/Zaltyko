import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import type { AttendanceMark, ClubClass } from '@/lib/club/contracts';

import { type ConfirmedMark, purgeExpiredQueue } from './queue';
import { type ListEntry, onMarksChanged, saveList, sendWaiting } from './send';
import { markStore } from './store';
import type { QueuedMark } from './types';

type ByClass<T> = Record<string, Record<string, T>>;
interface Mark {
  mark: AttendanceMark;
  at: string;
}

const HOUR_MS = 3_600_000;
const RETRY_MS = 30_000;

/**
 * "She is here" for a gymnast nobody touched is a default, not something the
 * coach saw. It is dated the day before the class, so that any mark somebody
 * did make wins over it, whoever saves first and however old this screen is.
 * Never older than the queue keeps a mark waiting for signal (seven days).
 */
export const defaultMarkDate = (item: Pick<ClubClass, 'startsAt'>, now = Date.now()) =>
  new Date(Math.max(Date.parse(item.startsAt) - 24 * HOUR_MS, now - 5 * 24 * HOUR_MS));

export type SaveNotice =
  | { kind: 'waiting'; signedOut: boolean }
  | { kind: 'replaced' }
  /** Before the class: who gave notice is noted, the list is still to be taken. */
  | { kind: 'noted' }
  | { kind: 'rejected'; names: string[] }
  | { kind: 'error' };

/** What the marks of a list turn into when it is saved. Apart, to be tested. */
export function entriesOf(
  item: ClubClass,
  taps: Readonly<Record<string, Mark | undefined>>,
  refused: (gymnastId: string) => QueuedMark | undefined,
  onlyTapped: boolean
): { entries: ListEntry[]; settled: string[] } {
  const entries: ListEntry[] = [];
  const settled: string[] = [];
  for (const gymnast of item.gymnasts) {
    const tap = taps[gymnast.id];
    const before = refused(gymnast.id);
    if (onlyTapped && !tap && !before) continue;
    const status = tap?.mark ?? before?.status ?? gymnast.mark ?? 'present';
    if (status === gymnast.mark) {
      // The server already says it: the one it turned down is not waiting for anything.
      if (before) settled.push(before.key);
      continue;
    }
    const at = tap?.at ?? before?.markedAt;
    entries.push({
      enrollmentId: gymnast.id,
      status,
      markedAt: at ? new Date(at) : defaultMarkDate(item),
      seenRecordedAt: gymnast.recordedAt,
    });
  }
  return { entries, settled };
}

/** The lists of the day: what the server said, with what this phone knows on top. The same rules as the web. */
export function useRollCalls(input: {
  userId: string;
  organizationId: string;
  classes: readonly ClubClass[];
  /** Reads the day again. */
  refresh: () => void;
}) {
  const { userId, organizationId, classes: fromServer, refresh } = input;
  const [touched, setTouched] = useState<ByClass<Mark>>({});
  const [confirmed, setConfirmed] = useState<ByClass<Mark>>({});
  const [queued, setQueued] = useState<QueuedMark[]>([]);
  const [saving, setSaving] = useState<readonly string[]>([]);
  const [notices, setNotices] = useState<Record<string, SaveNotice | undefined>>({});
  const [signedOut, setSignedOut] = useState(false);

  const readQueue = useCallback(async () => {
    const all = await markStore.listQueued().catch(() => []);
    setQueued(all.filter((mark) => mark.userId === userId && mark.academyId === organizationId));
  }, [organizationId, userId]);

  const keepConfirmed = useCallback((marks: readonly ConfirmedMark[]) => {
    if (!marks.length) return;
    setConfirmed((all) => {
      const next = { ...all };
      for (const mark of marks) {
        next[mark.sessionId] = {
          ...next[mark.sessionId],
          [mark.athleteId]: { mark: mark.status, at: mark.serverRecordedAt ?? mark.markedAt },
        };
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void purgeExpiredQueue(markStore)
      .catch(() => undefined)
      .then(readQueue);
    return onMarksChanged((summary) => {
      keepConfirmed(summary?.confirmed.filter((mark) => mark.academyId === organizationId) ?? []);
      // What waited has left: the day is read again, now that there is signal.
      if (summary && (summary.confirmed.length || summary.supersededMarks.length)) refresh();
      void readQueue();
    });
  }, [keepConfirmed, organizationId, readQueue, refresh]);

  // "It will leave by itself" has to be true while the app is open, and as soon as it comes back.
  const waiting = queued.some(({ state }) => state === 'pending');
  useEffect(() => {
    if (!waiting) return;
    const send = () => void sendWaiting(userId).catch(() => undefined);
    const timer = setInterval(send, RETRY_MS);
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') send();
    });
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, [userId, waiting]);

  const onPhone = useMemo(() => new Map(queued.map((mark) => [`${mark.sessionId}:${mark.athleteId}`, mark])), [queued]);
  /** Turned down by the server: still what the coach meant, and never shown as saved. */
  const refused = useCallback(
    (classId: string, gymnastId: string) => {
      const mark = onPhone.get(`${classId}:${gymnastId}`);
      return mark?.state === 'failed' ? mark : undefined;
    },
    [onPhone]
  );

  const classes = useMemo(
    () =>
      fromServer.map((item) => ({
        ...item,
        gymnasts: item.gymnasts.map((gymnast) => {
          const phone = onPhone.get(`${item.id}:${gymnast.id}`);
          if (phone?.state === 'pending') return { ...gymnast, mark: phone.status };
          const sent = confirmed[item.id]?.[gymnast.id];
          return sent && (!gymnast.recordedAt || gymnast.recordedAt < sent.at)
            ? { ...gymnast, mark: sent.mark, recordedAt: sent.at }
            : gymnast;
        }),
      })),
    [confirmed, fromServer, onPhone]
  );

  /** Marks on screen of one class; a gymnast without one is here. */
  const marksOf = (item: ClubClass): Record<string, AttendanceMark | undefined> =>
    Object.fromEntries(
      item.gymnasts.map(({ id, mark }) => [
        id,
        touched[item.id]?.[id]?.mark ?? refused(item.id, id)?.status ?? mark ?? undefined,
      ])
    );
  const mark = (classId: string, gymnastId: string, value: AttendanceMark) => {
    void Haptics.selectionAsync().catch(() => undefined);
    setTouched((all) => ({
      ...all,
      [classId]: { ...all[classId], [gymnastId]: { mark: value, at: new Date().toISOString() } },
    }));
    // What was said about the last save is over.
    setNotices((all) => (all[classId] ? { ...all, [classId]: undefined } : all));
  };
  const forget = (classId: string) => setTouched((all) => ({ ...all, [classId]: {} }));

  /**
   * True when the class has nothing left to do on this screen. `onlyTapped`:
   * the class is still far away, so nobody is recorded by default.
   */
  const save = async (item: ClubClass, { onlyTapped = false } = {}): Promise<boolean> => {
    const { entries, settled } = entriesOf(item, touched[item.id] ?? {}, (id) => refused(item.id, id), onlyTapped);
    const notify = (notice?: SaveNotice) => setNotices((all) => ({ ...all, [item.id]: notice }));
    setSaving((all) => [...all, item.id]);
    notify();
    try {
      for (const key of settled) await markStore.deleteQueued(key);
      if (settled.length) await readQueue();
      if (!entries.length) {
        forget(item.id);
        return true;
      }
      const result = await saveList({ userId, organizationId, sessionId: item.id, entries });
      keepConfirmed(result.confirmed);
      setSignedOut(result.kind === 'waiting' && result.signedOut);
      await readQueue();
      // The ones the server turned down keep their mark on screen; the queue says who they are.
      if (result.kind === 'rejected') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
        notify({
          kind: 'rejected',
          names: item.gymnasts.filter(({ id }) => result.enrollmentIds.includes(id)).map(({ name }) => name),
        });
        return false;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      forget(item.id);
      if (result.kind === 'saved') {
        if (result.replaced.length) notify({ kind: 'replaced' });
        else if (onlyTapped) notify({ kind: 'noted' });
        refresh();
      }
      return true;
    } catch {
      notify({ kind: 'error' });
      return false;
    } finally {
      setSaving((all) => all.filter((id) => id !== item.id));
    }
  };

  const noticeOf = (item: ClubClass): SaveNotice | undefined => {
    const names = item.gymnasts.filter(({ id }) => refused(item.id, id)).map(({ name }) => name);
    if (names.length) return { kind: 'rejected', names };
    if (item.gymnasts.some(({ id }) => onPhone.get(`${item.id}:${id}`)?.state === 'pending')) {
      return { kind: 'waiting', signedOut };
    }
    return notices[item.id];
  };

  return {
    classes,
    marksOf,
    mark,
    forget,
    save,
    noticeOf,
    hasTaps: (classId: string) => Object.keys(touched[classId] ?? {}).length > 0,
    isSaving: (classId: string) => saving.includes(classId),
  };
}
