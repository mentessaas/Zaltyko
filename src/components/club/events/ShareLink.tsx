"use client";

import { useEffect, useId, useRef, useState } from "react";

import { EVENT_LINK_PATH, type EventPoster } from "@/modules/club-events/domain/club-event";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { dayText, inviteText } from "./words";

/** The message with the secret link, ready for the group where they already are. */
export function ShareLink({
  poster,
  token,
  onClose,
}: {
  poster: EventPoster;
  token: string;
  onClose: () => void;
}) {
  const id = useId();
  const [said, setSaid] = useState("");
  const link = `${window.location.origin}${EVENT_LINK_PATH}#${token}`;
  const [words, setWords] = useState(() => inviteText(poster, link));
  const title = useRef<HTMLHeadingElement>(null);
  // Not in the message: on a phone it would open the keyboard over the buttons.
  useEffect(() => title.current?.focus(), []);
  return (
    <ClubDialog open label="Pasar el enlace" onClose={onClose}>
      <div className="grid gap-4 p-5 sm:p-7">
        <h2
          ref={title}
          tabIndex={-1}
          className="text-[28px] font-bold outline-none"
        >
          Pásalo a los clubes
        </h2>
        <p>
          Sirve el mismo para todos: pégalo en el grupo de los clubes. Se
          pueden apuntar hasta el {dayText(poster.closesOn)}. Quien lo
          abra ve el cartel, nunca quién va.
        </p>
        <div className="grid gap-1">
          <label htmlFor={id} className="font-semibold">
            El mensaje
          </label>
          <textarea
            id={id}
            rows={12}
            value={words}
            onChange={(changed) => setWords(changed.target.value)}
            className={`${fieldClass} py-3`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <ClubButton asChild>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(words)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mandar por WhatsApp
            </a>
          </ClubButton>
          <ClubButton
            tone="soft"
            onClick={() =>
              void navigator.clipboard
                .writeText(words)
                .then(() => setSaid("Copiado."))
                .catch(() =>
                  setSaid("No se ha podido copiar. Márcalo y cópialo a mano.")
                )
            }
          >
            Copiar
          </ClubButton>
          <ClubButton tone="ghost" onClick={onClose}>
            Cerrar
          </ClubButton>
        </div>
        <p role="status" className="text-club-soft empty:hidden">
          {said}
        </p>
      </div>
    </ClubDialog>
  );
}
