"use client";

import { useCallback, useEffect, useState } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { resolveLeotards } from "@/lib/club-ui/design";
import { OFFLINE_ATTENDANCE_EVENT } from "@/lib/offline-attendance/events";
import {
  expireStoredAttendance,
  getOfflineStore,
  type OfflineAttendanceChange,
  pendingAttendanceCount,
  probeAuthenticated,
  resolveUserId,
  syncPendingAttendance,
} from "@/lib/offline-attendance/runtime";
import { getFreshSnapshots } from "@/lib/offline-attendance/snapshot";
import type { SnapshotSession, TodaySnapshot } from "@/lib/offline-attendance/types";
import type { ClubClass } from "@/modules/owner-dashboard/application/club-day";

import { ClubRoot } from "../ClubRoot";
import { ClubButton, Segmented } from "../controls";
import { ClubToday } from "./ClubToday";

/** The day of this phone: a list of yesterday must not look like the one of today. */
const today = () => new Intl.DateTimeFormat("en-CA").format(new Date());

function toClass({ date }: TodaySnapshot, session: SnapshotSession): ClubClass {
  const at = (time: string | null, or: string) => new Date(`${date}T${time?.slice(0, 5) ?? or}`).toISOString();
  const { club } = session;
  return {
    id: session.id,
    today: true,
    cancelled: false,
    name: club?.name ?? session.className,
    // Saved before the redesign: a leotard of its own.
    look: club?.look ?? resolveLeotards([{ id: session.classId }]).get(session.classId)!,
    startsAt: club?.startsAt ?? at(session.startTime, "00:00"),
    endsAt: club?.endsAt ?? at(session.endTime, "23:59"),
    timezone: club?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    locationId: "",
    place: club?.place ?? "",
    coachNames: [],
    ofOthers: club?.ofOthers,
    gymnasts: session.athletes.map(({ id, name }) => ({
      id,
      athleteId: "",
      name,
      trial: false,
      mark: session.marks[id]?.status ?? null,
      recordedAt: session.marks[id]?.recordedAt ?? null,
    })),
  };
}

/**
 * Hoy with no signal: the same screen over the list this phone kept. The page
 * carries nobody's data, so the service worker can keep it (public/sw.js), and
 * everything it needs comes with it: with no signal nothing else can be asked.
 */
export function OfflineClub() {
  const [saved, setSaved] = useState<TodaySnapshot[] | null>(null);
  const [club, setClub] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  /** What this phone still has to send. Only said once there is signal. */
  const [left, setLeft] = useState<number | null>(null);
  const [readAt] = useState(() => new Date().toISOString());
  const [wanted, setWanted] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await expireStoredAttendance();
      const userId = await resolveUserId();
      const all = userId ? await getFreshSnapshots(getOfflineStore(), userId) : [];
      setSaved(all.filter(({ source, date }) => source === "owner" && date === today()));
    } catch {
      setSaved([]);
    }
  }, []);

  useEffect(() => {
    setWanted(new URLSearchParams(window.location.search).get("sesion"));
    setOnline(navigator.onLine);
    void load();
    // With signal and signed out there is nothing to do here but sign in.
    void probeAuthenticated().then((signedIn) => {
      if (signedIn === false) window.location.replace("/auth/login");
    });
    const back = () => {
      setOnline(true);
      void syncPendingAttendance()
        .then(pendingAttendanceCount)
        .then(setLeft)
        .catch(() => undefined);
    };
    const gone = () => {
      setOnline(false);
      setLeft(null);
    };
    // The list of a club she is no longer in has just gone: it leaves the screen too.
    const changed = (event: Event) => {
      if ((event as CustomEvent<OfflineAttendanceChange>).detail?.forgottenClub) void load();
    };
    window.addEventListener("online", back);
    window.addEventListener("offline", gone);
    window.addEventListener(OFFLINE_ATTENDANCE_EVENT, changed);
    return () => {
      window.removeEventListener(OFFLINE_ATTENDANCE_EVENT, changed);
      window.removeEventListener("online", back);
      window.removeEventListener("offline", gone);
    };
  }, [load]);

  const snapshot = saved?.find(({ academyId }) => academyId === club) ?? saved?.[0];
  const classes = snapshot?.sessions.map((session) => toClass(snapshot, session)) ?? [];
  // A plain link: what is not kept in the phone has to be asked again.
  const home = `/owner/attendance${snapshot ? `?${new URLSearchParams({ organizationId: snapshot.academyId })}` : ""}`;
  return (
    <ClubRoot>
      <header className="club-top flex items-center gap-4 px-4 py-2.5 lg:px-7">
        <p className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 font-club-display text-[19px] font-bold">
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          <span className="truncate">{snapshot?.academyName?.trim() || "Zaltyko"}</span>
        </p>
      </header>
      <main className="mx-auto max-w-[1336px] px-4 pb-16 pt-1 lg:px-7">
        {online ? (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-[18px] bg-club-fill px-5 py-3.5"
          >
            <p className="min-w-[210px] flex-1">
              <b className="font-semibold">Ya hay conexión.</b>{" "}
              {left === 0 ? "No queda ninguna lista por enviar." : left ? "Estamos enviando tu lista." : null}
            </p>
            <ClubButton asChild className="bg-club-ink text-club-bg">
              <a href={home}>Volver a Zaltyko</a>
            </ClubButton>
          </div>
        ) : (
          <p className="mb-4 text-club-soft">Puedes pasar lista: se envía sola cuando vuelva la conexión.</p>
        )}
        {saved && saved.length > 1 ? (
          <Segmented
            label="Club"
            className="mb-4"
            options={saved.map(({ academyId, academyName }) => ({ value: academyId, label: academyName ?? "Club" }))}
            value={snapshot!.academyId}
            onChange={setClub}
          />
        ) : null}
        {!saved ? (
          <p role="status">Abriendo tu lista…</p>
        ) : classes.length ? (
          <ClubToday
            key={snapshot!.academyId}
            organizationId={snapshot!.academyId}
            classes={classes}
            openId={classes.some(({ id }) => id === wanted) ? wanted : null}
            readAt={readAt}
            timezone={classes[0]!.timezone}
            pending={null}
            offline
            links={{ schedule: home, requests: home, fees: home }}
          />
        ) : (
          <div className="grid max-w-[640px] justify-items-start gap-4">
            <h1 className="text-[31px] font-bold lg:text-[40px]">No hay lista de hoy en este móvil</h1>
            <p className="text-lg text-club-soft">
              Zaltyko guarda las clases del día cuando abres Hoy con conexión. Ábrelo antes de entrar al gimnasio y
              podrás pasar lista aunque dentro no haya cobertura.
            </p>
            <ClubButton asChild tone="soft">
              <a href={home}>Volver a intentarlo</a>
            </ClubButton>
          </div>
        )}
      </main>
    </ClubRoot>
  );
}
