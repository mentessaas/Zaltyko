"use client";

import { PhoneSteps, usePlatform } from "../AddToPhone";
import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { ANSWERS, HELP_EMAIL, helpMail, type HelpFor } from "./answers";

/** Short answers about these screens, and a person at the end. */
export function HelpDialog({ who, open, onClose }: { who: HelpFor; open: boolean; onClose: () => void }) {
  const platform = usePlatform();
  const question =
    "flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 py-2 font-semibold [&::-webkit-details-marker]:hidden";
  const answers = [
    ...ANSWERS[who].map(({ ask, say }) => ({ ask, answer: <p>{say}</p> })),
    { ask: "¿Cómo lo pongo en la pantalla del móvil?", answer: <PhoneSteps platform={platform} /> },
  ];
  return (
    <ClubDialog open={open} onClose={onClose} label="Ayuda" className="m-auto max-h-[calc(100dvh-24px)]">
      <div className="p-5 lg:p-7">
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-[28px] font-bold">Ayuda</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar la ayuda"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill hover:bg-club-fill-2"
          >
            <ClubIcon name="cerrar" />
          </button>
        </header>
        <ul className="mt-3">
          {answers.map(({ ask, answer }) => (
            <li key={ask} className="border-t border-club-line first:border-0">
              <details name="club-help" className="group">
                <summary className={question}>
                  {ask}
                  <ClubIcon
                    name="siguiente"
                    className="text-club-soft transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <div className="pb-4 leading-snug">{answer}</div>
              </details>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid justify-items-start gap-3 rounded-[18px] bg-club-fill p-5">
          <p>
            <b className="font-semibold">{who === "familia" ? "¿No puedes entrar o algo falla?" : "¿No está aquí?"}</b>
            <span className="block">
              Escríbenos a <span className="break-words font-semibold">{HELP_EMAIL}</span>. No pongas datos de las
              gimnastas en el correo.
            </span>
          </p>
          <ClubButton asChild className="bg-club-ink text-club-bg">
            <a href={helpMail("Necesito ayuda con Zaltyko")}>Escribir un correo</a>
          </ClubButton>
        </div>
      </div>
    </ClubDialog>
  );
}
