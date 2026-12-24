"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { UserNotice, UserNotices } from "@/modules/user-notices/domain/user-notice";

import { ClubDialog } from "./ClubDialog";
import { ClubIcon } from "./ClubIcon";
import { ClubButton } from "./controls";

const NOTICES = "/api/v1/notices";
/** Coming back to the page asks again, but not at every change of window. */
const ASK_AGAIN_MS = 60_000;

/** "hoy, 17:05", "ayer, 9:30", "jue 18 dic". In the hours of the device: it is drawn only after asking. */
export function noticeWhen(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const dayOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((dayOf(now) - dayOf(date)) / 86_400_000);
  const time = new Intl.DateTimeFormat("es-ES", { hour: "numeric", minute: "2-digit", hour12: false }).format(date);
  if (days <= 0) return `hoy, ${time}`;
  if (days === 1) return `ayer, ${time}`;
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short" })
    .format(date)
    .replace(",", "");
}

/**
 * What the person has to know, wherever she is in the panel. Opening it is
 * reading it; what was new stays marked while it is open.
 */
export function ClubBell({ coach }: { coach: boolean }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notices, setNotices] = useState<UserNotice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);

  const ask = useCallback(async (): Promise<UserNotice[]> => {
    asked.current = Date.now();
    const found = await clubRequest<UserNotices>(NOTICES);
    setUnread(found.unread);
    setNotices(found.notices);
    setError(null);
    return found.notices;
  }, []);

  useEffect(() => {
    // Without an answer there is simply no number: opening it says what is wrong.
    const look = () => {
      if (document.visibilityState === "visible" && Date.now() - asked.current > ASK_AGAIN_MS) void ask().catch(() => {});
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [ask]);

  async function read() {
    setError(null);
    try {
      const fresh = (await ask()).filter(({ isNew }) => isNew).map(({ id }) => id);
      if (fresh.length === 0) return;
      await clubRequest(`${NOTICES}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noticeIds: fresh }),
      });
      setUnread((count) => Math.max(0, count - fresh.length));
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={unread ? `Avisos: ${unread} sin leer` : "Avisos"}
        onClick={() => {
          setOpen(true);
          void read();
        }}
        className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill hover:bg-club-fill-2"
      >
        <ClubIcon name="avisos" />
        {unread ? (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-club-due px-1.5 text-[13px] font-bold leading-none text-club-bg shadow-[0_0_0_2px_var(--club-bg)]"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      <ClubDialog
        open={open}
        onClose={() => setOpen(false)}
        label="Avisos"
        className="mx-auto mb-auto mt-3 max-h-[calc(100dvh-24px)] lg:mt-[10vh] lg:max-h-[78vh]"
      >
        <div className="p-5 lg:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Avisos</h2>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setOpen(false)}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-club-fill"
            >
              <ClubIcon name="cerrar" />
            </button>
          </div>
          {error ? (
            <div role="alert" className="mt-3 grid justify-items-start gap-3 rounded-2xl bg-club-fill p-4">
              <p>{error}</p>
              <ClubButton tone="soft" onClick={() => void read()}>
                Volver a intentarlo
              </ClubButton>
            </div>
          ) : null}
          {notices?.length ? (
            <ul className="mt-2">
              {notices.map((notice) => (
                <li key={notice.id} className="border-t border-club-line first:border-0">
                  <Link
                    href={notice.href}
                    onClick={() => setOpen(false)}
                    className="-mx-2 block rounded-2xl px-2 py-3.5 hover:bg-club-fill"
                  >
                    <span className="block break-words text-lg font-semibold leading-snug">{notice.title}</span>
                    <span className="mt-0.5 block whitespace-pre-line break-words">{notice.body}</span>
                    <span className="mt-1 block text-club-soft">
                      {notice.isNew ? <b className="font-semibold text-club-ink">Nuevo. </b> : null}
                      {noticeWhen(notice.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : error ? null : (
            <p role="status" className="mt-2 text-club-soft">
              {notices
                ? coach
                  ? "Cuando cambie una de tus clases, lo verás aquí."
                  : "Aquí verás las solicitudes de prueba, los cambios de tus clases y quién se une a tu equipo."
                : "Buscando tus avisos…"}
            </p>
          )}
        </div>
      </ClubDialog>
    </>
  );
}
