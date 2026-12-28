import { useRef, useState } from "react";

import { clubRequest, ClubRequestError, commandKey, errorText } from "@/lib/club-ui/request";

/**
 * One request at a time, with its key. Without an answer nobody knows if it was done: `again` stays on, nothing may be changed, and the
 * same request goes again whatever has been touched meanwhile.
 */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  /** With what to do after it: what goes again may not be what the button that was pressed says. */
  const sent = useRef<{ url: string; method: string; body: string; key: string; done: (answer: never) => void; refused?: (cause: ClubRequestError) => Promise<void> | void } | null>(null);

  async function send<T>(
    { url, method = "POST", body, name }: { url: string; method?: "POST" | "PATCH" | "DELETE"; body: unknown; /** Of its key. */ name: string },
    done: (answer: T) => void,
    refused?: (cause: ClubRequestError) => Promise<void> | void
  ): Promise<void> {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    sent.current ??= { url, method, body: JSON.stringify(body), key: commandKey(name), done, refused };
    const now = sent.current;
    try {
      const answer = await clubRequest<never>(now.url, { method: now.method, headers: { "content-type": "application/json", "idempotency-key": now.key }, body: now.body });
      sent.current = null;
      setAgain(false);
      now.done(answer);
    } catch (cause) {
      const answered = cause instanceof ClubRequestError && cause.answered;
      setAgain(!answered);
      setError(errorText(cause));
      if (answered) {
        sent.current = null;
        await now.refused?.(cause);
      }
    }
    sending.current = false;
    setBusy(false);
  }
  return { busy, again, held: busy || again, error, setError, send };
}
