"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { OpenEventPage } from "@/modules/club-events/application/open";
import { SAVED_EVENTS_PATH } from "@/modules/club-events/domain/club-event-link";

import { ClubButton } from "../controls";
import { Changes } from "./Changes";
import { CoachEventForm } from "./CoachEventForm";
import { EventCloth, EventHead, Piece, PosterFacts } from "./EventHead";
import { AskAndCalendar, JoinPiece, Section } from "./FollowPieces";
import { FilesPiece, GoPiece, PeoplePiece } from "./OpenPieces";
import { ShareLink } from "./ShareLink";

const White = ({ children }: { children: ReactNode }) => <div className="min-w-0 rounded-[24px] bg-club-bg lg:rounded-[28px]">{children}</div>;

/** What nobody has looked at yet says so, before anybody pays or goes (ADR-0042). */
export function NotChecked({ byCoach }: { byCoach: boolean }) {
  return (
    <p className="rounded-[24px] bg-club-bg p-5 font-medium sm:p-7 print:hidden">
      {byCoach
        ? "Lo organiza una persona por su cuenta. Zaltyko no ha comprobado quién es: habla con ella antes de pagar nada."
        : "Zaltyko todavía no ha comprobado este club. Habla con él antes de pagar nada."}
    </p>
  );
}

/** An event for whoever may read it without its link: going, keeping it, its documents. And, for the coach who opened it, what she runs. */
export function OpenEvent({
  event,
  signIn,
  name,
  clubs,
  today,
  season,
}: {
  event: OpenEventPage;
  /** Where to sign in; null, she already has. */
  signIn: string | null;
  name: string;
  /** The ones that this person may enter. */
  clubs: { id: string; name: string }[];
  today: string;
  season?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"link" | "change" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { poster, over, organiser, facts } = event;
  const cancelled = event.status === "cancelled";
  const alive = !over && !cancelled;
  const command = async (body: object): Promise<string | null> => {
    try {
      await clubRequest(`/api/v1/events/open/${event.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      router.refresh();
      return null;
    } catch (cause) {
      return errorText(cause);
    }
  };
  const press = async (work: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError((await work()) ?? "");
    setBusy(false);
  };
  const keep = () =>
    press(async () => {
      if (!event.saved) return command({ action: "keep" });
      try {
        await clubRequest(`/api/v1/events/saved/${event.id}`, { method: "DELETE" });
        router.refresh();
        return null;
      } catch (cause) {
        return errorText(cause);
      }
    });
  return (
    <EventCloth kind={poster.kind}>
      <EventHead
        poster={poster}
        state={organiser?.hidden ? "Retirado por Zaltyko" : cancelled ? "Cancelado" : over ? "Ya ha pasado" : null}
        back={signIn ? undefined : { href: SAVED_EVENTS_PATH, label: "Eventos" }}
        by={!event.runs}
      >
        {organiser?.byCoach && alive ? (
          <>
            {organiser.linkToken ? (
              <ClubButton tone="onGroup" onClick={() => setOpen("link")}>
                Pasar el enlace
              </ClubButton>
            ) : null}
            <ClubButton tone="ghost" onClick={() => setOpen("change")}>
              Cambiar
            </ClubButton>
          </>
        ) : null}
        {!event.runs && !signIn && (alive || event.saved) ? (
          <ClubButton tone="onGroup" disabled={busy} onClick={() => void keep()}>
            {busy ? "Un momento…" : event.saved ? "Quitar de guardados" : "Guardar"}
          </ClubButton>
        ) : null}
        <p role="alert" className="font-semibold empty:hidden">
          {error}
        </p>
      </EventHead>
      {organiser?.hidden ? (
        <p className="rounded-[24px] bg-club-bg p-5 font-medium sm:p-7">Nadie más puede verlo. Si crees que es un error, escríbenos a hola@zaltyko.com.</p>
      ) : null}
      {!event.runs && !facts.checked && alive ? <NotChecked byCoach={facts.byCoach} /> : null}
      <Changes changes={event.changes} cancelled={cancelled} currency={poster.currency} />
      {event.runs || !alive ? null : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-2 sm:gap-3 lg:grid-cols-2">
          {facts.forPeople ? (
            signIn ? (
              <Piece title="¿Vas a ir?">
                <p className="mt-2">Entra con tu cuenta para apuntarte o guardarlo.</p>
                <ClubButton asChild className="mt-4">
                  <Link href={signIn} prefetch={false}>
                    Entrar
                  </Link>
                </ClubButton>
              </Piece>
            ) : (
              <GoPiece goes={event.goes} placesLeft={event.placesLeft} taking={event.taking} name={name} send={command} />
            )
          ) : null}
          {facts.forClubs ? (
            <White>
              {facts.checked ? (
                <JoinPiece
                  poster={poster}
                  taking={event.taking}
                  account={signIn}
                  clubs={clubs}
                  way={() => ({ openId: event.id })}
                  onJoined={(id, organizationId) => router.push(`/owner/eventos/apuntado/${id}?${new URLSearchParams({ organizationId })}`)}
                />
              ) : (
                <Section title="Los clubes, dentro de poco">
                  <p>Antes de que otros clubes le manden gimnastas, Zaltyko comprueba a quien organiza. Guárdalo y te avisamos si cambia algo.</p>
                </Section>
              )}
            </White>
          ) : null}
          <White>
            <Section title="¿Quieres saber más?">
              <AskAndCalendar poster={poster} />
            </Section>
          </White>
        </div>
      )}
      {organiser && facts.forPeople ? <PeoplePiece people={organiser.people} over={over} /> : null}
      <FilesPiece eventId={event.id} files={event.files} mayWrite={event.runs && !cancelled} over={over} forClubs={event.facts.forClubs} />
      {season}
      <Piece title="Lo que hay que saber">
        <PosterFacts poster={poster} className="mt-4 max-w-[760px]" />
        {signIn || event.runs ? null : (
          <p className="mt-6 text-[15px] text-club-soft">
            ¿Algo no está bien?{" "}
            <Link href="/avisos-de-contenido" className="font-semibold underline underline-offset-4">
              Avísanos
            </Link>
            .
          </p>
        )}
      </Piece>
      {organiser?.byCoach && alive ? (
        <Piece title="¿No se hace?" className="print:hidden">
          <p className="mt-2 max-w-[56ch]">Quien va o lo ha guardado recibe el aviso. No se puede deshacer.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {open === "cancel" ? (
              <>
                <ClubButton tone="danger" disabled={busy} onClick={() => void press(async () => { const why = await command({ action: "cancel" }); if (!why) setOpen(null); return why; })}>
                  {busy ? "Cancelando…" : "Sí, cancelar el evento"}
                </ClubButton>
                <ClubButton tone="ghost" onClick={() => setOpen(null)}>
                  No
                </ClubButton>
              </>
            ) : (
              <ClubButton tone="soft" onClick={() => setOpen("cancel")}>
                Cancelar el evento
              </ClubButton>
            )}
          </div>
        </Piece>
      ) : null}
      {open === "link" && organiser?.linkToken ? <ShareLink poster={poster} token={organiser.linkToken} onClose={() => setOpen(null)} /> : null}
      {open === "change" && organiser ? (
        <CoachEventForm
          currency={poster.currency}
          today={today}
          event={{ id: event.id, revision: event.revision, poster, seenBy: organiser.seenBy }}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            router.refresh();
          }}
        />
      ) : null}
    </EventCloth>
  );
}
