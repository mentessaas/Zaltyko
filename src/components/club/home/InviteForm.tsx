"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { ClubTeam, HomeGroup, TeamPerson } from "@/modules/owner-dashboard/application/club-home";
import type { TeamInvitationResult, TeamInvitationRole } from "@/modules/staff/domain/team-access-contract";

import { ClubButton, Segmented } from "../controls";
import { GroupPicker } from "../gymnasts/GroupPicker";
import { fieldClass, toggled } from "../schedule/fields";

interface InviteFormProps {
  organizationId: string;
  /** Somebody already in the team, without an account. */
  person: TeamPerson | null;
  invite: NonNullable<ClubTeam["invite"]>;
  groups: readonly HomeGroup[];
  onClose: () => void;
  onLink: (name: string, token: string, email: string) => void;
  /** It was created in an earlier attempt whose answer was lost: its link is only shown once. */
  onWithoutLink: (name: string) => void;
  onFailed: () => void;
}

const WHAT: Record<TeamInvitationRole, { label: string; does: string }> = {
  coach: { label: "Entrena", does: "Ve sus clases, pasa lista y ve a las gimnastas. No ve cuotas ni familias." },
  manager: {
    label: "Coordina",
    does: "Lo mismo que quien entrena, y además organiza los grupos, las clases y el equipo. No ve las cuotas.",
  },
};

