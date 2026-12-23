"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { OFFLINE_ATTENDANCE_EVENT } from "@/lib/offline-attendance/events";
import type { ConfirmedMark, FlushSummary } from "@/lib/offline-attendance/queue";
import type { ListEntry } from "@/lib/offline-attendance/save-list";
import { hasOfflineAttendanceData } from "@/lib/offline-attendance/sign-out";
import type { QueuedMark } from "@/lib/offline-attendance/types";
import type { AttendanceMark, ClubClass } from "@/modules/owner-dashboard/application/club-day";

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
export const defaultMarkDate = (item: Pick<ClubClass, "startsAt">, now = Date.now()) =>
  new Date(Math.max(Date.parse(item.startsAt) - 24 * HOUR_MS, now - 5 * 24 * HOUR_MS));

export type SaveNotice =
  | { kind: "waiting"; signedOut: boolean }
  | { kind: "replaced" }
  /** Before the class: who gave notice is noted, the list is still to be taken. */
  | { kind: "noted" }
  | { kind: "rejected"; names: string[] }
  | { kind: "error" };

export interface RollCalls {
  /** The classes with what this phone knows on top of what the server said. */
  classes: ClubClass[];
  /** Marks on screen of one class; a gymnast without one is here. */
  marksOf: (item: ClubClass) => Record<string, AttendanceMark | undefined>;
  mark: (classId: string, gymnastId: string, mark: AttendanceMark) => void;
  forget: (classId: string) => void;
  /**
   * True when the class has nothing left to do on this screen. `onlyTapped`:
   * the class is still far away, so nobody is recorded by default.
   */
  save: (item: ClubClass, options?: { onlyTapped?: boolean }) => Promise<boolean>;
  hasTaps: (classId: string) => boolean;
  isSaving: (classId: string) => boolean;
  noticeOf: (item: ClubClass) => SaveNotice | undefined;
}

