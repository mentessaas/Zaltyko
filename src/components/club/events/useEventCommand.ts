"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";

/** Sends one thing at a time and reads the page again: what is on the screen is always what the server has. */
export function useEventCommand(url: string, organizationId: string) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [sending, setSending] = useState(false);
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const say = (words: string) => {
    setSaid(words);
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };
  const read = () => startRefresh(() => router.refresh());
  /** Null when all of it is done; otherwise why not, said here unless the form says it. Read again too: perhaps somebody else changed it. */
  const send = async (
    commands: object[],
    done: string,
    quiet = false
  ): Promise<string | null> => {
    if (sending) return "Un momento: todavía se está guardando lo anterior.";
    setSending(true);
    try {
      for (const command of commands) {
        await clubRequest(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ organizationId, ...command }),
        });
      }
      say(done);
      return null;
    } catch (cause) {
      const why = errorText(cause);
      if (!quiet) say(why);
      return why;
    } finally {
      setSending(false);
      read();
    }
  };
  // The message goes apart: the rest is read while drawing, and a ref may not be.
  return [
    {
      send,
      say,
      said,
      read,
      busy: sending || refreshing,
      clear: () => setSaid(""),
    },
    status,
  ] as const;
}
