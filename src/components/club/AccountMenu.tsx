"use client";

import { useTheme } from "next-themes";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { OwnerSignOutButton } from "@/components/owner-dashboard/OwnerSignOutButton";
import { useHydrated } from "@/lib/auth/use-hydrated";
import { SAVED_EVENTS_PATH } from "@/modules/club-events/domain/club-event-link";

import { ClubIcon } from "./ClubIcon";
import type { HelpFor } from "./help/answers";
import { HelpDialog } from "./help/HelpDialog";

interface AccountMenuProps {
  /** Whose session it is. */
  email?: string | null;
  /** A frame that has no day. */
  alwaysNight?: boolean;
  /** Whose questions the help answers. Without it there is no help. */
  help?: HelpFor;
  /** Another place that is hers: her own space from a club, or a club from her space. */
  elsewhere?: { href: string; label: string };
  /** Where she draws herself, when it is on. */
  avatar?: string;
  /** Events between clubs are on: hers are in her account, whatever she is in a club (ADR-0041). */
  events?: boolean;
  /** Signing out ends her sessions on every device. */
  everywhere?: boolean;
}

/** Help, day or night, and leaving. The same for the club and for a family. */
export function AccountMenu({ email, alwaysNight = false, help, elsewhere, avatar, events = false, everywhere = false }: AccountMenuProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [helping, setHelping] = useState(false);
  const hydrated = useHydrated();
  const { resolvedTheme, setTheme } = useTheme();
  const night = hydrated && resolvedTheme === "dark";

  useEffect(() => {
    const close = (event: Event) => {
      const box = menu.current;
      if (!box?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        box.open = false;
        box.querySelector("summary")?.focus();
      } else if (!box.contains(event.target as Node)) box.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  const row =
    "flex min-h-12 w-full items-center rounded-xl px-3.5 text-left font-semibold hover:bg-club-fill disabled:opacity-55";
  return (
    <>
      <details ref={menu} className="relative shrink-0">
        <summary
          aria-label="Tu cuenta"
          className="grid h-12 w-12 cursor-pointer list-none place-items-center rounded-full bg-club-fill hover:bg-club-fill-2 [&::-webkit-details-marker]:hidden"
        >
          <ClubIcon name="cuenta" />
        </summary>
        <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl bg-club-bg p-1.5 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0b0d2030]">
          {email ? <p className="break-words px-3.5 py-2 text-[15px] text-club-soft">{email}</p> : null}
          {help ? (
            <button
              type="button"
              className={row}
              onClick={() => {
                menu.current!.open = false;
                setHelping(true);
              }}
            >
              Ayuda
            </button>
          ) : null}
          {avatar ? (
            <Link href={avatar} className={row}>
              Tu avatar
            </Link>
          ) : null}
          {events ? (
            <Link href={SAVED_EVENTS_PATH} className={row}>
              Eventos guardados
            </Link>
          ) : null}
          {elsewhere ? (
            <Link href={elsewhere.href} className={row}>
              {elsewhere.label}
            </Link>
          ) : null}
          {alwaysNight ? null : (
            <button
              type="button"
              disabled={!hydrated}
              onClick={() => setTheme(night ? "light" : "dark")}
              className={row}
            >
              {night ? "Modo día" : "Modo noche"}
            </button>
          )}
          <Link href="/borrar-cuenta" className={row}>
            Borrar mi cuenta
          </Link>
          <OwnerSignOutButton className={row} everywhere={everywhere} />
        </div>
      </details>
      {help ? (
        <HelpDialog
          who={help}
          open={helping}
          onClose={() => {
            setHelping(false);
            // What opened it is inside the menu, which is closed by now. The dialog closes first.
            requestAnimationFrame(() => menu.current?.querySelector("summary")?.focus());
          }}
        />
      ) : null}
    </>
  );
}