export function InviteForm({
  organizationId,
  person,
  invite,
  groups,
  onClose,
  onLink,
  onWithoutLink,
  onFailed,
}: InviteFormProps) {
  const id = useId();
  const [names, setNames] = useState({ givenName: "", familyName: "" });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamInvitationRole>("coach");
  const [sites, setSites] = useState<string[]>(invite.sites.length === 1 ? [invite.sites[0]!.id] : []);
  const [chosen, setChosen] = useState<string[]>([]);
  // Only who trains gives classes, and only those of her sites.
  const offered =
    role === "coach" && invite.classes
      ? groups
          .filter(({ locationId }) => sites.includes(locationId))
          // The same name may be in two of her sites.
          .map((group) => (sites.length > 1 ? { ...group, name: `${group.name}, ${invite.sites.find(({ id: site }) => site === group.locationId)?.name ?? ""}` } : group))
      : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<{ body: string; value: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!sites.length) return setError("Elige en qué sede.");
    const hers = offered.map(({ groupId }) => groupId).filter((groupId) => chosen.includes(groupId)).sort();
    const givenName = names.givenName.trim();
    const familyName = names.familyName.trim();
    const body = JSON.stringify({
      organizationId,
      email: email.trim().toLowerCase(),
      role,
      locationIds: [...sites].sort(),
      ...(hers.length ? { groupIds: hers } : {}),
      ...(person ? { staffProfileId: person.staffProfileId } : { givenName, familyName }),
    });
    if (key.current?.body !== body) key.current = { body, value: commandKey("club-invite") };
    setBusy(true);
    setError("");
    try {
      const { token, invitation } = await clubRequest<TeamInvitationResult>("/api/v1/owner/staff/invitations", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key.current.value },
        body,
      });
      const name = person?.name ?? givenName;
      if (token) onLink(name, token, invitation.email);
      else onWithoutLink(name);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
      onFailed();
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 className="break-words text-[28px] font-bold">{person ? `Invitar a ${person.name}` : "Invitar al equipo"}</h2>
      {person ? null : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 font-semibold">
            Nombre
            <input
              autoFocus
              required
              maxLength={100}
              autoComplete="off"
              value={names.givenName}
              onChange={(event) => setNames((all) => ({ ...all, givenName: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1.5 font-semibold">
            Apellidos
            <input
              required
              maxLength={100}
              autoComplete="off"
              value={names.familyName}
              onChange={(event) => setNames((all) => ({ ...all, familyName: event.target.value }))}
              className={fieldClass}
            />
          </label>
        </div>
      )}
      <label className="grid gap-1.5 font-semibold">
        Correo con el que va a entrar
        <input
          autoFocus={Boolean(person)}
          required
          type="email"
          maxLength={254}
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={fieldClass}
        />
      </label>
      <div className="grid justify-items-start gap-1.5">
        <span className="font-semibold">Qué hace en el club</span>
        {invite.roles.length > 1 ? (
          <Segmented<TeamInvitationRole>
            label="Qué hace en el club"
            options={invite.roles.map((value) => ({ value, label: WHAT[value].label }))}
            value={role}
            onChange={setRole}
          />
        ) : null}
        <p className="text-club-soft">{WHAT[role].does}</p>
      </div>
      {invite.sites.length > 1 ? (
        <div className="grid gap-1.5">
          <span id={`${id}-sites`} className="font-semibold">
            En qué sede
          </span>
          <div role="group" aria-labelledby={`${id}-sites`} className="flex flex-wrap gap-1.5">
            {invite.sites.map((site) => (
              <button
                key={site.id}
                type="button"
                aria-pressed={sites.includes(site.id)}
                onClick={() => setSites((all) => toggled(all, site.id))}
                className="min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                {site.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {offered.length ? (
        <div className="grid gap-1.5">
          <span id={`${id}-groups`} className="font-semibold">
            Sus grupos, si ya los sabes
          </span>
          <GroupPicker groups={offered} value={chosen} onChange={(groupId) => setChosen((all) => toggled(all, groupId))} labelledBy={`${id}-groups`} />
          <p className="text-club-soft">Al entrar tendrá puestas las clases de esos grupos, si no tienen ya seis personas. Luego puedes cambiarlo en Horario.</p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton type="submit" disabled={busy}>
          {busy ? "Creando…" : "Crear su enlace"}
        </ClubButton>
        <ClubButton tone="ghost" disabled={busy} onClick={onClose}>
          Cancelar
        </ClubButton>
      </p>
      <p className="text-club-soft">No se envía ningún correo: te damos un enlace para que se lo pases tú.</p>
    </form>
  );
}

/**
 * The link is a key to the club and is shown once. It is copied or handed to
 * another app by the device itself, never put in the address of another site.
 */
export function ShareLink({
  name,
  token,
  email,
  onClose,
}: {
  name: string;
  token: string;
  /** The link only works for who signs in with it. */
  email: string;
  onClose: () => void;
}) {
  const [said, setSaid] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const url = `${window.location.origin}/staff/accept#token=${token}`;
  const text = `Hola, ${name.split(" ")[0]}. Este es tu enlace para entrar en el club en Zaltyko: ${url} Entra con el correo ${email}. Vale 7 días.`;
  const canShare = typeof navigator.share === "function";
  useEffect(() => title.current?.focus(), []);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
      <h2 ref={title} tabIndex={-1} className="break-words text-[28px] font-bold outline-none">
        El enlace de {name}
      </h2>
      <p>
        Pásaselo a {name} por WhatsApp o como quieras. Solo le sirve entrando con {email}, vale 7 días y no se vuelve a
        mostrar.
      </p>
      <input
        readOnly
        aria-label="Enlace de la invitación"
        value={url}
        onFocus={(event) => event.target.select()}
        className={fieldClass}
      />
      <p className="flex flex-wrap gap-2">
        {canShare ? (
          // Closing the sheet of the device without choosing is not a failure.
          <ClubButton onClick={() => void navigator.share({ text }).catch(() => undefined)}>Pasar el enlace</ClubButton>
        ) : null}
        <ClubButton
          tone={canShare ? "soft" : "go"}
          onClick={() =>
            void navigator.clipboard
              .writeText(text)
              .then(() => setSaid("Copiado. Pégalo en su conversación."))
              .catch(() => setSaid("No se ha podido copiar. Tócalo y cópialo a mano."))
          }
        >
          Copiar el mensaje
        </ClubButton>
        <ClubButton tone="ghost" onClick={onClose}>
          Hecho
        </ClubButton>
      </p>
      <p role="status" className="text-club-soft empty:hidden">
        {said}
      </p>
    </div>
  );
}
