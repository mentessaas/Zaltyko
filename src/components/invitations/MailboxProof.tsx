"use client";

import { MAILBOX_PROOF_WORDS as WORDS, type RecoveryEmailState } from "./useRecoveryEmail";

/** The step of the mailbox in the previous look of both invitations. The new one is in `club/entry/Invitation`. */
export function MailboxProof({
  state,
  onSend,
  onDone,
  styles,
}: {
  state: RecoveryEmailState;
  onSend: () => void;
  onDone: () => void;
  styles: { title: string; text: string; error: string; primary: string; secondary: string };
}) {
  const asked = state === "asked";
  return (
    <section aria-labelledby="mailbox-proof-title">
      <h2 id="mailbox-proof-title" className={styles.title}>{WORDS.title}</h2>
      <p role={asked ? "status" : undefined} className={`${styles.text} mt-3`}>{asked ? WORDS.asked : WORDS.detail}</p>
      {state === "wait" || state === "failed" ? <p role="alert" className={`${styles.error} mt-4`}>{WORDS[state]}</p> : null}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {asked ? <button type="button" className={styles.primary} onClick={onDone}>{WORDS.done}</button> : null}
        <button type="button" className={asked ? styles.secondary : styles.primary} disabled={state === "sending"} onClick={onSend}>
          {state === "sending" ? WORDS.sending : asked ? WORDS.again : WORDS.send}
        </button>
      </div>
    </section>
  );
}
