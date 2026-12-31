"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClubButton, GroupChip, Segmented } from "@/components/club/controls";
import { StageHeader } from "@/components/club/EmptyStage";
import { errorText } from "@/lib/club-ui/request";
import type { AssistantStatus, AssistantTool, ProviderId } from "@/modules/assistant/domain/assistant";
import type { QuestionId } from "@/modules/assistant/domain/questions";

import { AskQuestion } from "./AskQuestion";
import { ProgressNote } from "./ProgressNote";
import { switchAssistant } from "./request";
import { TidyList } from "./TidyList";
import { WriteNotice } from "./WriteNotice";

export interface AssistantProps {
  organizationId: string;
  sites: Array<{ id: string; name: string }>;
  /** The site of the address; a coach always has one. */
  siteId: string | null;
  wholeClub: boolean;
  tools: AssistantTool[];
  questions: Array<{ id: QuestionId; label: string }>;
  status: AssistantStatus;
  terms: { version: string; provider: ProviderId; /** Whether what needs the names of gymnasts is open. */ names: boolean };
  /** Where a notice is sent from: it depends on what the club has turned on. */
  noticesPath: string;
  may: { accept: boolean; withdraw: boolean };
  /** What she came to do, if she may. */
  start?: AssistantTool;
}

/** Who gets the texts and what they do with them, in the words the owner accepts (assistantTerms). */
const WHERE: Readonly<Record<ProviderId, string>> = {
  "bedrock-eu": "Los textos van a Amazon Web Services, en Estocolmo (Suecia), que usa el modelo Claude, de Anthropic. No los guarda ni los usa para entrenar.",
  anthropic:
    "Los textos van a Anthropic, en Estados Unidos, que hace el modelo Claude. No los usa para entrenar y los borra en un máximo de 30 días. Si su sistema marca alguno como abuso, puede guardarlo hasta 2 años, y la puntuación que le ponga, hasta 7.",
};

const TASKS = [
  { value: "question", label: "Preguntar" },
  { value: "notice", label: "Escribir un aviso" },
  { value: "list", label: "Ordenar una lista" },
  { value: "progress_note", label: "Nota de una gimnasta" },
] as const satisfies ReadonlyArray<{ value: AssistantTool; label: string }>;
type Task = (typeof TASKS)[number]["value"];