export function useRollCalls(input: {
  organizationId: string;
  classes: readonly ClubClass[];
  /** The screen is seen again and has nothing unsaved: runs before reading the day. */
  onReturn?: () => void;
}): RollCalls {
  const { organizationId, classes: fromServer, onReturn } = input;
  const router = useRouter();
  const [touched, setTouched] = useState<ByClass<Mark>>({});
  const [confirmed, setConfirmed] = useState<ByClass<Mark>>({});
  const [queued, setQueued] = useState<QueuedMark[]>([]);
  const [saving, setSaving] = useState<readonly string[]>([]);
  const [notices, setNotices] = useState<Record<string, SaveNotice | undefined>>({});
  const [signedOut, setSignedOut] = useState(false);
  const busy = useRef(false);
  const returned = useRef(onReturn);

  useEffect(() => {
    busy.current = saving.length > 0 || Object.values(touched).some((marks) => Object.keys(marks).length > 0);
    returned.current = onReturn;
  });

  const readQueue = useCallback(async () => {
    // Nothing was ever kept on this phone: no storage to open.
    if (!hasOfflineAttendanceData()) return;
    try {
      const runtime = await import("@/lib/offline-attendance/runtime");
      const userId = await runtime.resolveUserId();
      const all = await runtime.getOfflineStore().listQueued();
      setQueued(
        all.filter((mark) => mark.source === "owner" && mark.userId === userId && mark.academyId === organizationId)
      );
    } catch {
      // Without storage there is no queue: the screen shows what the server said.
    }
  }, [organizationId]);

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

  // Loaded while there is signal: without it, saving could not even reach the phone.
  useEffect(() => {
    void import("@/lib/offline-attendance/save-list").catch(() => undefined);
  }, []);

  useEffect(() => {
    void readQueue();
    const onChange = (event: Event) => {
      const flush = (event as CustomEvent<{ flush?: FlushSummary }>).detail?.flush;
      keepConfirmed(
        flush?.confirmed.filter((mark) => mark.source === "owner" && mark.academyId === organizationId) ?? []
      );
      if (flush?.supersededMarks.length) router.refresh();
      void readQueue();
    };
    // Coming back to a screen left open: read the day again, unless there are taps to lose.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || busy.current) return;
      returned.current?.();
      router.refresh();
    };
    window.addEventListener(OFFLINE_ATTENDANCE_EVENT, onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(OFFLINE_ATTENDANCE_EVENT, onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [keepConfirmed, organizationId, readQueue, router]);

  // "It will leave by itself" has to be true while this screen is open.
  const waiting = queued.some(({ state }) => state === "pending");
  useEffect(() => {
    if (!waiting) return;
    const send = () =>
      void import("@/lib/offline-attendance/runtime")
        .then((runtime) => runtime.syncPendingAttendance())
        .catch(() => undefined);
    const timer = window.setInterval(send, RETRY_MS);
    window.addEventListener("online", send);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", send);
    };
  }, [waiting]);

  const onPhone = useMemo(() => new Map(queued.map((mark) => [`${mark.sessionId}:${mark.athleteId}`, mark])), [queued]);
  /** Turned down by the server: still what the coach meant, and never shown as saved. */
  const refused = useCallback(
    (classId: string, gymnastId: string) => {
      const mark = onPhone.get(`${classId}:${gymnastId}`);
      return mark?.state === "failed" ? mark : undefined;
    },
    [onPhone]
  );

  const classes = useMemo(
    () =>
      fromServer.map((item) => ({
        ...item,
        gymnasts: item.gymnasts.map((gymnast) => {
          const phone = onPhone.get(`${item.id}:${gymnast.id}`);
          if (phone?.state === "pending") return { ...gymnast, mark: phone.status };
          const sent = confirmed[item.id]?.[gymnast.id];
          return sent && (!gymnast.recordedAt || gymnast.recordedAt < sent.at)
            ? { ...gymnast, mark: sent.mark, recordedAt: sent.at }
            : gymnast;
        }),
      })),
    [confirmed, fromServer, onPhone]
  );

  const marksOf = useCallback(
    (item: ClubClass) =>
      Object.fromEntries(
        item.gymnasts.map(({ id, mark }) => [
          id,
          touched[item.id]?.[id]?.mark ?? refused(item.id, id)?.status ?? mark ?? undefined,
        ])
      ),
    [refused, touched]
  );

  const mark = useCallback((classId: string, gymnastId: string, value: AttendanceMark) => {
    setTouched((all) => ({
      ...all,
      [classId]: { ...all[classId], [gymnastId]: { mark: value, at: new Date().toISOString() } },
    }));
    // What was said about the last save is over.
    setNotices((all) => (all[classId] ? { ...all, [classId]: undefined } : all));
  }, []);

  const forget = useCallback((classId: string) => {
    setTouched((all) => ({ ...all, [classId]: {} }));
  }, []);

  const save = useCallback(
    async (item: ClubClass, { onlyTapped = false }: { onlyTapped?: boolean } = {}) => {
      const entries: ListEntry[] = [];
      const settled: string[] = [];
      for (const gymnast of item.gymnasts) {
        const tap = touched[item.id]?.[gymnast.id];
        const before = refused(item.id, gymnast.id);
        if (onlyTapped && !tap && !before) continue;
        const status = tap?.mark ?? before?.status ?? gymnast.mark ?? "present";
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
      const notify = (notice?: SaveNotice) => setNotices((all) => ({ ...all, [item.id]: notice }));
      setSaving((all) => [...all, item.id]);
      notify();
      try {
        if (settled.length) {
          const store = (await import("@/lib/offline-attendance/runtime")).getOfflineStore();
          await Promise.all(settled.map((key) => store.deleteQueued(key)));
          await readQueue();
        }
        if (entries.length === 0) {
          forget(item.id);
          return true;
        }
        const { saveAttendanceList } = await import("@/lib/offline-attendance/save-list");
        const result = await saveAttendanceList({ organizationId, sessionId: item.id, entries });
        if (result.kind === "error") {
          notify({ kind: "error" });
          return false;
        }
        keepConfirmed(result.confirmed);
        setSignedOut(result.kind === "waiting" && result.signedOut);
        await readQueue();
        // The ones the server turned down keep their mark on screen; the queue says who they are.
        if (result.kind === "rejected") {
          notify({
            kind: "rejected",
            names: item.gymnasts.filter(({ id }) => result.enrollmentIds.includes(id)).map(({ name }) => name),
          });
          return false;
        }
        forget(item.id);
        if (result.kind === "saved") {
          if (result.replaced.length) notify({ kind: "replaced" });
          else if (onlyTapped) notify({ kind: "noted" });
          router.refresh();
        }
        return true;
      } catch {
        notify({ kind: "error" });
        return false;
      } finally {
        setSaving((all) => all.filter((id) => id !== item.id));
      }
    },
    [forget, keepConfirmed, organizationId, readQueue, refused, router, touched]
  );

  const hasTaps = useCallback((classId: string) => Object.keys(touched[classId] ?? {}).length > 0, [touched]);

  const isSaving = useCallback((classId: string) => saving.includes(classId), [saving]);

  const noticeOf = useCallback(
    (item: ClubClass): SaveNotice | undefined => {
      const names = item.gymnasts.filter(({ id }) => refused(item.id, id)).map(({ name }) => name);
      if (names.length) return { kind: "rejected", names };
      if (item.gymnasts.some(({ id }) => onPhone.get(`${item.id}:${id}`)?.state === "pending")) {
        return { kind: "waiting", signedOut };
      }
      return notices[item.id];
    },
    [notices, onPhone, refused, signedOut]
  );

  return { classes, marksOf, mark, forget, save, hasTaps, isSaving, noticeOf };
}
