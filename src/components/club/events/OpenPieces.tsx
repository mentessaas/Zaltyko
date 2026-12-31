"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import {
  ARCHIVE_MONTHS,
  FILE_MAX_BYTES,
  FILES_MAX,
  SEEN_BY,
  type EventFile,
  type Openness,
  type SeenBy,
} from "@/modules/club-events/domain/open-event";

import { ClubButton } from "../controls";
import { Piece } from "./EventHead";

const openUrl = (eventId: string) => `/api/v1/events/open/${eventId}`;

/** One of a few, or some of a few: the whole piece is pressed. */
function Option({
  kind,
  name,
  checked,
  onChange,
  title,
  children,
}: {
  kind: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  children?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-14 cursor-pointer items-start gap-3 rounded-[16px] bg-club-fill px-4 py-3 hover:bg-club-fill-2",
        checked && "shadow-[inset_0_0_0_2.5px_var(--club-ink)]"
      )}
    >
      <input
        type={kind}
        name={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-ink)]"
      />
      <span className="min-w-0">
        <b className="block font-semibold">{title}</b>
        {children ? <span className="text-club-soft">{children}</span> : null}
      </span>
    </label>
  );
}

/** Who sees an event: the same choice for a club and for a coach. */
export function SeenByField({ value, onChange }: { value: SeenBy; onChange: (value: SeenBy) => void }) {
  const name = useId();
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-2 text-xl font-semibold">¿Quién lo ve?</legend>
      {(Object.keys(SEEN_BY) as SeenBy[]).map((one) => (
        <Option key={one} kind="radio" name={name} checked={one === value} onChange={() => onChange(one)} title={SEEN_BY[one][0]}>
          {SEEN_BY[one][1]}
        </Option>
      ))}
    </fieldset>
  );
}

export function OpennessFields({ value, onChange }: { value: Openness; onChange: (value: Openness) => void }) {
  const name = useId();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <SeenByField value={value.seenBy} onChange={(seenBy) => onChange({ ...value, seenBy })} />
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 text-xl font-semibold">¿Quién puede ir?</legend>
        <Option kind="checkbox" name={`${name}-clubs`} checked={value.forClubs} onChange={(forClubs) => onChange({ ...value, forClubs })} title="Clubes con sus gimnastas">
          Cada club las elige de su lista.
        </Option>
        <Option kind="checkbox" name={`${name}-people`} checked={value.forPeople} onChange={(forPeople) => onChange({ ...value, forPeople })} title="Entrenadoras y familias">
          Se apuntan por su cuenta, con su nombre. Solo mayores de edad.
        </Option>
      </fieldset>
    </div>
  );
}

/** Changing it once the event is there. It is saved with a press, not with each choice. */
export function OpennessPiece({ eventId, openness }: { eventId: string; openness: Openness }) {
  const router = useRouter();
  const [value, setValue] = useState(openness);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const changed = JSON.stringify(value) !== JSON.stringify(openness);
  const save = async () => {
    if (busy) return;
    if (!value.forClubs && !value.forPeople) return setSaid("Elige quién puede ir.");
    setBusy(true);
    setSaid("");
    try {
      await clubRequest(openUrl(eventId), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "openness", openness: value }) });
      setSaid("Guardado.");
      router.refresh();
    } catch (cause) {
      setSaid(errorText(cause));
    }
    setBusy(false);
  };
  return (
    <Piece title="Abierto a otros" className="print:hidden">
      <div className="mt-4 max-w-[640px]">
        <OpennessFields value={value} onChange={(next) => { setSaid(""); setValue(next); }} />
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <ClubButton disabled={busy || !changed} onClick={() => void save()}>
            {busy ? "Guardando…" : "Guardar"}
          </ClubButton>
          <p role="status" className="font-semibold empty:hidden">
            {said}
          </p>
        </div>
      </div>
    </Piece>
  );
}

const weight = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

