"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import {
  clubJobText,
  ENTRY_KINDS,
  whenText,
  whenWord,
  type AskableClub,
  type CoachEntry,
  type CoachProfile,
  type EntryKind,
} from "@/modules/coach-account/domain/coach-profile";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { DressedTitle } from "./DressedTitle";
import { EntryForm } from "./EntryForm";
import { ENTRY_WORDS } from "./words";

type Open =
  | { what: "write"; kind: EntryKind; entry: CoachEntry | null }
  | { what: "ask"; club: { id: string; name: string; startedOn: string; endedOn: string | null } }
  | { what: "drop"; entry: CoachEntry };

/** What she has done, part by part. In full colour, what a club has said yes to. */
export function ProfileScreen({ profile, supportHref }: { profile: CoachProfile; supportHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const show = (next: Open) => {
    setSaid("");
    setOpen(next);
  };
  const saved = (text: string) => {
    setOpen(null);
    setSaid(text);
    router.refresh();
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };
  const close = () => setOpen(null);
  const dropping = open?.what === "drop" ? open.entry.club?.answer : null;

  const part = (kind: EntryKind) => {
    const words = ENTRY_WORDS[kind];
    const entries = profile.entries.filter((entry) => entry.kind === kind);
    const clubs = kind === "job" ? profile.clubs : [];
    const write = () => show({ what: "write", kind, entry: null });
    return (
      <section key={kind} aria-labelledby={`profile-${kind}`} style={groupVars(words.look)} className="min-w-0">
        <div className="mb-3 flex items-center gap-3.5">
          <Leotard look={words.look} className="w-9" />
          <h2 id={`profile-${kind}`} className="min-w-0 flex-1 text-[26px] font-bold lg:text-[30px]">
            {words.title}
          </h2>
          {entries.length || clubs.length ? (
            <ClubButton tone="soft" aria-label={words.add} onClick={write}>
              <ClubIcon name="mas" />
              Añadir
            </ClubButton>
          ) : null}
        </div>
        {entries.length || clubs.length ? (
          <ul className="grid gap-3">
            {clubs.map((club) => (
              <Askable key={club.id} club={club} supportHref={supportHref} onAsk={() => show({ what: "ask", club })} />
            ))}
            {entries.map((entry) =>
              entry.club ? (
                <ClubJob
                  key={entry.id}
                  entry={entry}
                  onDrop={() => show({ what: "drop", entry })}
                  onAsk={(id) =>
                    show({
                      what: "ask",
                      club: { id, name: entry.title, startedOn: entry.startedOn!, endedOn: entry.endedOn },
                    })
                  }
                />
              ) : (
                <Written key={entry.id} entry={entry} onChange={() => show({ what: "write", kind, entry })} />
              )
            )}
          </ul>
        ) : (
          <div className="club-worn relative isolate grid justify-items-start gap-4 overflow-clip rounded-[22px] p-5 lg:p-6">
            <Behind kind={kind} />
            <p className="max-w-[42ch] text-lg leading-snug">{words.empty}</p>
            <ClubButton tone="onGroup" onClick={write}>
              {words.add}
            </ClubButton>
          </div>
        )}
      </section>
    );
  };

  return (
    <>
      <ClubNotice ref={status} onClose={() => setSaid("")}>
        {said}
      </ClubNotice>

      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        {part("job")}
        <div className="grid gap-10">{ENTRY_KINDS.filter((kind) => kind !== "job").map(part)}</div>
      </div>

      <ClubDialog
        open={open?.what === "write"}
        onClose={close}
        // A tap outside would lose what she has written.
        keep
        label={open?.what === "write" ? ENTRY_WORDS[open.kind][open.entry ? "change" : "add"] : ""}
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {open?.what === "write" ? (
          <EntryForm kind={open.kind} entry={open.entry} onClose={close} onSaved={saved} />
        ) : null}
      </ClubDialog>
      <ClubDialog open={open?.what === "ask"} onClose={close} label="Preguntárselo al club" className="m-auto">
        {open?.what === "ask" ? (
          <Sure
            title={`¿Se lo preguntamos a ${open.club.name}?`}
            yes="Sí, preguntárselo"
            onClose={close}
            work={() =>
              clubRequest("/api/v1/coach/profile/clubs", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ clubId: open.club.id }),
              })
            }
            onDone={() => saved(`Se lo hemos preguntado a ${open.club.name}. Lo verás aquí cuando contesten.`)}
          >
            <p>
              Quien dirige el club verá tu nombre y que estás {clubJobText(open.club)}. No ve nada más de tu perfil ni
              de tus planes.
            </p>
            <p>Solo puede decir que sí o que no. Si dice que sí, sale en tu currículum con el nombre del club.</p>
          </Sure>
        ) : null}
      </ClubDialog>
      <ClubDialog
        open={open?.what === "drop"}
        onClose={close}
        label={dropping === "waiting" ? "Retirar la pregunta" : "Quitarlo de tu perfil"}
        className="m-auto"
      >
        {open?.what === "drop" ? (
          <Sure
            title={
              dropping === "waiting"
                ? `¿Retirar la pregunta a ${open.entry.title}?`
                : `¿Quitar ${open.entry.title} de tu perfil?`
            }
            yes={dropping === "waiting" ? "Sí, retirarla" : "Sí, quitarlo"}
            // It takes away what somebody else said, which has to be asked for again.
            tone={dropping === "yes" ? "danger" : "go"}
            onClose={close}
            work={() => clubRequest(`/api/v1/coach/profile/${open.entry.id}`, { method: "DELETE" })}
            onDone={() => saved(dropping === "waiting" ? "Pregunta retirada." : "Ya no está en tu perfil.")}
          >
            <p>
              {dropping === "yes"
                ? "Se borra también que el club lo confirmó: para tenerlo otra vez habría que volver a preguntar. En el club no cambia nada."
                : dropping === "waiting"
                  ? "Quien dirige el club deja de verla. Puedes volver a preguntar más adelante."
                  : "En el club no cambia nada."}
            </p>
          </Sure>
        ) : null}
      </ClubDialog>
    </>
  );
}

