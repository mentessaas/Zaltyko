"use client";

import { useEffect, useRef, useState } from "react";

import { GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import type { AthleteRecord } from "@/modules/owner-directory/application/athlete-record";

import { ClubButton } from "../controls";
import { toggled } from "../schedule/fields";
import { useSend } from "../use-send";
import { joinNames } from "./facts";

type Family = NonNullable<AthleteRecord["family"]>[number];

/** Two families joined by mistake: who she was with, who goes with her, and what stays where it is. */
export function SeparateFamily({
  organizationId,
  athleteId,
  girl,
  family,
  another = false,
  onBusy,
  onDone,
}: {
  organizationId: string;
  athleteId: string;
  girl: string;
  family: Family;
  /** Already in another family: it is only leaving this one. */
  another?: boolean;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState<string[]>([]);
  const [said, setSaid] = useState("");
  const { busy, again, held, error, setError, send } = useSend();
  const title = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (open) title.current?.focus();
  }, [open]);
  useEffect(() => {
    if (said) answer.current?.focus({ preventScroll: true });
  }, [said]);
  useEffect(() => {
    onBusy(held);
    return () => onBusy(false);
  }, [held, onBusy]);

  const sisters = family.sisters ?? [];
  const others = joinNames(sisters.map(({ name }) => name));
  const { guardians } = family;
  const leaving = guardians.filter(({ guardianId }) => going.includes(guardianId));
  const staying = guardians.filter(({ guardianId }) => !going.includes(guardianId));
  const status = (
    <p ref={answer} role="status" tabIndex={-1} className="rounded-2xl bg-club-fill px-4 py-3 outline-none empty:hidden">
      {said}
    </p>
  );
  if (!sisters.length) return said ? status : null;
  if (!open) {
    return (
      <div className="grid justify-items-start gap-1">
        {status}
        <p className="text-club-soft">Comparte familia con {others}.</p>
        <button
          ref={opener}
          type="button"
          onClick={() => {
            setGoing([]);
            setError("");
            setSaid("");
            setOpen(true);
          }}
          className="inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
        >
          No son familia: separar
        </button>
      </div>
    );
  }
  return (
    <div className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]">
      <p ref={title} tabIndex={-1} className="font-semibold outline-none">
        ¿{girl} no es de la familia de {others}?
      </p>
      {guardians.length > 1 && !another ? (
        <div className="grid gap-1.5">
          <span id={`going-${athleteId}`}>Quién se va con {girl}</span>
          <div role="group" aria-labelledby={`going-${athleteId}`} className="flex flex-wrap gap-1.5">
            {guardians.map(({ guardianId, name }) => (
              <button
                key={guardianId}
                type="button"
                aria-pressed={going.includes(guardianId)}
                disabled={held}
                onClick={() => {
                  setGoing((all) => toggled(all, guardianId));
                  setError("");
                }}
                className="min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <ul className="grid list-disc gap-1.5 pl-5">
        <li>
          {another
            ? `${girl} sigue en su otra familia, y sus cuotas van con ella.`
            : leaving.length
            ? `Las próximas cuotas de ${girl} van aparte, a nombre de ${(leaving.find(({ isPayer }) => isPayer) ?? leaving[0]!).name}.`
            : `Las próximas cuotas de ${girl} van aparte. Después añade aquí a su madre o su padre, que ahora no tiene a nadie apuntado.`}
        </li>
        {leaving.some(({ isPayer }) => isPayer) ? <li>Tendrás que decir quién paga las de {others}. Lo que ya debe esa persona sigue a su nombre, pero no podrá verlo en Zaltyko.</li> : null}
        {staying.length ? <li>{joinNames(staying.map(({ name }) => name))} ya no verá{staying.length > 1 ? "n" : ""} a {girl} en Zaltyko.</li> : null}
        <li>Lo que ya se ha cobrado o se debe se queda como está, en la familia de antes.</li>
      </ul>
      {guardians.length === 1 && !another ? (
        <p className="font-semibold">
          {guardians[0]!.name} se queda con {others}. Si es de la familia de {girl}, hazlo desde la ficha de {others}.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        <ClubButton
          aria-disabled={busy}
          onClick={() => {
            if (guardians.length && !staying.length) return setError(`Alguien tiene que quedarse con ${others}.`);
            void send(
              {
                url: `/api/v1/owner/athletes/${encodeURIComponent(athleteId)}/family`,
                method: "DELETE",
                body: { organizationId, familyId: family.familyId, sisters: sisters.map(({ athleteId: id }) => id), adults: going },
                name: "club-family-apart",
              },
              () => {
                setOpen(false);
                setSaid(`${girl} ya tiene su propia familia.`);
                window.dispatchEvent(new Event(GYMNASTS_CHANGED));
                onDone();
              },
              // It is no longer as she saw it.
              () => onDone()
            );
          }}
        >
          {busy ? "Un momento…" : again ? "Volver a intentarlo" : "Separar las familias"}
        </ClubButton>
        <ClubButton
          tone="soft"
          disabled={held}
          onClick={() => {
            setOpen(false);
            requestAnimationFrame(() => opener.current?.focus());
          }}
        >
          Cancelar
        </ClubButton>
      </p>
    </div>
  );
}
