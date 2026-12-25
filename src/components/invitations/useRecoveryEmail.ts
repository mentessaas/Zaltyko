"use client";

import { useState } from "react";

import { askForRecoveryEmail } from "@/lib/auth/recovery-email";

export type RecoveryEmailState = "idle" | "sending" | "asked" | "wait" | "failed";

/** What an invitation says while she proves again that the mailbox is hers. The same words for the team and the families. */
export const MAILBOX_PROOF_WORDS = {
  title: "Elige una contraseña nueva",
  detail:
    "Tu cuenta es de antes de esta invitación. Para que nadie más pueda entrar con ella, te mandamos un correo y desde ahí eliges otra contraseña. Tu invitación te espera aquí.",
  send: "Mándame el correo",
  sending: "Un momento…",
  asked:
    "Te lo hemos mandado al correo de tu cuenta. Ábrelo ahora, en este mismo móvil u ordenador: el enlace dura unos minutos. Elige la contraseña y vuelve a esta pantalla.",
  done: "Ya la he cambiado",
  again: "Mandar otro correo",
  wait: "Has pedido varios correos seguidos. Espera unos minutos: tu invitación sigue valiendo.",
  failed: "No hemos podido mandar el correo. Prueba otra vez en unos minutos: tu invitación sigue valiendo.",
} as const;

/** Sends the email to the account that is signed in; `next` is where the invitation lives. */
export function useRecoveryEmail(next: string) {
  const [state, setState] = useState<RecoveryEmailState>("idle");
  async function send() {
    if (state === "sending") return;
    setState("sending");
    setState(await askForRecoveryEmail({ next }));
  }
  return { state, send: () => void send() };
}