export function Assistant(props: AssistantProps) {
  const { organizationId, sites, tools, questions, terms, may } = props;
  const router = useRouter();
  const [status, setStatus] = useState(props.status);
  const [siteId, setSiteId] = useState(props.siteId ?? (props.wholeClub ? null : (sites[0]?.id ?? null)));
  const tasks = TASKS.filter(({ value }) => tools.includes(value));
  const [task, setTask] = useState<Task>((tasks.find(({ value }) => value === props.start) ?? tasks[0])?.value ?? "question");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const place = { organizationId, locationId: siteId };

  async function turn(version: string | null) {
    setBusy(true);
    setError("");
    try {
      setStatus(await switchAssistant(place, version));
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const problem = error ? (
    <p role="alert" className="mt-4 font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (status.suspended) {
    return <Frame title="El ayudante está parado">Escríbenos a hola@zaltyko.com y lo miramos contigo.</Frame>;
  }
  if (!status.accepted) {
    return (
      <Frame title={may.accept ? "¿Te echo una mano?" : "El ayudante está apagado"}>
        {may.accept ? (
          <>
            <p>
              {terms.names ? "Ordena la lista que tengas, escribe avisos" : "Escribe avisos"} a las familias y contesta a preguntas de tu club. Tú lo lees y decides: no
              guarda, no envía y no cobra nada por su cuenta.
            </p>
            <h2 className="mt-8 text-2xl font-bold">Qué sale de Zaltyko</h2>
            <ul className="mt-3 grid list-disc gap-2 pl-5">
              <li>Solo lo que escribas o pegues en esta pantalla. {WHERE[terms.provider]}</li>
              <li>
                Antes de salir quitamos los teléfonos, correos, direcciones, documentos y fechas de nacimiento que reconocemos. Alguno
                puede escaparse: si no hace falta, no lo pegues.
              </li>
              {terms.names ? (
                <li>
                  Los nombres que escribas sí salen: sin leerlos no se puede ordenar una lista. En un aviso tapamos los que tienes
                  guardados y reconocemos.
                </li>
              ) : (
                <>
                  <li>
                    En un aviso tapamos los nombres de gimnastas, familias y equipo que tienes guardados y reconocemos. Un mote o un
                    nombre sin guardar sí sale, y alguno puede escaparse: no pongas ninguno.
                  </li>
                  <li>Las preguntas las contesta Zaltyko con tus datos, sin inteligencia artificial.</li>
                </>
              )}
              {tools.includes("photo") ? <li>De una foto sale la foto entera, menos lo que tú tapes.</li> : null}
              <li>De tus datos guardados no sale ninguno. No escribas sobre salud ni lesiones: tenemos un filtro, pero no lo reconoce todo.</li>
            </ul>
            <p className="mt-5 text-club-soft">
              Al encenderlo, nos encargas ese trabajo en nombre del club, para todo tu equipo. Puedes apagarlo cuando quieras. Lo que ya
              haya salido no se puede recoger. Los avisos llevan una línea que dice que se escribieron con ayuda de inteligencia
              artificial. Lo contamos en la{" "}
              <Link href="/politica-privacidad" className="underline underline-offset-4">
                política de privacidad
              </Link>
              .
            </p>
            <ClubButton className="mt-7" disabled={busy} onClick={() => void turn(terms.version)}>
              {busy ? "Encendiendo…" : "Encender el ayudante"}
            </ClubButton>
          </>
        ) : (
          <p>Lo enciende la propiedad del club, desde esta misma pantalla.</p>
        )}
        {problem}
      </Frame>
    );
  }

  return (
    <Frame
      title="¿En qué te ayudo?"
      top={
        tasks.length > 1 ? (
          <Segmented label="Qué quieres hacer" options={tasks} value={task} onChange={setTask} className="mt-6 max-w-full" />
        ) : null
      }
    >
      {sites.length > 1 && (task === "question" || task === "progress_note") ? (
        <div role="group" aria-label="Sede" className="mt-4 flex flex-wrap gap-1.5">
          {props.wholeClub && task === "question" ? (
            <GroupChip name="Todo el club" pressed={siteId === null} onClick={() => setSiteId(null)} />
          ) : null}
          {sites.map((site) => (
            <GroupChip key={site.id} name={site.name} pressed={site.id === siteId} onClick={() => setSiteId(site.id)} />
          ))}
        </div>
      ) : null}
      {/* A change of site starts again: what was on the screen was of the other one. */}
      <div key={`${task}:${siteId}`} className="mt-7">
        {task === "question" ? <AskQuestion place={place} questions={questions} typed={terms.names} /> : null}
        {task === "notice" ? <WriteNotice place={{ organizationId, locationId: null }} sendFrom={props.noticesPath} /> : null}
        {task === "list" ? <TidyList place={{ organizationId, locationId: null }} photo={tools.includes("photo")} /> : null}
        {task === "progress_note" ? (
          // One site is the only one there is to choose.
          <ProgressNote place={{ organizationId, locationId: siteId ?? (sites.length === 1 ? sites[0]!.id : null) }} />
        ) : null}
      </div>
      <footer className="mt-14 border-t border-club-fill-2 pt-4 text-club-soft">
        <p>
          Este mes tu club lo ha usado {status.uses} de {status.limit} veces. Puede equivocarse: léelo antes de darlo por bueno.
        </p>
        {may.withdraw ? (
          <ClubButton tone="ghost" className="-ml-3.5 underline" disabled={busy} onClick={() => void turn(null)}>
            Apagar el ayudante para todo el club
          </ClubButton>
        ) : null}
        {problem}
      </footer>
    </Frame>
  );
}

function Frame({ title, top, children }: { title: string; top?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="max-w-[860px] pt-1 text-lg leading-snug">
      <StageHeader of="club" title={title}>
        {top}
      </StageHeader>
      <div className="mt-6 max-w-[720px]">{children}</div>
    </div>
  );
}
