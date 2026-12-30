"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { ClubTeam, HomeGroup, TeamPending, TeamPerson } from "@/modules/owner-dashboard/application/club-home";
import type { TeamInvitationResult } from "@/modules/staff/domain/team-access-contract";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { joinNames, longDay } from "../gymnasts/facts";
import { TeamFace, useFaces } from "../gymnast/TeamFace";
import { Leotard } from "../Leotard";
import { InviteForm, ShareLink } from "./InviteForm";
import { MemberAccess } from "./MemberAccess";

interface TeamProps {
  organizationId: string;
  team: ClubTeam;
  groups: HomeGroup[];
  readOnly: boolean;
  /** Opens the invitation on arrival. */
  startInviting?: boolean;
  /** The records of the team, for who keeps them. */
  recordsHref: string | null;
  /** A dialog opens: what was said before is over. */
  onAsk: () => void;
  onSaved: (text: string) => void;
  /** Reads the team again: the request may have been saved all the same. */
  onFailed: () => void;
}

/** "Entrena a Base 3 y Mini", "Dirección", "Todavía no usa la app". */
function whatSheDoes({ role, account }: TeamPerson, groups: HomeGroup[]): string {
  const trains = groups.length ? `Entrena a ${joinNames(groups.map(({ name }) => name))}` : "";
  if (!account) return trains ? `${trains}. Todavía no usa la app` : "Todavía no usa la app";
  if (role === "coach") return trains || "Entrena, sin clases todavía";
  return [role ? ROLES[role] : "", trains].filter(Boolean).join(". ");
}

const ROLES = { owner: "Dirección", admin: "Administración", manager: "Coordina", coach: "Entrena" } as const;