/** What the event comes with, to download. Whoever organises it adds and takes away. */
export function FilesPiece({
  eventId,
  files,
  mayWrite,
  over,
  forClubs,
}: {
  eventId: string;
  files: EventFile[];
  mayWrite: boolean;
  over: boolean;
  /** Clubs may go: then what is only for whoever goes is theirs, because anybody can say that she goes. */
  forClubs: boolean;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [onlyGoing, setOnlyGoing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ words: string; wrong?: boolean }>({ words: "" });
  if (!files.length && !mayWrite) return null;
  const work = async (what: string, done: string, send: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(what);
    setSaid({ words: "" });
    try {
      await send();
      setSaid({ words: done });
      router.refresh();
    } catch (cause) {
      setSaid({ words: errorText(cause), wrong: true });
    }
    setBusy(null);
  };
  const add = (file: File | undefined) => {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    if (file.size > FILE_MAX_BYTES) return setSaid({ words: "Pesa demasiado. Como mucho, 5 MB.", wrong: true });
    const body = new FormData();
    body.set("file", file);
    body.set("onlyGoing", String(onlyGoing));
    void work("add", "Documento subido.", () => clubRequest(`${openUrl(eventId)}/files`, { method: "POST", body }));
  };
  return (
    <Piece title="Documentos" className="print:hidden">
      {files.length ? (
        <ul className="mt-4 grid max-w-[760px] gap-2">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[18px] bg-club-fill p-3">
              <span aria-hidden="true" className="grid h-12 w-10 shrink-0 place-items-center rounded-[9px] bg-club-ink text-[13px] font-bold text-club-bg">
                {file.type === "audio/mpeg" ? "MP3" : "PDF"}
              </span>
              <span className="min-w-0 flex-1 basis-40">
                <b className="block break-words font-semibold leading-tight">{file.name}</b>
                <span className="text-club-soft">
                  {weight(file.bytes)}
                  {file.onlyGoing ? ". Solo para quien va" : ""}
                </span>
              </span>
              <ClubButton asChild tone="ghost">
                <a href={`/api/v1/events/files/${file.id}`} rel="noreferrer" aria-label={`Descargar ${file.name}`}>
                  Descargar
                </a>
              </ClubButton>
              {mayWrite ? (
                <ClubButton
                  tone="ghost"
                  aria-label={`Quitar ${file.name}`}
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void work(file.id, "Documento quitado.", () =>
                      clubRequest(`${openUrl(eventId)}/files`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ fileId: file.id }) })
                    )
                  }
                >
                  {busy === file.id ? "Quitando…" : "Quitar"}
                </ClubButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 max-w-[56ch]">Sube las bases, el horario o el plano, y quien vea el evento los descarga.</p>
      )}
      {mayWrite && !over && files.length < FILES_MAX ? (
        <div className="mt-4 grid justify-items-start gap-3">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium">
            <input type="checkbox" checked={onlyGoing} onChange={(event) => setOnlyGoing(event.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--club-go)]" />
            {forClubs ? "Que lo vean solo los clubes que van" : "Que lo vea solo quien se apunta"}
          </label>
          <input ref={picker} type="file" accept=".pdf,.mp3,application/pdf,audio/mpeg" aria-label="Elegir un documento" className="sr-only" tabIndex={-1} onChange={(event) => add(event.target.files?.[0])} />
          <ClubButton tone="soft" disabled={Boolean(busy)} onClick={() => picker.current?.click()}>
            {busy === "add" ? "Subiendo…" : "Subir un documento"}
          </ClubButton>
          <p className="text-[15px] text-club-soft">
            PDF o MP3, hasta 5 MB. No subas listas con nombres de gimnastas. Se quedan {ARCHIVE_MONTHS} meses después del evento.
          </p>
        </div>
      ) : null}
      <p role={said.wrong ? "alert" : "status"} className={cn("mt-3 font-semibold empty:hidden", said.wrong && "text-club-due")}>
        {said.words}
      </p>
    </Piece>
  );
}

/** Who goes by herself. Only whoever organises reads it. */
export function PeoplePiece({ people, over }: { people: { name: string }[]; over: boolean }) {
  return (
    <Piece title={people.length ? `${people.length} ${people.length === 1 ? "persona va" : "personas van"} por su cuenta` : "Nadie se ha apuntado por su cuenta"}>
      {people.length ? (
        <>
          <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {people.map(({ name }, at) => (
              <li key={`${name}${at}`} className="break-words border-b border-club-line py-2 font-medium">
                {name}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-club-soft print:hidden">Los nombres se borran 30 días después del evento.</p>
        </>
      ) : (
        <p className="mt-2 max-w-[56ch] print:hidden">{over ? "O sus nombres ya se han borrado." : "Cuando alguien se apunte, verás aquí su nombre."}</p>
      )}
    </Piece>
  );
}

/** Going by herself: her name and her word that she is of age. */
export function GoPiece({
  goes,
  placesLeft,
  taking,
  name,
  send,
}: {
  goes: boolean;
  placesLeft: boolean;
  taking: boolean;
  /** The one of her account, to correct. */
  name: string;
  send: (command: { action: "go"; name: string; adult: true } | { action: "leave" }) => Promise<string | null>;
}) {
  const id = useId();
  const [who, setWho] = useState(name);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const press = async (command: Parameters<typeof send>[0]) => {
    if (busy) return;
    setBusy(true);
    setError((await send(command)) ?? "");
    setBusy(false);
  };
  const problem = (
    <p role="alert" className="font-semibold text-club-due empty:hidden">
      {error}
    </p>
  );
  if (goes) {
    return (
      <Piece title="Vas a ir">
        <p className="mt-2">Quien organiza ve tu nombre. Si cambia algo, te avisamos.</p>
        <ClubButton tone="soft" className="mt-4" disabled={busy} onClick={() => void press({ action: "leave" })}>
          {busy ? "Un momento…" : "Ya no voy"}
        </ClubButton>
        {problem}
      </Piece>
    );
  }
  if (!taking || !placesLeft) {
    return (
      <Piece title={taking ? "No quedan plazas" : "Ya no se puede apuntar nadie"}>
        <p className="mt-2">{taking ? "Guárdalo y vuelve a mirar: puede que alguien se dé de baja." : "El plazo ha terminado."}</p>
      </Piece>
    );
  }
  return (
    <Piece title="¿Vas a ir?">
      <form
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!who.trim()) return setError("Escribe tu nombre.");
          if (!adult) return setError("Solo pueden apuntarse por su cuenta personas mayores de edad.");
          void press({ action: "go", name: who, adult: true });
        }}
      >
        <div className="grid gap-1">
          <label htmlFor={id} className="font-semibold">
            Tu nombre
          </label>
          <input id={id} value={who} maxLength={120} autoComplete="name" onChange={(event) => { setError(""); setWho(event.target.value); }} className="min-h-12 w-full rounded-[14px] bg-club-fill px-4 font-medium" />
        </div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium">
          <input type="checkbox" checked={adult} onChange={(event) => { setError(""); setAdult(event.target.checked); }} className="h-6 w-6 shrink-0 accent-[var(--club-go)]" />
          Soy mayor de edad
        </label>
        <ClubButton type="submit" className="justify-self-start" disabled={busy}>
          {busy ? "Un momento…" : "Voy a ir"}
        </ClubButton>
        <p className="text-[15px] text-club-soft">Solo quien organiza ve tu nombre, y se borra 30 días después. Las gimnastas van con su club.</p>
        {problem}
      </form>
    </Piece>
  );
}
