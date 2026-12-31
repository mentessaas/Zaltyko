"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { FamilyAccessCommandResult, FamilyAccessSummary } from "@/modules/family-access/application/guardian-invitations";

import { ClubButton } from "../controls";
import { useSend } from "../use-send";

const people = (count: number) => (count === 1 ? "1 persona" : `${count} personas`);

/** Who of the families signs in, and one button for those nobody has invited yet. */
export function Families({
  organizationId,
  locationId,
  families,
  readOnly,
  bare = false,
  onSaved,
  onFailed,
}: {
  organizationId: string;
  locationId: string;
  families: FamilyAccessSummary;
  readOnly: boolean;
  /** Only the button and what it asks: the page says the rest. */
  bare?: boolean;
  onSaved: (text: string) => void;
  onFailed: () => void;
}) {
  const { total, inside, waiting, toInvite, noEmail } = families;
  const [asking, setAsking] = useState(false);
  /** They go a few at a time: how many are left after the last ones. */
  const [left, setLeft] = useState<number | null>(null);
  const sum = useRef({ invited: 0, unsent: 0, unsure: false });
  const { busy, again, held, error, setError, send } = useSend();
  const title = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) title.current?.focus();
  }, [asking]);

  const invite = () =>
    void send<FamilyAccessCommandResult>(
      { url: "/api/v1/owner/family-access", body: { organizationId, locationId, action: "invite_all", grantViewAthletes: true }, name: "club-invite-families" },
      ({ counts, replayed }) => {
        const { invited = 0, emailed = 0, remaining = 0 } = counts ?? {};
        sum.current.invited += invited;
        // Said again after a lost answer, it no longer knows which e-mails left.
        if (replayed) sum.current.unsure = true;
        else sum.current.unsent += invited - emailed;
        // None of them left: something is wrong with the e-mail, and going on would leave everybody invited without knowing it.
        const stopped = !replayed && invited > 0 && emailed === 0 && remaining > 0;
        if (remaining && invited && !stopped) return setLeft(remaining);
        const { invited: all, unsent, unsure } = sum.current;
        sum.current = { invited: 0, unsent: 0, unsure: false };
        setLeft(null);
        setAsking(false);
        onSaved(
          !all
            ? "No quedaba nadie por invitar."
            : `${all === 1 ? "Invitada" : "Invitadas"} ${people(all)}.${unsent ? ` ${unsent === 1 ? "Un correo no ha salido: mándale" : `${unsent} correos no han salido: mándales`} otro enlace desde la ficha de su gimnasta.` : ""}${unsure ? " No sabemos si han salido todos los correos: quien no lo reciba, que te lo diga." : ""}${stopped ? ` Hemos parado: quedan ${people(remaining)} por invitar. Vuelve a probar más tarde.` : ""}`
        );
      },
      () => {
        setLeft(null);
        onFailed();
      }
    );
  // The next ones, once the request before has finished.
  useEffect(() => {
    if (left !== null && !held) invite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, held]);

  // Without an answer it waits for her: the same request goes again, and then the rest.
  const sending = busy || (left !== null && !again);
  return (
    <section aria-label={bare ? "Invitar a las familias" : "Familias"}>
      {bare ? null : <h2 className="mb-3 text-2xl font-bold">Familias</h2>}
      <p className={bare ? "hidden" : "mb-3"}>
        <b className="font-semibold">
          {inside ? `${inside} de ${people(total)} ya ${inside === 1 ? "tiene" : "tienen"} acceso` : "Todavía no tiene acceso nadie"}
        </b>
        {waiting ? <span className="block text-club-soft">{people(waiting)} con la invitación hecha, sin entrar</span> : null}
        {noEmail ? <span className="block text-club-soft">{people(noEmail)} sin correo: no se {noEmail === 1 ? "le" : "les"} puede invitar</span> : null}
      </p>
      {asking ? (
        <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
          <p ref={title} tabIndex={-1} className="font-semibold outline-none">
            ¿Invitar a {people(toInvite)}?
          </p>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>A cada una le llega un correo con su enlace, que vale 7 días.</li>
            <li>Verá el horario, la asistencia y los avisos de su gimnasta. Quien paga, también las cuotas. Si a alguien le limitaste lo que ve, sigue igual.</li>
            <li>No va a quien le quitaste el acceso o le anulaste la invitación.</li>
          </ul>
          {error ? (
            <p role="alert" className="font-semibold text-club-due">
              {error}
            </p>
          ) : null}
          <p role="status" className="text-club-soft empty:hidden">
            {left !== null ? `Van ${sum.current.invited}. Quedan ${left}: no cierres esta página.` : ""}
          </p>
          <p className="flex flex-wrap gap-2">
            <ClubButton aria-disabled={sending} onClick={() => (sending ? undefined : invite())}>
              {sending ? "Enviando…" : again ? "Volver a intentarlo" : "Sí, invitar"}
            </ClubButton>
            <ClubButton
              tone="soft"
              disabled={held || left !== null}
              onClick={() => {
                setAsking(false);
                setError("");
                requestAnimationFrame(() => opener.current?.focus());
              }}
            >
              Cancelar
            </ClubButton>
          </p>
        </div>
      ) : (
        <p className="flex flex-wrap items-center gap-2">
          {toInvite && !readOnly ? (
            <ClubButton ref={opener} tone={bare ? "go" : "soft"} onClick={() => setAsking(true)}>
              Invitar a {people(toInvite)}
            </ClubButton>
          ) : null}
          {bare ? null : (
            <ClubButton asChild tone="ghost">
              <Link href={`/owner/familias?${new URLSearchParams({ organizationId })}`} className="underline">
                Ver quiénes son
              </Link>
            </ClubButton>
          )}
        </p>
      )}
    </section>
  );
}