export function Team({
  organizationId,
  team,
  groups,
  readOnly,
  startInviting = false,
  recordsHref,
  onAsk,
  onSaved,
  onFailed,
}: TeamProps) {
  const [inviting, setInviting] = useState<TeamPerson | "new" | null>(startInviting ? "new" : null);
  // Asked for once: reloading the page must not ask again.
  useEffect(() => {
    if (!startInviting) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("abrir");
    window.history.replaceState(null, "", url);
  }, [startInviting]);
  const [link, setLink] = useState<{ name: string; token: string; email: string } | null>(null);
  const [changing, setChanging] = useState<TeamPerson | null>(null);
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  const faces = useFaces(team.people);
  const invite = readOnly ? null : team.invite;
  const ask = (who: TeamPerson | "new") => {
    onAsk();
    setInviting(who);
  };
  const change = (person: TeamPerson) => {
    onAsk();
    setChanging(person);
  };

  return (
    <section aria-label="Equipo">
      <h2 className="mb-1 text-2xl font-bold">Equipo</h2>
      <ul>
        {team.people.map((person) => {
          const theirs = groups.filter(({ groupId }) => person.groupIds.includes(groupId));
          return (
            <li
              key={person.key}
              className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-club-line py-2.5 first:border-0"
            >
              {faces ? <TeamFace person={person} face={faces[person.key]} /> : null}
              <p className="min-w-0 flex-1">
                <b className="block break-words text-[17px] font-semibold leading-snug">
                  {person.name || (person.you ? "Tú" : person.role ? ROLES[person.role] : "Sin nombre")}
                  {person.name && person.you ? " (tú)" : ""}
                </b>
                <span className="block break-words text-[15px] text-club-soft">{whatSheDoes(person, theirs)}</span>
              </p>
              {/* Only the first ones: the names are beside. */}
              <span aria-hidden="true" className="flex shrink-0 gap-1">
                {theirs.slice(0, 3).map((group) => (
                  <Leotard key={group.groupId} look={group.look} className="w-8" />
                ))}
              </span>
              {invite && !person.account ? (
                <ClubButton tone="soft" aria-label={`Invitar a ${person.name}`} onClick={() => ask(person)}>
                  Invitar
                </ClubButton>
              ) : null}
              {person.accessChange === "take" ? (
                <ClubButton
                  tone="ghost"
                  className="font-medium text-club-soft"
                  aria-label={`Quitar acceso a ${person.name || "esta persona"}`}
                  onClick={() => change(person)}
                >
                  Quitar acceso
                </ClubButton>
              ) : null}
            </li>
          );
        })}
        {team.invitations.map((invitation) => (
          <Pending
            // A new link is a new revision, with keys of its own.
            key={`${invitation.id}:${invitation.revision}`}
            organizationId={organizationId}
            invitation={invitation}
            canCancel={Boolean(team.invite)}
            canRenew={Boolean(invite)}
            error={failed?.id === invitation.id ? failed.text : ""}
            onError={(text) => {
              setFailed(text ? { id: invitation.id, text } : null);
              if (text) onFailed();
            }}
            onLink={(token, email) => {
              onAsk();
              setLink({ name: invitation.name, token, email });
            }}
            onSaved={onSaved}
          />
        ))}
      </ul>
      {team.withoutAccess.length ? (
        <ul aria-label="Sin acceso" className="border-t border-club-line text-club-soft">
          {team.withoutAccess.map((person) => (
            <li
              key={person.key}
              className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-club-line py-2.5 first:border-0"
            >
              <p className="min-w-0 flex-1">
                <b className="block break-words text-[17px] font-semibold leading-snug">
                  {person.name || "Sin nombre"}
                </b>
                <span className="block text-[15px]">Ya no puede entrar</span>
              </p>
              {person.accessChange === "give" && !readOnly ? (
                <ClubButton
                  tone="soft"
                  aria-label={`Devolver acceso a ${person.name || "esta persona"}`}
                  onClick={() => change(person)}
                >
                  Devolver acceso
                </ClubButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 flex flex-wrap items-center gap-2">
        {invite ? (
          <ClubButton tone="soft" onClick={() => ask("new")}>
            Invitar al equipo
          </ClubButton>
        ) : null}
        {recordsHref ? (
          <ClubButton asChild tone="ghost">
            <Link href={recordsHref} className="underline">
              Cambiar nombres o archivar fichas
            </Link>
          </ClubButton>
        ) : null}
      </p>

      <ClubDialog
        open={Boolean(inviting) || Boolean(link)}
        onClose={() => {
          setInviting(null);
          setLink(null);
          if (link) onSaved(`Si no le has pasado el enlace a ${link.name}, pulsa «Enlace nuevo» junto a su nombre.`);
        }}
        label={link ? "Enlace para entrar" : "Invitar al equipo"}
        // The link is shown once: a tap outside must not lose it.
        keep={Boolean(link)}
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {link ? (
          <ShareLink
            {...link}
            onClose={() => {
              setInviting(null);
              setLink(null);
              onSaved(`${link.name} ya puede entrar con su enlace.`);
            }}
          />
        ) : inviting && invite ? (
          <InviteForm
            organizationId={organizationId}
            person={inviting === "new" ? null : inviting}
            invite={invite}
            groups={groups}
            onClose={() => setInviting(null)}
            onFailed={onFailed}
            onLink={(name, token, email) => setLink({ name, token, email })}
            onWithoutLink={(name) => {
              setInviting(null);
              onSaved(`La invitación de ${name} ya estaba creada. Pulsa «Enlace nuevo» junto a su nombre.`);
            }}
          />
        ) : null}
      </ClubDialog>
      <ClubDialog
        open={Boolean(changing)}
        onClose={() => setChanging(null)}
        label={changing?.accessChange === "give" ? "Devolver el acceso" : "Quitar el acceso"}
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {changing ? (
          <MemberAccess
            organizationId={organizationId}
            person={changing}
            readOnly={readOnly}
            onClose={() => setChanging(null)}
            onSaved={(text) => {
              setChanging(null);
              onSaved(text);
            }}
            onFailed={onFailed}
          />
        ) : null}
      </ClubDialog>
    </section>
  );
}

function Pending({
  organizationId,
  invitation,
  canCancel,
  canRenew,
  error,
  onError,
  onLink,
  onSaved,
}: {
  organizationId: string;
  invitation: TeamPending;
  canCancel: boolean;
  canRenew: boolean;
  error: string;
  onError: (text: string) => void;
  onLink: (token: string, email: string) => void;
  onSaved: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const keys = useRef({ renew: commandKey("club-invite"), cancel: commandKey("club-invite") });
  const { name } = invitation;
  const url = `/api/v1/owner/staff/invitations/${invitation.id}`;
  const query = new URLSearchParams({ organizationId });

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    onError("");
    try {
      await work();
    } catch (cause) {
      onError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const renew = () =>
    run(async () => {
      const { token, invitation: renewed } = await clubRequest<TeamInvitationResult>(`${url}/reissue`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": keys.current.renew,
          "if-match": String(invitation.revision),
        },
        body: JSON.stringify({ organizationId }),
      });
      // Asked again after a lost answer: that link is not shown twice, so another one is needed.
      if (token) return onLink(token, renewed.email);
      onSaved(`No se ha podido mostrar el enlace de ${name}. Pide otro.`);
    });
  const cancel = () =>
    run(async () => {
      await clubRequest(`${url}?${query}`, {
        method: "DELETE",
        headers: { "idempotency-key": keys.current.cancel, "if-match": String(invitation.revision) },
      });
      onSaved(`La invitación de ${name} ya no sirve.`);
    });

  return (
    <li className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-club-line py-2.5">
      <p className="min-w-[180px] flex-1">
        <b className="block break-words text-[17px] font-semibold leading-snug">{name}</b>
        <span className="block break-words text-[15px] text-club-soft">
          {invitation.expired
            ? "Su enlace ya no vale"
            : `Falta que acepte. Su enlace vale hasta el ${longDay(invitation.expiresAt)}`}
        </span>
        {error ? (
          <span role="alert" className="block font-semibold text-club-due">
            {error}
          </span>
        ) : null}
      </p>
      {canCancel ? (
        asking ? (
          <span className="flex flex-wrap gap-1">
            <ClubButton tone="danger" disabled={busy} onClick={() => void cancel()}>
              Sí, anular
            </ClubButton>
            <ClubButton tone="ghost" disabled={busy} onClick={() => setAsking(false)}>
              No
            </ClubButton>
          </span>
        ) : (
          <span className="flex flex-wrap gap-1">
            <ClubButton
              tone="ghost"
              disabled={busy}
              aria-label={`Anular la invitación de ${name}`}
              onClick={() => setAsking(true)}
            >
              Anular
            </ClubButton>
            {canRenew ? (
              <ClubButton
                tone="soft"
                disabled={busy}
                aria-label={`Enlace nuevo para ${name}`}
                onClick={() => void renew()}
              >
                Enlace nuevo
              </ClubButton>
            ) : null}
          </span>
        )
      ) : null}
    </li>
  );
}
