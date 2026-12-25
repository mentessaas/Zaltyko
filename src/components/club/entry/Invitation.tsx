import Link from "next/link";

import { MAILBOX_PROOF_WORDS, type RecoveryEmailState } from "@/components/invitations/useRecoveryEmail";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { EntryShell } from "./EntryShellLazy";

/** Where an invitation is. The page that owns its secret decides it; here it is only said. */
export type InvitationPhase =
  | "checking"
  | "missing"
  | "login"
  | "invalid"
  | "proof"
  | "ready"
  | "uncertain"
  | "accepted";

interface InvitationProps {
  phase: InvitationPhase;
  /** What she is invited to, once the server has read it. */
  offer: { title: string; detail: string } | null;
  accepted: { title: string; detail: string; href: string; action: string };
  busy: boolean;
  /** The club cannot take anybody now. */
  blocked?: boolean;
  /** Signing in happens in another tab, because this one keeps the invitation. */
  otherTab?: boolean;
  /** The email she needs first when her account is older than the invitation. */
  recovery: { state: RecoveryEmailState; send: () => void };
  onRetry: () => void;
  onAccept: () => void;
}

/** One question for each moment of an invitation, for the team and for the families. */
export function Invitation({
  phase,
  offer,
  accepted,
  busy,
  blocked = false,
  otherTab = false,
  recovery,
  onRetry,
  onAccept,
}: InvitationProps) {
  const tab = otherTab ? ({ target: "_blank", rel: "noopener noreferrer" } as const) : {};
  const said = {
    checking: { title: "Un momento", detail: "Estamos leyendo tu invitación." },
    missing: {
      title: "Falta el enlace",
      detail: "Vuelve a tocar el enlace que te pasó tu club. Si ya no lo tienes, pide otro.",
    },
    login: {
      title: "Entra para ver tu invitación",
      detail: `Usa el correo al que te invitaron. ${
        otherTab
          ? "Se abre en otra pestaña: no cierres esta."
          : "Después vuelve a tocar el enlace que te pasaron. Todavía no se ha aceptado nada."
      }`,
    },
    invalid: {
      title: "No podemos abrir esta invitación",
      detail:
        "Mira si has entrado con el correo al que te invitaron y si ese correo está confirmado. Si es así, el enlace ha caducado: pide otro en tu club.",
    },
    proof: {
      title: MAILBOX_PROOF_WORDS.title,
      // Once it is sent, only what she has to do now.
      detail: recovery.state === "asked" ? null : MAILBOX_PROOF_WORDS.detail,
    },
    ready: offer,
    uncertain: offer,
    accepted,
  }[phase] ?? { title: "Tu invitación", detail: "" };

  return (
    <EntryShell title={said.title} description={said.detail} backHref="/auth/login" backLabel="Entrar">
      <div role={phase === "checking" || phase === "accepted" ? "status" : undefined} className="grid gap-4">
        {phase === "login" ? (
          <p className="flex flex-wrap gap-2">
            <ClubButton asChild>
              <Link href="/auth/login" prefetch={false} {...tab}>
                Entrar
              </Link>
            </ClubButton>
            <ClubButton asChild tone="soft">
              <Link href="/auth/register" prefetch={false} {...tab}>
                Crear una cuenta con ese correo
              </Link>
            </ClubButton>
            {otherTab ? (
              <ClubButton tone="ghost" onClick={onRetry}>
                Ya he entrado
              </ClubButton>
            ) : null}
          </p>
        ) : null}
        {phase === "invalid" ? (
          <p>
            <ClubButton onClick={onRetry}>Probar otra vez</ClubButton>
          </p>
        ) : null}
        {phase === "proof" ? (
          <>
            {recovery.state === "asked" ? <p role="status">{MAILBOX_PROOF_WORDS.asked}</p> : null}
            {recovery.state === "wait" || recovery.state === "failed" ? (
              <p role="alert">{MAILBOX_PROOF_WORDS[recovery.state]}</p>
            ) : null}
            <p className="flex flex-wrap gap-2">
              {recovery.state === "asked" ? (
                <ClubButton onClick={onRetry}>{MAILBOX_PROOF_WORDS.done}</ClubButton>
              ) : null}
              <ClubButton
                tone={recovery.state === "asked" ? "ghost" : "go"}
                disabled={recovery.state === "sending"}
                onClick={recovery.send}
              >
                {recovery.state === "sending"
                  ? MAILBOX_PROOF_WORDS.sending
                  : recovery.state === "asked"
                    ? MAILBOX_PROOF_WORDS.again
                    : MAILBOX_PROOF_WORDS.send}
              </ClubButton>
            </p>
          </>
        ) : null}
        {phase === "uncertain" ? (
          <p role="alert">No sabemos si se ha aceptado. Vuelve a pulsar el botón: hacerlo dos veces no repite nada.</p>
        ) : null}
        {offer && (phase === "ready" || phase === "uncertain") ? (
          <>
            {blocked ? (
              <p role="alert">Ahora mismo el club no puede añadir a nadie. Avísales: el enlace sigue valiendo.</p>
            ) : null}
            <p>
              <ClubButton disabled={busy || blocked} onClick={onAccept}>
                {busy ? "Un momento…" : "Aceptar"}
              </ClubButton>
            </p>
          </>
        ) : null}
        {phase === "accepted" ? (
          <p>
            <ClubButton asChild>
              <Link href={accepted.href} prefetch={false}>
                {accepted.action}
              </Link>
            </ClubButton>
          </p>
        ) : null}
      </div>
    </EntryShell>
  );
}

/** What the team is told: the club, what she will do and where. */
export function teamOffer(invitation: {
  organization: { name: string };
  role: "manager" | "coach";
  locations: ReadonlyArray<{ name: string }>;
}) {
  const where = joinNames(invitation.locations.map(({ name }) => name));
  return {
    title: `${invitation.organization.name} te invita a su equipo`,
    detail:
      invitation.role === "coach"
        ? `Vas a entrenar en ${where}. Verás tus clases y a tus gimnastas, y pasarás lista desde el móvil.`
        : `Vas a coordinar ${where}: los grupos, las clases y el equipo.`,
  };
}

export function familyOffer(invitation: { academyName: string; grantViewAthletes: boolean }) {
  return {
    title: `${invitation.academyName} te invita a ver a tu gimnasta`,
    detail: invitation.grantViewAthletes
      ? "Verás sus clases, su asistencia, los avisos y las cuotas que pagues. Solo lo de tu familia."
      : "El club decidirá después si ves sus clases y su asistencia. Solo verás lo de tu familia.",
  };
}
