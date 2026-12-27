"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// On the server there is nothing to open, and React complains of the other one.
const useBrowserEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

interface ClubDialogProps {
  open: boolean;
  onClose: () => void;
  /** Something inside is shown only once: a tap outside does not close it. Escape does. */
  keep?: boolean;
  label: string;
  children: ReactNode;
  className?: string;
}

/**
 * The browser's own dialog: it traps the focus, gives it back and closes with
 * Escape. It stays inside `.club`, so it needs no scope of its own.
 */
export function ClubDialog({ open, onClose, keep = false, label, children, className }: ClubDialogProps) {
  const box = useRef<HTMLDialogElement>(null);

  // Before the browser takes the dialog away: closed after that, it does not give the focus back.
  useBrowserEffect(() => {
    const dialog = box.current;
    if (!dialog || !open) return;
    const page = document.documentElement;
    const before = page.style.overflow;
    dialog.showModal();
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = before;
      dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={box}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === box.current && !keep) onClose();
      }}
      className={cn(
        // `club`: it keeps its own colours when it opens from a piece that lies on a cloth.
        "club w-[min(560px,calc(100%-24px))] [--club-focus:var(--club-go)] overflow-auto rounded-[26px] bg-club-bg p-0 text-club-ink shadow-[0_0_0_1px_var(--club-line),0_20px_60px_#0b0d2050] backdrop:bg-[#0a0620]/60",
        className
      )}
    >
      {open ? children : null}
    </dialog>
  );
}