function Behind({ kind }: { kind: EntryKind }) {
  return (
    <span aria-hidden="true" className="absolute inset-0 -z-10">
      <Cloth look={ENTRY_WORDS[kind].look} />
    </span>
  );
}

const link = "inline-flex min-h-11 items-center font-semibold underline underline-offset-4";
const piece = "relative isolate flex min-w-0 gap-4 overflow-clip rounded-[22px] p-4 sm:p-5";

/** Big, to find it without reading. The words beside it say the same whole, and are what is read aloud. */
function Year({ entry }: { entry: CoachEntry }) {
  return entry.startedOn ? (
    <span
      aria-hidden="true"
      className="w-[72px] shrink-0 font-club-display text-[28px] font-bold leading-none lg:text-[32px]"
    >
      {entry.startedOn.slice(0, 4)}
    </span>
  ) : (
    <span className="w-[72px] shrink-0 text-[15px] leading-snug">Sin fecha</span>
  );
}

/** What she wrote herself. */
function Written({ entry, onChange }: { entry: CoachEntry; onChange: () => void }) {
  return (
    <li className={cn(piece, "club-worn")}>
      <Behind kind={entry.kind} />
      <Year entry={entry} />
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-xl font-semibold !leading-snug [font-family:inherit]">{entry.title}</h3>
        {entry.place ? <p className="break-words">{entry.place}</p> : null}
        {entry.startedOn ? (
          <p className={cn(whenText(entry) === entry.startedOn && "sr-only")}>{whenText(entry)}</p>
        ) : null}
        <button type="button" onClick={onChange} aria-label={`Cambiar ${entry.title}`} className={cn("mt-1", link)}>
          Cambiar
        </button>
      </div>
    </li>
  );
}

/** A job that a club was asked about: in full colour once it says yes. */
function ClubJob({ entry, onDrop, onAsk }: { entry: CoachEntry; onDrop: () => void; onAsk: (clubId: string) => void }) {
  const { answer, answeredOn, here, askAgain } = entry.club!;
  const yes = answer === "yes";
  return (
    <li className={cn(piece, yes ? "club-edge bg-group text-club-paper [--club-focus:currentColor]" : "club-worn")}>
      <Behind kind="job" />
      <Year entry={entry} />
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-xl font-semibold !leading-snug [font-family:inherit]">{entry.title}</h3>
        <p>
          {here ? "Entrenas aquí" : "Entrenaste aquí"},{" "}
          {clubJobText({ startedOn: entry.startedOn!, endedOn: entry.endedOn })}
        </p>
        <p className="mt-1.5 font-semibold">
          {yes
            ? `Confirmado por el club${answeredOn ? ` en ${whenWord(answeredOn)}` : ""}`
            : answer === "waiting"
              ? "Preguntado al club, falta que conteste"
              : "El club no lo ha confirmado. Solo lo ves tú"}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-5">
          {askAgain ? (
            <button
              type="button"
              onClick={() => onAsk(askAgain)}
              aria-label={`Volver a preguntar a ${entry.title}`}
              className={link}
            >
              Volver a preguntar
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDrop}
            aria-label={answer === "waiting" ? `Retirar la pregunta a ${entry.title}` : `Quitar ${entry.title}`}
            className={link}
          >
            {answer === "waiting" ? "Retirar la pregunta" : "Quitar"}
          </button>
        </p>
      </div>
    </li>
  );
}

/** A club where she coaches and that has not been asked. */
function Askable({ club, supportHref, onAsk }: { club: AskableClub; supportHref: string; onAsk: () => void }) {
  return (
    <li className={cn(piece, "club-worn flex-col")}>
      <Behind kind="job" />
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-xl font-semibold !leading-snug [font-family:inherit]">
          {club.endedOn ? "Entrenaste" : "Entrenas"} en {club.name}
        </h3>
        <p>
          {club.checked ? (
            "Si quien lo dirige dice que sí, saldrá en tu currículum como confirmado por el club."
          ) : (
            <>
              Para que el club lo confirme, Zaltyko tiene que comprobar antes quién lo dirige.{" "}
              <Link href={supportHref} className="font-semibold underline underline-offset-4">
                Escríbenos
              </Link>{" "}
              con el nombre del club y lo miramos.
            </>
          )}
        </p>
      </div>
      {club.checked ? (
        <ClubButton tone="onGroup" className="self-start" onClick={onAsk}>
          Pedir que lo confirme
        </ClubButton>
      ) : null}
    </li>
  );
}

function Sure({
  title,
  yes,
  tone = "go",
  work,
  onDone,
  onClose,
  children,
}: {
  title: string;
  yes: string;
  tone?: "go" | "danger";
  work: () => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true);
    setError("");
    try {
      await work();
      onDone();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };
  return (
    <div>
      <DressedTitle look={ENTRY_WORDS.job.look}>{title}</DressedTitle>
      <div className="grid gap-4 p-5 sm:p-6">
        {children}
        <p role="alert" className="font-semibold text-club-due empty:hidden">
          {error}
        </p>
        <div className="flex flex-wrap gap-2">
          <ClubButton tone={tone} onClick={() => void go()} disabled={busy}>
            {busy ? "Un momento…" : yes}
          </ClubButton>
          <ClubButton tone="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </ClubButton>
        </div>
      </div>
    </div>
  );
}
