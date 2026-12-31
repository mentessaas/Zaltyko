"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import type { FamilyAccessCommandResult, GuardianAccess } from "@/modules/family-access/application/guardian-invitations";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { useSend } from "../use-send";
import { joinNames, longDay, whatsappHref } from "./facts";

type Action = "invite" | "resend" | "revoke" | "remove_access";
interface Adult {
  guardianId: string;
  name: string;
  email: string | null;
  phone: string | null;
  isPayer: boolean;
}

/** Somebody of her family signs in to see her: give it, send it again, take it back. */
export function FamilyAccess({
  organizationId,
  locationId,
  club,
  timezone,
  adult,
  access,
  readOnly,
  onBusy,
  onChanged,
}: {
  organizationId: string;
  locationId: string;
  /** Its name, for the message. */
  club?: string;
  timezone?: string;
  adult: Adult;
  access: GuardianAccess;
  /** The plan lets nothing new in: what takes access away goes on. */
  readOnly: boolean;
  onBusy: (busy: boolean) => void;
  onChanged: () => void;
}) {
  const { guardianId, name, email, phone, isPayer } = adult;
  const { status, sees, invitation } = access;
  const [asking, setAsking] = useState<Action | null>(null);
  /** The link is only shown this once. */
  const [link, setLink] = useState<{ url: string; emailed: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const { busy, again, held, error, setError, send } = useSend();
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const now = useRef<HTMLParagraphElement>(null);
  const last = useRef<Action>("invite");
  useEffect(() => {
    if (asking || link) title.current?.focus();
  }, [asking, link]);
  useEffect(() => {
    if (said) answer.current?.focus({ preventScroll: true });
  }, [said]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const first = name.split(" ")[0]!;
  const girls = joinNames(access.athletes.map((girl) => girl.split(" ")[0]!));
  const ask = (action: Action) => {
    last.current = action;
    setSaid("");
    setLink(null);
    setError("");
    setAsking(action);
  };
  const close = () => {
    setAsking(null);
    setError("");
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-ask=${last.current}]`)?.focus());
  };
  const go = (action: Action) =>
    void send<FamilyAccessCommandResult>(
      {
        url: "/api/v1/owner/family-access",
        body: {
          organizationId,
          locationId,
          action,
          ...(action === "invite" ? { guardianId, grantViewAthletes: sees } : action === "remove_access" ? { guardianId } : { invitationId: invitation?.id, revision: invitation?.revision }),
        },
        name: "club-family-access",
      },
      (done) => {
        setAsking(null);
        // Read again when she has finished with it: the link is not shown twice.
        if (done.link) return setLink({ url: done.link, emailed: done.emailSent === true });
        setSaid(action === "revoke" ? "Invitación anulada: su enlace ya no sirve." : action === "remove_access" ? `${first} ya no puede entrar.` : `La invitación ya está hecha. Si no le llega, envíasela otra vez.`);
        onChanged();
      },
      // It is no longer as it was when it was looked at.
      () => {
        setAsking(null);
        onChanged();
      }
    );

  const problem = error ? (
    <p role="alert" className="font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (link) {
    const text = `Hola, ${first}. Este es tu enlace para seguir a ${girls || "tu gimnasta"}${club ? ` en ${club}` : ""}: ${link.url} Entra con el correo ${email}. Vale 7 días.`;
    const whatsapp = phone ? whatsappHref(phone, text) : null;
    return (
      <Box>
        <p ref={title} tabIndex={-1} className="font-semibold outline-none">
          {link.emailed ? `Le hemos mandado a ${first} un correo con su enlace.` : `El correo a ${first} no ha salido. Pásale tú el enlace.`}
        </p>
        <p>{link.emailed ? "Si no lo ve, pásaselo tú. " : ""}Solo le sirve entrando con {email}, vale 7 días y no se vuelve a mostrar.</p>
        <input readOnly aria-label={`Enlace de ${name}`} value={link.url} onFocus={(event) => event.target.select()} className={fieldClass} />
        <p className="flex flex-wrap gap-2">
          {whatsapp ? (
            <ClubButton asChild>
              <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                Pasarlo por WhatsApp
              </a>
            </ClubButton>
          ) : null}
          <ClubButton
            tone="soft"
            onClick={() =>
              void navigator.clipboard
                .writeText(text)
                .then(() => setSaid("Copiado. Pégalo en su conversación."))
                .catch(() => setSaid("No se ha podido copiar. Tócalo y cópialo a mano."))
            }
          >
            Copiar el mensaje
          </ClubButton>
          <ClubButton
            tone="ghost"
            onClick={() => {
              setLink(null);
              setSaid("");
              onChanged();
              requestAnimationFrame(() => now.current?.focus());
            }}
          >
            Hecho
          </ClubButton>
        </p>
        <p role="status" className="text-club-soft empty:hidden">
          {said}
        </p>
      </Box>
    );
  }

  if (asking) {
    const words: Record<Action, { title: string; lines: string[]; yes: string }> = {
      invite: {
        title: `¿Darle acceso a ${first}?`,
        lines: [`Le llega un correo a ${email} con un enlace para entrar.`, seen(sees, girls, isPayer)],
        yes: "Sí, darle acceso",
      },
      resend: { title: `¿Mandarle otro enlace a ${first}?`, lines: [`Le llega otro correo a ${email}. El enlace de antes deja de servir.`, seen(sees, girls, isPayer)], yes: "Sí, mandarlo" },
      revoke: { title: `¿Anular la invitación de ${first}?`, lines: ["El enlace que tiene deja de servir. No recibe ningún aviso."], yes: "Sí, anularla" },
      remove_access: {
        title: `¿Quitarle el acceso a ${first}?`,
        lines: [`Deja de ver a ${girls || "sus gimnastas"} y de recibir los avisos del club. Sigue en su familia.`, "No recibe ningún aviso. Se lo puedes volver a dar."],
        yes: "Sí, quitárselo",
      },
    };
    const { title: question, lines, yes } = words[asking];
    return (
      <Box>
        <p ref={title} tabIndex={-1} className="font-semibold outline-none">
          {question}
        </p>
        <ul className="grid list-disc gap-1.5 pl-5">
          {lines.map((text) => (
            <li key={text} className="break-words">
              {text}
            </li>
          ))}
        </ul>
        {problem}
        <p className="flex flex-wrap gap-2">
          <ClubButton aria-disabled={busy} onClick={() => go(asking)}>
            {busy ? "Un momento…" : again ? "Volver a intentarlo" : yes}
          </ClubButton>
          <ClubButton tone="soft" disabled={held} onClick={close}>
            Cancelar
          </ClubButton>
        </p>
      </Box>
    );
  }

  const sent = invitation?.sentAt ? ` el ${longDay(invitation.sentAt, timezone)}` : "";
  const state = {
    linked: sees ? `Tiene acceso: ve a ${girls || "sus gimnastas"}` : "Tiene acceso, sin ver a las gimnastas",
    pending: invitation?.otherEmail && email
      ? "Su correo ha cambiado y el enlace de antes ya no le sirve: mándale otro"
      : `${sent ? `Invitación mandada${sent}` : "Tiene su enlace"}: todavía no ha entrado`,
    expired: "Su invitación ha caducado sin que entrara",
    revoked: "No tiene acceso",
    removed: "No tiene acceso",
    not_invited: "No tiene acceso",
  }[status];
  const button = (action: Action, text: string, tone: "soft" | "ghost") => (
    <ClubButton data-ask={action} tone={tone} className={tone === "ghost" ? "font-medium text-club-soft" : undefined} aria-label={`${text}: ${name}`} onClick={() => ask(action)}>
      {text}
    </ClubButton>
  );
  return (
    <div ref={box} className="grid justify-items-start gap-2">
      <p ref={now} tabIndex={-1} className="text-club-soft outline-none">
        {state}.{!email && !["linked", "pending"].includes(status) ? " Para dárselo hace falta su correo." : ""}
      </p>
      <p ref={answer} role="status" tabIndex={-1} className="rounded-2xl bg-club-fill px-4 py-3 outline-none empty:hidden">
        {said}
      </p>
      {problem}
      <p className="flex flex-wrap gap-2 empty:hidden">
        {!readOnly && email && ["revoked", "removed", "not_invited"].includes(status) ? button("invite", "Darle acceso", "soft") : null}
        {!readOnly && email && invitation ? button("resend", "Mandarle otro enlace", "soft") : null}
        {status === "pending" ? button("revoke", "Anular la invitación", "ghost") : null}
        {status === "linked" ? button("remove_access", "Quitarle el acceso", "ghost") : null}
      </p>
    </div>
  );
}

/** Who pays sees the fees either way. */
const seen = (sees: boolean, girls: string, pays: boolean) =>
  sees
    ? `Verá el horario, la asistencia y los avisos de ${girls || "sus gimnastas"}${pays ? ", y las cuotas" : ""}.`
    : `Entrará sin ver a las gimnastas, como lo tenías puesto.${pays ? " Las cuotas sí las verá." : ""}`;

const Box = ({ children }: { children: ReactNode }) => <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">{children}</div>;
